"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { skipToken } from "@reduxjs/toolkit/query";
import { ChevronDown, ChevronRight, FileText, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { useCreatePageMutation, useGetPagesQuery, useSearchPagesQuery } from "@/frontend/api/services/pages-api";
import { useBusy } from "@/frontend/hooks/useBusy";
import { useDebouncedValue } from "@/frontend/hooks/useDebouncedValue";
import { useDeletePage } from "@/frontend/hooks/useDeletePage";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";
import { buildPageTree, getAncestors, type PageNode } from "@/frontend/lib/page-tree";
import type { PageListItem } from "@/shared/types/api";
import { cn } from "@/shared/utils";

const NO_PAGES: PageListItem[] = [];

export function PageTree({
  projectKey,
  activeId,
  canEdit,
  canDelete,
}: {
  projectKey: string;
  activeId: string | null;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const live = useLivePolling();
  const { currentData: pages = NO_PAGES, isLoading } = useGetPagesQuery(projectKey, live);
  const [createPage] = useCreatePageMutation();
  const deletePage = useDeletePage(projectKey);
  const { run, isBusy } = useBusy();

  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 250);
  const { currentData: results, isFetching: searching } = useSearchPagesQuery(q ? { projectKey, q } : skipToken);

  // Open or closed by hand. Otherwise only the way to the open page is open.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const tree = useMemo(() => buildPageTree(pages), [pages]);
  const onPath = useMemo(() => new Set(activeId ? getAncestors(pages, activeId).map((p) => p.id) : []), [pages, activeId]);

  const addPage = (parentId: string | null) =>
    run("create", async () => {
      const { data: page } = await createPage({ projectKey, parentId });
      if (!page) return;
      if (parentId) setToggled((t) => ({ ...t, [parentId]: true }));
      setSearch("");
      router.push(`/projects/${projectKey}/pages/${page.id}`);
    });

  const pageLink = (page: PageListItem) => (
    <Link
      href={`/projects/${projectKey}/pages/${page.id}`}
      aria-current={page.id === activeId ? "page" : undefined}
      title={page.title}
      className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-[13px]"
    >
      <FileText size={13} className="shrink-0 text-ink-muted" />
      <span className="truncate">{page.title}</span>
    </Link>
  );

  const deleteButton = (page: PageListItem) =>
    canDelete && (
      <button
        type="button"
        disabled={isBusy(`delete-${page.id}`)}
        aria-label={`Delete ${page.title}`}
        title="Delete page"
        onClick={() => run(`delete-${page.id}`, () => deletePage(page))}
        className="shrink-0 rounded p-1 text-ink-muted hover:text-red-600 focus:opacity-100 group-hover:opacity-100 dark:hover:text-red-400 lg:opacity-0"
      >
        <Trash2 size={13} />
      </button>
    );

  const renderNodes = (nodes: PageNode[], depth: number) => (
    <ul>
      {nodes.map((node) => {
        const hasChildren = node.children.length > 0;
        const isOpen = hasChildren && (toggled[node.id] ?? onPath.has(node.id));
        return (
          <li key={node.id}>
            <div
              style={{ paddingLeft: depth * 14 }}
              className={cn(
                "group flex items-center gap-0.5 rounded-md pr-1 text-ink-secondary hover:bg-surface-muted",
                node.id === activeId && "bg-surface-muted font-semibold text-ink"
              )}
            >
              <button
                type="button"
                disabled={!hasChildren}
                aria-expanded={hasChildren ? isOpen : undefined}
                aria-label={`${isOpen ? "Hide" : "Show"} pages under ${node.title}`}
                onClick={() => setToggled((t) => ({ ...t, [node.id]: !isOpen }))}
                className="shrink-0 rounded p-1 text-ink-muted hover:text-ink disabled:invisible"
              >
                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
              {pageLink(node)}
              {canEdit && (
                <button
                  type="button"
                  disabled={isBusy("create")}
                  aria-label={`Add a page under ${node.title}`}
                  onClick={() => addPage(node.id)}
                  className="shrink-0 rounded p-1 text-ink-muted hover:text-ink focus:opacity-100 group-hover:opacity-100 lg:opacity-0"
                >
                  <Plus size={13} />
                </button>
              )}
              {deleteButton(node)}
            </div>
            {isOpen && renderNodes(node.children, depth + 1)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <nav aria-label="Pages" className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            className="input-field pl-8 text-xs"
            placeholder="Search pages…"
            aria-label="Search pages"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {canEdit && (
          <button
            type="button"
            aria-label="Add a page"
            title="Add a page"
            disabled={isBusy("create")}
            onClick={() => addPage(null)}
            className="btn-secondary px-2.5"
          >
            <Plus size={14} />
          </button>
        )}
      </div>

      {q ? (
        <>
          {searching && !results && <Loader2 size={14} className="mx-2 animate-spin text-ink-muted" />}
          {results?.length === 0 && <p className="px-2 py-1 text-xs text-ink-muted">No pages contain “{q}”.</p>}
          <ul>
            {results?.map((page) => (
              <li
                key={page.id}
                className={cn("group flex items-center gap-0.5 rounded-md pl-2 pr-1 text-ink-secondary hover:bg-surface-muted", page.id === activeId && "bg-surface-muted")}
              >
                {pageLink(page)}
                {deleteButton(page)}
              </li>
            ))}
          </ul>
        </>
      ) : isLoading ? (
        <Loader2 size={14} className="mx-2 animate-spin text-ink-muted" />
      ) : pages.length === 0 ? (
        <p className="px-2 py-1 text-xs text-ink-muted">No pages yet.</p>
      ) : (
        renderNodes(tree, 0)
      )}
    </nav>
  );
}
