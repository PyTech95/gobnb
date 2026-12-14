import React, { useEffect, useState } from 'react';
import { MapPin, Sparkles, ArrowUpDown } from 'lucide-react';
import { api } from '../../lib/api';
import { fmtRange } from './SmartSearch';

export const SORTS = [
    { v: '', label: 'Recommended' },
    { v: 'price_asc', label: 'Price: low to high' },
    { v: 'price_desc', label: 'Price: high to low' },
    { v: 'rating', label: 'Top rated' },
    { v: 'newest', label: 'Newest' },
];

/** "12 stays in Jaipur · 14 – 16 Dec · 2 guests" with sort and a "did you mean" note. */
export function ResultsHeader({ count, params, correctedTo, onSort, onClear }) {
    const bits = [params.check_in && params.check_out ? fmtRange(params.check_in, params.check_out) : '', params.guests ? `${params.guests} guest${params.guests > 1 ? 's' : ''}` : ''].filter(Boolean);
    return (
        <div className="mb-5" data-testid="results-header">
            {correctedTo && correctedTo.toLowerCase() !== (params.location || '').toLowerCase() && (
                <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-sm text-amber-900" data-testid="did-you-mean">
                    <Sparkles className="h-4 w-4" />Showing stays in <b>{correctedTo}</b> for “{params.location}”
                </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg md:text-xl font-bold text-stone-900">
                        {count} stay{count === 1 ? '' : 's'}{params.location ? ` in ${correctedTo || params.location}` : ''}
                    </h2>
                    {bits.length > 0 && <p className="text-sm text-stone-500">{bits.join(' · ')}</p>}
                </div>
                <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 rounded-full border border-stone-300 pl-3 pr-1 py-1 text-sm hover:border-stone-900">
                        <ArrowUpDown className="h-4 w-4 text-stone-500" />
                        <select value={params.filters?.sort || ''} onChange={(e) => onSort(e.target.value)} data-testid="sort-select"
                            className="bg-transparent pr-2 py-1 focus:outline-none font-medium">
                            {SORTS.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
                        </select>
                    </label>
                    <button className="text-sm font-semibold underline" onClick={onClear}>Clear</button>
                </div>
            </div>
        </div>
    );
}

/** Nothing found: suggest nearby places in the same state (MakeMyTrip-style). */
export function NearbyHint({ location, onPick }) {
    const [data, setData] = useState(null);
    useEffect(() => {
        let live = true;
        if (!location) { setData(null); return undefined; }
        api.get('/search/nearby', { params: { location } }).then((r) => { if (live) setData(r.data); }).catch(() => {});
        return () => { live = false; };
    }, [location]);
    if (!data?.place || (!data.nearby?.length && !data.state_count)) return null;
    return (
        <div className="mt-6 mx-auto max-w-lg rounded-2xl border border-stone-200 p-5 text-left" data-testid="nearby-hint">
            <p className="font-semibold text-stone-900">No stays in {data.place} yet. Try nearby places in {data.state}:</p>
            <div className="mt-3 flex flex-wrap gap-2">
                {data.nearby.map((n) => (
                    <button key={n.name} onClick={() => onPick(n.name)} className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1.5 text-sm hover:border-stone-900">
                        <MapPin className="h-3.5 w-3.5 text-primary" />{n.name} <span className="text-stone-500">({n.count})</span>
                    </button>
                ))}
                {data.state_count > 0 && (
                    <button onClick={() => onPick(data.state)} className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 text-white px-3 py-1.5 text-sm">
                        All of {data.state} ({data.state_count})
                    </button>
                )}
            </div>
        </div>
    );
}
