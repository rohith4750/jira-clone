import prisma from "@/backend/prisma";
import { appUrl, isEmailConfigured, sendEmail } from "@/backend/mailer";

const POLL_MS = 15_000;
const BATCH_SIZE = 20;
/** Keeps other server instances off an email while this one is sending it. */
const CLAIM_MS = 5 * 60_000;
/** Wait before each retry. When these run out, the email is marked FAILED. */
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];

/** Sends the outbox emails that are due. */
export async function deliverQueuedEmail(): Promise<void> {
  const due = await prisma.emailOutbox.findMany({
    where: { status: "QUEUED", nextAttemptAt: { lte: new Date() } },
    orderBy: { nextAttemptAt: "asc" },
    take: BATCH_SIZE,
  });

  for (const email of due) {
    const claim = await prisma.emailOutbox.updateMany({
      where: { id: email.id, status: "QUEUED", nextAttemptAt: email.nextAttemptAt },
      data: { nextAttemptAt: new Date(Date.now() + CLAIM_MS), attempts: { increment: 1 } },
    });
    if (claim.count === 0) continue;

    let failure: string | null = null;
    try {
      const link = email.ticketKey ? appUrl(`/tickets/${email.ticketKey}`) : appUrl("/notifications");
      await sendEmail({ to: email.toEmail, subject: email.subject, text: `${email.body}\n\n${link}` });
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
      console.error(`Email ${email.id} wasn't sent (attempt ${email.attempts + 1}): ${failure}`);
    }

    const retryDelay = RETRY_DELAYS_MS[email.attempts];
    await prisma.emailOutbox.update({
      where: { id: email.id },
      data:
        failure === null
          ? { status: "SENT", sentAt: new Date(), nextAttemptAt: null, lastError: null }
          : retryDelay !== undefined
          ? { nextAttemptAt: new Date(Date.now() + retryDelay), lastError: failure.slice(0, 500) }
          : { status: "FAILED", nextAttemptAt: null, lastError: failure.slice(0, 500) },
    });
  }
}

const globalForWorker = globalThis as unknown as { emailWorker?: NodeJS.Timeout };

/** Runs for as long as the server does. Does nothing when SMTP isn't set up. */
export function startEmailWorker() {
  if (!isEmailConfigured() || globalForWorker.emailWorker) return;
  let running = false;
  globalForWorker.emailWorker = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await deliverQueuedEmail();
    } catch (err) {
      console.error("Email delivery failed:", err);
    } finally {
      running = false;
    }
  }, POLL_MS);
  globalForWorker.emailWorker.unref();
}
