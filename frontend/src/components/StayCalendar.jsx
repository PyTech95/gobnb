import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const shortPrice = (v) => (v >= 100000 ? `${Math.round(v / 1000)}k` : v >= 10000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k` : `${Math.round(v)}`);

/** Nights from a to b are all free (b is the check-out morning, not a night). */
export function rangeFree(a, b, unavailable) {
    for (let d = a; d < b; d = addDays(d, 1)) if (unavailable.has(d)) return false;
    return true;
}

/**
 * Easy stay calendar: tap check-in, then check-out.
 * - Booked nights are crossed out; you can still check out on the morning a booking starts.
 * - Shows the nightly price under each free date (weekend price on Fri/Sat when set).
 */
export default function StayCalendar({ checkIn, checkOut, onChange, unavailable = new Set(), price, weekendPrice, prices = {}, months = 2, minNights = 1, showLegend = true, stackMonths = false }) {
    const today = ymd(new Date());
    const [base, setBase] = useState(() => { const d = checkIn ? parse(checkIn) : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
    const [hover, setHover] = useState('');
    const selecting = checkIn && !checkOut;

    const monthsData = useMemo(() => Array.from({ length: months }, (_, i) => {
        const first = new Date(base.getFullYear(), base.getMonth() + i, 1);
        const lead = (first.getDay() + 6) % 7; // Monday first
        const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
        const cells = Array(lead).fill(null).concat(Array.from({ length: count }, (_, k) => ymd(new Date(first.getFullYear(), first.getMonth(), k + 1))));
        return { label: first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), cells };
    }), [base, months]);

    const canCheckOut = (d) => selecting && d > checkIn && rangeFree(checkIn, d, unavailable);
    const pick = (d) => {
        if (selecting && canCheckOut(d)) {
            const nights = Math.round((parse(d) - parse(checkIn)) / 86400000);
            if (nights < minNights) return;
            onChange(checkIn, d);
            return;
        }
        if (d < today || unavailable.has(d)) return;
        onChange(d, '');
    };
    const end = checkOut || (selecting && hover && canCheckOut(hover) ? hover : '');
    const firstMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    return (
        <div className="select-none" data-testid="stay-calendar">
            <div className="flex items-center justify-between mb-2">
                <button type="button" aria-label="Previous month" disabled={base <= firstMonth}
                    onClick={() => setBase(new Date(base.getFullYear(), base.getMonth() - 1, 1))}
                    className="h-9 w-9 min-h-0 rounded-full hover:bg-stone-100 flex items-center justify-center disabled:opacity-25"><ChevronLeft className="h-5 w-5" /></button>
                <p className="text-sm font-medium text-stone-600">
                    {!checkIn ? 'Select your check-in date' : !checkOut ? 'Now select your check-out date' : 'Your dates are selected'}
                </p>
                <button type="button" aria-label="Next month" onClick={() => setBase(new Date(base.getFullYear(), base.getMonth() + 1, 1))}
                    className="h-9 w-9 min-h-0 rounded-full hover:bg-stone-100 flex items-center justify-center"><ChevronRight className="h-5 w-5" /></button>
            </div>
            <div className={`grid gap-6 ${months > 1 && !stackMonths ? 'sm:grid-cols-2' : ''}`}>
                {monthsData.map((m, mi) => (
                    <div key={m.label} className={mi > 0 && !stackMonths ? 'hidden sm:block' : ''}>
                        <p className="text-center font-semibold text-stone-900 mb-2">{m.label}</p>
                        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-stone-500 mb-1">
                            {WEEK.map((w) => <span key={w}>{w}</span>)}
                        </div>
                        <div className="grid grid-cols-7 gap-y-1" onMouseLeave={() => setHover('')}>
                            {m.cells.map((d, i) => {
                                if (!d) return <span key={`e${i}`} />;
                                const past = d < today;
                                const booked = unavailable.has(d);
                                const isStart = d === checkIn;
                                const isEnd = d === end;
                                const inRange = checkIn && end && d > checkIn && d < end;
                                const checkoutOnly = booked && canCheckOut(d);
                                const blocked = past || (booked && !checkoutOnly) || (selecting && d > checkIn && !canCheckOut(d) && !booked);
                                const dow = parse(d).getDay();
                                const p = prices[d] ?? (weekendPrice && (dow === 5 || dow === 6) ? weekendPrice : price);
                                return (
                                    <div key={d} className={`relative h-12 ${inRange ? 'bg-orange-50' : ''} ${isStart && end ? 'bg-gradient-to-r from-transparent from-50% to-orange-50 to-50%' : ''} ${isEnd && checkIn ? 'bg-gradient-to-l from-transparent from-50% to-orange-50 to-50%' : ''}`}>
                                        <button type="button" disabled={blocked && !isStart} onClick={() => pick(d)} onMouseEnter={() => setHover(d)}
                                            data-testid={`day-${d}`} aria-label={`${d}${booked ? ' booked' : ''}`}
                                            className={`mx-auto h-12 w-12 min-h-0 rounded-full flex flex-col items-center justify-center text-sm transition-colors
                                                ${isStart || isEnd ? 'bg-stone-900 text-white font-semibold' : ''}
                                                ${!isStart && !isEnd && !blocked ? 'hover:ring-2 hover:ring-stone-900 text-stone-900' : ''}
                                                ${booked && !checkoutOnly && !past ? 'text-stone-300 line-through' : ''}
                                                ${past ? 'text-stone-300' : ''}
                                                ${blocked && !booked && !past ? 'text-stone-300' : ''}
                                                ${d === today && !isStart && !isEnd ? 'font-bold' : ''}`}>
                                            <span className="leading-none">{parse(d).getDate()}</span>
                                            {!past && !booked && p && !(blocked && !isStart) && (
                                                <span className={`text-[9px] leading-none mt-1 ${isStart || isEnd ? 'text-white/80' : 'text-stone-400'}`}>₹{shortPrice(p)}</span>
                                            )}
                                            {checkoutOnly && <span className="text-[8px] leading-none mt-1 text-stone-500 no-underline">out</span>}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
            {showLegend && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-stone-500">
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-stone-900" />Your dates</span>
                <span className="flex items-center gap-1.5"><span className="line-through text-stone-300 font-semibold">12</span>Booked</span>
                <span className="flex items-center gap-1.5"><span className="text-stone-400">₹</span>Price per night</span>
                {(checkIn || checkOut) && <button type="button" onClick={() => onChange('', '')} className="ml-auto underline font-semibold text-stone-800">Clear dates</button>}
            </div>}
        </div>
    );
}
