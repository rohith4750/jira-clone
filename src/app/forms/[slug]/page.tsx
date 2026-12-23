"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { MenuItem, TextField } from "@mui/material";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { PyTicketLogo } from "@/components/ui/Logo";

interface PublicForm {
  slug: string;
  title: string;
  description: string;
  defaultType: string;
  defaultPriority: string;
  fields: Array<{ name: string; label: string; type: string; required?: boolean }>;
  project: { key: string; name: string; color: string };
}

export default function PublicIntakeFormPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params.slug || "");

  const [form, setForm] = useState<PublicForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [submitterName, setSubmitterName] = useState("");
  const [submitterEmail, setSubmitterEmail] = useState("");
  const [extra, setExtra] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch(`/api/forms/public/${slug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.form) {
          setForm(d.form);
          setPriority(d.form.defaultPriority);
        }
      })
      .finally(() => setLoading(false));
  }, [slug]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`/api/forms/public/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          priority,
          submitterName,
          submitterEmail,
          extra,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Could not submit form");
        return;
      }
      setCreatedKey(d.ticketKey);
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
        <PyTicketLogo />
        <p className="text-base font-semibold text-ink">Intake form not found</p>
        <Link href="/login" className="btn-secondary text-xs">Go to PyTicket</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface py-10 px-4">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <PyTicketLogo />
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
