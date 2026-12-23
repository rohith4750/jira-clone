"use client";

import React, { useState } from "react";
import { Bookmark, X } from "lucide-react";
import {
  useCreateSavedSearchMutation,
  useDeleteSavedSearchMutation,
  useGetSavedSearchesQuery,
} from "@/frontend/api/services/workspace-api";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { Modal } from "@/frontend/components/ui/Modal";
import { useAppActions } from "@/frontend/store/hooks";
import type { SavedSearchDTO, SearchFilters } from "@/shared/types/api";
import { cn } from "@/shared/utils";

function sameFilters(a: SearchFilters, b: SearchFilters): boolean {
  return (Object.keys(a) as Array<keyof SearchFilters>).every((name) => a[name] === b[name]);
}

/** The user's saved searches, and a button that saves the current filters as a new one. */
export function SavedSearches({
  filters,
  onApply,
}: {
  filters: SearchFilters;
  onApply: (filters: SearchFilters) => void;
}) {
  const { toast } = useAppActions();
  const confirm = useConfirm();
  const { data: searches = [] } = useGetSavedSearchesQuery();
  const [createSearch, { isLoading: saving }] = useCreateSavedSearchMutation();
  const [deleteSearch] = useDeleteSavedSearchMutation();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const hasFilters = Object.values(filters).some(Boolean);
  const alreadySaved = searches.some((s) => sameFilters(filters, s.filters));
  const canSave = hasFilters && !alreadySaved;
  if (searches.length === 0 && !canSave && !naming) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !name.trim()) return;
    const { error } = await createSearch({ name: name.trim(), filters });
    if (error) return;
    toast(`Saved "${name.trim()}"`);
    setNaming(false);
  }

  async function handleDelete(search: SavedSearchDTO) {
    if (!(await confirm({ title: `Delete "${search.name}"?`, description: "Only the saved search is removed. Your tickets stay.", confirmLabel: "Delete search", tone: "danger" }))) return;
    const { error } = await deleteSearch(search.id);
    if (!error) toast(`Deleted "${search.name}"`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Saved searches">
      {searches.map((s) => {
        const active = sameFilters(filters, s.filters);
        return (
          <span
            key={s.id}
            className={cn(
              "inline-flex max-w-full items-center rounded-full border text-xs font-medium transition",
              active
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-border bg-surface-elevated text-ink-secondary hover:bg-surface-muted"
            )}
          >
            <button
              type="button"
              aria-pressed={active}
              onClick={() => onApply(s.filters)}
              className="inline-flex min-w-0 items-center gap-1.5 py-1 pl-3 pr-1"
            >
              <Bookmark size={12} className="shrink-0" />
              <span className="truncate">{s.name}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete saved search ${s.name}`}
              onClick={() => handleDelete(s)}
              className="rounded-full py-1 pl-1 pr-2 opacity-60 hover:opacity-100"
            >
              <X size={12} />
            </button>
          </span>
        );
      })}

      {canSave && (
        <button
          type="button"
          onClick={() => {
            setName("");
            setNaming(true);
          }}
          className="btn-ghost py-1 text-xs"
        >
          <Bookmark size={12} /> Save this search
        </button>
      )}

      <Modal
        open={naming}
        onClose={() => setNaming(false)}
        title="Save this search"
        description="Only you can see your saved searches."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="saved-search-name" className="mb-1 block text-xs font-medium text-ink-secondary">
              Name
            </label>
            <input
              id="saved-search-name"
              autoFocus
              required
              maxLength={60}
              className="input-field"
              placeholder="High priority bugs"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" onClick={() => setNaming(false)} className="btn-secondary">Cancel</button>
            <LoadingButton type="submit" loading={saving} className="btn-primary">Save Search</LoadingButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
