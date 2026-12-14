import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Search, MapPin, Clock, Home, X, Minus, Plus, Navigation, Landmark, ChevronLeft, Map,
} from 'lucide-react';
import { api, formatINR } from '../../lib/api';
import StayCalendar from '../StayCalendar';

/* ------------------------------------------------------------------ helpers */

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtDay = (s) => (s ? parse(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
export const nightsOf = (a, b) => (a && b ? Math.max(0, Math.round((parse(b) - parse(a)) / 86400000)) : 0);
export const fmtRange = (a, b) => (a && b ? `${fmtDay(a)} – ${fmtDay(b)}` : a ? `${fmtDay(a)} – ?` : '');

/** Quick date chips like MakeMyTrip: tonight, this weekend, next weekend. */
export function quickDates() {
    const t = new Date();
    const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const fri = add(t, (5 - t.getDay() + 7) % 7);
    const out = [{ label: 'Tonight', in: ymd(t), out: ymd(add(t, 1)) }];
    out.push({ label: 'This weekend', in: ymd(fri), out: ymd(add(fri, 2)) });
    out.push({ label: 'Next weekend', in: ymd(add(fri, 7)), out: ymd(add(fri, 9)) });
    out.push({ label: 'A week', in: ymd(add(t, 7)), out: ymd(add(t, 14)) });
    return out;
}

const RECENT_KEY = 'gobnb_recent_searches';
export const recentSearches = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; } };
export const rememberSearch = (s) => {
    if (!s?.location) return;
    const row = { location: s.location, check_in: s.check_in || '', check_out: s.check_out || '', guests: s.guests || '' };
    const list = [row, ...recentSearches().filter((r) => r.location.toLowerCase() !== row.location.toLowerCase())].slice(0, 5);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* private mode */ }
};

/** Suggestions from the server as you type (debounced). Empty text = popular places. */
export function useSuggestions(text, enabled = true) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const seq = useRef(0);
    useEffect(() => {
        if (!enabled) return undefined;
        const n = ++seq.current;
        const q = (text || '').trim();
        setLoading(true);
        const t = setTimeout(async () => {
            try {
                const { data } = await api.get('/search/suggest', { params: { q, limit: q ? 7 : 8 } });
                if (n === seq.current) setItems(Array.isArray(data) ? data : []);
            } catch {
                if (n === seq.current) setItems([]);
            } finally {
                if (n === seq.current) setLoading(false);
            }
        }, q ? 120 : 0);
        return () => clearTimeout(t);
    }, [text, enabled]);
    return { items, loading };
}

/** Bold the part of the label that matches what was typed. */
function Highlight({ text, query }) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return <>{text}</>;
    const i = text.toLowerCase().indexOf(q);
    if (i < 0) return <span className="font-semibold">{text}</span>;
    return (
        <>
            {text.slice(0, i)}<span className="font-bold text-stone-950">{text.slice(i, i + q.length)}</span>{text.slice(i + q.length)}
        </>
    );
}

const ICON = { city: MapPin, state: Map, area: Navigation, property: Home, recent: Clock, landmark: Landmark };

/**
 * The list under the "Where" box: recent searches + popular places when empty,
 * otherwise cities, areas and stays that match (typo-friendly).
 */
export function SuggestionList({ query, onPick, active = -1, setActive, compact = false, onItems }) {
    const { items, loading } = useSuggestions(query);
    const recent = !query ? recentSearches() : [];
    const rows = useMemo(() => [
        ...recent.map((r) => ({ type: 'recent', label: r.location, sublabel: [fmtRange(r.check_in, r.check_out), r.guests ? `${r.guests} guests` : ''].filter(Boolean).join(' · ') || 'Recent search', value: r.location, recent: r })),
        ...items,
    ], [items, query]);
    useEffect(() => { onItems?.(rows); }, [rows]);

    if (!rows.length) {
        if (loading) return <div className="p-5 text-sm text-stone-500">Searching…</div>;
        return query ? (
            <div className="p-5 text-sm text-stone-600" data-testid="suggest-empty">
                No place found for “{query}”. Press <b>Search</b> to look in all listings.
            </div>
        ) : null;
    }
    let lastGroup = '';
    return (
        <ul role="listbox" className={compact ? '' : 'py-2'} data-testid="suggest-list">
            {rows.map((r, i) => {
                const group = r.type === 'recent' ? 'Recent searches' : !query ? 'Popular destinations' : r.type === 'property' ? 'Stays' : '';
                const header = group && group !== lastGroup ? group : '';
                lastGroup = group || lastGroup;
                const Icon = ICON[r.type] || MapPin;
                return (
                    <React.Fragment key={`${r.type}-${r.label}-${i}`}>
                        {header && <li className="px-5 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wide text-stone-400">{header}</li>}
                        <li role="option" aria-selected={i === active}>
                            <button type="button" data-testid="suggest-item"
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() => setActive?.(i)}
                                onClick={() => onPick(r)}
                                className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${i === active ? 'bg-stone-100' : 'hover:bg-stone-50'}`}>
                                {r.type === 'property' && r.image ? (
                                    <img src={r.image} alt="" className="h-12 w-12 rounded-xl object-cover shrink-0 bg-stone-100" />
                                ) : (
                                    <span className={`h-12 w-12 rounded-xl flex items-center justify-center shrink-0 ${r.type === 'recent' ? 'bg-stone-100 text-stone-600' : 'bg-orange-50 text-primary'}`}>
                                        <Icon className="h-5 w-5" />
                                    </span>
                                )}
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[15px] text-stone-800 truncate"><Highlight text={r.label} query={query} /></span>
                                    <span className="block text-xs text-stone-500 truncate">
                                        {r.matched ? `“${r.matched}” · ` : ''}{r.sublabel}
                                    </span>
                                </span>
                                {r.type === 'property' && r.price ? (
                                    <span className="text-xs font-semibold text-stone-700 shrink-0">{formatINR(r.price)}</span>
                                ) : r.count > 0 ? (
                                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5 shrink-0">{r.count} stay{r.count > 1 ? 's' : ''}</span>
                                ) : null}
                            </button>
                        </li>
                    </React.Fragment>
                );
            })}
        </ul>
    );
}

/* ------------------------------------------------------------------ guests */

export function GuestCounters({ value, onChange }) {
    const rows = [
        { key: 'adults', label: 'Adults', hint: 'Age 13+', min: 0 },
        { key: 'children', label: 'Children', hint: 'Age 2–12', min: 0 },
        { key: 'infants', label: 'Infants', hint: 'Under 2 (free)', min: 0 },
    ];
    const set = (k, v) => {
        const next = { ...value, [k]: Math.max(0, Math.min(16, v)) };
        if (k !== 'adults' && next[k] > 0 && !next.adults) next.adults = 1; // a child needs an adult
        onChange(next);
    };
    return (
        <div className="divide-y divide-stone-200" data-testid="guest-counters">
            {rows.map((r) => (
                <div key={r.key} className="flex items-center justify-between py-4">
                    <div>
                        <p className="font-semibold text-stone-900">{r.label}</p>
                        <p className="text-sm text-stone-500">{r.hint}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button type="button" aria-label={`Fewer ${r.label}`} disabled={(value[r.key] || 0) <= r.min}
                            onClick={() => set(r.key, (value[r.key] || 0) - 1)}
                            className="h-9 w-9 min-h-0 rounded-full border border-stone-300 flex items-center justify-center hover:border-stone-900 disabled:opacity-25 disabled:hover:border-stone-300">
                            <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-6 text-center tabular-nums" data-testid={`count-${r.key}`}>{value[r.key] || 0}</span>
                        <button type="button" aria-label={`More ${r.label}`} onClick={() => set(r.key, (value[r.key] || 0) + 1)}
                            className="h-9 w-9 min-h-0 rounded-full border border-stone-300 flex items-center justify-center hover:border-stone-900">
                            <Plus className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            ))}
        </div>
    );
}

export const guestTotal = (g) => (g?.adults || 0) + (g?.children || 0);
export const guestLabel = (g) => {
    const n = guestTotal(g);
    if (!n) return '';
    return `${n} guest${n > 1 ? 's' : ''}${g.infants ? `, ${g.infants} infant${g.infants > 1 ? 's' : ''}` : ''}`;
};
const guestsFrom = (n) => ({ adults: Number(n) || 0, children: 0, infants: 0 });

/* ------------------------------------------------------------------ desktop bar */

function useOutside(ref, onOut) {
    useEffect(() => {
        const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onOut(); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, [ref, onOut]);
}

/**
 * Airbnb-style search bar: Where (smart suggestions) · Check in · Check out · Guests.
 * Picking a place moves you to dates, picking dates moves you to guests.
 * `onSearch({location, check_in, check_out, guests})`; a picked stay opens its page.
 */
export function SearchBar({ initial = {}, onSearch, size = 'lg', autoOpen = false, className = '' }) {
    const navigate = useNavigate();
    const [loc, setLoc] = useState(initial.location || '');
    const [ci, setCi] = useState(initial.check_in || '');
    const [co, setCo] = useState(initial.check_out || '');
    const [g, setG] = useState(guestsFrom(initial.guests));
    const [open, setOpen] = useState(autoOpen ? 'where' : null);
    const [active, setActive] = useState(-1);
    const rowsRef = useRef([]);
    const box = useRef(null);
    const input = useRef(null);
    useOutside(box, () => setOpen(null));
    useEffect(() => { if (autoOpen) input.current?.focus(); }, [autoOpen]);

    const submit = (over = {}) => {
        const s = { location: (over.location ?? loc).trim(), check_in: ci, check_out: co, guests: guestTotal(g) || '', ...over };
        if (s.check_in && !s.check_out) { setOpen('out'); return; }
        rememberSearch(s);
        setOpen(null);
        onSearch?.(s);
    };
    const pick = (r) => {
        setActive(-1);
        if (r.type === 'property' && r.property_id) { setOpen(null); navigate(`/properties/${r.property_id}`); return; }
        if (r.type === 'recent' && r.recent) {
            const x = r.recent;
            setLoc(x.location); setCi(x.check_in); setCo(x.check_out); setG(guestsFrom(x.guests));
            submit({ location: x.location, check_in: x.check_in, check_out: x.check_out, guests: x.guests });
            return;
        }
        setLoc(r.value || r.label);
        setOpen(ci ? 'guests' : 'in');
    };
    const onKey = (e) => {
        const rows = rowsRef.current;
        if (e.key === 'ArrowDown') { e.preventDefault(); setOpen('where'); setActive((a) => Math.min(rows.length - 1, a + 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
        else if (e.key === 'Enter') {
            e.preventDefault();
            if (open === 'where' && active >= 0 && rows[active]) pick(rows[active]);
            else submit();
        } else if (e.key === 'Escape') setOpen(null);
    };
    const big = size === 'lg';
    const seg = (key) => `relative flex-1 min-w-0 text-left rounded-full ${big ? 'px-6 py-3.5' : 'px-5 py-2.5'} transition-colors ${open === key ? 'bg-white shadow-lg' : 'hover:bg-stone-200/60'}`;
    const label = 'block text-xs font-bold text-stone-800';
    const val = (v, ph) => <span className={`block truncate ${big ? 'text-[15px]' : 'text-sm'} ${v ? 'text-stone-900' : 'text-stone-400'}`}>{v || ph}</span>;
    const nights = nightsOf(ci, co);

    return (
        <div ref={box} className={`relative w-full text-stone-900 ${className}`} data-testid="smart-search">
            <div className={`flex items-center rounded-full border border-stone-200 shadow-md ${open ? 'bg-stone-100' : 'bg-white'}`}>
                <label className={`${seg('where')} cursor-text flex-[1.5]`} onClick={() => setOpen('where')}>
                    <span className={label}>Where</span>
                    <span className="flex items-center gap-2">
                        <input ref={input} value={loc} data-testid="where-input" autoComplete="off" spellCheck={false}
                            onChange={(e) => { setLoc(e.target.value); setOpen('where'); setActive(-1); }}
                            onFocus={() => setOpen('where')} onKeyDown={onKey}
                            placeholder="Search city, area or stay"
                            className={`w-full bg-transparent focus:outline-none placeholder:text-stone-400 ${big ? 'text-[15px]' : 'text-sm'}`} />
                        {loc && open === 'where' && (
                            <button type="button" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => { setLoc(''); input.current?.focus(); }}
                                className="h-6 w-6 min-h-0 shrink-0 rounded-full bg-stone-200 flex items-center justify-center"><X className="h-3.5 w-3.5" /></button>
                        )}
                    </span>
                </label>
                <span className="w-px h-8 bg-stone-200" />
                <button type="button" className={seg('in')} onClick={() => setOpen('in')} data-testid="checkin-btn">
                    <span className={label}>Check in</span>{val(fmtDay(ci), 'Add dates')}
                </button>
                <span className="w-px h-8 bg-stone-200" />
                <button type="button" className={seg('out')} onClick={() => setOpen(ci ? 'out' : 'in')} data-testid="checkout-btn">
                    <span className={label}>Check out</span>{val(fmtDay(co), 'Add dates')}
                </button>
                <span className="w-px h-8 bg-stone-200" />
                <div className={`${seg('guests')} flex items-center gap-2 pr-2`} >
                    <button type="button" className="flex-1 min-w-0 text-left" onClick={() => setOpen('guests')} data-testid="guests-btn">
                        <span className={label}>Who</span>{val(guestLabel(g), 'Add guests')}
                    </button>
                    <button type="button" onClick={() => submit()} data-testid="search-submit"
                        className={`shrink-0 rounded-full bg-primary hover:bg-primary/90 text-white font-semibold flex items-center gap-2 transition-all ${big ? 'h-12 px-5' : 'h-10 px-4'}`}>
                        <Search className="h-5 w-5" /><span className={open ? '' : 'hidden lg:inline'}>Search</span>
                    </button>
                </div>
            </div>

            <AnimatePresence>
                {open === 'where' && (
                    <motion.div key="where" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.12 }}
                        className="absolute left-0 top-full mt-3 w-full max-w-md max-h-[70vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-stone-100 z-[70] text-stone-900">
                        <SuggestionList query={loc} onPick={pick} active={active} setActive={setActive} onItems={(r) => { rowsRef.current = r; }} />
                    </motion.div>
                )}
                {(open === 'in' || open === 'out') && (
                    <motion.div key="dates" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.12 }}
                        className="absolute left-1/2 -translate-x-1/2 top-full mt-3 w-[720px] max-w-[95vw] rounded-3xl bg-white shadow-2xl border border-stone-100 z-[70] p-6 text-stone-900" data-testid="dates-panel">
                        <div className="flex flex-wrap gap-2 mb-4">
                            {quickDates().map((q) => (
                                <button key={q.label} type="button" onClick={() => { setCi(q.in); setCo(q.out); setOpen('guests'); }}
                                    className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${ci === q.in && co === q.out ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 hover:border-stone-900'}`}>
                                    {q.label}
                                </button>
                            ))}
                            {nights > 0 && <span className="ml-auto self-center text-sm font-semibold text-stone-700">{nights} night{nights > 1 ? 's' : ''}</span>}
                        </div>
                        <StayCalendar checkIn={ci} checkOut={co} showLegend={false}
                            onChange={(a, b) => { setCi(a); setCo(b); if (a && b) setOpen('guests'); else setOpen('out'); }} />
                        <div className="flex justify-between items-center mt-3">
                            <button type="button" className="text-sm font-semibold underline" onClick={() => { setCi(''); setCo(''); setOpen('in'); }}>Clear dates</button>
                            <button type="button" className="rounded-xl bg-stone-900 text-white text-sm font-semibold px-5 py-2" onClick={() => setOpen('guests')}>Next</button>
                        </div>
                    </motion.div>
                )}
                {open === 'guests' && (
                    <motion.div key="guests" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.12 }}
                        className="absolute right-0 top-full mt-3 w-96 max-w-[95vw] rounded-3xl bg-white shadow-2xl border border-stone-100 z-[70] px-6 py-2 text-stone-900">
                        <GuestCounters value={g} onChange={setG} />
                        <div className="flex justify-end pb-3">
                            <button type="button" onClick={() => submit()} className="rounded-xl bg-primary text-white text-sm font-semibold px-5 py-2.5 flex items-center gap-2"><Search className="h-4 w-4" />Search</button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

/* ------------------------------------------------------------------ phone sheet */

/**
 * Full-screen search for phones and the Android / iOS app (Airbnb-style cards):
 * Where (typing shows suggestions instantly) -> When (calendar + quick chips) -> Who.
 */
export function MobileSearchSheet({ open, onClose, initial = {}, onSearch }) {
    const navigate = useNavigate();
    const [step, setStep] = useState('where');
    const [loc, setLoc] = useState('');
    const [ci, setCi] = useState('');
    const [co, setCo] = useState('');
    const [g, setG] = useState(guestsFrom(0));
    const [typing, setTyping] = useState(false);
    const input = useRef(null);

    useEffect(() => {
        if (!open) return;
        setLoc(initial.location || ''); setCi(initial.check_in || ''); setCo(initial.check_out || '');
        setG(guestsFrom(initial.guests)); setStep('where'); setTyping(false);
    }, [open]);
    useEffect(() => { if (open && step === 'where' && typing) setTimeout(() => input.current?.focus(), 50); }, [open, step, typing]);

    if (!open) return null;
    const nights = nightsOf(ci, co);
    const submit = (over = {}) => {
        const s = { location: (over.location ?? loc).trim(), check_in: ci, check_out: co, guests: guestTotal(g) || '', ...over };
        if (s.check_in && !s.check_out) { setStep('when'); return; }
        rememberSearch(s);
        onSearch?.(s);
        onClose?.();
    };
    const pick = (r) => {
        if (r.type === 'property' && r.property_id) { onClose?.(); navigate(`/properties/${r.property_id}`); return; }
        if (r.type === 'recent' && r.recent) {
            const x = r.recent;
            submit({ location: x.location, check_in: x.check_in, check_out: x.check_out, guests: x.guests });
            return;
        }
        setLoc(r.value || r.label); setTyping(false); setStep('when');
    };
    const clearAll = () => { setLoc(''); setCi(''); setCo(''); setG(guestsFrom(0)); setStep('where'); };

    // Typing mode: a clean list like Airbnb's "Where to?" screen
    if (typing) {
        return (
            <div className="fixed inset-0 bg-white z-[80] flex flex-col safe-area-inset" data-testid="mobile-search-sheet">
                <div className="flex items-center gap-2 p-3 border-b border-stone-200">
                    <button type="button" aria-label="Back" onClick={() => setTyping(false)} className="h-10 w-10 min-h-0 rounded-full hover:bg-stone-100 flex items-center justify-center"><ChevronLeft className="h-5 w-5" /></button>
                    <div className="flex-1 flex items-center gap-2 bg-stone-100 rounded-full px-4 h-12">
                        <Search className="h-4 w-4 text-stone-500" />
                        <input ref={input} value={loc} onChange={(e) => setLoc(e.target.value)} data-testid="m-where-input"
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setTyping(false); setStep('when'); } }}
                            placeholder="City, area or stay name" autoComplete="off" spellCheck={false}
                            className="flex-1 bg-transparent text-base focus:outline-none" />
                        {loc && <button type="button" aria-label="Clear" onClick={() => setLoc('')} className="h-6 w-6 min-h-0 rounded-full bg-stone-300 flex items-center justify-center"><X className="h-3.5 w-3.5" /></button>}
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto">
                    <SuggestionList query={loc} onPick={pick} compact />
                </div>
            </div>
        );
    }

    const card = (key, title, summary, body) => (
        <div className={`bg-white rounded-3xl border border-stone-200 ${step === key ? 'shadow-xl p-5' : 'shadow-sm px-5 py-4'}`}>
            {step === key ? (
                <>
                    <h3 className="text-2xl font-bold text-stone-900 mb-4">{title}</h3>
                    {body}
                </>
            ) : (
                <button type="button" onClick={() => setStep(key)} className="w-full flex items-center justify-between text-sm">
                    <span className="text-stone-500">{title.replace('?', '')}</span>
                    <span className="font-semibold text-stone-900 truncate ml-3">{summary}</span>
                </button>
            )}
        </div>
    );

    return (
        <div className="fixed inset-0 bg-stone-100 z-[80] flex flex-col safe-area-inset animate-in slide-in-from-bottom" data-testid="mobile-search-sheet">
            <div className="flex items-center justify-between p-3">
                <button type="button" aria-label="Close" onClick={onClose} className="h-10 w-10 min-h-0 rounded-full bg-white border border-stone-200 flex items-center justify-center"><X className="h-5 w-5" /></button>
                <span className="font-semibold">Find your stay</span>
                <span className="w-10" />
            </div>
            <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-3">
                {card('where', 'Where to?', loc || 'Anywhere', (
                    <>
                        <button type="button" onClick={() => setTyping(true)} data-testid="m-where-open"
                            className="w-full flex items-center gap-3 border border-stone-300 rounded-2xl px-4 h-14 text-left">
                            <Search className="h-5 w-5 text-stone-700" />
                            <span className={loc ? 'text-stone-900 font-medium' : 'text-stone-400'}>{loc || 'Search city, area or stay'}</span>
                        </button>
                        <div className="-mx-5 mt-2 max-h-[45vh] overflow-y-auto">
                            <SuggestionList query="" onPick={pick} compact />
                        </div>
                    </>
                ))}
                {card('when', 'When’s your trip?', ci && co ? fmtRange(ci, co) : 'Add dates', (
                    <>
                        <div className="flex gap-2 overflow-x-auto scrollbar-hide mb-3 -mx-1 px-1">
                            {quickDates().map((q) => (
                                <button key={q.label} type="button" onClick={() => { setCi(q.in); setCo(q.out); setStep('who'); }}
                                    className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${ci === q.in && co === q.out ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300'}`}>
                                    {q.label}
                                </button>
                            ))}
                        </div>
                        <StayCalendar checkIn={ci} checkOut={co} months={1} showLegend={false}
                            onChange={(a, b) => { setCi(a); setCo(b); if (a && b) setTimeout(() => setStep('who'), 250); }} />
                        <div className="flex items-center justify-between mt-3">
                            <button type="button" className="text-sm font-semibold underline" onClick={() => { setCi(''); setCo(''); }}>{ci ? 'Clear' : 'Skip'}</button>
                            <span className="text-sm text-stone-600">{nights ? `${nights} night${nights > 1 ? 's' : ''}` : ''}</span>
                            <button type="button" className="rounded-xl bg-stone-900 text-white text-sm font-semibold px-5 py-2.5" onClick={() => setStep('who')}>Next</button>
                        </div>
                    </>
                ))}
                {card('who', 'Who’s coming?', guestLabel(g) || 'Add guests', <GuestCounters value={g} onChange={setG} />)}
            </div>
            <div className="flex items-center justify-between gap-3 p-4 bg-white border-t border-stone-200">
                <button type="button" onClick={clearAll} className="text-base font-semibold underline">Clear all</button>
                <button type="button" onClick={() => submit()} data-testid="mobile-search-submit"
                    className="h-12 rounded-xl bg-primary text-white font-semibold px-7 flex items-center gap-2"><Search className="h-5 w-5" />Search</button>
            </div>
        </div>
    );
}


/* ------------------------------------------------------------------ header pill */

/** Small "Anywhere · Any week · Add guests" pill for top bars; opens the full bar under the header. */
export function CompactSearch({ params = {}, onSearch }) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const go = onSearch || ((s) => {
        const u = new URLSearchParams();
        Object.entries(s).forEach(([k, v]) => { if (v) u.set(k, v); });
        navigate(`/?${u.toString()}`);
    });
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} data-testid="compact-search"
                className="flex items-center gap-3 pl-5 pr-2 py-2 border border-stone-300 rounded-full shadow-sm hover:shadow-md transition-shadow bg-white">
                <span className="font-semibold text-sm truncate max-w-[10rem]">{params.location || 'Anywhere'}</span>
                <span className="w-px h-6 bg-stone-300" />
                <span className="font-semibold text-sm whitespace-nowrap">{params.check_in && params.check_out ? fmtRange(params.check_in, params.check_out) : 'Any week'}</span>
                <span className="w-px h-6 bg-stone-300" />
                <span className="text-stone-500 text-sm whitespace-nowrap">{params.guests ? `${params.guests} guests` : 'Add guests'}</span>
                <span className="bg-primary p-2 rounded-full"><Search className="h-4 w-4 text-white" /></span>
            </button>
            <AnimatePresence>
                {open && (
                    <>
                        <motion.div key="shade" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            className="fixed inset-0 top-0 bg-black/25 z-[55]" onClick={() => setOpen(false)} />
                        <motion.div key="panel" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                            className="fixed left-0 right-0 top-0 bg-white z-[60] shadow-lg pt-5 pb-7 px-4">
                            <div className="max-w-4xl mx-auto">
                                <div className="flex justify-between items-center mb-4">
                                    <p className="font-semibold text-stone-900">Search stays across India</p>
                                    <button type="button" aria-label="Close search" onClick={() => setOpen(false)} className="h-9 w-9 min-h-0 rounded-full hover:bg-stone-100 flex items-center justify-center"><X className="h-5 w-5" /></button>
                                </div>
                                <SearchBar initial={params} autoOpen onSearch={(s) => { setOpen(false); go(s); }} />
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
}
