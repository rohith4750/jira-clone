import type { CustomField, Prisma } from "@prisma/client";
import prisma from "@/backend/prisma";

export interface CustomFieldChange {
  field: CustomField;
  /** Null clears the field */
  value: string | null;
}

function normalize(field: CustomField, raw: unknown): { value: string | null } | { error: string } {
  if (field.type === "CHECKBOX") return { value: raw === true || raw === "true" ? "true" : null };

  const text = raw === null || raw === undefined ? "" : String(raw).trim();
  if (!text) return { value: null };

  switch (field.type) {
    case "NUMBER":
      return Number.isFinite(Number(text)) ? { value: String(Number(text)) } : { error: `${field.name} must be a number.` };
    case "DATE": {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null;
      // Rejects dates such as Feb 31, which roll over to another day
      return date && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text)
        ? { value: text }
        : { error: `${field.name} must be a valid date.` };
    }
    case "SELECT":
      return field.options.includes(text) ? { value: text } : { error: `"${text}" isn't an option of ${field.name}.` };
    default:
      return text.length <= 500 ? { value: text } : { error: `${field.name} is limited to 500 characters.` };
  }
}

/** Checks `input` (field id → value) against the project's fields. */
export async function resolveCustomFields(
  projectId: string,
  input: Record<string, unknown>
): Promise<{ changes: CustomFieldChange[]; error?: undefined } | { changes?: undefined; error: string }> {
  const ids = Object.keys(input);
  if (ids.length === 0) return { changes: [] };

  const fields = await prisma.customField.findMany({ where: { projectId, id: { in: ids } } });
  if (fields.length !== ids.length) return { error: "One of these custom fields doesn't belong to this project." };

  const changes: CustomFieldChange[] = [];
  for (const field of fields) {
    const result = normalize(field, input[field.id]);
    if ("error" in result) return { error: result.error };
    changes.push({ field, value: result.value });
  }
  return { changes };
}

export async function saveCustomFields(tx: Prisma.TransactionClient, ticketId: string, changes: CustomFieldChange[]) {
  for (const { field, value } of changes) {
    const id = { ticketId, fieldId: field.id };
    if (value === null) await tx.customFieldValue.deleteMany({ where: id });
    else await tx.customFieldValue.upsert({ where: { ticketId_fieldId: id }, create: { ...id, value }, update: { value } });
  }
}
