"use client";

import React from "react";
import { useParams } from "next/navigation";
import { FileText } from "lucide-react";
import { useGetProjectQuery } from "@/frontend/api/services/projects-api";
import { roleAtLeast } from "@/shared/roles";

export default function PagesHome() {
  const params = useParams<{ key: string }>();
  const { currentData: project } = useGetProjectQuery(String(params.key || "").toUpperCase());

  return (
    <div className="flex flex-col items-center gap-2 px-6 py-20 text-center">
      <FileText size={28} className="text-ink-muted" />
      <h1 className="text-base font-bold text-ink">Pages</h1>
      <p className="max-w-sm text-sm text-ink-muted">
        This project&apos;s plans, notes and decisions. Choose a page from the list
        {roleAtLeast(project?.myRole, "MEMBER") && ", or add one with the + button"}.
      </p>
    </div>
  );
}
