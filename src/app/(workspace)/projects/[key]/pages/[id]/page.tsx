"use client";

import React from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { isNotFound } from "@/frontend/api/errors";
import { useGetPageQuery } from "@/frontend/api/services/pages-api";
import { useGetProjectQuery } from "@/frontend/api/services/projects-api";
import { MissingRecord } from "@/frontend/components/ui/LoadError";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";

const Loading = () => (
  <div className="flex h-60 items-center justify-center">
    <Loader2 size={20} className="animate-spin text-brand-600" />
  </div>
);

const PageEditor = dynamic(() => import("@/frontend/components/pages/PageEditor").then((m) => m.PageEditor), {
  ssr: false,
  loading: Loading,
});

export default function ProjectPage() {
  const params = useParams<{ key: string; id: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { currentData: project } = useGetProjectQuery(projectKey);
  const { currentData: page, isFetching, error } = useGetPageQuery(params.id, useLivePolling());

  if (isNotFound(error) || (!page && !isFetching)) return <MissingRecord what="Page" error={error} />;
  if (!page || !project) return <Loading />;
  return <PageEditor key={page.id} page={page} projectKey={projectKey} role={project.myRole} />;
}
