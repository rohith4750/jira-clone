import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { logActivity } from "@/lib/ticket-events";

// Matches ticket keys like PYT-12 or PYW-4 in commit messages / PR titles / branches
const TICKET_KEY_REGEX = /\b([A-Z]{2,8}-\d+)\b/g;

export async function POST(req: NextRequest) {
  try {
    const eventType = req.headers.get("x-github-event") || "push";
    const payload = await req.json();
    const linkedKeys: string[] = [];

    if (eventType === "push" && Array.isArray(payload.commits)) {
      for (const commit of payload.commits) {
        const message = String(commit.message || "");
        const keys = Array.from(new Set(message.match(TICKET_KEY_REGEX) || []));
        for (const key of keys) {
          const ticket = await prisma.ticket.findUnique({ where: { key } });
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
        const ticket = await prisma.ticket.findUnique({ where: { key } });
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
