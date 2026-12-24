"use client";

import React, { useState } from "react";
import { IconButton, Menu, MenuItem, TextField, Tooltip } from "@mui/material";
import { ArrowLeft, ArrowRight, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import {
  useAddStatusMutation,
  useDeleteStatusMutation,
  useUpdateStatusMutation,
} from "@/frontend/api/services/projects-api";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { Modal } from "@/frontend/components/ui/Modal";
import { useAppActions } from "@/frontend/store/hooks";
import { PROJECT_COLORS } from "@/shared/constants";
import type { WorkflowStatusDTO } from "@/shared/types";
import type { ProjectDetailDTO } from "@/shared/types/api";
import { cn } from "@/shared/utils";

const MENU_ITEM = "!gap-2.5 !text-[13px]";

const CATEGORIES = {
  TODO: { label: "To Do", hint: "For work that hasn't started" },
  IN_PROGRESS: { label: "In Progress", hint: "For work that is going on" },
  DONE: { label: "Done", hint: "Tickets here count as finished in sprints and reports" },
};

/** What managers can do with one board column */
export function ColumnMenu({
  project,
  status,
  onMove,
}: {
  project: ProjectDetailDTO;
  status: WorkflowStatusDTO;
  onMove: (toIndex: number) => void;
}) {
  const { toast } = useAppActions();
  const confirm = useConfirm();
  const [deleteStatus] = useDeleteStatusMutation();
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null);
  const [editing, setEditing] = useState(false);

  const index = project.statuses.findIndex((s) => s.id === status.id);
  const others = project.statuses.filter((s) => s.id !== status.id);
  // The server refuses these too
  const keptBecause =
    others.length < 2
      ? "a board needs 2 columns"
      : status.category === "DONE" && others.every((s) => s.category !== "DONE")
      ? "it's the only Done column"
      : null;

  const choose = (action: () => void) => () => {
    setMenuAt(null);
    action();
  };

  async function handleDelete() {
    // Suggests the nearest column of the same category
    const distance = (s: WorkflowStatusDTO) => Math.abs(project.statuses.indexOf(s) - index);
    const alike = others.filter((s) => s.category === status.category);
    let moveTo = (alike.length > 0 ? alike : others).reduce((a, b) => (distance(b) < distance(a) ? b : a)).id;

    const confirmed = await confirm({
      title: `Delete ${status.name}?`,
      description: "Its tickets are kept. They move to the column you choose, including the ones in the backlog and other sprints.",
      details: (
        <TextField
          select
          fullWidth
          size="small"
          label="Move its tickets to"
          defaultValue={moveTo}
          onChange={(e) => {
            moveTo = e.target.value;
          }}
        >
          {others.map((s) => (
            <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
          ))}
        </TextField>
      ),
      confirmLabel: "Delete column",
      tone: "danger",
    });
    if (!confirmed) return;
    const { error } = await deleteStatus({ projectKey: project.key, id: status.id, moveTo });
    if (!error) toast(`Deleted ${status.name}`);
  }

  return (
    <>
      <IconButton
        size="small"
        aria-label={`Options for ${status.name}`}
        aria-haspopup="menu"
        onClick={(e) => setMenuAt(e.currentTarget)}
        className="!-my-1.5 !-mr-1.5 shrink-0"
      >
        <MoreHorizontal size={16} />
      </IconButton>
      <Menu anchorEl={menuAt} open={Boolean(menuAt)} onClose={() => setMenuAt(null)}>
        <MenuItem className={MENU_ITEM} onClick={choose(() => setEditing(true))}>
          <Pencil size={15} /> Edit column
        </MenuItem>
        <MenuItem className={MENU_ITEM} disabled={index === 0} onClick={choose(() => onMove(index - 1))}>
          <ArrowLeft size={15} /> Move left
        </MenuItem>
        <MenuItem className={MENU_ITEM} disabled={index === project.statuses.length - 1} onClick={choose(() => onMove(index + 1))}>
          <ArrowRight size={15} /> Move right
        </MenuItem>
        <MenuItem className={MENU_ITEM} disabled={keptBecause !== null} onClick={choose(handleDelete)}>
          <Trash2 size={15} />
          <span>
            Delete column
            {keptBecause && <span className="block text-xs">Can&apos;t be deleted: {keptBecause}</span>}
          </span>
        </MenuItem>
      </Menu>
      {editing && <ColumnForm project={project} status={status} onClose={() => setEditing(false)} />}
    </>
  );
}

export function AddColumnButton({ project }: { project: ProjectDetailDTO }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tooltip title="Add column" arrow>
        <button type="button" aria-label="Add column" onClick={() => setOpen(true)} className="btn-secondary w-9 !px-0">
          <Plus size={16} />
        </button>
      </Tooltip>
      {open && <ColumnForm project={project} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Edits `status`, or adds a column without one. Mount it only while open. */
function ColumnForm({
  project,
  status,
  onClose,
}: {
  project: ProjectDetailDTO;
  status?: WorkflowStatusDTO;
  onClose: () => void;
}) {
  const { toast } = useAppActions();
  const [addStatus, adding] = useAddStatusMutation();
  const [updateStatus, updating] = useUpdateStatusMutation();
  const saving = adding.isLoading || updating.isLoading;

  const [name, setName] = useState(status?.name ?? "");
  const [category, setCategory] = useState<WorkflowStatusDTO["category"]>(status?.category ?? "IN_PROGRESS");
  const [limit, setLimit] = useState(String(status?.wipLimit ?? ""));
  const [color, setColor] = useState(
    () => status?.color ?? PROJECT_COLORS.find((c) => project.statuses.every((s) => s.color !== c)) ?? PROJECT_COLORS[0]
  );
  // The column can have a color from the settings page that isn't offered here
  const colors = status && !PROJECT_COLORS.includes(status.color) ? [status.color, ...PROJECT_COLORS] : PROJECT_COLORS;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const fields = { projectKey: project.key, name: name.trim(), category, color, wipLimit: limit ? Number(limit) : null };
    // A failed save raises its own toast, and the form stays open
    const { error } = status ? await updateStatus({ ...fields, id: status.id }) : await addStatus(fields);
    if (error) return;
    toast(status ? `Saved ${fields.name}` : `Added ${fields.name}`);
    onClose();
  }

  return (
    <Modal open onClose={onClose} title={status ? `Edit ${status.name}` : "Add column"} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextField
          label="Name"
          required
          autoFocus
          fullWidth
          size="small"
          placeholder="e.g., Code Review"
          slotProps={{ htmlInput: { maxLength: 40 } }}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          select
          label="Category"
          fullWidth
          size="small"
          helperText={CATEGORIES[category].hint}
          value={category}
          onChange={(e) => setCategory(e.target.value as WorkflowStatusDTO["category"])}
        >
          {Object.entries(CATEGORIES).map(([value, { label }]) => (
            <MenuItem key={value} value={value}>{label}</MenuItem>
          ))}
        </TextField>
        <TextField
          type="number"
          label="Ticket limit"
          fullWidth
          size="small"
          placeholder="No limit"
          helperText="The column turns yellow when it holds more"
          slotProps={{ htmlInput: { min: 1, max: 100 } }}
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-ink-muted">Color</legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={cn(
                  "h-7 w-7 rounded-lg transition",
                  color === c ? "scale-105 ring-2 ring-[#1a6fbe] ring-offset-2 ring-offset-surface-elevated" : "opacity-80 hover:opacity-100"
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <LoadingButton type="submit" loading={saving} disabled={!name.trim()} className="btn-primary">
            {status ? "Save changes" : "Add column"}
          </LoadingButton>
        </div>
      </form>
    </Modal>
  );
}
