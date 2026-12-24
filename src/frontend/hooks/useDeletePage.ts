"use client";

import { useRouter } from "next/navigation";
import { useDeletePageMutation, useGetPagesQuery } from "@/frontend/api/services/pages-api";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { forgetEdits } from "@/frontend/hooks/usePageAutosave";
import { UNTITLED } from "@/frontend/lib/page-tree";
import { useAppActions } from "@/frontend/store/hooks";

/** Asks first, then deletes a page. If that page is open, the one above it opens. */
export function useDeletePage(projectKey: string) {
  const router = useRouter();
  const confirm = useConfirm();
  const { toast } = useAppActions();
  const { data: pages = [] } = useGetPagesQuery(projectKey);
  const [deletePage] = useDeletePageMutation();

  return async ({ id, title }: { id: string; title: string }) => {
    const note = pages.some((p) => p.parentId === id) ? " The pages under it move up a level." : "";
    if (!(await confirm({ title: `Delete "${title || UNTITLED}"?`, description: `This can't be undone.${note}`, confirmLabel: "Delete page", tone: "danger" }))) return;
    const { error } = await deletePage(id);
    if (error) return;
    forgetEdits(id);
    toast("Page deleted");
    // The address, since the user may have opened another page in the meantime
    if (!window.location.pathname.endsWith(`/pages/${id}`)) return;
    const parentId = pages.find((p) => p.id === id)?.parentId;
    router.push(`/projects/${projectKey}/pages${parentId ? `/${parentId}` : ""}`);
  };
}
