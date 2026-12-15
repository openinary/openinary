// Days as `YYYY-MM-DD` strings: a day has no time and no zone, so none can
// move it. The maths runs in UTC, where every day lasts 24 hours.

export interface DateRange {
  /** The first day, `YYYY-MM-DD`. */
  start: string;
  /** The last day, included. The same as `start` for one day. */
  end: string;
}

const DAY = 86_400_000;
const at = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const of = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Is it a real day? `2026-02-30` is not. */
export const isDay = (day: string) => /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(at(day)) && of(at(day)) === day;

/** Today where the reader is. `toISOString()` would give the day in London. */
export function today(now = new Date()) {
  const pad = (n: number, size = 2) => String(n).padStart(size, "0");
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const addDays = (day: string, n: number) => of(at(day) + n * DAY);

/** One month after 31 January is 28 February, not 3 March. */
export function addMonths(day: string, n: number) {
  const d = new Date(at(day));
  const wanted = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(wanted, last));
  return of(d.getTime());
}

export const startOfMonth = (day: string) => `${day.slice(0, 8)}01`;
export const endOfMonth = (day: string) => addDays(addMonths(startOfMonth(day), 1), -1);

/** The first day of its week. `weekStart` is 0 for Sunday to 6 for Saturday. */
export const startOfWeek = (day: string, weekStart: number) => addDays(day, -((new Date(at(day)).getUTCDay() - weekStart + 7) % 7));

/** Six weeks of seven days around a month: always six, so the popup keeps its height. */
export function monthGrid(day: string, weekStart: number) {
  const first = startOfWeek(startOfMonth(day), weekStart);
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
}

/** The nearest day inside the limits. */
export const clampDay = (day: string, min?: string, max?: string) => (min && day < min ? min : max && day > max ? max : day);

/** The part of a range inside the limits, or null when nothing is left. */
export function clampRange({ start, end }: DateRange, min?: string, max?: string): DateRange | null {
  const range = { start: min && start < min ? min : start, end: max && end > max ? max : end };
  return range.start <= range.end ? range : null;
}

// Where the week does not start on a Monday, for a browser without getWeekInfo.
const SUNDAY = /^(US|CA|MX|BR|AR|CO|PE|VE|JP|KR|TW|HK|IL|IN|ID|PH|TH|ZA|SA|SG)$/;
const SATURDAY = /^(AE|AF|BH|DZ|EG|IQ|IR|JO|KW|LY|OM|QA|SD|SY)$/;

/** 0 for Sunday to 6 for Saturday: the day a week starts on there. */
export function weekStart(locale: string) {
  const l = new Intl.Locale(locale).maximize() as Intl.Locale & { getWeekInfo?: () => { firstDay: number } };
  if (l.getWeekInfo) return l.getWeekInfo().firstDay % 7;
  return SUNDAY.test(l.region ?? "") ? 0 : SATURDAY.test(l.region ?? "") ? 6 : 1;
}

/** The popup leaves the page for the end of `<body>`: its language says which way it reads. */
export const direction = (locale: string) => (/^(ar|dv|fa|he|iw|ku-Arab|ps|ur|yi)\b/.test(locale) ? "rtl" : "ltr");

/** One day in words, in the locale. */
export const formatDay = (day: string, locale: string, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) =>
  new Intl.DateTimeFormat(locale, { ...options, calendar: "gregory", timeZone: "UTC" }).format(at(day));

/** A range in words, without repeating the month or the year they share. */
export const formatRange = ({ start, end }: DateRange, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", calendar: "gregory", timeZone: "UTC" })
    .formatRange(at(start), at(end))
    // Browsers and Node disagree on the spaces around the dash: ours is the same everywhere.
    .replace(/\s*\u2013\s*/, " - ");
