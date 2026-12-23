import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { logActivity, notifyFollowers } from "@/backend/ticket-events";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
  "application/zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true, key: true, projectId: true },
  });
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, ticket.projectId, "MEMBER");
  if (denied) return denied;

  const formData = await req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File exceeds 10 MB limit" }, { status: 400 });
  }

  const mimeType = file.type || "application/octet-stream";
  if (!ALLOWED_TYPES.has(mimeType) && !mimeType.startsWith("image/") && !mimeType.startsWith("text/")) {
    return NextResponse.json({ error: `Unsupported file type: ${mimeType}` }, { status: 400 });
  }

  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./uploads");
  await fs.mkdir(uploadDir, { recursive: true });

  const ext = path.extname(file.name).replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10);
  const storedName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.join(uploadDir, storedName);

  const bytes = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(targetPath, bytes);

  const safeFilename = path.basename(file.name).slice(0, 180);

  const attachment = await prisma.attachment.create({
    data: {
      ticketId: ticket.id,
      uploaderId: auth.session.userId,
      filename: safeFilename,
      storedName,
      mimeType,
      sizeBytes: file.size,
    },
    include: { uploader: { select: SAFE_USER_SELECT } },
  });

  await logActivity({
    ticketId: ticket.id,
    projectId: ticket.projectId,
    actorId: auth.session.userId,
    action: "ATTACHMENT_ADDED",
    field: "attachment",
    newValue: safeFilename,
  });

  await notifyFollowers({
    ticket,
    actor: auth.session,
    audience: "watchers",
    type: "TICKET_UPDATED",
    title: `New file on ${ticket.key}`,
    message: `${auth.session.name} attached ${safeFilename}.`,
  });

  return NextResponse.json({ attachment }, { status: 201 });
}
