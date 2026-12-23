import { addDays, endOfMonth, endOfWeek, format, startOfWeek } from "date-fns";

/** A day as yyyy-MM-dd. These sort and compare as plain text. */
export type DayKey = string;

export const toDayKey = (date: Date): DayKey => format(date, "yyyy-MM-dd");

/**
 * The day a saved date falls on. A picked date is saved as midnight UTC and must stay
 * that day in every time zone; anything else is a moment, shown in local time.
 */
export function dayOf(iso: string): DayKey {
  return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : toDayKey(new Date(iso));
}

/** The weeks that cover a month, Sunday to Saturday, including days of the months around it. */
export function getMonthWeeks(month: Date): Date[][] {
  const last = endOfWeek(endOfMonth(month));
  const weeks: Date[][] = [];
  for (let start = startOfWeek(month); start <= last; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}
