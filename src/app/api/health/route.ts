import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", product: "PyTicket", company: "Pycube" });
  } catch (err) {
    console.error("Health check DB error:", err);
    return NextResponse.json({ status: "degraded", db: "unreachable" }, { status: 503 });
  }
}
