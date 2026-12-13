import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
    MessageCircle, X, ChevronLeft, Send, Loader2, Headphones, CalendarCheck, CreditCard, Home, HelpCircle,
    UserRound, Bot, CheckCheck, ChevronRight, Phone,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { api, errorMessage } from '../lib/api';
import { track } from '../lib/analytics';
import { isNativeApp } from '../lib/native';

const QUICK = [
    { q: 'How do refunds work?', a: 'Refunds follow the listing\'s cancellation policy (Flexible, Moderate or Strict) and reach your original payment method in 5-7 working days. You can see the exact refund before cancelling in Trips.' },
    { q: 'How do I contact my host?', a: 'Open Trips, tap your booking and choose "Message host". The address, Wi-Fi and arrival guide appear once the booking is confirmed.' },
    { q: 'Is listing really free for hosts?', a: 'Yes. Hosting on GoBnB is free with 0% commission. You keep 100% of your room price; guests pay a small service fee at checkout.' },
    { q: 'When does the host get paid?', a: 'Payouts go to the bank account or UPI saved in Host > Settings, after the guest checks in.' },
];

const CATEGORIES = [
    { id: 'booking', label: 'A booking', icon: CalendarCheck },
    { id: 'payment', label: 'Payment / refund', icon: CreditCard },
    { id: 'listing', label: 'Hosting / listing', icon: Home },
    { id: 'general', label: 'Something else', icon: HelpCircle },
];

const STATUS = {
    open: ['Assistant', 'bg-sky-100 text-sky-700'],
    waiting_agent: ['Waiting for team', 'bg-amber-100 text-amber-700'],
    with_agent: ['With GoBnB team', 'bg-emerald-100 text-emerald-700'],
    resolved: ['Resolved', 'bg-stone-100 text-stone-600'],
};

const time = (iso) => { try { return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };

/** Open the help chat from anywhere: openSupport({ bookingId, category, message }) */
export const openSupport = (detail = {}) => window.dispatchEvent(new CustomEvent('gobnb:support', { detail }));

const HIDE_ON = ['/super-admin', '/admin', '/login', '/reset-password', '/welcome'];
// On phones the floating button covered buttons, form fields and the tab bar on busy
// screens. There it only shows on Home and Explore; other screens open help from their
// own "Help & support" entry (Account, host Menu, host Today) via openSupport().
const PHONE_BUBBLE_ON = ['/', '/explore'];
const isPhone = () => isNativeApp || window.innerWidth < 768;

const SupportWidget = () => {
    const { user } = useAuth();
    const { pathname, search } = useLocation();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [view, setView] = useState('home'); // home | new | chat
    const [threads, setThreads] = useState([]);
    const [unread, setUnread] = useState(0);
    const [active, setActive] = useState(null);
    const [messages, setMessages] = useState([]);
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [faq, setFaq] = useState(null);
    const [draft, setDraft] = useState({ category: '', booking_id: '', message: '' });
    const [bookings, setBookings] = useState([]);
    const endRef = useRef(null);
    const isAdmin = user && ['super_admin', 'admin'].includes(user.role);

    const loadThreads = useCallback(async () => {
        if (!user || isAdmin) return;
        try {
            const r = await api.get('/support/threads');
            setThreads(r.data);
            setUnread(r.data.reduce((s, t) => s + (t.unread_user || 0), 0));
        } catch { /* ignore */ }
    }, [user, isAdmin]);

    const openThread = useCallback(async (id) => {
        try {
            const r = await api.get(`/support/threads/${id}`);
            setActive(r.data.thread); setMessages(r.data.messages); setView('chat'); setOpen(true);
            loadThreads();
        } catch (e) { toast.error(errorMessage(e, 'Could not open the chat')); }
    }, [loadThreads]);

    useEffect(() => { loadThreads(); const t = setInterval(loadThreads, 30000); return () => clearInterval(t); }, [loadThreads]);

    // Live updates while a chat is open (polling keeps working through proxies and in the app)
    useEffect(() => {
        if (!open || view !== 'chat' || !active) return undefined;
        const t = setInterval(async () => {
            try {
                const r = await api.get(`/support/threads/${active.id}`);
                setMessages((m) => (r.data.messages.length !== m.length ? r.data.messages : m));
                setActive(r.data.thread);
            } catch { /* ignore */ }
        }, 4000);
        return () => clearInterval(t);
    }, [open, view, active]);

    useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages, view]);

    // Phone: the panel is full screen. Lock the page behind it so it cannot scroll or
    // shift sideways, and put the page back exactly where it was when the chat closes
    // (iOS left the app zoomed / shifted after typing in the chat).
    useEffect(() => {
        if (!open || window.innerWidth >= 640) return undefined; // eslint-disable-line
        const y = window.scrollY;
        const { body } = document;
        const prev = { position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, overflow: body.style.overflow };
        Object.assign(body.style, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', overflow: 'hidden' });
        return () => {
            Object.assign(body.style, prev);
            if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
            window.scrollTo(0, y);
            setTimeout(() => window.scrollTo(0, y), 300);
        };
    }, [open]);

    useEffect(() => {
        const h = (e) => {
            const d = e.detail || {};
            setOpen(true);
            if (!user) { setView('home'); return; }
            setDraft({ category: d.category || (d.bookingId ? 'booking' : ''), booking_id: d.bookingId || '', message: d.message || '' });
            setView('new');
        };
        window.addEventListener('gobnb:support', h);
        return () => window.removeEventListener('gobnb:support', h);
    }, [user]);

    // Notification links: /?support=<thread id>
    useEffect(() => {
        const id = new URLSearchParams(search).get('support');
        if (id && user) openThread(id);
        // eslint-disable-next-line
    }, [search, user?.id]);

    useEffect(() => {
        if (view !== 'new' || !user || bookings.length) return;
        const url = user.role === 'host' ? '/bookings/host' : '/bookings/my-trips';
        api.get(url).then((r) => setBookings((r.data || []).slice(0, 15))).catch(() => {});
    }, [view, user, bookings.length]);

    if (isAdmin || HIDE_ON.some((p) => pathname.startsWith(p))) return null;

    const start = async (e) => {
        e?.preventDefault();
        if (!draft.message.trim()) return toast.error('Please type your question');
        setBusy(true);
        try {
            const r = await api.post('/support/threads', {
                message: draft.message.trim(), category: draft.category || 'general', booking_id: draft.booking_id || undefined,
            });
            track('support_start', { category: draft.category });
            setDraft({ category: '', booking_id: '', message: '' });
            await openThread(r.data.id);
        } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
    };

    const send = async (e) => {
        e.preventDefault();
        if (!text.trim() || !active) return;
        const content = text.trim();
        setText('');
        setMessages((m) => [...m, { id: `tmp${Date.now()}`, sender: 'user', content, created_at: new Date().toISOString() }]);
        try {
            await api.post(`/support/threads/${active.id}/messages`, { content });
            setTimeout(() => openThread(active.id), 1200);
        } catch (err) { toast.error(errorMessage(err)); }
    };

    const askAgent = async () => {
        try { await api.post(`/support/threads/${active.id}/agent`); openThread(active.id); } catch (err) { toast.error(errorMessage(err)); }
    };

    const showBubble = !isPhone() || PHONE_BUBBLE_ON.includes(pathname);
    return (
        <>
            {showBubble && <motion.button onClick={() => { setOpen(!open); if (!open) { setView(active && view === 'chat' ? 'chat' : 'home'); track('support_open'); } }}
                whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} initial={{ scale: 0 }} animate={{ scale: 1 }}
                className={`fixed z-40 right-3 md:right-6 bottom-[5.5rem] md:bottom-6 h-12 w-12 justify-center sm:w-auto sm:h-14 sm:justify-start sm:pl-4 sm:pr-5 rounded-full shadow-xl bg-stone-900 text-white flex items-center gap-2 ${open ? 'hidden sm:flex' : ''}`}
                aria-label="Help and support" data-testid="support-button" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
                {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
                <span className="text-sm font-semibold hidden sm:inline">{open ? 'Close' : 'Help'}</span>
                {unread > 0 && !open && <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-primary text-[11px] font-bold flex items-center justify-center">{unread}</span>}
            </motion.button>}

            <AnimatePresence>
                {open && (
                    <motion.div initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: 0.97 }}
                        transition={{ type: 'spring', damping: 26, stiffness: 300 }}
                        className="fixed z-[80] inset-0 w-full max-w-full sm:inset-auto sm:right-6 sm:bottom-24 sm:w-[400px] sm:h-[620px] sm:max-h-[calc(100vh-120px)] bg-white sm:rounded-3xl shadow-2xl sm:border border-stone-200 flex flex-col overflow-hidden overscroll-contain"
                        data-testid="support-panel">
                        {/* Header */}
                        <div className="shrink-0 bg-gradient-to-br from-stone-900 via-stone-800 to-orange-900 text-white px-4 sm:px-5 pb-4 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] sm:pt-5">
                            <div className="flex items-center gap-2">
                                {view !== 'home' && <button onClick={() => { setView('home'); setActive(null); loadThreads(); }} className="p-1 -ml-1 rounded-full hover:bg-white/10" aria-label="Back"><ChevronLeft className="h-5 w-5" /></button>}
                                <div className="flex-1 min-w-0">
                                    <p className="font-bold text-lg leading-tight truncate">{view === 'chat' ? (active?.subject || 'Support chat') : 'GoBnB Help'}</p>
                                    <p className="text-xs text-white/70">{view === 'chat' && active ? STATUS[active.status]?.[0] : 'Usually replies in a few minutes · 8 AM - 11 PM'}</p>
                                </div>
                                <button onClick={() => setOpen(false)} className="p-1 rounded-full hover:bg-white/10" aria-label="Close"><X className="h-5 w-5" /></button>
                            </div>
                            {view === 'home' && (
                                <div className="flex -space-x-2 mt-3">
                                    {['bg-orange-400', 'bg-teal-400', 'bg-sky-400'].map((c, i) => <span key={c} className={`h-8 w-8 rounded-full ${c} ring-2 ring-stone-900 flex items-center justify-center text-xs font-bold`}>{['G', 'o', 'B'][i]}</span>)}
                                    <span className="ml-4 text-sm text-white/80 self-center pl-3">Hi{user ? ` ${user.name.split(' ')[0]}` : ''}! How can we help?</span>
                                </div>
                            )}
                        </div>

                        {/* Body */}
                        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-stone-50">
                            {view === 'home' && (
                                <div className="p-4 space-y-4">
                                    {user ? (
                                        <button onClick={() => setView('new')} className="w-full flex items-center gap-3 bg-white rounded-2xl p-4 shadow-sm border border-stone-200 hover:border-primary text-left" data-testid="support-new">
                                            <span className="rounded-xl bg-primary/10 p-2.5"><Headphones className="h-5 w-5 text-primary" /></span>
                                            <span className="flex-1"><span className="block font-semibold text-stone-900">Chat with us</span><span className="block text-xs text-stone-500">Booking, payment, listing or anything else</span></span>
                                            <ChevronRight className="h-5 w-5 text-stone-400" />
                                        </button>
                                    ) : (
                                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-stone-200">
                                            <p className="font-semibold text-stone-900">Sign in to chat with GoBnB support</p>
                                            <p className="text-xs text-stone-500 mt-1">So we can see your booking and help faster.</p>
                                            <button onClick={() => { setOpen(false); navigate(`/login?redirect=${encodeURIComponent(pathname)}`); }} className="mt-3 w-full h-10 rounded-xl bg-primary text-white font-semibold text-sm">Sign in</button>
                                        </div>
                                    )}
                                    {threads.length > 0 && (
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-2">Your conversations</p>
                                            <div className="space-y-2">
                                                {threads.slice(0, 5).map((t) => (
                                                    <button key={t.id} onClick={() => openThread(t.id)} className="w-full bg-white rounded-2xl p-3 border border-stone-200 text-left flex items-center gap-3 hover:border-stone-400">
                                                        <MessageCircle className="h-5 w-5 text-stone-400 shrink-0" />
                                                        <span className="flex-1 min-w-0">
                                                            <span className="block text-sm font-semibold text-stone-900 truncate">{t.subject}</span>
                                                            <span className="block text-xs text-stone-500 truncate">{t.last_message}</span>
                                                        </span>
                                                        {t.unread_user > 0 ? <span className="h-5 min-w-5 px-1 rounded-full bg-primary text-white text-[11px] font-bold flex items-center justify-center">{t.unread_user}</span>
                                                            : <span className={`text-[10px] px-2 py-0.5 rounded-full ${STATUS[t.status]?.[1]}`}>{STATUS[t.status]?.[0]}</span>}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    <div>
                                        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-2">Quick answers</p>
                                        <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100">
                                            {QUICK.map((f, i) => (
                                                <div key={f.q}>
                                                    <button onClick={() => setFaq(faq === i ? null : i)} className="w-full flex items-center justify-between gap-2 p-3 text-left text-sm font-medium text-stone-800">
                                                        {f.q}<ChevronRight className={`h-4 w-4 text-stone-400 transition-transform ${faq === i ? 'rotate-90' : ''}`} />
                                                    </button>
                                                    <AnimatePresence>{faq === i && (
                                                        <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="px-3 pb-3 text-sm text-stone-600 overflow-hidden">{f.a}</motion.p>
                                                    )}</AnimatePresence>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    {user?.role === 'guest' && (
                                        <Link to="/dashboard" onClick={() => setOpen(false)} className="flex items-center gap-2 text-sm text-stone-600 px-1"><Phone className="h-4 w-4" />Message your host from Trips</Link>
                                    )}
                                </div>
                            )}

                            {view === 'new' && (
                                <form onSubmit={start} className="p-4 space-y-4">
                                    <div>
                                        <p className="text-sm font-semibold text-stone-800 mb-2">What do you need help with?</p>
                                        <div className="grid grid-cols-2 gap-2">
                                            {CATEGORIES.map(({ id, label, icon: Icon }) => (
                                                <button type="button" key={id} onClick={() => setDraft({ ...draft, category: id })}
                                                    className={`flex items-center gap-2 rounded-xl border-2 p-3 text-sm font-medium text-left ${draft.category === id ? 'border-primary bg-orange-50' : 'border-stone-200 bg-white'}`}>
                                                    <Icon className={`h-4 w-4 ${draft.category === id ? 'text-primary' : 'text-stone-400'}`} />{label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    {(draft.category === 'booking' || draft.category === 'payment' || draft.booking_id) && bookings.length > 0 && (
                                        <div>
                                            <p className="text-sm font-semibold text-stone-800 mb-2">Which booking?</p>
                                            <select value={draft.booking_id} onChange={(e) => setDraft({ ...draft, booking_id: e.target.value })} className="w-full h-11 rounded-xl border border-stone-300 bg-white px-3 text-base sm:text-sm">
                                                <option value="">Not about a specific booking</option>
                                                {bookings.map((b) => <option key={b.id} value={b.id}>{b.property_name || 'Booking'} · {String(b.check_in).slice(0, 10)}{b.guest_name ? ` · ${b.guest_name}` : ''}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    <div>
                                        <p className="text-sm font-semibold text-stone-800 mb-2">Your message</p>
                                        <textarea rows={5} value={draft.message} onChange={(e) => setDraft({ ...draft, message: e.target.value })} maxLength={3000}
                                            placeholder="Tell us what happened. Hindi or English, both are fine." className="w-full rounded-xl border border-stone-300 bg-white p-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" data-testid="support-message" />
                                    </div>
                                    <button type="submit" disabled={busy} className="w-full h-12 rounded-xl bg-primary text-white font-semibold flex items-center justify-center gap-2" data-testid="support-send">
                                        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <><Send className="h-4 w-4" />Start chat</>}
                                    </button>
                                </form>
                            )}

                            {view === 'chat' && (
                                <div className="p-4 space-y-3">
                                    {active?.booking && (
                                        <div className="rounded-2xl bg-white border border-stone-200 p-3 text-xs text-stone-600">
                                            <span className="font-semibold text-stone-900">{active.booking.property}</span> · {active.booking.check_in} → {active.booking.check_out} · {active.booking.status}
                                        </div>
                                    )}
                                    {messages.map((m) => {
                                        const mine = m.sender === 'user';
                                        return (
                                            <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex ${mine ? 'justify-end' : 'justify-start'} gap-2`}>
                                                {!mine && <span className={`h-7 w-7 shrink-0 rounded-full flex items-center justify-center ${m.sender === 'agent' ? 'bg-emerald-500' : 'bg-stone-800'}`}>{m.sender === 'agent' ? <UserRound className="h-4 w-4 text-white" /> : <Bot className="h-4 w-4 text-white" />}</span>}
                                                <div className={`max-w-[78%] min-w-0 break-words rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${mine ? 'bg-primary text-white rounded-br-md' : 'bg-white border border-stone-200 text-stone-800 rounded-bl-md'}`}>
                                                    {!mine && <p className="text-[11px] font-semibold text-stone-500 mb-0.5">{m.sender_name}</p>}
                                                    {m.content}
                                                    <p className={`text-[10px] mt-1 flex items-center gap-1 ${mine ? 'text-white/70 justify-end' : 'text-stone-400'}`}>{time(m.created_at)}{mine && <CheckCheck className="h-3 w-3" />}</p>
                                                </div>
                                            </motion.div>
                                        );
                                    })}
                                    {active?.status === 'open' && messages.length > 0 && (
                                        <button onClick={askAgent} className="mx-auto flex items-center gap-1.5 text-xs font-semibold text-stone-600 bg-white border border-stone-200 rounded-full px-3 py-1.5 hover:border-stone-400" data-testid="support-agent">
                                            <UserRound className="h-3.5 w-3.5" />Talk to a person
                                        </button>
                                    )}
                                    <div ref={endRef} />
                                </div>
                            )}
                        </div>

                        {view === 'chat' && (
                            <form onSubmit={send} className="shrink-0 p-3 border-t border-stone-200 bg-white flex items-end gap-2" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
                                <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" maxLength={3000}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e); } }}
                                    className="flex-1 min-w-0 resize-none max-h-28 rounded-2xl border border-stone-300 px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" data-testid="support-input" />
                                <button type="submit" className="h-10 w-10 rounded-full bg-primary text-white flex items-center justify-center shrink-0" aria-label="Send"><Send className="h-4 w-4" /></button>
                            </form>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
};

export default SupportWidget;
