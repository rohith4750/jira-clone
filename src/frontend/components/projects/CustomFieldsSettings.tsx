"use client";

import React, { useState } from "react";
import { MenuItem, TextField } from "@mui/material";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  useAddCustomFieldMutation,
  useDeleteCustomFieldMutation,
  useUpdateCustomFieldMutation,
} from "@/frontend/api/services/projects-api";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { useAppActions } from "@/frontend/store/hooks";
import type { CustomFieldDTO } from "@/shared/types/api";

const TYPE_LABELS: Record<CustomFieldDTO["type"], string> = {
  TEXT: "Text",
  NUMBER: "Number",
  DATE: "Date",
  SELECT: "Dropdown",
  CHECKBOX: "Checkbox",
};

const splitOptions = (text: string) => text.split(",").map((o) => o.trim()).filter(Boolean);

export function CustomFieldsSettings({
  projectKey,
  fields,
  canManage,
}: {
  projectKey: string;
  fields: CustomFieldDTO[];
  canManage: boolean;
}) {
  const { toast } = useAppActions();
  const confirm = useConfirm();
  const { run, submit, isBusy } = useBusy();
  const [addField] = useAddCustomFieldMutation();
  const [updateField] = useUpdateCustomFieldMutation();
  const [deleteField] = useDeleteCustomFieldMutation();

  const [name, setName] = useState("");
  const [type, setType] = useState<CustomFieldDTO["type"]>("TEXT");
  const [options, setOptions] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; options: string } | null>(null);

  async function add() {
    const { error } = await addField({ projectKey, name, type, options: type === "SELECT" ? splitOptions(options) : [] });
    if (error) return;
    toast(`Added ${name.trim()}`);
    setName("");
    setOptions("");
  }

  async function save(field: CustomFieldDTO) {
    if (!editing) return;
    const { error } = await updateField({
      projectKey,
      id: field.id,
      name: editing.name,
      ...(field.type === "SELECT" ? { options: splitOptions(editing.options) } : {}),
    });
    if (error) return;
    setEditing(null);
    toast("Field saved");
  }

  async function remove(field: CustomFieldDTO) {
    if (!(await confirm({ title: `Delete ${field.name}?`, description: "Its value will be removed from every ticket in this project.", confirmLabel: "Delete field", tone: "danger" }))) return;
    const { error } = await deleteField({ projectKey, id: field.id });
    if (!error) toast(`Deleted ${field.name}`);
  }

  return (
    <section className="card p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold text-ink">Custom Fields</h2>
        <p className="text-xs text-ink-muted">
          Extra details for this project&apos;s tickets, such as Customer or Environment. They appear when creating and viewing a ticket.
        </p>
      </div>

      <div className="space-y-2">
        {fields.map((field) => (
          <div
            key={field.id}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-muted/30 px-3.5 py-2.5 text-xs"
          >
            {editing?.id === field.id ? (
              <form onSubmit={submit(`save-${field.id}`, () => save(field))} className="flex flex-1 flex-wrap items-center gap-2">
                <input
                  required
                  autoFocus
                  maxLength={40}
                  aria-label="Field name"
                  className="input-field w-44 text-xs"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
                {field.type === "SELECT" && (
                  <input
                    required
                    aria-label="Options"
                    className="input-field min-w-[180px] flex-1 text-xs"
                    value={editing.options}
                    onChange={(e) => setEditing({ ...editing, options: e.target.value })}
                  />
                )}
                <LoadingButton
                  type="submit"
                  loading={isBusy(`save-${field.id}`)}
                  icon={<Check size={14} />}
                  aria-label="Save field"
                  className="rounded p-1 text-emerald-600 hover:bg-surface-elevated"
                />
                <button
                  type="button"
                  aria-label="Cancel"
                  onClick={() => setEditing(null)}
                  className="rounded p-1 text-ink-muted hover:bg-surface-elevated"
                >
                  <X size={14} />
                </button>
              </form>
            ) : (
              <>
                <span className="font-semibold text-ink">{field.name}</span>
                <span className="badge border-border bg-surface-elevated text-[10px] uppercase text-ink-muted">
                  {TYPE_LABELS[field.type]}
                </span>
                <span className="min-w-0 flex-1 truncate text-ink-muted">{field.options.join(", ")}</span>
                {canManage && (
                  <>
                    <button
                      type="button"
                      aria-label={`Edit ${field.name}`}
                      onClick={() => setEditing({ id: field.id, name: field.name, options: field.options.join(", ") })}
                      className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
                    >
                      <Pencil size={14} />
                    </button>
                    <LoadingButton
                      loading={isBusy(`delete-${field.id}`)}
                      icon={<Trash2 size={14} />}
                      aria-label={`Delete ${field.name}`}
                      onClick={() => run(`delete-${field.id}`, () => remove(field))}
                      className="rounded p-1 text-ink-muted hover:bg-red-50 hover:text-red-600"
                    />
                  </>
                )}
              </>
            )}
          </div>
        ))}
        {fields.length === 0 && <p className="text-xs text-ink-muted">This project has no custom fields yet.</p>}
      </div>

      {canManage && (
        <form onSubmit={submit("add-field", add)} className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
          <input
            required
            maxLength={40}
            aria-label="New field name"
            placeholder="Field name (e.g., Customer)"
            className="input-field w-full text-xs sm:w-56"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            select
            size="small"
            value={type}
            onChange={(e) => setType(e.target.value as CustomFieldDTO["type"])}
            sx={{ minWidth: 130 }}
            slotProps={{ select: { inputProps: { "aria-label": "Field type" } } }}
          >
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          {type === "SELECT" && (
            <input
              required
              aria-label="Options"
              placeholder="Options, separated by commas"
              className="input-field min-w-[200px] flex-1 text-xs"
              value={options}
              onChange={(e) => setOptions(e.target.value)}
            />
          )}
          <LoadingButton type="submit" loading={isBusy("add-field")} icon={<Plus size={14} />} className="btn-primary text-xs">
            Add Field
          </LoadingButton>
        </form>
      )}
    </section>
  );
}
