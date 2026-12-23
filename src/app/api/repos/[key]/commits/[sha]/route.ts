import { NextRequest } from "next/server";
import { github, GithubError, toCommit, toDiffFile, withRepo, type RawCommit } from "@/backend/github";
import type { CommitDTO } from "@/shared/types/repo";

export async function GET(_req: NextRequest, context: { params: Promise<{ key: string; sha: string }> }) {
  return withRepo(context, async ({ repo }): Promise<CommitDTO> => {
    const { sha } = await context.params;
    if (!/^[\da-f]{7,64}$/i.test(sha)) throw new GithubError("Commit not found", 404);
    const commit = await github<RawCommit>(`/repos/${repo}/commits/${sha}`);
    return { ...toCommit(commit), url: commit.html_url, files: (commit.files ?? []).map(toDiffFile) };
  });
}
