import { NextRequest } from "next/server";
import { GithubError, withRepo } from "@/backend/github";
import { getPossibleReviewers } from "@/backend/pull-reviews";

/** The people who can be asked to review this project's code */
export async function GET(_req: NextRequest, context: { params: Promise<{ key: string }> }) {
  return withRepo(context, async ({ project, canReview }) => {
    if (!canReview) throw new GithubError("You need a role in this project, given under Settings → Access, to choose reviewers.", 403);
    return getPossibleReviewers(project.id);
  });
}
