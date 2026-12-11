import { ACCREDITATION_GROUPS, type AccreditationGroupKey, type AccreditationLevel } from "./expo-accreditation-fields";
import type { ExpoItem } from "./expo-data";
import { parseDate } from "./format";

export type AccreditationDeadline = {
  key: string;
  level: AccreditationLevel;
  label: string;
  date: Date;
};

export type AccreditationDeadlineGroup = {
  key: AccreditationGroupKey;
  label: string;
  deadlines: AccreditationDeadline[];
};

export type AccreditationSegment = AccreditationDeadline & {
  start: Date;
  // No end means that the next rate or the final deadline was not provided.
  end?: Date;
};

const LEVELS: Array<{ key: AccreditationLevel; label: string }> = [
  { key: "base", label: "0%" },
  { key: "fifty", label: "+50%" },
  { key: "hundred", label: "+100%" },
];

// Bitrix date-only fields arrive as an ISO timestamp. Preserve the calendar
// date written in Bitrix instead of shifting it to the viewer's time zone.
export function accreditationDate(value: unknown): Date | undefined {
  if (!value) return undefined;
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (!match) return undefined;
  return parseDate(value);
}

export function accreditationDeadlineGroups(expo: ExpoItem): AccreditationDeadlineGroup[] {
  return ACCREDITATION_GROUPS.flatMap((group) => {
    const source = expo.accreditation?.[group.key];
    const deadlines = LEVELS.flatMap((level) => {
      const date = accreditationDate(source?.[level.key]);
      return date ? [{ key: `${group.key}-${level.key}`, level: level.key, label: level.label, date }] : [];
    });
    return deadlines.length ? [{ key: group.key, label: group.label, deadlines }] : [];
  });
}

export function accreditationDeadlines(expo: ExpoItem): AccreditationDeadline[] {
  return accreditationDeadlineGroups(expo).flatMap((group) => group.deadlines);
}

function addDays(date: Date, count: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
}

export function accreditationGroupWarning(group: AccreditationDeadlineGroup): string | undefined {
  const base = group.deadlines.find((item) => item.level === "base")?.date;
  const fifty = group.deadlines.find((item) => item.level === "fifty")?.date;
  const hundred = group.deadlines.find((item) => item.level === "hundred")?.date;
  if ((base && fifty && fifty <= base) || (base && hundred && hundred <= base) || (fifty && hundred && hundred <= fifty)) {
    return `${group.label}: проверьте порядок дат аккредитации`;
  }
  return undefined;
}

// 0% is a last eligible day; +50% and +100% are first days of the
// corresponding rates. Missing dates do not justify inventing a rate or end.
export function accreditationSegmentsForMonth(
  group: AccreditationDeadlineGroup,
  year: number,
  month: number,
): AccreditationSegment[] {
  if (accreditationGroupWarning(group)) return [];
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0);
  const base = group.deadlines.find((item) => item.level === "base");
  const fifty = group.deadlines.find((item) => item.level === "fifty");
  const hundred = group.deadlines.find((item) => item.level === "hundred");
  const candidates: AccreditationSegment[] = [];
  if (base) {
    const baseMonth = base.date.getFullYear() * 12 + base.date.getMonth();
    const selectedMonth = year * 12 + month;
    if (selectedMonth === baseMonth || selectedMonth === baseMonth - 1) {
      candidates.push({ ...base, start: monthStart, end: base.date });
    }
  }
  if (fifty) candidates.push({ ...fifty, start: fifty.date, end: hundred ? addDays(hundred.date, -1) : undefined });
  if (hundred) candidates.push({ ...hundred, start: hundred.date });
  return candidates.filter((segment) => segment.start <= monthEnd && (!segment.end || segment.end >= monthStart));
}

export function expoHasAccreditationPeriodInMonth(expo: ExpoItem, month: Date): boolean {
  return accreditationDeadlineGroups(expo).some((group) =>
    accreditationSegmentsForMonth(group, month.getFullYear(), month.getMonth()).length > 0,
  );
}
