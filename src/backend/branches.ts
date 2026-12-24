import { github, GithubError } from "@/backend/github";
import type { BranchDetails, BranchState } from "@/shared/types/repo";

const PAGE_SIZE = 50;
/** Comparing is slow for GitHub, so in a very large repository the rest show only their names */
const MAX_PAGES = 5;

// `compare` starts from the branch, so its "ahead" is what the main branch has and the branch doesn't
const QUERY = `query($owner: String!, $name: String!, $main: String!, $size: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    refs(refPrefix: "refs/heads/", first: $size, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        name
        compare(headRef: $main) { aheadBy behindBy }
        target { oid ... on Commit { messageHeadline committedDate author { name } } }
        associatedPullRequests(last: 20) { nodes { number title state isDraft headRefOid isCrossRepository } }
      }
    }
  }
}`;

interface RawBranch {
  name: string;
  compare: { aheadBy: number; behindBy: number } | null;
  target: { oid: string; messageHeadline?: string; committedDate?: string; author?: { name: string | null } | null } | null;
  associatedPullRequests: {
    nodes: Array<{ number: number; title: string; state: "OPEN" | "CLOSED" | "MERGED"; isDraft: boolean; headRefOid: string; isCrossRepository: boolean }>;
  } | null;
}
interface Answer {
  data?: { repository: { refs: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: RawBranch[] } | null } | null } | null;
}

function toDetails(raw: RawBranch): BranchDetails {
  // A fork can have a branch of the same name
  const pulls = (raw.associatedPullRequests?.nodes ?? []).filter((p) => !p.isCrossRepository).sort((a, b) => b.number - a.number);
  const open = pulls.find((p) => p.state === "OPEN");
  const merged = pulls.find((p) => p.state === "MERGED");
  const ahead = raw.compare?.behindBy ?? null;
  const behind = raw.compare?.aheadBy ?? null;
  // A squash merge makes a new commit, so the branch's own never reach the main branch
  const wasSquashed = Boolean(merged && merged.headRefOid === raw.target?.oid);

  let state: BranchState = "IN_PROGRESS";
  if (open) state = "IN_REVIEW";
  else if (wasSquashed || (ahead === 0 && behind !== 0)) state = "MERGED";

  const pull = open ?? (state === "MERGED" ? merged : undefined);
  return {
    name: raw.name,
    state,
    ahead: wasSquashed && !open ? 0 : ahead,
    behind,
    lastCommit: raw.target?.committedDate
      ? { message: raw.target.messageHeadline ?? "", author: raw.target.author?.name ?? "Unknown", date: raw.target.committedDate }
      : null,
    pull: pull ? { number: pull.number, title: pull.title, state: pull.state === "OPEN" && pull.isDraft ? "DRAFT" : pull.state } : null,
  };
}

/** What each branch holds compared with the main one, its last commit and its pull request. Needs a token. */
export async function getBranchDetails(repo: string, main: string): Promise<BranchDetails[]> {
  const [owner, name] = repo.split("/");
  const branches: BranchDetails[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const answer: Answer = await github<Answer>("/graphql", { method: "POST", body: { query: QUERY, variables: { owner, name, main, size: PAGE_SIZE, after } } });
    const refs = answer.data?.repository?.refs;
    // GraphQL reports its errors with a 200
    if (!refs) throw new GithubError("GitHub couldn't describe the branches. Try again in a moment.", 502);
    branches.push(...refs.nodes.map(toDetails));
    if (!refs.pageInfo.hasNextPage) break;
    after = refs.pageInfo.endCursor;
  }
  return branches;
}
