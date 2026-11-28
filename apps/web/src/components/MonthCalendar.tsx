'use client';

import { useMemo, useState } from 'react';

export interface CalendarRange { from: string; to: string; kind?: 'taken' | 'blocked' | 'stay' }

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(`${s}T00:00:00Z`);
const add = (s: string, n: number) => iso(new Date(parse(s).getTime() + n * DAY));

/**
 * Month grid for nightly stays. A night "d" is unavailable when some range has from <= d < to (the check-out
 * morning itself is free, so back-to-back stays show correctly). Dates are calendar dates in Lebanon.
 */
export function MonthCalendar({
  locale, ranges, today, checkIn, checkOut, onPick, months = 2, labels,
}: {
  locale: string; ranges: CalendarRange[]; today: string; checkIn?: string; checkOut?: string; onPick?: (day: string) => void; months?: number;
  labels: { previous: string; next: string; taken: string; selected: string; legendTaken: string; legendSelected: string };
}) {
  const [offset, setOffset] = useState(0);
  const taken = useMemo(() => {
    const set = new Map<string, CalendarRange['kind']>();
    for (const r of ranges) for (let d = r.from; d < r.to; d = add(d, 1)) set.set(d, r.kind ?? 'taken');
    return set;
  }, [ranges]);
  const startMonth = new Date(Date.UTC(parse(today).getUTCFullYear(), parse(today).getUTCMonth() + offset, 1));
  const monthFmt = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-LB' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const dayFmt = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-LB' : 'en-GB', { weekday: 'narrow', timeZone: 'UTC' });
  const fullFmt = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-LB' : 'en-GB', { dateStyle: 'full', timeZone: 'UTC' });
  // Week starts on Monday; 2026-11-30 is a Monday, used only to name the columns.
  const weekdays = Array.from({ length: 7 }, (_, i) => dayFmt.format(new Date(Date.UTC(2026, 10, 30 + i))));
  const inSel = (d: string) => !!checkIn && !!checkOut && d >= checkIn && d < checkOut;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <button type="button" className="min-h-10 rounded-full border border-[var(--border)] px-3 text-sm disabled:opacity-40" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - 1))} aria-label={labels.previous}>‹</button>
        <button type="button" className="min-h-10 rounded-full border border-[var(--border)] px-3 text-sm disabled:opacity-40" disabled={offset >= 11} onClick={() => setOffset((o) => o + 1)} aria-label={labels.next}>›</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: months }, (_, m) => {
          const first = new Date(Date.UTC(startMonth.getUTCFullYear(), startMonth.getUTCMonth() + m, 1));
          const lead = (first.getUTCDay() + 6) % 7; // Monday-first
          const daysIn = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
          const cells: Array<string | null> = [...Array.from({ length: lead }, () => null), ...Array.from({ length: daysIn }, (_, i) => iso(new Date(first.getTime() + i * DAY)))];
          return (
            <div key={m} className="min-w-0">
              <p className="mb-1 text-center text-sm font-semibold">{monthFmt.format(first)}</p>
              <div role="grid" aria-label={monthFmt.format(first)} className="grid grid-cols-7 gap-0.5 text-center text-xs">
                {weekdays.map((w, i) => <span key={i} role="columnheader" className="py-1 text-[var(--muted)]">{w}</span>)}
                {cells.map((d, i) => {
                  if (!d) return <span key={`e${i}`} />;
                  const past = d < today;
                  const t = taken.get(d);
                  const isStart = d === checkIn;
                  const isEnd = d === checkOut;
                  const sel = inSel(d) || isEnd;
                  const disabled = past || (!!t && !onPick) || (!!t && !isEnd && !(checkIn && !checkOut && d > checkIn && !t));
                  const cls = isStart || isEnd
                    ? 'bg-[var(--brand)] text-[var(--on-brand)] font-bold'
                    : sel ? 'bg-[color-mix(in_srgb,var(--brand)_22%,transparent)] font-semibold'
                    : t === 'blocked' ? 'bg-[var(--surface-2)] text-[var(--muted)] line-through'
                    : t ? 'bg-red-500/15 text-[var(--muted)] line-through'
                    : past ? 'text-[var(--muted)] opacity-50' : 'hover:bg-[var(--surface-2)]';
                  const label = `${fullFmt.format(parse(d))}${t ? `, ${labels.taken}` : ''}${sel || isStart ? `, ${labels.selected}` : ''}`;
                  return onPick && !past && (!t || isEnd || (checkIn && !checkOut && d > checkIn)) ? (
                    <button key={d} type="button" role="gridcell" aria-label={label} aria-pressed={isStart || sel} onClick={() => onPick(d)} className={`min-h-9 rounded-md tabular-nums ${cls}`}>{parse(d).getUTCDate()}</button>
                  ) : (
                    <span key={d} role="gridcell" aria-label={label} aria-disabled={disabled || undefined} className={`flex min-h-9 items-center justify-center rounded-md tabular-nums ${cls}`}>{parse(d).getUTCDate()}</span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-3 text-xs text-[var(--muted)]">
        <span><span aria-hidden="true" className="me-1 inline-block h-3 w-3 rounded-sm bg-red-500/15 align-middle" />{labels.legendTaken}</span>
        <span><span aria-hidden="true" className="me-1 inline-block h-3 w-3 rounded-sm bg-[var(--brand)] align-middle" />{labels.legendSelected}</span>
      </p>
    </div>
  );
}
