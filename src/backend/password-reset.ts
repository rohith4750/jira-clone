import { createHash, randomBytes } from "crypto";
import prisma from "@/backend/prisma";
import { hashPassword } from "@/backend/auth";
import { appUrl, sendEmail } from "@/backend/mailer";

const LIFETIME_MINUTES = 60;
/** Stops the form from being used to flood someone's inbox. */
const RESEND_AFTER_MS = 60_000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Emails a reset link if the address belongs to an active account. */
export async function sendPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, isActive: true } });
  if (!user?.isActive) return;

  const recent = await prisma.passwordResetToken.count({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESEND_AFTER_MS) } },
  });
  if (recent > 0) return;

  const token = randomBytes(32).toString("base64url");
  const { id } = await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + LIFETIME_MINUTES * 60_000),
    },
  });

  try {
    // Sent directly rather than through the outbox, which would store the link.
    // The token follows a "#", so browsers keep it out of requests and server logs.
    await sendEmail({
      to: email,
      subject: "Reset your PyTicket password",
      text: `Hi ${user.name},\n\nUse this link to choose a new password. It works once and expires in ${LIFETIME_MINUTES} minutes.\n\n${appUrl(`/reset-password#${token}`)}\n\nIf you didn't ask for this, you can ignore this email.`,
    });
  } catch (err) {
    // Lets the user ask again right away
    await prisma.passwordResetToken.delete({ where: { id } });
    throw err;
  }
}

/** Returns false if the link was already used, has expired or was never issued. */
export async function resetPassword(token: string, password: string): Promise<boolean> {
  const passwordHash = await hashPassword(password);
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const tokenHash = hashToken(token);
    // Claims the token in one step, so the same link can't be used twice at once
    const claimed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now }, user: { isActive: true } },
      data: { usedAt: now },
    });
    if (claimed.count === 0) return false;

    const { userId } = await tx.passwordResetToken.findUniqueOrThrow({ where: { tokenHash }, select: { userId: true } });
    await tx.user.update({ where: { id: userId }, data: { passwordHash, passwordChangedAt: now } });
    await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
    return true;
  });
}
