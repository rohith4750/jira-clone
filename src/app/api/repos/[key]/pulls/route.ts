import { NextRequest } from "next/server";
import { z } from "zod";
import { github, GithubError, readPage, signatureName, withRepo, type RawPull } from "@/backend/github";
import { checkReviewers, recordAuthor, setReviewers, withReviewers } from "@/backend/pull-reviews";
import { syncPullRequest } from "@/backend/smart-links";
import { isBranchName } from "@/shared/repos";

type Context = { params: Promise<{ key: string }> };

const PAGE_SIZE = 30;

export async function GET(req: NextRequest, context: Context) {
  return withRepo(context, async ({ repo, project, session }) => {
    const state = req.nextUrl.searchParams.get("state") === "closed" ? "closed" : "open";
    const page = readPage(req.nextUrl.searchParams.get("page"));
    const pulls = await github<RawPull[]>(`/repos/${repo}/pulls?state=${state}&sort=updated&direction=desc&per_page=${PAGE_SIZE}&page=${page}`);
    return { items: await withReviewers(project.id, repo, pulls, session.userId), hasMore: pulls.length === PAGE_SIZE };
  });
}

const branch = z.string().max(250).refine(isBranchName, "Choose two branches");
const createPullSchema = z
  .object({
    title: z.string().trim().min(1, "Give the pull request a title").max(250, "This title is too long"),
    description: z.string().trim().max(20_000, "This description is too long").default(""),
    from: branch,
    to: branch,
    reviewerIds: z.array(z.string()).max(50).default([]),
  })
  .refine((v) => v.from !== v.to, "Choose two different branches");

/** Opens a pull request on GitHub and asks the reviewers. */
export async function POST(req: NextRequest, context: Context) {
  return withRepo(context, async ({ repo, project, session, canReview }): Promise<{ number: number; warning: string | null }> => {
    if (!canReview) throw new GithubError("You need a role in this project, given under Settings → Access, to open pull requests.", 403);
    const parsed = createPullSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new GithubError(parsed.error.issues[0]?.message || "Invalid pull request", 400);
    const { title, description, from, to } = parsed.data;
    const reviewerIds = await checkReviewers(project.id, parsed.data.reviewerIds, session.userId);

    const pr = await github<RawPull>(`/repos/${repo}/pulls`, {
      method: "POST",
      body: { title, head: from, base: to, body: `Opened by **${signatureName(session)}** in PyRepo.${description ? `\n\n${description}` : ""}` },
    });

    // From here on it exists, and an error would make someone try again
    let warning: string | null = null;
    const ref = { projectId: project.id, repo, number: pr.number };
    try {
      await recordAuthor(ref, session.userId);
      await setReviewers(ref, reviewerIds, { title, url: `/repos/${project.key}/pulls/${pr.number}` }, session);
    } catch (error) {
      console.error("Reviewers weren't saved:", error);
      warning = "The pull request was created, but its reviewers weren't saved. Add them again here.";
    }
    try {
      await syncPullRequest(
        [project.id],
        { number: pr.number, title, body: description, url: pr.html_url, branch: from, author: session.name, status: "OPEN", isFinished: false },
        session
      );
    } catch (error) {
      console.error("Tickets weren't linked to a new pull request:", error);
    }
    return { number: pr.number, warning };
  });
}
