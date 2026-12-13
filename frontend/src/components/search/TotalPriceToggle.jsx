import React from 'react';
import useTotalPrice from '../../hooks/useTotalPrice';

/** "Show total price" switch above results: cards then include the GoBnB service fee (and all nights when dates are set). */
export default function TotalPriceToggle({ className = '' }) {
    const [on, set] = useTotalPrice();
    return (
        <label className={`inline-flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 cursor-pointer select-none ${className}`} data-testid="total-price-toggle">
            <span className="text-sm">
                <span className="font-semibold text-stone-900">Show total price</span>
                <span className="block text-xs text-stone-500">Includes all fees, before taxes</span>
            </span>
            <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)}
                className={`relative h-7 w-12 rounded-full transition !min-h-0 ${on ? 'bg-stone-900' : 'bg-stone-300'}`}>
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? 'left-[1.4rem]' : 'left-0.5'}`} />
            </button>
        </label>
    );
}
