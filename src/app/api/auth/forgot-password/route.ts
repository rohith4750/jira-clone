import { NextRequest, NextResponse, after } from "next/server";
import { isEmailConfigured } from "@/backend/mailer";
import { sendPasswordReset } from "@/backend/password-reset";
import { forgotPasswordSchema } from "@/backend/validations";

export async function POST(req: NextRequest) {
  const parsed = forgotPasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid email" }, { status: 400 });
  }
  if (!isEmailConfigured()) {
    return NextResponse.json(
      { error: "This workspace can't send email yet. Ask an admin to set up SMTP." },
      { status: 503 }
    );
  }

  // Sent after the response, which is the same whether or not the account exists
  const email = parsed.data.email.toLowerCase().trim();
  after(() => sendPasswordReset(email).catch((err) => console.error("Password reset email wasn't sent:", err)));
  return NextResponse.json({ ok: true });
}
