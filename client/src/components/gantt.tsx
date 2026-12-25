import { useMemo, useState, useEffect, useRef } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import {
  PHASE_FILLS,
} from "@/lib/config";
import {
  stageDisplayColor,
  stageFallbackColor,
  stageTextColor,
} from "@/lib/stage-colors";
import { BuildScheduleDeal, ExpoItem } from "@/lib/expo-data";
import {
  AccreditationGroupKey,
  AccreditationLevel,
} from "@/lib/expo-accreditation-fields";
import { parseDate } from "@/lib/format";
import {
  accreditationDeadlineGroups,
  accreditationDate,
  accreditationSegmentsForMonth,
  accreditationGroupWarning,
  type AccreditationDeadlineGroup,
  type AccreditationSegment,
} from "@/lib/accreditation";
export { accreditationDeadlineGroups, accreditationDeadlines, accreditationSegmentsForMonth } from "@/lib/accreditation";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const LEFT_COL_PX = 280;
const DEAL_BAR_HEIGHT = 22;
const DEAL_BAR_GAP = 4;
const DEAL_STACK_PAD_Y = 6;
export { stageFallbackColor } from "@/lib/stage-colors";

function dealColor(
  deal: BuildScheduleDeal,
  stageTitles?: Map<string, string>,
  stageColors?: Map<string, string>,
): string {
  const id = deal.stageId || deal.stageTail;
  const tail = deal.stageTail || deal.stageId;
  return stageDisplayColor(
    id,
    stageTitles?.get(id) ?? stageTitles?.get(tail),
    stageColors?.get(id) ?? stageColors?.get(tail),
  );
}

function dealStageLabel(
  deal: BuildScheduleDeal,
  stageTitles?: Map<string, string>,
): string {
  if (stageTitles) {
    const t =
      stageTitles.get(deal.stageId) ??
      stageTitles.get(deal.stageTail ?? "") ??
      stageTitles.get(deal.stageTail ?? "");
    if (t) return t;
  }
  return deal.stageTail || deal.stageId || "—";
}

function dealSummaryLine(
  deal: BuildScheduleDeal,
  stageTitles?: Map<string, string>,
): string {
  const parts: string[] = [];
  if (deal.clientName) parts.push(deal.clientName);
  else parts.push(deal.title);
  if (deal.manager) parts.push(deal.manager);
  if (deal.budget) parts.push(deal.budget);
  parts.push(dealStageLabel(deal, stageTitles));
  return parts.join(" · ");
}

export function dealBarLabel(deal: BuildScheduleDeal): string {
  return deal.clientName || deal.title;
}

export function sortDealsByStage(
  deals: BuildScheduleDeal[],
  stageSorts?: Map<string, number>,
): BuildScheduleDeal[] {
  const sortOf = (deal: BuildScheduleDeal) =>
    stageSorts?.get(deal.stageId) ??
    stageSorts?.get(deal.stageTail) ??
    Number.MAX_SAFE_INTEGER;
  return deals.slice().sort((a, b) =>
    sortOf(a) - sortOf(b) ||
    dealBarLabel(a).localeCompare(dealBarLabel(b), "ru-RU") ||
    a.id - b.id,
  );
}

// Compute the visible row height required to stack `count` deal bars on top of
// the phase background. Always ≥ the base day-row height.
export function dealRowHeight(count: number, base: number = DAY_HEIGHT_BASE): number {
  if (count <= 0) return base;
  const stack =
    DEAL_STACK_PAD_Y * 2 +
    count * DEAL_BAR_HEIGHT +
    (count - 1) * DEAL_BAR_GAP;
  return Math.max(base, stack);
}

// Span the deal across the exhibition's full mount→dismantle interval (same
// behaviour as the old BuildScheduleView: a deal occupies the whole row of
// its expo, clipped to the visible month).
export function expoOverallRange(
  expo: ExpoItem,
): { start: Date; end: Date } | undefined {
  const starts = [parseDate(expo.installStart), parseDate(expo.expoStart)].filter(
    Boolean,
  ) as Date[];
  const ends = [
    parseDate(expo.dismantleEnd),
    parseDate(expo.expoEnd),
    parseDate(expo.installEnd),
  ].filter(Boolean) as Date[];
  if (!starts.length && !ends.length) return undefined;
  const start = starts.length
    ? new Date(Math.min(...starts.map((d) => d.getTime())))
    : ends[0];
  const end = ends.length
    ? new Date(Math.max(...ends.map((d) => d.getTime())))
    : start;
  return { start: stripTime(start!), end: stripTime(end!) };
}
const MONTH_NAMES_RU = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];
const DAY_HEIGHT_BASE = 56;

type Phase = { key: "mount" | "expo" | "dismantle"; start: Date; end: Date };
function accreditationBarClass(level: AccreditationLevel): string {
  return level === "base" ? "bg-emerald-400" : level === "fifty" ? "bg-amber-400" : "bg-red-400";
}

function accreditationTextClass(level: AccreditationLevel): string {
  return level === "base" ? "text-emerald-800" : level === "fifty" ? "text-amber-800" : "text-red-800";
}

const ACCREDITATION_CONTOUR = "-1px 0 #fff, 0 1px #fff, 1px 0 #fff, 0 -1px #fff";

function stripTime(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function monthStartOf(year: number, month: number): Date {
  return new Date(year, month, 1);
}

function monthEndOf(year: number, month: number): Date {
  return new Date(year, month + 1, 0);
}

function daysInMonth(year: number, month: number): number {
  return monthEndOf(year, month).getDate();
}

function phasesOf(expo: ExpoItem): Phase[] {
  const expoStart = parseDate(expo.expoStart);
  const expoEnd = parseDate(expo.expoEnd);
  const result: Phase[] = [];
  const mountStart = parseDate(expo.installStart);
  const mountEnd = parseDate(expo.installEnd) ?? expoStart;
  if (mountStart && mountEnd) result.push({ key: "mount", start: mountStart, end: mountEnd });
  if (expoStart && expoEnd) result.push({ key: "expo", start: expoStart, end: expoEnd });
  const dismantleStart = parseDate(expo.dismantleStart) ?? expoEnd;
  const dismantleEnd = parseDate(expo.dismantleEnd) ?? dismantleStart;
  if (dismantleStart && dismantleEnd) result.push({ key: "dismantle", start: dismantleStart, end: dismantleEnd });
  return result;
}

// Clip a [start, end] range (by day) to the 1..N day index of the selected month.
// Returns inclusive 1-based startDay/endDay or undefined if disjoint.
function clipToMonth(
  range: { start: Date; end: Date },
  year: number,
  month: number,
): { startDay: number; endDay: number } | undefined {
  const monthStart = stripTime(monthStartOf(year, month)).getTime();
  const monthEnd = stripTime(monthEndOf(year, month)).getTime();
  const s = stripTime(range.start).getTime();
  const e = stripTime(range.end).getTime();
  if (e < monthStart || s > monthEnd) return undefined;
  const clippedStart = Math.max(s, monthStart);
  const clippedEnd = Math.min(e, monthEnd);
  const startDay = new Date(clippedStart).getDate();
  const endDay = new Date(clippedEnd).getDate();
  return { startDay, endDay };
}

function clipAccreditationSegment(segment: AccreditationSegment, expo: ExpoItem, year: number, month: number) {
  // An unspecified end is not a deadline. Limit its visual length to the
  // exhibition's last day, so a line does not continue after the event.
  const end = segment.end ?? accreditationDate(expo.expoEnd) ?? monthEndOf(year, month);
  return end < segment.start ? undefined : clipToMonth({ start: segment.start, end }, year, month);
}

export type GanttJumpTarget = { id: number; monthKey: string; requestId: number };

export function GanttTimeline({
  expos,
  onSelect,
  renderRight,
  initialMonth,
  onMonthChange,
  emptyMessage,
  dealsByExpoId,
  onSelectDeal,
  stageTitles,
  stageColors,
  stageSorts,
  selectedStageIds,
  showAccreditation,
  jumpTarget,
  onJumpComplete,
  highlightedExpoId,
}: {
  expos: ExpoItem[];
  onSelect: (expo: ExpoItem) => void;
  renderRight?: (expo: ExpoItem) => React.ReactNode;
  initialMonth?: Date;
  onMonthChange?: (monthStart: Date) => void;
  emptyMessage?: string;
  dealsByExpoId?: Map<number, BuildScheduleDeal[]>;
  onSelectDeal?: (deal: BuildScheduleDeal) => void;
  stageTitles?: Map<string, string>;
  stageColors?: Map<string, string>;
  stageSorts?: Map<string, number>;
  selectedStageIds?: string[];
  showAccreditation?: boolean;
  jumpTarget?: GanttJumpTarget;
  onJumpComplete?: (target: GanttJumpTarget) => void;
  highlightedExpoId?: number;
}) {
  const rowRefs = useRef(new Map<number, HTMLButtonElement>());
  const [cursor, setCursor] = useState<Date>(() => {
    if (initialMonth) return monthStartOf(initialMonth.getFullYear(), initialMonth.getMonth());
    const now = new Date();
    return monthStartOf(now.getFullYear(), now.getMonth());
  });

  // Keep cursor in sync when the parent drives the month externally (e.g.
  // deep-link, refresh, or a sibling control). Using the year/month pair
  // as the dependency avoids re-syncing on every new Date reference that
  // represents the same month — which would otherwise fight with user
  // clicks on the prev/next buttons.
  const initialYear = initialMonth?.getFullYear();
  const initialMonthIdx = initialMonth?.getMonth();
  useEffect(() => {
    if (initialYear === undefined || initialMonthIdx === undefined) return;
    setCursor((prev) => {
      if (prev.getFullYear() === initialYear && prev.getMonth() === initialMonthIdx) {
        return prev;
      }
      return monthStartOf(initialYear, initialMonthIdx);
    });
  }, [initialYear, initialMonthIdx]);

  useEffect(() => {
    onMonthChange?.(cursor);
  }, [cursor, onMonthChange]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const totalDays = daysInMonth(year, month);

  const sortedExpos = useMemo(() => {
    return [...expos].sort((a, b) => {
      const overlapsMonth = (expo: ExpoItem) => {
        const range = expoOverallRange(expo);
        return Boolean(range && range.start <= monthEndOf(year, month) && range.end >= monthStartOf(year, month));
      };
      const groupOrder = Number(!overlapsMonth(a)) - Number(!overlapsMonth(b));
      if (groupOrder) return groupOrder;
      const sa = parseDate(a.expoStart)?.getTime() ?? Number.POSITIVE_INFINITY;
      const sb = parseDate(b.expoStart)?.getTime() ?? Number.POSITIVE_INFINITY;
      if (sa === sb) return a.title.localeCompare(b.title, "ru-RU");
      return sa - sb;
    });
  }, [expos, year, month]);

  useEffect(() => {
    const cursorKey = `${year}-${String(month + 1).padStart(2, "0")}`;
    if (!jumpTarget || jumpTarget.monthKey !== cursorKey) return;
    const row = rowRefs.current.get(jumpTarget.id);
    if (!row) return;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center", inline: "nearest" });
    onJumpComplete?.(jumpTarget);
  }, [jumpTarget, onJumpComplete, sortedExpos, year, month]);

  const yearOptions = useMemo(() => {
    const set = new Set<number>();
    const currentYear = new Date().getFullYear();
    for (let y = currentYear - 2; y <= currentYear + 3; y++) set.add(y);
    expos.forEach((expo) => {
      const s = parseDate(expo.expoStart);
      const e = parseDate(expo.expoEnd);
      if (s) set.add(s.getFullYear());
      if (e) set.add(e.getFullYear());
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [expos]);

  const goPrev = () => setCursor(monthStartOf(year, month - 1));
  const goNext = () => setCursor(monthStartOf(year, month + 1));
  const goToday = () => {
    const now = new Date();
    setCursor(monthStartOf(now.getFullYear(), now.getMonth()));
  };

  const today = stripTime(new Date());
  const todayIndex =
    today.getFullYear() === year && today.getMonth() === month ? today.getDate() : -1;

  const isEmpty = sortedExpos.length === 0;
  const emptyText = emptyMessage ?? "Нет выставок для отображения.";

  return (
    <div>
      <MonthControls
        cursor={cursor}
        onPrev={goPrev}
        onNext={goNext}
        onToday={goToday}
        onSelect={(d) => setCursor(d)}
        yearOptions={yearOptions}
      />

      <div className="mt-3 overflow-hidden rounded-md border bg-background">
        <div className="overflow-x-auto" aria-label="Диаграмма выставок">
          <div style={{ minWidth: `${LEFT_COL_PX + totalDays * 26}px` }}>
            <div
              className="grid min-w-0 items-stretch border-b bg-background/95 text-xs"
              style={{
                gridTemplateColumns: `${LEFT_COL_PX}px repeat(${totalDays}, minmax(0, 1fr))`,
              }}
            >
              <div className="sticky left-0 z-20 flex items-center border-r bg-background px-3 py-2 font-medium uppercase tracking-wide text-muted-foreground">
                Выставка
              </div>
              {Array.from({ length: totalDays }, (_, i) => {
                const dayNum = i + 1;
                const date = new Date(year, month, dayNum);
                const dow = date.getDay();
                const isWeekend = dow === 0 || dow === 6;
                const isToday = dayNum === todayIndex;
                return (
                  <div
                    key={dayNum}
                    className={`flex min-w-0 flex-col items-center justify-center border-r py-1 text-[10px] tabular-nums ${
                      isWeekend ? "bg-muted/40" : ""
                    } ${isToday ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground"}`}
                    title={date.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })}
                  >
                    <span className="leading-none">{dayNum}</span>
                    <span className="leading-none text-[9px] opacity-70">
                      {["вс", "пн", "вт", "ср", "чт", "пт", "сб"][dow]}
                    </span>
                  </div>
                );
              })}
            </div>

            {isEmpty ? (
              <EmptyGridBody
                year={year}
                month={month}
                totalDays={totalDays}
                todayIndex={todayIndex}
                text={emptyText}
              />
            ) : null}

            {sortedExpos.map((expo, rowIndex) => {
              const phases = phasesOf(expo);
              const deals = sortDealsByStage(
                dealsByExpoId?.get(Number(expo.id)) ?? [],
                stageSorts,
              );
              const allGroups = showAccreditation ? accreditationDeadlineGroups(expo) : [];
              const accreditationGroups = allGroups.filter((group) =>
                accreditationSegmentsForMonth(group, year, month).some((segment) => clipAccreditationSegment(segment, expo, year, month)),
              );
              const accreditationWarnings = allGroups.map(accreditationGroupWarning).filter((warning): warning is string => Boolean(warning));
              const accreditationHeight = accreditationGroups.length ? 8 + accreditationGroups.length * 22 : 0;
              const rowHeight = Math.max(
                dealRowHeight(deals.length) + accreditationHeight,
                DAY_HEIGHT_BASE + accreditationHeight,
              );
              return (
                <ExpoRow
                  key={expo.id}
                  expo={expo}
                  rowIndex={rowIndex}
                  year={year}
                  month={month}
                  totalDays={totalDays}
                  todayIndex={todayIndex}
                  phases={phases}
                  rowHeight={rowHeight}
                  deals={deals}
                  onSelect={onSelect}
                  onSelectDeal={onSelectDeal}
                  stageTitles={stageTitles}
                  stageColors={stageColors}
                  renderRight={renderRight}
                  accreditationGroups={accreditationGroups}
                  accreditationWarnings={accreditationWarnings}
                  highlighted={highlightedExpoId === expo.id}
                  rowRef={(element) => {
                    if (element) rowRefs.current.set(expo.id, element);
                    else rowRefs.current.delete(expo.id);
                  }}
                />
              );
            })}
          </div>
        </div>

        <GanttLegendBar
          selectedStageIds={selectedStageIds}
          stageTitles={stageTitles}
          stageColors={stageColors}
        />
      </div>
    </div>
  );
}

function ExpoRow({
  expo,
  rowIndex,
  year,
  month,
  totalDays,
  todayIndex,
  phases,
  rowHeight,
  deals,
  onSelect,
  onSelectDeal,
  stageTitles,
  stageColors,
  renderRight,
  accreditationGroups,
  accreditationWarnings,
  highlighted,
  rowRef,
}: {
  expo: ExpoItem;
  rowIndex: number;
  year: number;
  month: number;
  totalDays: number;
  todayIndex: number;
  phases: Phase[];
  rowHeight: number;
  deals?: BuildScheduleDeal[];
  onSelect: (expo: ExpoItem) => void;
  onSelectDeal?: (deal: BuildScheduleDeal) => void;
  stageTitles?: Map<string, string>;
  stageColors?: Map<string, string>;
  renderRight?: (expo: ExpoItem) => React.ReactNode;
  accreditationGroups: AccreditationDeadlineGroup[];
  accreditationWarnings: string[];
  highlighted?: boolean;
  rowRef?: React.Ref<HTMLButtonElement>;
}) {
  const dealList = deals ?? [];
  const dealRange = dealList.length > 0 ? expoOverallRange(expo) : undefined;
  const dealClip = dealRange ? clipToMonth(dealRange, year, month) : undefined;
  const deadlineRowsHeight = accreditationGroups.length ? 8 + accreditationGroups.length * 22 : 0;
  const accreditationTop = Math.max(0, rowHeight - deadlineRowsHeight);
  return (
    <div
      className={`grid min-w-0 items-stretch border-b ${rowIndex % 2 === 1 ? "bg-muted/20" : ""}`}
      style={{
        gridTemplateColumns: `${LEFT_COL_PX}px repeat(${totalDays}, minmax(0, 1fr))`,
        minHeight: `${rowHeight}px`,
      }}
    >
      <button
        ref={rowRef}
        type="button"
        onClick={() => onSelect(expo)}
        className={`sticky left-0 z-[12] flex flex-col justify-center border-r px-3 py-2 text-left text-sm hover:bg-accent ${highlighted ? "bg-blue-50 ring-2 ring-inset ring-blue-400" : "bg-background"}`}
        data-testid={`gantt-row-${expo.id}`}
        data-search-highlight={highlighted ? "true" : undefined}
        title={expo.title}
      >
        <div className="flex min-w-0 items-center gap-1 font-medium">
          <span className="truncate">{expo.title}</span>
          {accreditationWarnings.length ? (
            <span title={accreditationWarnings.join("; ")} aria-label={accreditationWarnings.join("; ")}>
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            </span>
          ) : null}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {formatShortRange(expo.expoStart, expo.expoEnd)}
        </div>
        {dealList.length > 0 ? (
          <div className="mt-0.5 text-xs text-muted-foreground">
            На диаграмме: {dealList.length}
          </div>
        ) : null}
        {renderRight ? <div className="mt-0.5 truncate">{renderRight(expo)}</div> : null}
      </button>
      <div
        className="relative col-span-full -col-start-2 row-span-1"
        style={{
          gridColumn: `2 / span ${totalDays}`,
          minHeight: `${rowHeight}px`,
        }}
      >
        <div
          className="absolute inset-0 grid"
          style={{
            gridTemplateColumns: `repeat(${totalDays}, minmax(0, 1fr))`,
          }}
          aria-hidden
        >
          {todayIndex > 0 ? (
            <div
              className="pointer-events-none absolute inset-y-0 z-[1] bg-primary/10"
              style={{
                left: `${((todayIndex - 1) / totalDays) * 100}%`,
                width: `${(1 / totalDays) * 100}%`,
              }}
              aria-hidden
            />
          ) : null}
          {Array.from({ length: totalDays }, (_, i) => {
            const dayNum = i + 1;
            const date = new Date(year, month, dayNum);
            const dow = date.getDay();
            const isWeekend = dow === 0 || dow === 6;
            return (
              <div
                key={dayNum}
                className={`border-r border-border/40 ${isWeekend ? "bg-muted/30" : ""}`}
              />
            );
          })}
        </div>

        {phases.map((phase) => {
          const clip = clipToMonth(phase, year, month);
          if (!clip) return null;
          const left = ((clip.startDay - 1) / totalDays) * 100;
          const width = ((clip.endDay - clip.startDay + 1) / totalDays) * 100;
          return (
            <div
              key={phase.key}
              className="pointer-events-none absolute inset-y-0"
              style={{
                left: `${left}%`,
                width: `${width}%`,
                background: PHASE_FILLS[phase.key],
              }}
              title={`${phaseLabel(phase.key)}: ${formatShort(phase.start)} — ${formatShort(phase.end)}`}
              data-testid={`gantt-phase-${expo.id}-${phase.key}`}
            />
          );
        })}

        {accreditationGroups.flatMap((group, groupIndex) => {
          const segments = accreditationSegmentsForMonth(group, year, month).filter((segment) => clipAccreditationSegment(segment, expo, year, month));
          return segments.map((segment, segmentIndex) => {
            const clip = clipAccreditationSegment(segment, expo, year, month);
            if (!clip) return null;
            const left = ((clip.startDay - 1) / totalDays) * 100;
            const width = ((clip.endDay - clip.startDay + 1) / totalDays) * 100;
            const top = accreditationTop + 4 + groupIndex * 22;
            const showEndLabel = segment.level === "base" && segment.end &&
              segment.end.getFullYear() === year && segment.end.getMonth() === month;
            const tooltip = segment.level === "base"
              ? `${group.label} · 0% до ${formatShort(segment.end!)}`
              : `${group.label} · ${segment.label} с ${formatShort(segment.start)}${segment.end ? ` по ${formatShort(segment.end)}` : ` · дата окончания не указана${accreditationDate(expo.expoEnd) ? "; полоса показана до конца выставки" : ""}`}`;
            return (
              <button
                type="button"
                key={`accreditation-${segment.key}`}
                className="absolute z-[5] flex h-[18px] min-w-[2px] items-center text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                style={{ left: `${left}%`, width: `${width}%`, top: `${top}px` }}
                onClick={() => onSelect(expo)}
                title={tooltip}
                aria-label={tooltip}
                data-testid={`gantt-accreditation-${expo.id}-${segment.key}`}
              >
                <span className={`pointer-events-none absolute inset-x-0 top-1/2 h-[5px] -translate-y-1/2 ${accreditationBarClass(segment.level)}`} />
                {segmentIndex === 0 ? (
                  <span className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2" style={{ filter: "drop-shadow(-1px 0 white) drop-shadow(1px 0 white) drop-shadow(0 1px white) drop-shadow(0 -1px white)" }}>
                    <AccreditationIcon group={group.key} />
                  </span>
                ) : null}
                {(segment.level !== "base" || showEndLabel) ? (
                  <span
                    className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[11px] font-semibold leading-none ${accreditationTextClass(segment.level)} ${segment.level === "base" ? "right-1" : segmentIndex === 0 ? "left-7" : "left-1"}`}
                    style={{ textShadow: ACCREDITATION_CONTOUR }}
                  >
                    {segment.label}
                  </span>
                ) : null}
              </button>
            );
          });
        })}

        <button
          type="button"
          onClick={() => onSelect(expo)}
          className="absolute inset-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/50"
          aria-label={`Открыть ${expo.title}`}
        />

        {dealClip
          ? dealList.map((deal, idx) => {
              const left = ((dealClip.startDay - 1) / totalDays) * 100;
              const width =
                ((dealClip.endDay - dealClip.startDay + 1) / totalDays) * 100;
              const top =
                DEAL_STACK_PAD_Y + idx * (DEAL_BAR_HEIGHT + DEAL_BAR_GAP);
              const summary = dealSummaryLine(deal, stageTitles);
              const label = dealBarLabel(deal);
              const background = dealColor(deal, stageTitles, stageColors);
              return (
                <button
                  key={deal.id}
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (onSelectDeal) onSelectDeal(deal);
                    else if (deal.bitrixUrl)
                      window.open(deal.bitrixUrl, "_blank");
                  }}
                  className="absolute z-10 truncate rounded px-1.5 text-left text-xs leading-tight shadow-sm transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  style={{
                    top: `${top}px`,
                    height: `${DEAL_BAR_HEIGHT}px`,
                    left: `${left}%`,
                    width: `${width}%`,
                    background,
                    color: stageTextColor(background),
                  }}
                  title={summary}
                  aria-label={summary}
                  data-testid={`gantt-deal-${deal.id}`}
                >
                  <span className="truncate">{label}</span>
                </button>
              );
            })
          : null}
      </div>
    </div>
  );
}

function AccreditationIcon({ group }: { group: AccreditationGroupKey }) {
  if (group === "singleStorey" || group === "doubleStorey") {
    return (
      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-[13px] font-semibold text-foreground">
        {group === "singleStorey" ? "1" : "2"}
      </span>
    );
  }
  if (group === "outdoor") {
    return (
      <svg className="h-4 w-4 shrink-0 text-amber-600" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M3 13.5h14M6 13.5a4 4 0 0 1 8 0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="10" cy="8" r="2.4" fill="currentColor" opacity=".85" />
        <path d="M10 3.5v1M5.8 5.3l.7.7M14.2 5.3l-.7.7M4.2 9h1M14.8 9h1" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="h-5 w-6 shrink-0 text-slate-600" viewBox="0 0 26 22" aria-hidden="true">
      <path d="M3 2h2m4 0h2m4 0h2m4 0h2M4 2v8m6-8v8m6-8v8m6-8v8M4 10l4 7h12l-4-7H4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function EmptyGridBody({
  year,
  month,
  totalDays,
  todayIndex,
  text,
}: {
  year: number;
  month: number;
  totalDays: number;
  todayIndex: number;
  text: string;
}) {
  return (
    <div
      className="relative grid min-w-0 items-stretch border-b"
      style={{
        gridTemplateColumns: `${LEFT_COL_PX}px repeat(${totalDays}, minmax(0, 1fr))`,
        minHeight: `${DAY_HEIGHT_BASE * 2}px`,
      }}
    >
      <div className="border-r bg-background/70" aria-hidden />
      {Array.from({ length: totalDays }, (_, i) => {
        const dayNum = i + 1;
        const date = new Date(year, month, dayNum);
        const dow = date.getDay();
        const isWeekend = dow === 0 || dow === 6;
        const isToday = dayNum === todayIndex;
        return (
          <div
            key={dayNum}
            className={`border-r border-border/40 ${isWeekend ? "bg-muted/30" : ""} ${
              isToday ? "bg-primary/5" : ""
            }`}
            aria-hidden
          />
        );
      })}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-muted-foreground"
        data-testid="gantt-empty"
      >
        {text}
      </div>
    </div>
  );
}

function MonthControls({
  cursor,
  onPrev,
  onNext,
  onToday,
  onSelect,
  yearOptions,
}: {
  cursor: Date;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onSelect: (d: Date) => void;
  yearOptions: number[];
}) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" onClick={onPrev} aria-label="Предыдущий месяц" data-testid="gantt-prev">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <Button variant="outline" size="sm" onClick={onToday} data-testid="gantt-today">
        Сегодня
      </Button>
      <Button variant="outline" size="icon" onClick={onNext} aria-label="Следующий месяц" data-testid="gantt-next">
        <ChevronRight className="h-4 w-4" />
      </Button>
      <Select
        value={String(month)}
        onValueChange={(v) => onSelect(monthStartOf(year, Number(v)))}
      >
        <SelectTrigger className="w-[160px]" data-testid="gantt-month"><SelectValue /></SelectTrigger>
        <SelectContent>
          {MONTH_NAMES_RU.map((name, idx) => (
            <SelectItem key={idx} value={String(idx)}>{name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={String(year)}
        onValueChange={(v) => onSelect(monthStartOf(Number(v), month))}
      >
        <SelectTrigger className="w-[120px]" data-testid="gantt-year"><SelectValue /></SelectTrigger>
        <SelectContent>
          {yearOptions.map((y) => (
            <SelectItem key={y} value={String(y)}>{y}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="ml-auto text-sm text-muted-foreground">
        {MONTH_NAMES_RU[month]} {year}
      </div>
    </div>
  );
}

function GanttLegendBar({
  selectedStageIds,
  stageTitles,
  stageColors,
}: {
  selectedStageIds?: string[];
  stageTitles?: Map<string, string>;
  stageColors?: Map<string, string>;
}) {
  const stageSwatches = (selectedStageIds ?? []).map((id) => {
    const color = stageDisplayColor(
      id,
      stageTitles?.get(id),
      stageColors?.get(id),
    );
    const label = stageTitles?.get(id) ?? id;
    return { id, color, label };
  });
  return (
    <div className="flex flex-wrap items-center gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
      <LegendSwatch color={PHASE_FILLS.mount} label="Монтаж" />
      <LegendSwatch color={PHASE_FILLS.expo} label="Проведение" />
      <LegendSwatch color={PHASE_FILLS.dismantle} label="Демонтаж" />
      {stageSwatches.length > 0 ? (
        <span className="mx-2 h-3 w-px bg-border" aria-hidden />
      ) : null}
      {stageSwatches.map((s) => (
        <LegendSwatch key={s.id} color={s.color} label={s.label} />
      ))}
    </div>
  );
}

export function GanttLegend() {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      <LegendSwatch color={PHASE_FILLS.mount} label="Монтаж" />
      <LegendSwatch color={PHASE_FILLS.expo} label="Проведение" />
      <LegendSwatch color={PHASE_FILLS.dismantle} label="Демонтаж" />
    </div>
  );
}

function LegendSwatch({ color, label, solid }: { color: string; label: string; solid?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className={`h-3 w-4 rounded ${solid ? "" : "border border-border/60"}`}
        style={{ background: color }}
      />
      <span>{label}</span>
    </span>
  );
}

function phaseLabel(key: "mount" | "expo" | "dismantle") {
  return key === "mount" ? "Монтаж" : key === "expo" ? "Проведение" : "Демонтаж";
}

function formatShort(d: Date): string {
  return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

function formatShortRange(from: unknown, to: unknown): string {
  const a = parseDate(from);
  const b = parseDate(to);
  if (!a && !b) return "даты не указаны";
  if (a && !b) return formatShort(a);
  if (!a && b) return formatShort(b);
  return `${formatShort(a!)} — ${formatShort(b!)}`;
}
