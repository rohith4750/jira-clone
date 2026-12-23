import { NextRequest } from "next/server";
import { github, readPage, toCommit, withRepo, type RawCommit } from "@/backend/github";

const PAGE_SIZE = 30;

export async function GET(req: NextRequest, context: { params: Promise<{ key: string }> }) {
  return withRepo(context, async ({ repo, meta }) => {
    const ref = encodeURIComponent(req.nextUrl.searchParams.get("ref") || meta.default_branch);
    const page = readPage(req.nextUrl.searchParams.get("page"));
    const commits = await github<RawCommit[]>(`/repos/${repo}/commits?sha=${ref}&per_page=${PAGE_SIZE}&page=${page}`);
    return { items: commits.map(toCommit), hasMore: commits.length === PAGE_SIZE };
  });
}
