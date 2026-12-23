import { addDays, differenceInCalendarDays, endOfMonth, endOfWeek, format, isSameYear, parseISO, startOfWeek } from "date-fns";
import { plural } from "@/shared/utils";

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

/** A saved date in words, such as "Dec 14". The year is added when it isn't this one. */
export function formatDay(iso: string): string {
  const day = parseISO(dayOf(iso));
  return format(day, isSameYear(day, new Date()) ? "MMM d" : "MMM d, yyyy");
}

export function formatDayRange(start: string | null, end: string | null): string {
  if (start && end) return `${formatDay(start)} – ${formatDay(end)}`;
  if (start) return `From ${formatDay(start)}`;
  return end ? `Until ${formatDay(end)}` : "No dates";
}

export function sprintTimeLeft(endDate: string | null): string {
  if (!endDate) return "No end date";
  const days = differenceInCalendarDays(parseISO(dayOf(endDate)), new Date());
  if (days < 0) return `Ended ${plural(-days, "day")} ago`;
  if (days === 0) return "Ends today";
  return `${plural(days, "day")} left`;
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
