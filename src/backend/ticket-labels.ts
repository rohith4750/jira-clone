import prisma from "@/backend/prisma";

/** Removes duplicates. Returns null if any label isn't one of the project's own. */
export async function resolveLabelIds(projectId: string, labelIds: string[]): Promise<string[] | null> {
  const ids = Array.from(new Set(labelIds));
  if (ids.length === 0) return ids;
  const found = await prisma.label.count({ where: { projectId, id: { in: ids } } });
  return found === ids.length ? ids : null;
}
