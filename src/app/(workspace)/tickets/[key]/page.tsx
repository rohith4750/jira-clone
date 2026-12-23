"use client";

import React from "react";
import { useParams } from "next/navigation";
import { TicketDetailPanel } from "@/frontend/components/tickets/TicketDetailPanel";

export default function TicketFullPage() {
  const params = useParams<{ key: string }>();
  const key = String(params.key || "").toUpperCase();

  return (
    <div className="mx-auto max-w-6xl p-4 lg:p-6">
      <div className="card overflow-hidden min-h-[calc(100vh-7rem)]">
        <TicketDetailPanel key={key} ticketKey={key} mode="page" />
      </div>
    </div>
  );
}
