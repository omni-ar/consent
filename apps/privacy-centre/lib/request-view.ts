import { STAGES, type RightsRequest } from "@consent/contracts";
import {
  REAL_DAY_SECONDS,
  clockState,
  dayCells,
  dayOf,
  type ClockState,
} from "@consent/legal-clock";
import type { CellView } from "../components/LegalClock";
import type { StampView } from "../components/StageStamps";
import { copy, formatDate, formatTime, type Locale } from "./i18n";

const IST = "Asia/Kolkata";

export interface RequestView {
  requestId: string;
  title: string;
  statement: string;
  /** Short state for lists and the clock: "19 of 30 days left". */
  status: string;
  latestStage: string;
  received: string;
  due: string;
  periodNote: string;
  clock: ClockState;
  cells: CellView[];
  stamps: StampView[];
  simulated: string | null;
}

function intl(locale: Locale) {
  return locale === "hi" ? "hi-IN" : "en-IN";
}

function stamp(iso: string, locale: Locale) {
  return `${formatDate(iso, locale)}, ${formatTime(iso, locale)}`;
}

/**
 * Everything the tracker shows, as plain strings and cells, computed on the
 * server from a RightsRequest and an injected `now`. Pure, so it's tested
 * without a browser; the components only lay it out.
 */
export function requestView(
  r: RightsRequest,
  now: Date,
  locale: Locale,
): RequestView {
  const t = copy[locale];
  const closedAt = r.stages.find((s) => s.stage === "closed")?.at ?? null;
  const input = {
    receivedAt: r.receivedAt,
    periodDays: r.periodDays,
    legalDaySeconds: r.legalDaySeconds,
    closedAt,
  };
  const clock = clockState(input, now);
  const simulated = r.legalDaySeconds !== REAL_DAY_SECONDS;
  // The deadline is the instant day `periodDays` ends (midnight IST), so the
  // date people need is that last day, not the next one.
  const lastDay = new Date(Date.parse(clock.deadlineAt) - 1).toISOString();
  const dueText = simulated
    ? stamp(clock.deadlineAt, locale)
    : formatDate(lastDay, locale);

  const status = clock.closed
    ? t.closedOnDay(clock.dayNumber, r.periodDays)
    : clock.overdue
      ? t.daysLate(clock.daysOverdue)
      : t.daysLeft(clock.daysLeft, r.periodDays);

  let statement: string;
  if (clock.closed && r.outcome) {
    statement = t.statementErased(
      r.outcome.erased.length,
      r.outcome.retained.length,
    );
  } else if (clock.closed) {
    statement = t.statementClosed(clock.dayNumber, r.periodDays);
  } else if (clock.overdue) {
    statement = t.statementLate(clock.daysOverdue, dueText);
  } else {
    statement = t.statementOpen(clock.dayNumber, r.periodDays, dueText);
  }

  const month = new Intl.DateTimeFormat(intl(locale), {
    month: "short",
    timeZone: IST,
  });
  const dayNum = new Intl.DateTimeFormat(intl(locale), {
    day: "numeric",
    timeZone: IST,
  });
  const weekday = new Intl.DateTimeFormat(intl(locale), {
    weekday: "narrow",
    timeZone: IST,
  });
  let lastMonth = "";
  const cells: CellView[] = dayCells(input, r.stages, now).map((c) => {
    const d = new Date(c.startsAt);
    let monthLabel: string | null = null;
    if (!simulated) {
      const m = month.format(d);
      if (m !== lastMonth) monthLabel = m;
      lastMonth = m;
    }
    return {
      day: c.day,
      state: c.state,
      isDeadline: c.isDeadline,
      stages: c.stages,
      num: simulated ? String(c.day) : dayNum.format(d),
      month: monthLabel,
      weekday: simulated ? "" : weekday.format(d),
    };
  });

  const byStage = new Map(r.stages.map((s) => [s.stage, s.at]));
  const stamps: StampView[] = STAGES.map((stage) => {
    const at = byStage.get(stage);
    if (!at)
      return { stage, label: t.stage[stage], done: false, detail: t.notYet };
    const day = dayOf(input, at);
    const when = simulated ? formatTime(at, locale) : formatDate(at, locale);
    return {
      stage,
      label: t.stage[stage],
      done: true,
      // Day 0 is the day of receipt: the date says it all.
      detail: day > 0 ? `${when} · ${t.dayN(day)}` : when,
    };
  });

  const last = r.stages[r.stages.length - 1];
  return {
    requestId: r.requestId,
    title: t.requestTitle[r.type],
    statement,
    status,
    latestStage: last ? t.stage[last.stage] : "",
    received: stamp(r.receivedAt, locale),
    due: `${t.dueLabel} ${dueText}`,
    periodNote:
      r.type === "grievance"
        ? t.periodGrievance(r.periodDays)
        : t.periodOther(r.periodDays),
    clock,
    cells,
    stamps,
    simulated: simulated ? t.simulated(r.legalDaySeconds) : null,
  };
}
