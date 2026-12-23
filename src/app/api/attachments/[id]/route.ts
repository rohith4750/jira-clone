import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const attachment = await prisma.attachment.findUnique({ where: { id } });
  if (!attachment) return NextResponse.json({ error: "Attachment not found" }, { status: 404 });

  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./uploads");
  const filePath = path.join(uploadDir, path.basename(attachment.storedName));

  try {
    const buffer = await fs.readFile(filePath);
    const isImage = attachment.mimeType.startsWith("image/");
    const inline = new URL(req.url).searchParams.get("inline") === "true" && isImage;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${attachment.filename.replace(/"/g, "")}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found on disk" }, { status: 404 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const attachment = await prisma.attachment.findUnique({ where: { id } });
  if (!attachment) return NextResponse.json({ error: "Attachment not found" }, { status: 404 });

  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./uploads");
  const filePath = path.join(uploadDir, path.basename(attachment.storedName));
  await fs.unlink(filePath).catch(() => {});

  await prisma.attachment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
