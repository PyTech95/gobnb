import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { ChevronLeft, ChevronRight, Lock, Unlock, IndianRupee, X, RotateCcw, Users, CalendarDays, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { API } from '../../lib/config';
import AiPricingBox from '../../components/host/AiPricingBox';

/*
 * Host calendar: every night of a listing at a glance, saved on the server.
 * - Green = booked, amber = request waiting for you, grey = blocked by you,
 *   striped = booked on another site (iCal). Price per night under each date.
 * - Tap the first and last night to select, then Block / Open / Set price.
 * - Tap a booking to see it, and accept or decline a request.
 */

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => new Date(`${s}T00:00:00`);
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const niceDate = (s) => parse(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });

const STYLE = {
    free: 'bg-white border-stone-200 hover:border-stone-900',
    booked: 'bg-emerald-50 border-emerald-300 hover:border-emerald-600',
    request: 'bg-amber-50 border-amber-300 hover:border-amber-600',
    blocked: 'bg-stone-200 border-stone-300 hover:border-stone-700',
    other_site: 'border-stone-300 hover:border-stone-700 bg-[repeating-linear-gradient(135deg,#f5f5f4_0,#f5f5f4_6px,#e7e5e4_6px,#e7e5e4_12px)]',
};

function Legend() {
    const item = (cls, label) => (
        <span className="flex items-center gap-1.5"><span className={`w-3.5 h-3.5 rounded border ${cls}`} />{label}</span>
    );
    return (
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-stone-600" data-testid="calendar-legend">
            {item(STYLE.free, 'Open for booking')}
            {item(STYLE.booked, 'Booked')}
            {item(STYLE.request, 'Request: needs your reply')}
            {item(STYLE.blocked, 'Blocked by you')}
            {item(STYLE.other_site, 'Booked on another site')}
            <span className="flex items-center gap-1.5"><span className="text-orange-600 font-semibold">₹</span>Your special price</span>
            <span className="flex items-center gap-1.5"><span className="text-emerald-700 font-semibold">▲%</span>AI Pricing change (tap a date for the reason)</span>
        </div>
    );
}

function AiPricingPanel({ pid, property, onSaved }) {
    const [value, setValue] = useState({ ai_pricing: false, ai_min_price: '', ai_max_price: '' });
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (property) setValue({ ai_pricing: !!property.ai_pricing, ai_min_price: property.ai_min_price ?? '', ai_max_price: property.ai_max_price ?? '' });
    }, [property]);
    if (!property) return null;
    const dirty = !!value.ai_pricing !== !!property.ai_pricing
        || String(value.ai_min_price ?? '') !== String(property.ai_min_price ?? '')
        || String(value.ai_max_price ?? '') !== String(property.ai_max_price ?? '');
    const save = async (next = value) => {
        setSaving(true);
        try {
            await axios.put(`${API}/host/ai-pricing/${pid}`, {
                enabled: !!next.ai_pricing,
                ai_min_price: next.ai_pricing ? (Number(next.ai_min_price) || null) : null,
                ai_max_price: next.ai_pricing ? (Number(next.ai_max_price) || null) : null,
            }, auth());
            toast.success(next.ai_pricing ? 'GoBnB AI Pricing is on. Your prices now follow demand.' : 'GoBnB AI Pricing is off. Your normal prices are back.');
            onSaved();
        } catch (e) {
            toast.error(e.response?.data?.detail || 'Could not save');
        } finally { setSaving(false); }
    };
    return (
        <div className="mb-5" data-testid="calendar-ai-pricing">
            <AiPricingBox price={property.price} weekendPrice={property.weekend_price} location={property.location} propertyId={pid}
                value={value} onChange={(part) => {
                    const next = { ...value, ...part };
                    setValue(next);
                    // Turning it off needs no other input: save at once
                    if ('ai_pricing' in part && !part.ai_pricing && property.ai_pricing) save(next);
                }} />
            {dirty && value.ai_pricing && (
                <div className="mt-2 flex justify-end">
                    <Button onClick={() => save()} disabled={saving} className="rounded-xl" data-testid="ai-pricing-save">
                        {saving ? 'Saving…' : property.ai_pricing ? 'Save price limits' : 'Turn on AI Pricing'}
                    </Button>
                </div>
            )}
        </div>
    );
}

export default function HostCalendarPricing({ aboveTabBar = false }) {
    const [properties, setProperties] = useState(null);
    const [pid, setPid] = useState('');
    const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [sel, setSel] = useState({ start: null, end: null });
    const [price, setPrice] = useState('');
    const [saving, setSaving] = useState(false);
    const [booking, setBooking] = useState(null);

    useEffect(() => {
        axios.get(`${API}/host/properties`, auth())
            .then((r) => {
                const list = (r.data || []).map((p) => ({ id: p.id || p._id, title: p.title, price: p.price_per_night }));
                setProperties(list);
                if (list.length) setPid(String(list[0].id));
            })
            .catch(() => setProperties([]));
    }, []);

    const load = useCallback(() => {
        if (!pid) return;
        setLoading(true);
        // Start on the Monday on/before the 1st so the grid is full weeks
        const first = new Date(month);
        const lead = (first.getDay() + 6) % 7;
        first.setDate(first.getDate() - lead);
        axios.get(`${API}/host/calendar/${pid}?start=${ymd(first)}&days=42`, auth())
            .then((r) => setData(r.data))
            .catch((e) => toast.error(e.response?.data?.detail || 'Could not load the calendar'))
            .finally(() => setLoading(false));
    }, [pid, month]);
    useEffect(() => { load(); }, [load]);

    const days = data?.days || [];
    const byDate = useMemo(() => Object.fromEntries(days.map((d) => [d.date, d])), [days]);
    const bookingsById = useMemo(() => Object.fromEntries((data?.bookings || []).map((b) => [b.id, b])), [data]);
    const monthKey = `${month.getFullYear()}-${pad(month.getMonth() + 1)}`;
    const thisMonth = days.filter((d) => d.date.startsWith(monthKey));
    const stats = {
        booked: thisMonth.filter((d) => d.status === 'booked').length,
        requests: new Set(thisMonth.filter((d) => d.status === 'request').map((d) => d.booking_id)).size,
        open: thisMonth.filter((d) => d.status === 'free' && !d.past).length,
        earned: thisMonth.filter((d) => d.status === 'booked').reduce((a, d) => a + (d.price || 0), 0),
    };

    const selected = useMemo(() => {
        if (!sel.start) return [];
        const end = sel.end || sel.start;
        return days.filter((d) => d.date >= sel.start && d.date <= end && !d.past && ['free', 'blocked'].includes(d.status)).map((d) => d.date);
    }, [sel, days]);

    const onDay = (d) => {
        if (d.booking_id) { setBooking(bookingsById[d.booking_id] || null); return; }
        if (d.past) return;
        if (d.status === 'other_site') {
            toast.info(`Booked on ${d.source || 'another site'}. Open it there and it frees up here after the next sync.`);
            return;
        }
        if (!sel.start || sel.end || d.date < sel.start) setSel({ start: d.date, end: null });
        else setSel({ start: sel.start, end: d.date });
    };

    const act = async (action) => {
        if (!selected.length) return;
        if (action === 'price' && !(Number(price) >= 100)) { toast.error('Enter a price of at least ₹100'); return; }
        setSaving(true);
        try {
            const r = await axios.post(`${API}/host/calendar/${pid}`, { dates: selected, action, price: Number(price) || null }, auth());
            const n = selected.length;
            const msg = { block: `Blocked ${n} night${n > 1 ? 's' : ''}. Guests can't book them.`,
                open: `Opened ${n} night${n > 1 ? 's' : ''} for booking.`,
                price: `Price set to ${inr(price)} for ${n} night${n > 1 ? 's' : ''}.`,
                reset_price: 'Back to your normal price.' }[action];
            toast.success(r.data.skipped_booked ? `${msg} (${r.data.skipped_booked} booked night(s) left as is)` : msg);
            setSel({ start: null, end: null }); setPrice('');
            load();
        } catch (e) {
            toast.error(e.response?.data?.detail || 'Could not save');
        } finally { setSaving(false); }
    };

    const reply = async (accept) => {
        try {
            await axios.post(`${API}/bookings/${booking.id}/${accept ? 'accept' : 'reject'}`, {}, auth());
            toast.success(accept ? 'Booking confirmed. The guest has been told.' : 'Request declined. The guest gets a full refund.');
            setBooking(null); load();
        } catch (e) { toast.error(e.response?.data?.detail || 'Something went wrong'); }
    };

    if (properties === null) return <div className="p-6 text-stone-500">Loading calendar…</div>;
    if (!properties.length) return (
        <div className="p-6 md:p-8">
            <h1 className="text-2xl font-bold">Calendar</h1>
            <p className="text-stone-500 mt-2">Add a listing first. Its calendar will show here.</p>
        </div>
    );

    const today = data?.today;
    const canGoBack = month > new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const selNights = selected.length;
    const hasBlocked = selected.some((d) => byDate[d]?.status === 'blocked');
    const hasFree = selected.some((d) => byDate[d]?.status === 'free');
    const hasCustom = selected.some((d) => byDate[d]?.custom_price);

    return (
        <div className="p-4 md:p-8 pb-40 md:pb-8" data-testid="host-calendar">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
                <div>
                    <h1 className="text-2xl font-bold">Calendar</h1>
                    <p className="text-sm text-stone-500 mt-1">Tap the first and last night to select dates, then block them or set a price. Tap a booking to see it.</p>
                </div>
                {properties.length > 1 && (
                    <select value={pid} onChange={(e) => { setPid(e.target.value); setSel({ start: null, end: null }); }}
                        className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm max-w-full" data-testid="calendar-property">
                        {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                    </select>
                )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                {[['Nights booked', stats.booked], ['Requests waiting', stats.requests], ['Open nights left', stats.open], ['Booked value', inr(stats.earned)]].map(([k, v]) => (
                    <div key={k} className={`rounded-2xl border p-3 ${k === 'Requests waiting' && v ? 'border-amber-300 bg-amber-50' : 'border-stone-200 bg-white'}`}>
                        <p className="text-xs text-stone-500">{k}</p>
                        <p className="text-xl font-bold mt-0.5">{v}</p>
                    </div>
                ))}
            </div>

            {pid && <AiPricingPanel pid={pid} property={data?.property} onSaved={load} />}

            <div className="flex flex-col lg:flex-row gap-5">
                <div className="flex-1 min-w-0 rounded-2xl border border-stone-200 bg-white p-3 md:p-5">
                    <div className="flex items-center justify-between mb-3">
                        <button type="button" disabled={!canGoBack} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                            className="p-2 rounded-full hover:bg-stone-100 disabled:opacity-30" aria-label="Previous month"><ChevronLeft className="w-5 h-5" /></button>
                        <h2 className="font-semibold text-lg" data-testid="calendar-month">{MONTHS[month.getMonth()]} {month.getFullYear()}</h2>
                        <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                            className="p-2 rounded-full hover:bg-stone-100" aria-label="Next month"><ChevronRight className="w-5 h-5" /></button>
                    </div>
                    <div className="grid grid-cols-7 gap-1 md:gap-1.5 text-center text-[11px] md:text-xs font-medium text-stone-500 mb-1">
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}
                    </div>
                    <div className={`grid grid-cols-7 gap-1 md:gap-1.5 ${loading ? 'opacity-60' : ''}`}>
                        {days.map((d, i) => {
                            const inMonth = d.date.startsWith(monthKey);
                            const isSel = selected.includes(d.date) || d.date === sel.start;
                            const b = d.booking_id ? bookingsById[d.booking_id] : null;
                            const firstNight = b && (b.check_in === d.date || i % 7 === 0);
                            return (
                                <button key={d.date} type="button" onClick={() => onDay(d)} data-testid={`hc-${d.date}`} data-status={d.status}
                                    className={`relative text-left rounded-lg md:rounded-xl border min-h-[58px] md:min-h-[78px] p-1 md:p-2 transition
                                        ${STYLE[d.status] || STYLE.free} ${!inMonth ? 'opacity-35' : ''} ${d.past ? 'opacity-45 cursor-default' : ''}
                                        ${isSel ? 'ring-2 ring-stone-900 ring-offset-1' : ''} ${d.date === today ? 'outline outline-2 outline-orange-500' : ''}`}>
                                    <span className={`block text-xs md:text-sm font-semibold ${d.status === 'blocked' ? 'line-through text-stone-500' : ''}`}>{parse(d.date).getDate()}</span>
                                    {d.status === 'free' || d.status === 'blocked' ? (
                                        <span className={`block text-[10px] md:text-xs mt-0.5 ${d.custom_price ? 'text-orange-600 font-semibold' : 'text-stone-500'}`} title={d.ai?.note || undefined}>{inr(d.price)}</span>
                                    ) : null}
                                    {d.ai && d.ai.percent !== 0 && !d.past && (d.status === 'free' || d.status === 'blocked') && (
                                        <span className={`block text-[9px] md:text-[11px] font-semibold leading-tight ${d.ai.percent > 0 ? 'text-emerald-700' : 'text-amber-700'}`} title={d.ai.note}>
                                            {d.ai.percent > 0 ? '▲' : '▼'}{Math.abs(d.ai.percent)}%
                                        </span>
                                    )}
                                    {d.status === 'blocked' && <Lock className="absolute top-1 right-1 w-3 h-3 text-stone-500" />}
                                    {b && firstNight && (
                                        <span className={`block truncate text-[10px] md:text-xs font-medium mt-0.5 ${d.status === 'request' ? 'text-amber-800' : 'text-emerald-800'}`}>
                                            {b.guest_name.split(' ')[0]}{d.status === 'request' ? ' ?' : ''}
                                        </span>
                                    )}
                                    {d.status === 'other_site' && <span className="block truncate text-[10px] md:text-xs text-stone-600 mt-0.5 capitalize">{d.source}</span>}
                                </button>
                            );
                        })}
                    </div>
                    <div className="mt-4"><Legend /></div>
                </div>

                {/* Actions for the selected nights: a side card on desktop, a sheet at the bottom on phones */}
                <div className={`lg:w-80 lg:shrink-0 ${selNights ? '' : 'hidden lg:block'}`}>
                    <div className={`${selNights ? `fixed lg:static inset-x-0 ${aboveTabBar ? 'bottom-[72px]' : 'bottom-0'} z-40 rounded-t-3xl lg:rounded-2xl shadow-[0_-8px_30px_rgba(0,0,0,0.12)] lg:shadow-none` : 'rounded-2xl'} border border-stone-200 bg-white p-5`}
                        data-testid="calendar-actions">
                        {!selNights ? (
                            <div className="text-sm text-stone-500 space-y-3">
                                <CalendarDays className="w-8 h-8 text-stone-300" />
                                <p><b className="text-stone-800">Select dates</b> to block them or change the price.</p>
                                <p>Tap the first night, then the last night. Tap one date twice for a single night.</p>
                                <p>Normal price: <b className="text-stone-800">{inr(data?.property?.price)}</b>{data?.property?.weekend_price ? <> · Fri/Sat: <b className="text-stone-800">{inr(data.property.weekend_price)}</b></> : null}</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className="font-semibold" data-testid="calendar-selection">{selNights} night{selNights > 1 ? 's' : ''} selected</p>
                                        <p className="text-sm text-stone-500">{niceDate(selected[0])}{selNights > 1 ? ` to ${niceDate(selected[selNights - 1])}` : ''}{!sel.end ? ' · tap the last night to add more' : ''}</p>
                                        {selected.slice(0, 3).filter((x) => byDate[x]?.ai).map((x) => (
                                            <p key={x} className="text-xs text-primary mt-1" data-testid="calendar-ai-note">✨ {niceDate(x)} · {inr(byDate[x].price)}: {byDate[x].ai.note}</p>
                                        ))}
                                    </div>
                                    <button type="button" onClick={() => setSel({ start: null, end: null })} className="p-1.5 rounded-full hover:bg-stone-100" aria-label="Clear selection"><X className="w-4 h-4" /></button>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <Button variant="outline" disabled={saving || !hasFree} onClick={() => act('block')} data-testid="cal-block"><Lock className="w-4 h-4 mr-1.5" />Block</Button>
                                    <Button variant="outline" disabled={saving || !hasBlocked} onClick={() => act('open')} data-testid="cal-open"><Unlock className="w-4 h-4 mr-1.5" />Open</Button>
                                </div>
                                <div>
                                    <label className="text-xs font-medium text-stone-600">Price per night for these dates</label>
                                    <div className="flex gap-2 mt-1">
                                        <div className="relative flex-1">
                                            <IndianRupee className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                                            <Input type="number" inputMode="numeric" min="100" className="pl-8" placeholder={String(Math.round(data?.property?.price || 0))}
                                                value={price} onChange={(e) => setPrice(e.target.value)} data-testid="cal-price" />
                                        </div>
                                        <Button disabled={saving || !price} onClick={() => act('price')} className="bg-orange-600 hover:bg-orange-700" data-testid="cal-set-price">Set price</Button>
                                    </div>
                                </div>
                                {hasCustom && (
                                    <button type="button" onClick={() => act('reset_price')} disabled={saving} className="text-sm underline text-stone-600 flex items-center gap-1">
                                        <RotateCcw className="w-3.5 h-3.5" />Use my normal price again
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <Dialog open={!!booking} onOpenChange={(o) => !o && setBooking(null)}>
                <DialogContent className="max-w-md">
                    {booking && (
                        <>
                            <DialogHeader>
                                <DialogTitle>{booking.status === 'pending' ? 'Booking request' : 'Booking'}: {booking.guest_name}</DialogTitle>
                                <DialogDescription>{niceDate(booking.check_in)} to {niceDate(booking.check_out)} · {booking.nights} night{booking.nights > 1 ? 's' : ''}</DialogDescription>
                            </DialogHeader>
                            <div className="space-y-2 text-sm">
                                <p className="flex items-center gap-2"><Users className="w-4 h-4 text-stone-400" />{booking.guests || 1} guest{(booking.guests || 1) > 1 ? 's' : ''}</p>
                                <p>Guest paid: <b>{inr(booking.total_price)}</b>{booking.payment_status === 'unpaid' ? ' (payment not finished yet)' : ''}</p>
                                {booking.host_payout != null && <p>You get: <b className="text-emerald-700">{inr(booking.host_payout)}</b> (0% commission)</p>}
                                <p>Status: <b>{booking.status === 'pending' ? 'Waiting for your reply' : booking.status === 'confirmed' ? 'Confirmed' : 'Completed'}</b></p>
                            </div>
                            <div className="flex flex-wrap gap-2 pt-2">
                                {booking.status === 'pending' && booking.payment_status !== 'unpaid' && (
                                    <>
                                        <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => reply(true)} data-testid="cal-accept">Accept</Button>
                                        <Button variant="outline" onClick={() => reply(false)}>Decline</Button>
                                    </>
                                )}
                                <Button variant="ghost" onClick={() => { window.location.href = '/host/dashboard?tab=chat'; }}><MessageSquare className="w-4 h-4 mr-1.5" />Message guest</Button>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
