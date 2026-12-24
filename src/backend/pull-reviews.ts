import type { ReviewStatus } from "@prisma/client";
import prisma from "@/backend/prisma";
import type { SessionPayload } from "@/backend/auth";
import { GithubError, toPull, type RawPull } from "@/backend/github";
import { createNotification } from "@/backend/ticket-events";
import { roleAtLeast } from "@/shared/roles";
import type { PullItem, RepoPerson } from "@/shared/types/repo";

/**
 * Who opened a pull request in PyRepo, and who reviews it. GitHub can't hold this:
 * there, everything PyRepo does belongs to the server's one account.
 */
export interface PullRef {
  projectId: string;
  repo: string;
  number: number;
}

const PERSON = { id: true, name: true, avatarColor: true } as const;

/** Everyone who may review this project's code. The same rule as `canReview` in withRepo. */
export async function getPossibleReviewers(projectId: string): Promise<RepoPerson[]> {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: { ...PERSON, role: true, projectMembers: { where: { projectId }, select: { roleOverride: true } } },
    orderBy: { name: "asc" },
  });
  return users
    .filter((u) => {
      if (u.role === "ADMIN") return true;
      const member = u.projectMembers[0];
      if (!member) return false;
      return member.roleOverride ? roleAtLeast(member.roleOverride, "MEMBER") : u.role === "MANAGER";
    })
    .map(({ id, name, avatarColor }) => ({ id, name, avatarColor }));
}

export async function checkReviewers(projectId: string, userIds: string[], authorId: string | null): Promise<string[]> {
  const ids = Array.from(new Set(userIds));
  if (authorId && ids.includes(authorId)) throw new GithubError("The author can't review their own pull request.", 400);
  const possible = new Set((await getPossibleReviewers(projectId)).map((u) => u.id));
  if (!ids.every((id) => possible.has(id))) {
    throw new GithubError("One of these people can't open this project's code. Give them a role under Settings → Access first.", 400);
  }
  return ids;
}

const record = (ref: PullRef, authorId: string | null = null) =>
  prisma.pullRequest.upsert({ where: { projectId_repo_number: ref }, create: { ...ref, authorId }, update: {} });

export const findAuthorId = async (ref: PullRef): Promise<string | null> =>
  (await prisma.pullRequest.findUnique({ where: { projectId_repo_number: ref }, select: { authorId: true } }))?.authorId ?? null;

export const recordAuthor = (ref: PullRef, authorId: string) => record(ref, authorId);

/** Makes these people the reviewers. Those who already reviewed keep their answer; new ones are told. */
export async function setReviewers(ref: PullRef, userIds: string[], pull: { title: string; url: string }, session: SessionPayload) {
  const { id: pullRequestId } = await record(ref);
  const before = await prisma.pullReviewer.findMany({ where: { pullRequestId }, select: { userId: true } });
  const added = userIds.filter((id) => !before.some((r) => r.userId === id));
  await prisma.$transaction([
    prisma.pullReviewer.deleteMany({ where: { pullRequestId, userId: { notIn: userIds } } }),
    prisma.pullReviewer.createMany({ data: added.map((userId) => ({ pullRequestId, userId })), skipDuplicates: true }),
  ]);
  for (const userId of added) {
    await createNotification({
      userId,
      actorId: session.userId,
      type: "ASSIGNED",
      title: `${session.name} asked you to review pull request #${ref.number}`,
      message: pull.title,
      link: pull.url,
      skipSelf: true,
    });
  }
}

/** Saves someone's answer, and tells the author. Anyone who may review can, asked or not. */
export async function saveReview(
  ref: PullRef,
  status: Exclude<ReviewStatus, "PENDING">,
  sha: string,
  pull: { title: string; url: string },
  session: SessionPayload
) {
  const { id: pullRequestId, authorId } = await record(ref);
  const data = { status, reviewedSha: sha, reviewedAt: new Date() };
  await prisma.pullReviewer.upsert({
    where: { pullRequestId_userId: { pullRequestId, userId: session.userId } },
    create: { pullRequestId, userId: session.userId, ...data },
    update: data,
  });
  if (!authorId) return;
  await createNotification({
    userId: authorId,
    actorId: session.userId,
    type: "STATUS_CHANGED",
    title: `${session.name} ${status === "APPROVED" ? "approved" : "asked for changes on"} pull request #${ref.number}`,
    message: pull.title,
    link: pull.url,
    skipSelf: true,
  });
}

/** Pull requests from GitHub, with what PyRepo knows about them */
export async function withReviewers(projectId: string, repo: string, pulls: RawPull[], userId: string): Promise<PullItem[]> {
  const records = await prisma.pullRequest.findMany({
    where: { projectId, repo, number: { in: pulls.map((p) => p.number) } },
    include: { author: { select: PERSON }, reviewers: { include: { user: { select: PERSON } }, orderBy: { createdAt: "asc" } } },
  });
  return pulls.map((raw) => {
    const known = records.find((r) => r.number === raw.number);
    const pull = toPull(raw);
    return {
      ...pull,
      author: known?.author?.name ?? pull.author,
      isMine: known?.authorId === userId,
      reviewers: (known?.reviewers ?? []).map((r) => ({
        user: r.user,
        status: r.status,
        isOutdated: r.status !== "PENDING" && r.reviewedSha !== raw.head.sha,
      })),
    };
  });
}
