import React, { useMemo } from 'react';
import { CalendarRange } from 'lucide-react';
import { formatINR } from '../../lib/api';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shift = (s, n) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return ymd(d); };
const nice = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/**
 * "Flexible dates? Save ₹X" (MakeMyTrip / Agoda fare calendar idea): same number of nights moved up to
 * 3 days earlier or later, only when every night is free and the stay is cheaper.
 */
export default function FlexibleDates({ checkIn, nights, unavailable, priceOf, currentTotal, onPick }) {
  const options = useMemo(() => {
    if (!checkIn || !nights || !currentTotal) return [];
    const today = ymd(new Date());
    const out = [];
    for (let s = -3; s <= 3; s += 1) {
      if (s === 0) continue;
      const start = shift(checkIn, s);
      if (start < today) continue;
      let total = 0; let free = true;
      for (let i = 0; i < nights; i += 1) {
        const d = shift(start, i);
        if (unavailable.has(d)) { free = false; break; }
        total += priceOf(d);
      }
      if (free && total < currentTotal - 1) out.push({ start, end: shift(start, nights), save: currentTotal - total });
    }
    return out.sort((a, b) => b.save - a.save).slice(0, 2);
  }, [checkIn, nights, unavailable, priceOf, currentTotal]);

  if (!options.length) return null;
  return (
    <div className="mt-3 rounded-xl bg-sky-50 border border-sky-200 p-3" data-testid="flexible-dates">
      <p className="text-xs font-semibold text-sky-900 flex items-center gap-1.5 mb-2"><CalendarRange className="h-4 w-4" />Flexible? Cheaper dates nearby</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.start} type="button" onClick={() => onPick(o.start, o.end)}
            className="rounded-full bg-white border border-sky-300 px-3 py-1.5 text-xs font-medium text-sky-900 hover:border-sky-600 !min-h-0">
            {nice(o.start)} – {nice(o.end)} · <b className="text-emerald-700">save {formatINR(o.save)}</b>
          </button>
        ))}
      </div>
    </div>
  );
}
