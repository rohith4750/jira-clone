import { NextRequest } from "next/server";
import { z } from "zod";
import { github, githubAll, GithubError, JSON_WITH_HTML, signatureName, toDiffFile, withRepo, type RawFile, type RawPull } from "@/backend/github";
import { checkReviewers, findAuthorId, saveReview, setReviewers, withReviewers } from "@/backend/pull-reviews";
import { syncPullRequest } from "@/backend/smart-links";
import type { PullActivity, PullDTO, TicketMove } from "@/shared/types/repo";

type Context = { params: Promise<{ key: string; number: string }> };

interface RawPullDetail extends RawPull {
  body: string | null;
  body_html?: string;
  additions: number;
  deletions: number;
  changed_files: number;
  mergeable: boolean | null;
  mergeable_state: string;
}
interface RawComment {
  id: number;
  user: { login: string } | null;
  body_html?: string;
  created_at: string;
}
interface RawReview extends Omit<RawComment, "created_at"> {
  state: string;
  submitted_at?: string;
}
interface RawLineComment extends RawComment {
  path: string;
  line: number | null;
  side?: "LEFT" | "RIGHT";
}

const sha = z.string().regex(/^[\da-f]{40,64}$/i);
const body = z.string().trim().min(1, "Write a comment first").max(20_000, "This comment is too long");
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("comment"), body }),
  z.object({ action: z.literal("line-comment"), body, sha, path: z.string().min(1).max(1000), line: z.number().int().positive(), side: z.enum(["LEFT", "RIGHT"]) }),
  z.object({ action: z.literal("approve"), sha }),
  z.object({ action: z.literal("request-changes"), sha }),
  z.object({ action: z.literal("set-reviewers"), userIds: z.array(z.string()).max(50) }),
  z.object({ action: z.literal("merge"), sha, method: z.enum(["merge", "squash", "rebase"]) }),
]);

async function readNumber(context: Context): Promise<number> {
  const { number } = await context.params;
  if (!/^[1-9]\d{0,9}$/.test(number)) throw new GithubError("Pull request not found", 404);
  return Number(number);
}

const REVIEW_KINDS: Record<string, PullActivity["kind"]> = {
  APPROVED: "APPROVED",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
  DISMISSED: "DISMISSED",
  COMMENTED: "COMMENTED",
};

export async function GET(_req: NextRequest, context: Context) {
  return withRepo(context, async ({ repo, project, session }): Promise<PullDTO> => {
    const number = await readNumber(context);
    const base = `/repos/${repo}/pulls/${number}`;
    const [pr, files, comments, reviews, lineComments] = await Promise.all([
      github<RawPullDetail>(base, { accept: JSON_WITH_HTML }),
      githubAll<RawFile>(`${base}/files`),
      githubAll<RawComment>(`/repos/${repo}/issues/${number}/comments`, JSON_WITH_HTML),
      githubAll<RawReview>(`${base}/reviews`, JSON_WITH_HTML),
      githubAll<RawLineComment>(`${base}/comments`, JSON_WITH_HTML),
    ]);

    const [pull] = await withReviewers(project.id, repo, [pr], session.userId);

    const activity: PullActivity[] = [
      ...comments.map((c) => ({ id: `c${c.id}`, author: c.user?.login ?? "Unknown", date: c.created_at, kind: "COMMENTED" as const, html: c.body_html ?? "" })),
      ...reviews.flatMap((r) => {
        const kind = REVIEW_KINDS[r.state];
        // A review that only holds line comments has nothing of its own to show
        if (!kind || !r.submitted_at || (kind === "COMMENTED" && !r.body_html)) return [];
        return [{ id: `r${r.id}`, author: r.user?.login ?? "Unknown", date: r.submitted_at, kind, html: r.body_html ?? "" }];
      }),
    ].sort((a, b) => a.date.localeCompare(b.date));

    return {
      ...pull,
      html: pr.body_html ?? "",
      url: pr.html_url,
      headSha: pr.head.sha,
      additions: pr.additions,
      deletions: pr.deletions,
      changedFiles: pr.changed_files,
      mergeable: pr.mergeable,
      blocked: pr.mergeable_state === "blocked",
      files: files.map(toDiffFile),
      activity,
      lineComments: lineComments.map((c) => ({
        id: String(c.id),
        author: c.user?.login ?? "Unknown",
        date: c.created_at,
        html: c.body_html ?? "",
        path: c.path,
        line: c.line,
        side: c.side ?? "RIGHT",
      })),
    };
  });
}

/** Comments, reviews, changes the reviewers or merges. GitHub records the server's account, so the text says who it was. */
export async function POST(req: NextRequest, context: Context) {
  return withRepo(context, async ({ repo, meta, project, session, canReview, canMerge }): Promise<{ moves: TicketMove[] }> => {
    const number = await readNumber(context);
    const parsed = actionSchema.safeParse(await req.json());
    if (!parsed.success) throw new GithubError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const input = parsed.data;
    if (input.action === "merge" ? !canMerge : !canReview) {
      throw new GithubError(
        input.action === "merge" ? "Only a project manager can merge here." : "You need a role in this project, given under Settings → Access, to review its code.",
        403
      );
    }

    const base = `/repos/${repo}/pulls/${number}`;
    const name = signatureName(session);
    const ref = { projectId: project.id, repo, number };
    const link = `/repos/${project.key}/pulls/${number}`;
    const signed = (text: string) => `**${name}** wrote in PyRepo:\n\n${text}`;

    switch (input.action) {
      case "comment":
        await github(`/repos/${repo}/issues/${number}/comments`, { method: "POST", body: { body: signed(input.body) } });
        return { moves: [] };
      case "line-comment":
        await github(`${base}/comments`, {
          method: "POST",
          body: { body: signed(input.body), commit_id: input.sha, path: input.path, line: input.line, side: input.side },
        });
        return { moves: [] };
      case "set-reviewers": {
        const pr = await github<RawPullDetail>(base);
        if (pr.state !== "open") throw new GithubError("This pull request isn't open any more.", 409);
        const userIds = await checkReviewers(project.id, input.userIds, await findAuthorId(ref));
        await setReviewers(ref, userIds, { title: pr.title, url: link }, session);
        return { moves: [] };
      }
      case "approve":
      case "request-changes": {
        const approves = input.action === "approve";
        const pr = await github<RawPullDetail>(base);
        if (pr.state !== "open") throw new GithubError("This pull request isn't open any more.", 409);
        if (pr.head.sha !== input.sha) throw new GithubError("The code changed after you opened this page. Refresh it and look again.", 409);
        if ((await findAuthorId(ref)) === session.userId) throw new GithubError("You can't review your own pull request.", 403);

        const text = approves ? `Approved by **${name}** in PyRepo.` : `**${name}** asked for changes in PyRepo.`;
        try {
          await github(`${base}/reviews`, { method: "POST", body: { event: approves ? "APPROVE" : "REQUEST_CHANGES", commit_id: input.sha, body: text } });
        } catch (error) {
          // Opened by the server's own account, as everything from PyRepo is. GitHub then only takes a comment.
          if (!(error instanceof GithubError) || !/own pull request/i.test(error.message)) throw error;
          await github(`/repos/${repo}/issues/${number}/comments`, { method: "POST", body: { body: text } });
        }
        await saveReview(ref, approves ? "APPROVED" : "CHANGES_REQUESTED", input.sha, { title: pr.title, url: link }, session);
        return { moves: [] };
      }
      case "merge": {
        const pr = await github<RawPullDetail>(base);
        // Refused by GitHub if anything was pushed after `sha`, the version the user looked at
        await github(`${base}/merge`, {
          method: "PUT",
          body: {
            sha: input.sha,
            merge_method: input.method,
            ...(input.method === "rebase" ? {} : { commit_message: `${pr.title}\n\nMerged by ${name} in PyRepo` }),
          },
        });
        try {
          const { moves } = await syncPullRequest(
            [project.id],
            {
              number,
              title: pr.title,
              body: pr.body ?? "",
              url: pr.html_url,
              branch: pr.head.ref,
              author: pr.user?.login ?? "github",
              status: "MERGED",
              isFinished: pr.base.ref === meta.default_branch,
            },
            session
          );
          return { moves };
        } catch (error) {
          // The merge itself worked, and saying otherwise would make someone try again
          console.error("Tickets weren't updated after a merge:", error);
          return { moves: [] };
        }
      }
    }
  });
}
