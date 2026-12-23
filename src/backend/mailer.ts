import nodemailer, { type Transporter } from "nodemailer";

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST);
}

/** Base address for links in emails. Never taken from the request, which a caller could forge. */
export function appUrl(path: string): string {
  return `${(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")}${path}`;
}

let transporter: Transporter | undefined;

function getTransporter(): Transporter {
  const port = Number(process.env.SMTP_PORT || 587);
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transporter;
}

/** Rejects if the mail server doesn't accept the message. */
export async function sendEmail(message: { to: string; subject: string; text: string }): Promise<void> {
  await getTransporter().sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER || "PyTicket <noreply@localhost>",
    ...message,
  });
}
