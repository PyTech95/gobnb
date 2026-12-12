import React, { useEffect, useState } from 'react';
import { Sparkles, TrendingUp, TrendingDown, CalendarHeart } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '../../lib/api';

/*
 * "Use GoBnB AI Pricing" tick box with min/max price and a live preview of the
 * next 60 days: average price, festivals coming up and why prices change.
 * Used in the listing wizard (Pricing step) and on the host Calendar & pricing page.
 *
 * value: { ai_pricing, ai_min_price, ai_max_price }   onChange(partial)
 */
export const AI_PRICING_LABEL = 'Use GoBnB AI Pricing (Sets Automatic Pricing as per Demand for more bookings)';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const niceDate = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const niceRange = (a, b) => (a === b ? niceDate(a) : `${niceDate(a)} – ${niceDate(b)}`);

export default function AiPricingBox({ price, weekendPrice, location, propertyId, value, onChange, compact = false }) {
    const on = !!value.ai_pricing;
    const base = Number(price) || 0;
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const minDefault = base ? Math.round(base * 0.8) : '';
    const maxDefault = base ? Math.round(Math.max(base, Number(weekendPrice) || 0) * 1.5) : '';
    const lo = Number(value.ai_min_price) || 0;
    const hi = Number(value.ai_max_price) || 0;
    let boundsError = '';
    if (on && base) {
        if (lo && lo < 100) boundsError = 'Minimum price must be at least ₹100.';
        else if (lo && lo > base) boundsError = 'Minimum price can\'t be more than your base price.';
        else if (hi && hi < base) boundsError = 'Maximum price can\'t be less than your base price.';
    }

    useEffect(() => {
        if (!on || !base || boundsError) { setPreview(null); return undefined; }
        let alive = true;
        const t = setTimeout(async () => {
            setLoading(true); setError('');
            try {
                const { data } = await api.post('/host/ai-pricing/preview', {
                    price_per_night: base, weekend_price: Number(weekendPrice) || null, location: location || '',
                    ai_min_price: lo || null, ai_max_price: hi || null, property_id: propertyId || null, days: 60,
                });
                if (alive) setPreview(data);
            } catch (e) {
                if (alive) setError(e?.response?.data?.detail || 'Could not load the price preview');
            } finally {
                if (alive) setLoading(false);
            }
        }, 500);
        return () => { alive = false; clearTimeout(t); };
    }, [on, base, weekendPrice, location, lo, hi, propertyId, boundsError]);

    return (
        <div className={`rounded-xl border-2 ${on ? 'border-primary bg-primary/5' : 'border-stone-200 bg-white'} p-4`} data-testid="ai-pricing-box">
            <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 accent-primary shrink-0"
                    checked={on}
                    onChange={(e) => onChange({ ai_pricing: e.target.checked })}
                    data-testid="ai-pricing-checkbox"
                />
                <span>
                    <span className="flex items-center gap-1.5 font-semibold text-stone-900">
                        <Sparkles className="h-4 w-4 text-primary" /> {AI_PRICING_LABEL}
                    </span>
                    {!compact && (
                        <span className="block text-sm text-stone-600 mt-1">
                            Your price goes up on festivals, weekends, peak season and when many guests search your city,
                            and comes down a little to fill empty nights. It always stays between your minimum and maximum.
                            Prices you set for a date in your calendar always win.
                        </span>
                    )}
                </span>
            </label>

            {on && (
                <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <Label>Minimum price (₹)</Label>
                            <Input type="number" min="100" inputMode="numeric" placeholder={minDefault ? `${minDefault} (suggested)` : 'e.g. 4000'}
                                value={value.ai_min_price ?? ''} onChange={(e) => onChange({ ai_min_price: e.target.value })} data-testid="ai-min-price" />
                        </div>
                        <div>
                            <Label>Maximum price (₹)</Label>
                            <Input type="number" min="100" inputMode="numeric" placeholder={maxDefault ? `${maxDefault} (suggested)` : 'e.g. 9000'}
                                value={value.ai_max_price ?? ''} onChange={(e) => onChange({ ai_max_price: e.target.value })} data-testid="ai-max-price" />
                        </div>
                    </div>
                    {!lo && !hi && base > 0 && (
                        <p className="text-xs text-stone-500">Left empty, we use {inr(minDefault)} – {inr(maxDefault)} (80% to 150% of your price).</p>
                    )}
                    {boundsError && <p className="text-sm text-red-600">{boundsError}</p>}
                    {!base && <p className="text-sm text-stone-500">Enter your price per night to see what AI Pricing will charge.</p>}
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    {loading && !preview && <div className="h-24 rounded-lg bg-stone-100 animate-pulse" />}

                    {preview && (
                        <div className={`space-y-3 ${loading ? 'opacity-60' : ''}`} data-testid="ai-pricing-preview">
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <div className="rounded-lg bg-white border p-2">
                                    <div className="text-xs text-stone-500">Average next 60 days</div>
                                    <div className="font-bold text-stone-900">{inr(preview.average)}</div>
                                    <div className={`text-xs font-medium ${preview.average_change_percent >= 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                        {preview.average_change_percent >= 0 ? '+' : ''}{preview.average_change_percent}% vs your price
                                    </div>
                                </div>
                                <div className="rounded-lg bg-white border p-2">
                                    <div className="text-xs text-stone-500">Lowest night</div>
                                    <div className="font-bold text-stone-900">{inr(preview.lowest)}</div>
                                </div>
                                <div className="rounded-lg bg-white border p-2">
                                    <div className="text-xs text-stone-500">Highest night</div>
                                    <div className="font-bold text-stone-900">{inr(preview.highest)}</div>
                                </div>
                            </div>

                            {preview.events?.length > 0 && (
                                <div>
                                    <p className="text-sm font-semibold text-stone-800 flex items-center gap-1.5 mb-1.5">
                                        <CalendarHeart className="h-4 w-4 text-primary" /> Festivals & holidays coming up{preview.city ? ` in ${preview.city}` : ''}
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {preview.events.slice(0, 6).map((ev) => (
                                            <span key={ev.name + ev.from} className="text-xs rounded-full bg-white border px-2.5 py-1">
                                                {ev.name} · {niceRange(ev.from, ev.to)} · <b className="text-emerald-700">+{ev.percent}%</b>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {preview.highlights?.length > 0 && (
                                <div>
                                    <p className="text-sm font-semibold text-stone-800 mb-1.5">Why prices change</p>
                                    <ul className="space-y-1.5">
                                        {preview.highlights.map((h) => (
                                            <li key={h.date} className="flex items-start gap-2 text-sm">
                                                {h.percent > 0 ? <TrendingUp className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" /> : <TrendingDown className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />}
                                                <span><b>{niceDate(h.date)}: {inr(h.price)}</b> <span className="text-stone-600">· {h.note}</span></span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <p className="text-xs text-stone-500">
                                {preview.city_searches_14d > 0 ? `${preview.city_searches_14d} guest searches for ${preview.city} in the last 14 days. ` : ''}
                                Prices update by themselves every day. You can turn this off any time.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
