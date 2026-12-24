import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectAccess, denyUnlessProjectRole } from "@/backend/project-access";

// Shown in the browser. Everything else downloads: an SVG, for one, can carry scripts that would run as the viewer.
const INLINE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const attachment = await prisma.attachment.findUnique({ where: { id }, include: { ticket: { select: { projectId: true } } } });
  if (!attachment) return NextResponse.json({ error: "Attachment not found" }, { status: 404 });

  const denied = await denyUnlessProjectAccess(auth.session, attachment.ticket.projectId);
  if (denied) return denied;

  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./uploads");
  const filePath = path.join(uploadDir, path.basename(attachment.storedName));

  try {
    const buffer = await fs.readFile(filePath);
    const inline =
      new URL(req.url).searchParams.get("inline") === "true" && INLINE_TYPES.has(attachment.mimeType);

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
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const attachment = await prisma.attachment.findUnique({ where: { id }, include: { ticket: { select: { projectId: true } } } });
  if (!attachment) return NextResponse.json({ error: "Attachment not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, attachment.ticket.projectId, "MEMBER");
  if (denied) return denied;

  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./uploads");
  const filePath = path.join(uploadDir, path.basename(attachment.storedName));
  await fs.unlink(filePath).catch(() => {});

  await prisma.attachment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
