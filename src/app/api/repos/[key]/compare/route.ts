import { NextRequest } from "next/server";
import { github, GithubError, toCommit, toDiffFile, withRepo, type RawCommit, type RawFile, type RawPull } from "@/backend/github";
import { isBranchName } from "@/shared/repos";
import type { CompareDTO } from "@/shared/types/repo";

interface RawComparison {
  total_commits: number;
  commits: RawCommit[];
  files?: RawFile[];
}

/** What merging the branch `from` into `to` would change */
export async function GET(req: NextRequest, context: { params: Promise<{ key: string }> }) {
  return withRepo(context, async ({ repo, meta }): Promise<CompareDTO> => {
    const from = req.nextUrl.searchParams.get("from") ?? "";
    const to = req.nextUrl.searchParams.get("to") ?? "";
    if (!isBranchName(from) || !isBranchName(to)) throw new GithubError("Choose two branches.", 400);

    const head = `${meta.full_name.split("/")[0]}:${from}`;
    const [comparison, open] = await Promise.all([
      github<RawComparison>(`/repos/${repo}/compare/${encodeURIComponent(to)}...${encodeURIComponent(from)}`),
      github<RawPull[]>(`/repos/${repo}/pulls?${new URLSearchParams({ state: "open", head, base: to })}`),
    ]);
    return {
      totalCommits: comparison.total_commits,
      // Newest first, as everywhere else
      commits: comparison.commits.map(toCommit).reverse(),
      files: (comparison.files ?? []).map(toDiffFile),
      openPull: open[0]?.number ?? null,
    };
  });
}
