import React from 'react';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Sun, Wallet } from 'lucide-react';

// Host options for "Pay 25% now, rest at property" and "Day use" (hourly day stay).
// `value` is the listing form, `onChange(patch)` merges the patch.
export default function StayOptionsFields({ value, onChange, basePrice }) {
    const v = value || {};
    const [from, to] = String(v.day_use_hours || '11:00-17:00').split('-');
    const setHours = (a, b) => onChange({ day_use_hours: `${a || '11:00'}-${b || '17:00'}` });
    const suggested = basePrice ? Math.max(100, Math.round((Number(basePrice) * 0.55) / 50) * 50) : null;

    return (
        <div className="space-y-3" data-testid="stay-options">
            <div className="flex items-start justify-between gap-3 p-3 bg-stone-50 rounded-lg">
                <div className="flex gap-3">
                    <Wallet className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                    <div>
                        <p className="font-medium text-sm">Pay at property</p>
                        <p className="text-xs text-stone-500">Guests can pay 25% online to confirm and the rest to you at check-in. More bookings from guests who don't want to pay everything upfront.</p>
                    </div>
                </div>
                <Switch checked={!!v.part_payment} onCheckedChange={(c) => onChange({ part_payment: c })} data-testid="opt-part-payment" />
            </div>

            <div className="p-3 bg-stone-50 rounded-lg space-y-3">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex gap-3">
                        <Sun className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                        <div>
                            <p className="font-medium text-sm">Day use</p>
                            <p className="text-xs text-stone-500">Rent the place for a few hours during the day (no night stay). Popular for rest stops, meetings and pool days.</p>
                        </div>
                    </div>
                    <Switch checked={!!v.day_use} onCheckedChange={(c) => onChange({ day_use: c, ...(c && !v.day_use_price && suggested ? { day_use_price: suggested } : {}) })} data-testid="opt-day-use" />
                </div>
                {v.day_use && (
                    <div className="grid grid-cols-3 gap-2 pl-8">
                        <label className="text-xs text-stone-600 col-span-3 sm:col-span-1">
                            Day price (₹)
                            <Input type="number" min="100" value={v.day_use_price || ''} data-testid="opt-day-use-price"
                                onChange={(e) => onChange({ day_use_price: e.target.value ? parseInt(e.target.value, 10) : null })} />
                        </label>
                        <label className="text-xs text-stone-600">
                            From
                            <Input type="time" value={from} onChange={(e) => setHours(e.target.value, to)} />
                        </label>
                        <label className="text-xs text-stone-600">
                            To
                            <Input type="time" value={to} onChange={(e) => setHours(from, e.target.value)} />
                        </label>
                        {suggested && <p className="col-span-3 text-[11px] text-stone-500">Tip: most hosts charge about half the night price, around ₹{suggested.toLocaleString('en-IN')}.</p>}
                    </div>
                )}
            </div>
        </div>
    );
}
