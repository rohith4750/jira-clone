import { NextRequest } from "next/server";
import { z } from "zod";
import { getBranchDetails } from "@/backend/branches";
import { encodePath, github, GithubError, githubToken, withRepo } from "@/backend/github";
import { isBranchName } from "@/shared/repos";
import type { BranchesDTO } from "@/shared/types/repo";

const createBranchSchema = z.object({
  name: z.string().trim().min(1, "Give the branch a name").max(200, "This name is too long").refine(isBranchName, "That isn't a valid branch name"),
  from: z.string().min(1, "Choose a branch to start from").max(250),
});

/** How far along each branch is. The names alone come with the repository. */
export async function GET(_req: NextRequest, context: { params: Promise<{ key: string }> }) {
  return withRepo(context, async ({ repo, meta }): Promise<BranchesDTO> => ({
    branches: githubToken() ? await getBranchDetails(repo, meta.default_branch) : [],
  }));
}

/** Creates a branch on GitHub that starts at the latest commit of another. */
export async function POST(req: NextRequest, context: { params: Promise<{ key: string }> }) {
  return withRepo(context, async ({ repo, canReview }): Promise<{ name: string }> => {
    if (!canReview) {
      throw new GithubError("You need a role in this project, given under Settings → Access, to create branches.", 403);
    }
    const parsed = createBranchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new GithubError(parsed.error.issues[0]?.message || "Invalid branch", 400);
    const { name, from } = parsed.data;

    const start = await github<{ object: { sha: string } }>(`/repos/${repo}/git/ref/heads/${encodePath(from)}`);
    try {
      await github(`/repos/${repo}/git/refs`, { method: "POST", body: { ref: `refs/heads/${name}`, sha: start.object.sha } });
    } catch (error) {
      if (error instanceof GithubError && /already exists/i.test(error.message)) {
        throw new GithubError(`There is already a branch named ${name}.`, 409);
      }
      throw error;
    }
    return { name };
  });
}
