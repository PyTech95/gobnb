import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, X, Send, Mic, Star, ArrowRight, Lightbulb } from 'lucide-react';
import { api, formatINR } from '../../lib/api';
import { EMPTY_FILTERS, TOGGLE_FILTERS } from '../../hooks/usePropertySearch';

/*
 * "Plan my trip" — guest types (or speaks) what they want, in English or Hindi,
 * and gets real GoBnB stays + the search filled in. Backend: POST /api/ai/trip-plan
 */
const EXAMPLES = [
    'Goa next weekend for 4 friends under ₹6,000 with a pool',
    'Couple friendly stay in Udaipur on 24 Dec for 2 nights',
    'मनाली में फैमिली के लिए 3 दिन, 5000 तक',
    'Day use in Jaipur tomorrow',
];
const STORE = 'gobnb_trip_planner';

function load() {
    try { return JSON.parse(sessionStorage.getItem(STORE)) || { msgs: [], params: {} }; } catch (e) { return { msgs: [], params: {} }; }
}

function ResultCard({ r, params }) {
    const q = params.check_in && params.check_out && params.check_out > params.check_in
        ? `?check_in=${params.check_in}&check_out=${params.check_out}${params.guests ? `&guests=${params.guests}` : ''}` : '';
    const dayUse = params.flags?.day_use && r.day_use_price;
    return (
        <Link to={`/properties/${r.id}${q}`} className="w-44 shrink-0 rounded-2xl border border-stone-200 bg-white overflow-hidden hover:shadow-md transition-shadow" data-testid="planner-result">
            <div className="h-28 bg-stone-100">
                {r.image && <img src={r.image} alt="" className="h-full w-full object-cover" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
            </div>
            <div className="p-2.5">
                <p className="text-[13px] font-semibold text-stone-900 line-clamp-1">{r.title}</p>
                <p className="text-[11px] text-stone-500 line-clamp-1">{r.location}</p>
                <div className="mt-1 flex items-center justify-between">
                    <span className="text-[13px] font-bold text-stone-900">{formatINR(dayUse ? r.day_use_price : r.price_per_night)}<span className="font-normal text-stone-500 text-[11px]">{dayUse ? ' day' : ' /night'}</span></span>
                    {r.rating_avg ? <span className="flex items-center gap-0.5 text-[11px]"><Star className="h-3 w-3 fill-stone-900" />{Number(r.rating_avg).toFixed(1)}</span> : null}
                </div>
                {r.star_host && <span className="mt-1 inline-block rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">★ Star Host</span>}
            </div>
        </Link>
    );
}

export function TripPlannerPanel({ open, onClose, onApply }) {
    const [state, setState] = useState(load);
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [listening, setListening] = useState(false);
    const endRef = useRef(null);
    const inputRef = useRef(null);
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

    useEffect(() => { sessionStorage.setItem(STORE, JSON.stringify({ ...state, msgs: state.msgs.slice(-20) })); }, [state]);
    useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [state.msgs, busy]);
    useEffect(() => {
        if (!open) return undefined;
        document.body.classList.add('gobnb-chat-open');
        const t = setTimeout(() => inputRef.current?.focus(), 150);
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => { document.body.classList.remove('gobnb-chat-open'); clearTimeout(t); window.removeEventListener('keydown', onKey); };
    }, [open, onClose]);

    const send = async (msg) => {
        const m = (msg ?? text).trim();
        if (!m || busy) return;
        setText('');
        const history = state.msgs.map((x) => ({ role: x.role, text: x.text }));
        setState((s) => ({ ...s, msgs: [...s.msgs, { role: 'user', text: m }] }));
        setBusy(true);
        try {
            const { data } = await api.post('/ai/trip-plan', { message: m, history, previous: state.params });
            setState((s) => ({ params: data.params || {}, msgs: [...s.msgs, { role: 'assistant', text: data.reply, data }] }));
        } catch (e) {
            setState((s) => ({ ...s, msgs: [...s.msgs, { role: 'assistant', text: 'Sorry, I could not search right now. Please try again.' }] }));
        } finally { setBusy(false); }
    };

    const listen = () => {
        if (!SR) return;
        const rec = new SR();
        rec.lang = /[ऀ-ॿ]/.test(text) || (navigator.language || '').startsWith('hi') ? 'hi-IN' : 'en-IN';
        rec.interimResults = false;
        rec.onresult = (e) => { const said = e.results[0][0].transcript; setText(said); send(said); };
        rec.onend = () => setListening(false);
        rec.onerror = () => setListening(false);
        setListening(true);
        rec.start();
    };

    const apply = (p) => {
        const filters = { ...EMPTY_FILTERS };
        if (p.max_price) filters.max_price = String(p.max_price);
        if (p.sort) filters.sort = p.sort;
        if (p.amenities?.length) filters.amenities = p.amenities;
        if (p.flags?.instant_book) filters.instant_book = true;
        TOGGLE_FILTERS.forEach(({ key }) => { if (p.flags?.[key]) filters[key] = true; });
        onApply({ location: p.location || '', check_in: p.flags?.day_use ? '' : (p.check_in || ''), check_out: p.flags?.day_use ? '' : (p.check_out || ''), guests: p.guests || '', filters });
        onClose();
    };

    const reset = () => { setState({ msgs: [], params: {} }); setText(''); };

    if (!open) return null;
    const last = [...state.msgs].reverse().find((x) => x.role === 'assistant' && x.data);

    return (
        <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/40 md:p-6" onClick={onClose} data-testid="trip-planner">
            <div className="relative flex h-full w-full flex-col bg-stone-50 md:h-[82vh] md:max-w-2xl md:rounded-3xl md:shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-3 bg-gradient-to-r from-[#e07b39] via-orange-500 to-rose-500 px-4 py-3 text-white pt-[max(0.75rem,env(safe-area-inset-top))]">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20"><Sparkles className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1">
                        <p className="font-semibold leading-tight">Plan my trip</p>
                        <p className="text-xs text-white/85">Type or speak · English or हिंदी</p>
                    </div>
                    {state.msgs.length > 0 && <button onClick={reset} className="rounded-full px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 !min-h-0">New chat</button>}
                    <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/20"><X className="h-5 w-5" /></button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                    {state.msgs.length === 0 && (
                        <div className="text-center pt-6">
                            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-400 to-rose-500 text-white shadow-lg"><Sparkles className="h-7 w-7" /></div>
                            <p className="text-lg font-bold text-stone-900">Where do you want to go?</p>
                            <p className="mt-1 text-sm text-stone-500">I'll find real stays on GoBnB that fit your dates, group and budget.</p>
                            <div className="mt-5 flex flex-col gap-2 max-w-md mx-auto">
                                {EXAMPLES.map((e) => (
                                    <button key={e} onClick={() => send(e)} data-testid="planner-example"
                                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-left text-sm text-stone-700 hover:border-orange-400 hover:bg-orange-50">
                                        {e}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {state.msgs.map((m, i) => (
                        <div key={i} className={m.role === 'user' ? 'flex justify-end' : ''}>
                            {m.role === 'user' ? (
                                <div className="max-w-[80%] rounded-2xl rounded-br-md bg-gradient-to-br from-orange-500 to-rose-500 px-4 py-2.5 text-sm text-white shadow-sm">{m.text}</div>
                            ) : (
                                <div className="space-y-2.5">
                                    <div className="flex gap-2">
                                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-600"><Sparkles className="h-4 w-4" /></div>
                                        <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-white px-4 py-2.5 text-sm text-stone-800 shadow-sm" data-testid="planner-reply">{m.text}</div>
                                    </div>
                                    {m.data?.results?.length > 0 && (
                                        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pl-13 pb-1 no-scrollbar" style={{ paddingLeft: '3.25rem' }}>
                                            {m.data.results.map((r) => <ResultCard key={r.id} r={r} params={m.data.search || m.data.params} />)}
                                        </div>
                                    )}
                                    {m.data?.tips?.length > 0 && (
                                        <div className="ml-9 rounded-2xl bg-amber-50 border border-amber-100 px-4 py-3 text-xs text-amber-900 space-y-1">
                                            {m.data.tips.map((t) => <p key={t} className="flex gap-1.5"><Lightbulb className="h-3.5 w-3.5 shrink-0 mt-0.5" />{t}</p>)}
                                        </div>
                                    )}
                                    {m.data?.total > 0 && m === last && (
                                        <button onClick={() => apply(m.data.search || m.data.params)} data-testid="planner-see-all"
                                            className="ml-9 inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800">
                                            {m.data.total === 1 ? 'See this stay' : `See all ${m.data.total} stays`} <ArrowRight className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                    {busy && (
                        <div className="flex gap-2 items-center text-sm text-stone-500" data-testid="planner-thinking">
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-100 text-orange-600"><Sparkles className="h-4 w-4 animate-pulse" /></div>
                            <span className="flex gap-1"><span className="h-2 w-2 rounded-full bg-stone-400 animate-bounce" /><span className="h-2 w-2 rounded-full bg-stone-400 animate-bounce [animation-delay:120ms]" /><span className="h-2 w-2 rounded-full bg-stone-400 animate-bounce [animation-delay:240ms]" /></span>
                        </div>
                    )}
                    <div ref={endRef} />
                </div>

                {last?.data?.suggestions?.length > 0 && !busy && (
                    <div className="flex gap-2 overflow-x-auto px-4 pb-2 no-scrollbar">
                        {last.data.suggestions.map((s) => (
                            <button key={s} onClick={() => send(s)} className="shrink-0 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-stone-900 !min-h-0" data-testid="planner-suggestion">{s}</button>
                        ))}
                    </div>
                )}
                <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2 border-t border-stone-200 bg-white px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                    <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} maxLength={600}
                        placeholder={state.msgs.length ? 'Change anything: dates, budget, people…' : 'e.g. Goa this weekend, 4 friends, under 6000'}
                        className="flex-1 rounded-full border border-stone-300 bg-stone-50 px-4 h-11 text-[15px] focus:outline-none focus:border-orange-400 focus:bg-white" data-testid="planner-input" />
                    {SR && (
                        <button type="button" onClick={listen} aria-label="Speak" className={`flex h-11 w-11 items-center justify-center rounded-full border ${listening ? 'border-rose-500 bg-rose-50 text-rose-600 animate-pulse' : 'border-stone-300 text-stone-600 hover:border-stone-900'}`}>
                            <Mic className="h-5 w-5" />
                        </button>
                    )}
                    <button type="submit" disabled={!text.trim() || busy} aria-label="Send" data-testid="planner-send"
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-rose-500 text-white disabled:opacity-40">
                        <Send className="h-5 w-5" />
                    </button>
                </form>
            </div>
        </div>
    );
}

/** Banner that opens the planner. Put it on home pages. */
export function TripPlannerBanner({ onApply, className = '' }) {
    const [open, setOpen] = useState(false);
    const close = useCallback(() => setOpen(false), []);
    return (
        <>
            <button onClick={() => setOpen(true)} data-testid="open-trip-planner"
                className={`group w-full flex items-center gap-4 rounded-3xl bg-gradient-to-r from-orange-50 via-rose-50 to-amber-50 border border-orange-100 p-4 md:p-5 text-left hover:shadow-md transition-shadow ${className}`}>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-md"><Sparkles className="h-6 w-6" /></div>
                <div className="min-w-0 flex-1">
                    <p className="font-bold text-stone-900">Plan my trip with GoBnB AI <span className="ml-1 rounded-full bg-stone-900 px-2 py-0.5 text-[10px] font-semibold text-white align-middle">NEW</span></p>
                    <p className="text-sm text-stone-600 line-clamp-2">Just type or say it: "Goa next weekend, 4 friends, under ₹6,000, with pool"</p>
                </div>
                <ArrowRight className="h-5 w-5 text-stone-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>
            <TripPlannerPanel open={open} onClose={close} onApply={onApply} />
        </>
    );
}

export default TripPlannerBanner;
