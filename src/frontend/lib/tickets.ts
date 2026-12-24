import type { SafeUser, TicketCardDTO } from "@/shared/types";

/** Older tickets have only the single assignee */
export function assigneesOf(ticket: TicketCardDTO): SafeUser[] {
  if (ticket.assignees && ticket.assignees.length > 0) return ticket.assignees.map((a) => a.user);
  return ticket.assignee ? [ticket.assignee] : [];
}
