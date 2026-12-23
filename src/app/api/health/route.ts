import { NextResponse } from "next/server";
import prisma from "@/backend/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", product: "PyTicket" });
  } catch (err) {
    console.error("Health check DB error:", err);
    return NextResponse.json({ status: "degraded", db: "unreachable" }, { status: 503 });
  }
}
