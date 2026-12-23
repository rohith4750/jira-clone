import { NextRequest } from "next/server";
import { githubAll, withRepo } from "@/backend/github";
import type { MergeMethod, RepoDTO } from "@/shared/types/repo";

export async function GET(_req: NextRequest, context: { params: Promise<{ key: string }> }) {
  return withRepo(context, async ({ project, repo, meta, role, canReview, canMerge }): Promise<RepoDTO> => {
    const branches = await githubAll<{ name: string; commit: { sha: string }; protected: boolean }>(`/repos/${repo}/branches`);
    const methods: Array<[MergeMethod, boolean | undefined]> = [
      ["merge", meta.allow_merge_commit],
      ["squash", meta.allow_squash_merge],
      ["rebase", meta.allow_rebase_merge],
    ];
    return {
      projectKey: project.key,
      projectName: project.name,
      name: meta.full_name,
      description: meta.description ?? "",
      isPrivate: meta.private,
      defaultBranch: meta.default_branch,
      url: meta.html_url,
      // The main branch first
      branches: branches
        .map((b) => ({ name: b.name, sha: b.commit.sha, isProtected: b.protected }))
        .sort((a, b) => Number(b.name === meta.default_branch) - Number(a.name === meta.default_branch)),
      mergeMethods: methods.filter(([, allowed]) => allowed !== false).map(([method]) => method),
      myRole: role,
      canReview,
      canMerge,
    };
  });
}
