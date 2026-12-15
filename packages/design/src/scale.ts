// The numbers of a chart: round ticks, which dates to write, how to write them.

/** 0 and a few round steps up to at least `max`. `whole` keeps counts from showing halves. */
export function ticks(max: number, { count = 4, whole = false } = {}) {
  if (!(max > 0) || !Number.isFinite(max)) return [0, 1];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  // The margin: 0.3 / 0.1 is 2.9999999999999996.
  let step = [1, 2, 2.5, 5, 10].find((m) => m * power >= raw - raw * 1e-9)! * power;
  if (whole) step = step < 1 ? 1 : Math.ceil(step);
  const steps = Math.ceil(max / step - 1e-9);
  return Array.from({ length: steps + 1 }, (_, i) => Number((i * step).toPrecision(12)));
}

/** Which of `n` buckets get a date under them: all up to seven, then five spread out, both ends included. */
export function labelled(n: number, most = 7, spread = 5) {
  if (n <= most) return Array.from({ length: n }, (_, i) => i);
  return Array.from({ length: spread }, (_, k) => Math.round((k * (n - 1)) / (spread - 1)));
}

/** The start of a bucket: `2026-12` for a month, `2026-12-15` for a day, `2026-12-15T14:00` for an hour. */
export function formatBucket(date: string, locale: string, long = false) {
  const options: Intl.DateTimeFormatOptions =
    date.length <= 7
      ? { month: long ? "long" : "short", year: long ? "numeric" : undefined }
      : date.length <= 10
        ? { month: "short", day: "numeric", weekday: long ? "short" : undefined }
        : { hour: "numeric", minute: "2-digit", ...(long && { month: "short", day: "numeric" }) };
  const iso = date.length <= 7 ? `${date}-01` : date;
  const at = Date.parse(iso.length <= 10 ? `${iso}T00:00Z` : `${iso.slice(0, 16)}Z`);
  // A bucket is written as it was sent: the zone was chosen when the data was grouped.
  return Number.isNaN(at) ? date : new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(at);
}

/** A value with every digit, and the short form the axis uses from 1,000. */
export function numbers(locale: string, format: Intl.NumberFormatOptions = {}) {
  const full = new Intl.NumberFormat(locale, format);
  // $500 on the axis, $500.00 as a value.
  const round = new Intl.NumberFormat(locale, { ...format, trailingZeroDisplay: "stripIfInteger" } as Intl.NumberFormatOptions);
  const short = new Intl.NumberFormat(locale, { ...format, notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 });
  return { full: (v: number) => full.format(v), axis: (v: number, top: number) => (top >= 1_000 ? short : round).format(v) };
}
