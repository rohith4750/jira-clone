"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { MenuItem, TextField } from "@mui/material";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { getErrorMessage, isNotFound } from "@/frontend/api/errors";
import { useGetPublicFormQuery, workspaceApi } from "@/frontend/api/services/workspace-api";
import { AppLogo } from "@/frontend/components/ui/Logo";
import { useAppDispatch } from "@/frontend/store/hooks";

export default function PublicIntakeFormPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params.slug || "");

  const dispatch = useAppDispatch();
  const { data: form, isLoading: loading, error: loadError } = useGetPublicFormQuery(slug);
  const [submitting, setSubmitting] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pickedPriority, setPriority] = useState("");
  const priority = pickedPriority || form?.defaultPriority || "MEDIUM";
  const [submitterName, setSubmitterName] = useState("");
  const [submitterEmail, setSubmitterEmail] = useState("");
  const [extra, setExtra] = useState<Record<string, string>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      // `track: false`: the error shows in this form, not as a toast
      const { ticketKey } = await dispatch(
        workspaceApi.endpoints.submitPublicForm.initiate(
          { slug, title, description, priority, submitterName, submitterEmail, extra },
          { track: false }
        )
      ).unwrap();
      setCreatedKey(ticketKey);
    } catch (err) {
      setError(getErrorMessage(err, "Could not submit form"));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }

  if (!form) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface p-6 text-center">
        <AppLogo app="PyTicket" />
        <p className="text-base font-semibold text-ink">{!loadError || isNotFound(loadError) ? "Intake form not found" : "This form couldn't be loaded"}</p>
        <Link href="/login" className="btn-secondary text-xs">Go to PyTicket</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface py-10 px-4">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <AppLogo app="PyTicket" />
          <span
            className="badge text-white border-0"
            style={{ backgroundColor: form.project.color }}
          >
            {form.project.name}
          </span>
        </div>

        <div className="card p-6 sm:p-8">
          {createdKey ? (
            <div className="py-6 text-center space-y-3">
              <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
              <h1 className="text-xl font-bold text-ink">Submitted successfully!</h1>
              <p className="text-sm text-ink-secondary">
                Your ticket has been created in <strong>{form.project.name}</strong> with reference key:
              </p>
              <p className="inline-block rounded-lg border border-brand-200 bg-brand-50 px-4 py-2 font-mono text-lg font-bold text-brand-700">
                {createdKey}
              </p>
              <div className="pt-3 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreatedKey(null);
                    setTitle("");
                    setDescription("");
                    setExtra({});
                  }}
                  className="btn-secondary text-xs"
                >
                  Submit another
                </button>
                <Link href={`/tickets/${createdKey}`} className="btn-primary text-xs">
                  View Ticket
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-ink">{form.title}</h1>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{form.description}</p>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Summary *</label>
                <input required className="input-field" placeholder="Brief one-line summary" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Details</label>
                <textarea rows={4} className="input-field" placeholder="Describe what happened or what you need…" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>

              {form.fields.map((field) => (
                <div key={field.name}>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">{field.label}</label>
                  {field.type === "textarea" ? (
                    <textarea
                      rows={3}
                      required={field.required}
                      className="input-field"
                      value={extra[field.label] || ""}
                      onChange={(e) => setExtra((p) => ({ ...p, [field.label]: e.target.value }))}
                    />
                  ) : (
                    <input
                      required={field.required}
                      className="input-field"
                      value={extra[field.label] || ""}
                      onChange={(e) => setExtra((p) => ({ ...p, [field.label]: e.target.value }))}
                    />
                  )}
                </div>
              ))}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <MenuItem value="LOW">Low</MenuItem>
                  <MenuItem value="MEDIUM">Medium</MenuItem>
                  <MenuItem value="HIGH">High</MenuItem>
                  <MenuItem value="CRITICAL">Critical</MenuItem>
                </TextField>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">Your Name</label>
                  <input className="input-field" placeholder="Optional" value={submitterName} onChange={(e) => setSubmitterName(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">Email</label>
                  <input type="email" className="input-field" placeholder="Optional" value={submitterEmail} onChange={(e) => setSubmitterEmail(e.target.value)} />
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                Submit to {form.project.name}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
