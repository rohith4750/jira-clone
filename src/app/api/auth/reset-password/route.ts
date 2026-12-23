import { NextRequest, NextResponse } from "next/server";
import { resetPassword } from "@/backend/password-reset";
import { resetPasswordSchema } from "@/backend/validations";

export async function POST(req: NextRequest) {
  const parsed = resetPasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }
  if (!(await resetPassword(parsed.data.token, parsed.data.password))) {
    return NextResponse.json(
      { error: "This link has expired or was already used. Request a new one." },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true });
}
