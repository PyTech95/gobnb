import React from 'react';
import { Zap } from 'lucide-react';
import { TOGGLE_FILTERS } from '../../hooks/usePropertySearch';

/** One-tap filter chips above results (MakeMyTrip / OYO style): Couple friendly, Local ID, Free cancellation… */
export default function QuickFilterChips({ filters = {}, onChange, className = '' }) {
    const chips = [{ key: 'instant_book', label: 'Instant Book', icon: Zap }, ...TOGGLE_FILTERS];
    return (
        <div className={`flex gap-2 overflow-x-auto no-scrollbar ${className}`} data-testid="quick-filters">
            {chips.map(({ key, label, emoji, icon: Icon }) => {
                const on = !!filters[key];
                return (
                    <button key={key} type="button" onClick={() => onChange({ ...filters, [key]: !on })} aria-pressed={on}
                        className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition !min-h-0
                            ${on ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-700 border-stone-300 hover:border-stone-900'}`}
                        data-testid={`chip-${key}`}>
                        {Icon ? <Icon className={`h-4 w-4 ${on ? '' : 'text-primary'}`} /> : <span>{emoji}</span>}{label}
                    </button>
                );
            })}
        </div>
    );
}
