import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { logActivity } from "@/backend/ticket-events";

// Matches ticket keys like PYT-12 or PYW-4 in commit messages / PR titles / branches
const TICKET_KEY_REGEX = /\b([A-Z]{2,8}-\d+)\b/g;

function signatureMatches(rawBody: Buffer, secret: string, signature: string): boolean {
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`);
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/** Projects whose webhook secret signed this request. Only their tickets may be linked. */
async function findSignedProjectIds(rawBody: Buffer, signature: string | null): Promise<string[]> {
  if (!signature) return [];
  const projects = await prisma.project.findMany({
    where: { githubWebhookSecret: { not: null } },
    select: { id: true, githubWebhookSecret: true },
  });
  return projects
    .filter((p) => p.githubWebhookSecret && signatureMatches(rawBody, p.githubWebhookSecret, signature))
    .map((p) => p.id);
}

export async function POST(req: NextRequest) {
  try {
    // GitHub signs the exact bytes it sent, so verify before parsing
    const rawBody = Buffer.from(await req.arrayBuffer());
    const projectIds = await findSignedProjectIds(rawBody, req.headers.get("x-hub-signature-256"));
    if (projectIds.length === 0) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }

    const eventType = req.headers.get("x-github-event") || "push";
    const payload = JSON.parse(rawBody.toString("utf8"));
    const linkedKeys: string[] = [];

    if (eventType === "push" && Array.isArray(payload.commits)) {
      for (const commit of payload.commits) {
        const message = String(commit.message || "");
        const keys = Array.from(new Set(message.match(TICKET_KEY_REGEX) || []));
        for (const key of keys) {
          const ticket = await prisma.ticket.findFirst({ where: { key, projectId: { in: projectIds } } });
          if (!ticket) continue;
          await prisma.githubLink.create({
            data: {
              ticketId: ticket.id,
              kind: "COMMIT",
              externalId: String(commit.id || "").slice(0, 7) || "commit",
              title: message.split("\n")[0].slice(0, 180),
              url: String(commit.url || "https://github.com"),
              branch: typeof payload.ref === "string" ? payload.ref.replace("refs/heads/", "") : null,
              author: String(commit.author?.name || commit.author?.username || "github"),
              status: "COMMITTED",
            },
          });
          await logActivity({
            ticketId: ticket.id,
            projectId: ticket.projectId,
            actorId: ticket.reporterId,
            action: "GITHUB_COMMIT",
            field: "commit",
            newValue: `${String(commit.id || "").slice(0, 7)}: ${message.split("\n")[0]}`,
          });
          linkedKeys.push(key);
        }
      }
    } else if (eventType === "pull_request" && payload.pull_request) {
      const pr = payload.pull_request;
      const text = `${pr.title || ""} ${pr.head?.ref || ""} ${pr.body || ""}`;
      const keys = Array.from(new Set(text.match(TICKET_KEY_REGEX) || []));
      const status =
        pr.merged ? "MERGED" : pr.state === "closed" ? "CLOSED" : "OPEN";

      for (const key of keys) {
        const ticket = await prisma.ticket.findFirst({ where: { key, projectId: { in: projectIds } } });
        if (!ticket) continue;
        await prisma.githubLink.create({
          data: {
            ticketId: ticket.id,
            kind: "PR",
            externalId: `#${pr.number || 0}`,
            title: String(pr.title || "Pull Request").slice(0, 180),
            url: String(pr.html_url || "https://github.com"),
            branch: pr.head?.ref ? String(pr.head.ref) : null,
            author: String(pr.user?.login || "github"),
            status,
          },
        });
        linkedKeys.push(key);
      }
    }

    return NextResponse.json({ ok: true, eventType, linkedKeys });
  } catch (err) {
    console.error("GitHub webhook error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 400 });
  }
}
