"use client";

import React from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useGetProjectQuery } from "@/frontend/api/services/projects-api";
import { PageTree } from "@/frontend/components/pages/PageTree";
import { ProjectHeader } from "@/frontend/components/projects/ProjectHeader";
import { MissingRecord } from "@/frontend/components/ui/LoadError";
import { roleAtLeast } from "@/shared/roles";

export default function PagesLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ key: string; id?: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { currentData: project, isFetching, error } = useGetProjectQuery(projectKey);

  if (isFetching && !project) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }
  if (!project) return <MissingRecord what="Project" error={error} />;

  return (
    <div className="flex min-h-full flex-col">
      <ProjectHeader
        projectKey={project.key}
        projectName={project.name}
        projectColor={project.color}
        description={project.description}
      />
      <div className="flex flex-1 flex-col lg:flex-row">
        <aside className="shrink-0 border-b border-border bg-surface-elevated lg:w-72 lg:border-b-0 lg:border-r">
          <div className="max-h-64 overflow-y-auto p-3 lg:sticky lg:top-0 lg:max-h-[calc(100vh-56px)]">
            <PageTree projectKey={project.key} activeId={params.id ?? null} canEdit={roleAtLeast(project.myRole, "MEMBER")} canDelete={roleAtLeast(project.myRole, "MANAGER")} />
          </div>
        </aside>
        <div className="min-w-0 flex-1 bg-surface-elevated">{children}</div>
      </div>
    </div>
  );
}
