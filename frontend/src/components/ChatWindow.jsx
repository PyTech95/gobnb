import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns';
import {
    ArrowDown, ArrowLeft, Check, CheckCheck, Clock, CornerUpLeft, ImagePlus, Loader2, Phone,
    SendHorizontal, ShieldCheck, Smile, Sparkles, Star, X, AlertCircle, Pencil, Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../lib/api';
import ChatSafetyMenu, { BlockedNotice } from './safety/ChatSafetyMenu';
import ReportDialog from './safety/ReportDialog';

/*
 * GoBnB chat: WhatsApp-style conversation between a guest and a host.
 * Give `bookingId` (trip chat), `propertyId` (ask the host before booking) or `conversationId` (reopen).
 * Photos, reply-to, emoji, read ticks, typing…, online / "usually replies within an hour",
 * listing + trip card, host quick replies, and Call / WhatsApp once the booking is confirmed.
 */

const EMOJIS = ['😊', '😀', '😂', '😍', '🙏', '👍', '👌', '🙌', '🎉', '❤️', '🔥', '✨', '😅', '🤔', '😢', '😎',
    '🏡', '🏖️', '🏔️', '🌴', '🚗', '✈️', '🧳', '🍽️', '☕', '🛏️', '📍', '🕑', '✅', '❌', '💯', '👋'];
const GUEST_SUGGESTIONS = ['Is it available on my dates?', 'Is parking available?', 'Can I check in early?',
    'Are meals available?', 'Is it couple friendly?', 'Can you share more photos?'];
const STATUS_STYLE = {
    confirmed: 'bg-emerald-100 text-emerald-700', completed: 'bg-sky-100 text-sky-700', pending: 'bg-amber-100 text-amber-700',
    cancelled: 'bg-stone-200 text-stone-600', rejected: 'bg-rose-100 text-rose-700',
};

const fmtDay = (d) => (isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : format(d, 'd MMM yyyy'));
const safeDate = (s) => { const d = s ? new Date(s) : null; return d && !isNaN(d) ? d : null; };
const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'G';

export function ChatAvatar({ name, src, online, size = 'h-11 w-11', ring = 'ring-white' }) {
    const [bad, setBad] = useState(false);
    return (
        <span className={`relative inline-flex shrink-0 ${size}`}>
            {src && !bad
                ? <img src={src} alt="" onError={() => setBad(true)} className={`${size} rounded-full object-cover ring-2 ${ring}`} />
                : <span className={`${size} rounded-full ring-2 ${ring} bg-gradient-to-br from-amber-300 via-orange-400 to-rose-500 text-white font-bold flex items-center justify-center text-sm`}>{initials(name)}</span>}
            {online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" data-testid="chat-online-dot" />}
        </span>
    );
}

const WhatsAppIcon = (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
        <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.5h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.43 9.43 0 1 1 7.99 4.42zm8.02-17.45A11.27 11.27 0 0 0 12.04.75C5.8.75.73 5.82.72 12.06c0 1.99.52 3.94 1.51 5.65L.63 23.25l5.68-1.49a11.3 11.3 0 0 0 5.72 1.46h.01c6.24 0 11.32-5.08 11.32-11.32 0-3.02-1.18-5.87-3.3-8z" />
    </svg>
);

function TypingBubble() {
    return (
        <div className="flex justify-start" data-testid="chat-typing">
            <div className="bg-white shadow-sm rounded-2xl rounded-bl-md px-4 py-3 flex gap-1">
                {[0, 150, 300].map((d) => <span key={d} className="h-2 w-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
            </div>
        </div>
    );
}

function Lightbox({ src, onClose }) {
    if (!src) return null;
    return (
        <div className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-4" onClick={onClose} data-testid="chat-lightbox">
            <button type="button" onClick={onClose} className="absolute top-4 right-4 text-white/90 bg-white/10 rounded-full p-2 !min-h-0" aria-label="Close"><X className="h-6 w-6" /></button>
            <img src={src} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
    );
}

function QuickRepliesEditor({ replies, onSave, onClose }) {
    const [text, setText] = useState(replies.join('\n'));
    return (
        <div className="absolute inset-0 z-20 bg-black/40 flex items-end sm:items-center justify-center" data-testid="quick-replies-editor">
            <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl">
                <div className="flex items-center justify-between mb-1">
                    <h4 className="font-semibold text-stone-900">Your quick replies</h4>
                    <button type="button" onClick={onClose} className="p-1 !min-h-0" aria-label="Close"><X className="h-5 w-5 text-stone-500" /></button>
                </div>
                <p className="text-xs text-stone-500 mb-3">One reply per line. Tap a reply in any chat to send it fast.</p>
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8}
                    className="w-full rounded-xl border border-stone-200 p-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
                <button type="button" onClick={() => onSave(text.split('\n').map((s) => s.trim()).filter(Boolean))}
                    className="mt-3 w-full rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 text-white font-semibold py-2.5">Save replies</button>
            </div>
        </div>
    );
}

const ChatWindow = ({
    bookingId,
    propertyId,
    conversationId: initialConversationId,
    starter,
    onClose,
    onBack,
    currentUser,
    isOpen = true,
}) => {
    const [conversationId, setConversationId] = useState(initialConversationId || null);
    const [ctx, setCtx] = useState(null);
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [text, setText] = useState(starter || '');
    const [pending, setPending] = useState([]); // photos waiting to be sent: {id, url, preview, uploading}
    const [replyTo, setReplyTo] = useState(null);
    const [typing, setTyping] = useState(false);
    const [presence, setPresence] = useState({ online: false, last_seen: null });
    const [showEmoji, setShowEmoji] = useState(false);
    const [editReplies, setEditReplies] = useState(false);
    const [lightbox, setLightbox] = useState(null);
    const [atBottom, setAtBottom] = useState(true);
    const [newBelow, setNewBelow] = useState(0);
    const [blockState, setBlockState] = useState(null);

    const scrollRef = useRef(null);
    const inputRef = useRef(null);
    const fileRef = useRef(null);
    const lastServerTime = useRef(null);
    const lastTypingPing = useRef(0);
    const pressTimer = useRef(null);

    const storedUser = useMemo(() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } }, []);
    const me = currentUser || storedUser;
    const myId = String(me?.id || me?._id || storedUser?.id || storedUser?._id || '');
    const iAmHost = ctx ? ctx.my_role === 'host' : false;
    const other = ctx?.other;
    const chatBlocked = blockState?.blocked_by_me || blockState?.blocked_me;

    // The floating Help bubble would sit on top of the send button: hide it while a chat is open.
    useEffect(() => {
        if (!isOpen) return undefined;
        document.body.classList.add('gobnb-chat-open');
        return () => document.body.classList.remove('gobnb-chat-open');
    }, [isOpen]);

    // ---------------------------------------------------------------- data
    const mergeMessages = useCallback((incoming) => {
        if (!incoming?.length) return;
        setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const add = incoming.filter((m) => !seen.has(m.id));
            if (!add.length) return prev;
            return [...prev, ...add].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        });
        const last = incoming[incoming.length - 1];
        if (last?.created_at) lastServerTime.current = last.created_at;
    }, []);

    const poll = useCallback(async (cid) => {
        try {
            const params = lastServerTime.current ? { after: lastServerTime.current } : {};
            const { data } = await api.get(`/chat/${cid}/poll`, { params });
            const fresh = (data.messages || []).filter((m) => String(m.sender_id) !== myId);
            mergeMessages(data.messages || []);
            if (fresh.length && !isNearBottom()) setNewBelow((n) => n + fresh.length);
            const readIds = new Set(data.read_ids || []);
            if (readIds.size) setMessages((prev) => prev.map((m) => (readIds.has(m.id) && !m.is_read ? { ...m, is_read: true } : m)));
            setTyping(!!data.typing);
            setPresence({ online: !!data.online, last_seen: data.last_seen });
        } catch { /* offline for a moment: try again next tick */ }
    }, [mergeMessages, myId]); // eslint-disable-line

    useEffect(() => {
        if (!isOpen || !(bookingId || propertyId || initialConversationId)) return undefined;
        let alive = true;
        let timer = null;
        lastServerTime.current = null;
        setMessages([]); setCtx(null); setLoading(true); setLoadError('');
        (async () => {
            try {
                const conv = bookingId
                    ? (await api.post('/conversations', { booking_id: bookingId })).data
                    : propertyId
                        ? (await api.post('/conversations/inquiry', { property_id: propertyId })).data
                        : { id: initialConversationId };
                if (!alive) return;
                setConversationId(conv.id);
                const [c] = await Promise.all([api.get(`/chat/${conv.id}/context`), poll(conv.id)]);
                if (!alive) return;
                setCtx(c.data);
                setPresence({ online: c.data.other?.online, last_seen: c.data.other?.last_seen });
                const tick = async () => {
                    await poll(conv.id);
                    if (alive) timer = setTimeout(tick, document.hidden ? 10000 : 3000);
                };
                timer = setTimeout(tick, 3000);
            } catch (e) {
                if (alive) setLoadError(errorMessage(e, 'Could not open this chat.'));
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => { alive = false; clearTimeout(timer); };
    }, [isOpen, bookingId, propertyId, initialConversationId]); // eslint-disable-line

    // ---------------------------------------------------------------- scrolling
    const isNearBottom = () => {
        const el = scrollRef.current;
        return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    };
    const scrollToBottom = (smooth = true) => {
        const el = scrollRef.current;
        if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
        setNewBelow(0);
    };
    const firstScroll = useRef(true);
    useLayoutEffect(() => {
        if (!messages.length) return;
        if (firstScroll.current) { scrollToBottom(false); firstScroll.current = false; return; }
        const last = messages[messages.length - 1];
        if (atBottom || String(last.sender_id) === myId) scrollToBottom(true);
    }, [messages.length, typing]); // eslint-disable-line
    const onScroll = () => { const b = isNearBottom(); setAtBottom(b); if (b) setNewBelow(0); };

    // ---------------------------------------------------------------- sending
    const pingTyping = () => {
        if (!conversationId || Date.now() - lastTypingPing.current < 3000) return;
        lastTypingPing.current = Date.now();
        api.post(`/chat/${conversationId}/typing`).catch(() => {});
    };

    const autoGrow = (el) => { if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 128)}px`; };
    useEffect(() => { autoGrow(inputRef.current); }, [text]);

    const deliver = async (draft) => {
        try {
            const { data } = await api.post('/messages', {
                conversation_id: conversationId, content: draft.content, attachments: draft.attachments, reply_to: draft.reply_to?.id,
            });
            setMessages((prev) => prev.map((m) => (m.id === draft.id ? { ...data } : m)));
            if (data.created_at) lastServerTime.current = lastServerTime.current && new Date(lastServerTime.current) > new Date(data.created_at) ? lastServerTime.current : data.created_at;
        } catch (e) {
            setMessages((prev) => prev.map((m) => (m.id === draft.id ? { ...m, failed: true, sending: false } : m)));
            toast.error(errorMessage(e, 'Message not sent. Tap it to try again.'));
        }
    };

    const send = (content = text) => {
        const body = (content || '').trim();
        const photos = pending.filter((p) => p.url).map((p) => p.url);
        if (pending.some((p) => p.uploading)) { toast.message('Photo is still uploading…'); return; }
        if ((!body && !photos.length) || !conversationId || chatBlocked) return;
        const draft = {
            id: `tmp-${Date.now()}`, conversation_id: conversationId, sender_id: myId, sender_name: me?.name,
            content: body, attachments: photos, reply_to: replyTo ? { id: replyTo.id, sender_name: replyTo.sender_name, content: replyTo.content || '📷 Photo' } : null,
            created_at: new Date().toISOString(), sending: true,
        };
        setMessages((prev) => [...prev, draft]);
        if (content === text) setText('');
        setPending([]); setReplyTo(null); setShowEmoji(false);
        deliver(draft);
        inputRef.current?.focus();
    };

    const retry = (m) => {
        if (!m.failed) return;
        const draft = { ...m, failed: false, sending: true };
        setMessages((prev) => prev.map((x) => (x.id === m.id ? draft : x)));
        deliver(draft);
    };

    const pickPhotos = async (files) => {
        const list = Array.from(files || []).slice(0, 6 - pending.length);
        for (const f of list) {
            const id = `${f.name}-${Math.random()}`;
            const preview = URL.createObjectURL(f);
            setPending((p) => [...p, { id, preview, uploading: true }]);
            try {
                const fd = new FormData();
                fd.append('file', f);
                const { data } = await api.post('/uploads', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
                setPending((p) => p.map((x) => (x.id === id ? { ...x, url: data.url, uploading: false } : x)));
            } catch (e) {
                setPending((p) => p.filter((x) => x.id !== id));
                toast.error(errorMessage(e, 'Photo upload failed'));
            }
        }
        if (fileRef.current) fileRef.current.value = '';
    };

    const saveReplies = async (replies) => {
        try {
            const { data } = await api.put('/chat/quick-replies', { replies });
            setCtx((c) => ({ ...c, quick_replies: data.replies }));
            setEditReplies(false);
            toast.success('Quick replies saved');
        } catch (e) { toast.error(errorMessage(e)); }
    };

    const startPress = (m) => { pressTimer.current = setTimeout(() => setReplyTo(m), 450); };
    const endPress = () => clearTimeout(pressTimer.current);

    // ---------------------------------------------------------------- render helpers
    const statusLine = typing ? 'typing…'
        : presence.online ? 'Online'
            : (!iAmHost && ctx?.host_stats?.response_time) ? `Usually replies ${ctx.host_stats.response_time}`
                : presence.last_seen ? `Last seen ${formatDistanceToNowStrict(new Date(presence.last_seen))} ago`
                    : iAmHost ? 'Guest' : 'Host';

    const groups = useMemo(() => {
        const out = [];
        messages.forEach((m, i) => {
            const d = safeDate(m.created_at) || new Date();
            const day = fmtDay(d);
            if (!out.length || out[out.length - 1].day !== day) out.push({ day, items: [] });
            const prev = messages[i - 1];
            const next = messages[i + 1];
            const mine = String(m.sender_id) === myId;
            const sameAsPrev = prev && String(prev.sender_id) === String(m.sender_id) && fmtDay(safeDate(prev.created_at) || d) === day;
            const sameAsNext = next && String(next.sender_id) === String(m.sender_id) && fmtDay(safeDate(next.created_at) || d) === day;
            out[out.length - 1].items.push({ m, mine, first: !sameAsPrev, last: !sameAsNext, time: d });
        });
        return out;
    }, [messages, myId]);

    if (!isOpen) return null;

    const listing = ctx?.listing;
    const booking = ctx?.booking;
    const isInquiry = ctx?.kind === 'inquiry';
    const quickReplies = iAmHost ? (ctx?.quick_replies || []) : (messages.length < 4 && isInquiry ? GUEST_SUGGESTIONS : []);
    const canSend = (text.trim() || pending.some((p) => p.url)) && !chatBlocked;

    return (
        <div className="relative flex flex-col h-full bg-white rounded-2xl shadow-xl border border-stone-200 overflow-hidden" data-testid="chat-window">
            {/* Header */}
            <div className="relative bg-gradient-to-r from-orange-500 via-orange-500 to-rose-500 text-white px-3 pt-3 pb-3 shrink-0">
                <div className="flex items-center gap-2">
                    {onBack && (
                        <button type="button" onClick={onBack} aria-label="Back" className="p-1.5 -ml-1 rounded-full hover:bg-white/15 !min-h-0" data-testid="chat-back">
                            <ArrowLeft className="h-5 w-5" />
                        </button>
                    )}
                    <ChatAvatar name={other?.name} src={other?.avatar} online={presence.online} ring="ring-white/70" />
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                            <h3 className="font-semibold truncate text-[15px]" data-testid="chat-other-name">{other?.name || (loading ? 'Opening chat…' : 'Chat')}</h3>
                            {other?.verified && <ShieldCheck className="h-4 w-4 text-white/90 shrink-0" aria-label="Verified" />}
                        </div>
                        <p className={`text-xs truncate ${typing ? 'text-white font-medium' : 'text-white/85'}`} data-testid="chat-status-line">{ctx ? statusLine : ' '}</p>
                    </div>
                    {ctx?.contact && (
                        <>
                            <a href={`tel:${ctx.contact.phone}`} aria-label="Call" className="p-2 rounded-full hover:bg-white/15" data-testid="chat-call"><Phone className="h-5 w-5" /></a>
                            <a href={ctx.contact.whatsapp} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="p-2 rounded-full hover:bg-white/15" data-testid="chat-whatsapp"><WhatsAppIcon className="h-5 w-5" /></a>
                        </>
                    )}
                    <div className="[&_button]:text-white [&_button:hover]:bg-white/15">
                        <ChatSafetyMenu otherUserId={other?.id} otherName={other?.name || 'this person'} onChange={setBlockState} />
                    </div>
                    {onClose && (
                        <button type="button" onClick={onClose} aria-label="Close chat" className="p-2 rounded-full hover:bg-white/15 !min-h-0" data-testid="chat-close"><X className="h-5 w-5" /></button>
                    )}
                </div>
            </div>

            {/* Listing / trip card */}
            {listing && (
                <div className="px-3 -mt-0 pt-2.5 pb-2 bg-[#FBF6F0] border-b border-orange-100 shrink-0">
                    <div className="flex items-center gap-3 bg-white rounded-xl shadow-sm border border-stone-100 p-2" data-testid="chat-listing-card">
                        {listing.image
                            ? <img src={listing.image} alt="" className="h-12 w-12 rounded-lg object-cover bg-stone-100 shrink-0" onError={(e) => { e.target.style.visibility = 'hidden'; }} />
                            : <span className="h-12 w-12 rounded-lg bg-orange-100 shrink-0" />}
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-stone-900 truncate">{listing.title}</p>
                            {booking ? (
                                <p className="text-xs text-stone-500 truncate">
                                    {safeDate(booking.check_in) && format(safeDate(booking.check_in), 'd MMM')} – {safeDate(booking.check_out) && format(safeDate(booking.check_out), 'd MMM')}
                                    {booking.guests ? ` · ${booking.guests} guest${booking.guests > 1 ? 's' : ''}` : ''}
                                    {booking.total_text ? ` · ${booking.total_text}` : ''}
                                </p>
                            ) : (
                                <p className="text-xs text-stone-500 truncate flex items-center gap-1">
                                    {listing.price_per_night ? <span>₹{Math.round(listing.price_per_night).toLocaleString('en-IN')}/night</span> : null}
                                    {listing.rating ? <span className="inline-flex items-center gap-0.5"> · <Star className="h-3 w-3 fill-amber-400 text-amber-400" />{Number(listing.rating).toFixed(1)}</span> : null}
                                    {listing.city ? <span className="truncate"> · {listing.city}</span> : null}
                                </p>
                            )}
                        </div>
                        {booking ? (
                            <span className={`text-[11px] font-semibold rounded-full px-2 py-1 capitalize ${STATUS_STYLE[booking.status] || 'bg-stone-100 text-stone-600'}`}>{booking.status}</span>
                        ) : !iAmHost ? (
                            <Link to={`/properties/${listing.id}`} onClick={onClose} className="text-xs font-semibold rounded-full bg-stone-900 text-white px-3 py-1.5 whitespace-nowrap" data-testid="chat-book-now">Book now</Link>
                        ) : (
                            <span className="text-[11px] font-semibold rounded-full px-2 py-1 bg-violet-100 text-violet-700">Enquiry</span>
                        )}
                    </div>
                </div>
            )}

            {/* Messages */}
            <div ref={scrollRef} onScroll={onScroll} className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3"
                style={{ backgroundColor: '#FBF6F0', backgroundImage: 'radial-gradient(rgba(237,122,27,0.07) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
                data-testid="chat-messages">
                {loading ? (
                    <div className="h-full flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-orange-500" /></div>
                ) : loadError ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-6">
                        <AlertCircle className="h-10 w-10 text-rose-400 mb-2" />
                        <p className="text-sm text-stone-700">{loadError}</p>
                    </div>
                ) : (
                    <>
                        {/* Welcome card */}
                        {messages.length < 3 && (
                            <div className="mx-auto max-w-sm text-center bg-white/90 rounded-2xl shadow-sm border border-orange-100 p-4 mb-4" data-testid="chat-welcome">
                                <ChatAvatar name={other?.name} src={other?.avatar} online={presence.online} size="h-14 w-14" />
                                <p className="mt-2 font-semibold text-stone-900">{iAmHost ? `Say hello to ${other?.name || 'your guest'} 👋` : `Ask ${other?.name || 'the host'} anything`}</p>
                                {!iAmHost && (
                                    <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-stone-500">
                                        {ctx?.host_stats?.response_time && <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />Replies {ctx.host_stats.response_time}</span>}
                                        {ctx?.host_stats?.response_rate != null && <span>{ctx.host_stats.response_rate}% response rate</span>}
                                        {other?.joined_year && <span>On GoBnB since {other.joined_year}</span>}
                                    </div>
                                )}
                                <p className="mt-3 text-[11px] text-stone-500 flex items-start gap-1.5 text-left bg-stone-50 rounded-lg p-2">
                                    <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-600" />
                                    For your safety, always pay and book through GoBnB. Never share OTPs or send money outside the app.
                                    {!ctx?.contact && booking?.status !== 'confirmed' && ' Phone numbers are shared once the booking is confirmed.'}
                                </p>
                            </div>
                        )}
                        {groups.map((g) => (
                            <div key={g.day}>
                                <div className="sticky top-0 z-[1] flex justify-center my-3">
                                    <span className="text-[11px] font-medium text-stone-600 bg-white/90 shadow-sm px-3 py-1 rounded-full">{g.day}</span>
                                </div>
                                {g.items.map(({ m, mine, first, last, time }) => (
                                    <div key={m.id} className={`group flex ${mine ? 'justify-end' : 'justify-start'} ${last ? 'mb-2' : 'mb-0.5'}`} data-testid={mine ? 'chat-msg-mine' : 'chat-msg-theirs'}>
                                        {mine && !m.sending && !m.failed && (
                                            <button type="button" onClick={() => setReplyTo(m)} aria-label="Reply" className="self-center mr-1 opacity-0 group-hover:opacity-100 p-1 rounded-full text-stone-400 hover:bg-white !min-h-0"><CornerUpLeft className="h-4 w-4" /></button>
                                        )}
                                        <div
                                            onClick={() => retry(m)}
                                            onTouchStart={() => startPress(m)} onTouchEnd={endPress} onTouchMove={endPress}
                                            onDoubleClick={() => setReplyTo(m)}
                                            className={`relative max-w-[80%] sm:max-w-[70%] px-3 pt-2 pb-1.5 shadow-sm select-text
                                                ${mine ? 'bg-gradient-to-br from-orange-500 to-rose-500 text-white' : 'bg-white text-stone-900'}
                                                ${mine ? `rounded-2xl ${last ? 'rounded-br-md' : ''} ${first ? '' : 'rounded-tr-md'}` : `rounded-2xl ${last ? 'rounded-bl-md' : ''} ${first ? '' : 'rounded-tl-md'}`}
                                                ${m.failed ? 'opacity-70 cursor-pointer ring-2 ring-rose-300' : ''}`}>
                                            {m.reply_to && (
                                                <div className={`mb-1.5 rounded-lg px-2 py-1 text-xs border-l-4 ${mine ? 'bg-white/15 border-white/70' : 'bg-orange-50 border-orange-400'}`}>
                                                    <p className="font-semibold truncate">{String(m.reply_to.sender_name || '') === String(me?.name || '') && mine ? 'You' : m.reply_to.sender_name}</p>
                                                    <p className="truncate opacity-90">{m.reply_to.content}</p>
                                                </div>
                                            )}
                                            {m.attachments?.length > 0 && (
                                                <div className={`grid gap-1 mb-1 ${m.attachments.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                                    {m.attachments.map((u) => (
                                                        <button type="button" key={u} onClick={(e) => { e.stopPropagation(); setLightbox(u); }} className="block !min-h-0">
                                                            <img src={u} alt="Shared" className={`rounded-xl object-cover bg-black/10 ${m.attachments.length > 1 ? 'h-28 w-full' : 'max-h-64 w-full'}`} />
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                            {m.removed ? <p className="text-sm italic opacity-70">This message was removed</p>
                                                : m.content ? <p className="text-[15px] leading-snug whitespace-pre-wrap break-words">{m.content}</p> : null}
                                            <div className={`flex items-center justify-end gap-1 mt-0.5 text-[10px] ${mine ? 'text-white/80' : 'text-stone-400'}`}>
                                                <span>{format(time, 'h:mm a')}</span>
                                                {mine && (m.failed ? <AlertCircle className="h-3.5 w-3.5 text-white" />
                                                    : m.sending ? <Clock className="h-3 w-3" />
                                                        : m.is_read ? <CheckCheck className="h-3.5 w-3.5 text-sky-200" data-testid="tick-read" />
                                                            : <Check className="h-3.5 w-3.5" data-testid="tick-sent" />)}
                                            </div>
                                            {m.failed && <p className="text-[10px] text-white/90">Not sent · tap to retry</p>}
                                        </div>
                                        {!mine && (
                                            <span className="self-center ml-1 flex opacity-0 group-hover:opacity-100">
                                                <button type="button" onClick={() => setReplyTo(m)} aria-label="Reply" className="p-1 rounded-full text-stone-400 hover:bg-white !min-h-0"><CornerUpLeft className="h-4 w-4" /></button>
                                                {!m.removed && <ReportDialog targetType="message" targetId={m.id} className="text-[10px] text-stone-400" />}
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ))}
                        {typing && <TypingBubble />}
                    </>
                )}
            </div>

            {(!atBottom || newBelow > 0) && !loading && (
                <button type="button" onClick={() => scrollToBottom(true)} aria-label="Scroll to latest"
                    className="absolute right-4 bottom-36 z-10 h-10 w-10 rounded-full bg-white shadow-lg border border-stone-200 flex items-center justify-center text-stone-700 !min-h-0">
                    <ArrowDown className="h-5 w-5" />
                    {newBelow > 0 && <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">{newBelow}</span>}
                </button>
            )}

            <BlockedNotice status={blockState} />

            {/* Composer */}
            {!loadError && (
                <div className="shrink-0 bg-white border-t border-stone-100 px-2 pt-2 pb-2">
                    {quickReplies.length > 0 && !chatBlocked && (
                        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 px-1" data-testid="chat-quick-replies">
                            {iAmHost && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 shrink-0"><Sparkles className="h-3.5 w-3.5" />Quick</span>}
                            {quickReplies.map((q) => (
                                <button key={q} type="button" onClick={() => (iAmHost ? setText(q) : send(q))}
                                    className="shrink-0 max-w-[16rem] truncate rounded-full border border-orange-200 bg-orange-50 text-orange-800 px-3 py-1.5 text-xs font-medium hover:bg-orange-100 !min-h-0">{q}</button>
                            ))}
                            {iAmHost && (
                                <button type="button" onClick={() => setEditReplies(true)} className="shrink-0 inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-xs text-stone-600 !min-h-0" data-testid="edit-quick-replies">
                                    <Pencil className="h-3 w-3" />Edit
                                </button>
                            )}
                        </div>
                    )}
                    {replyTo && (
                        <div className="mx-1 mb-2 flex items-center gap-2 rounded-xl bg-orange-50 border-l-4 border-orange-400 px-3 py-1.5" data-testid="chat-reply-preview">
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-orange-700">Replying to {String(replyTo.sender_id) === myId ? 'yourself' : replyTo.sender_name}</p>
                                <p className="text-xs text-stone-600 truncate">{replyTo.content || '📷 Photo'}</p>
                            </div>
                            <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="p-1 !min-h-0"><X className="h-4 w-4 text-stone-500" /></button>
                        </div>
                    )}
                    {pending.length > 0 && (
                        <div className="flex gap-2 px-1 pb-2 overflow-x-auto">
                            {pending.map((p) => (
                                <div key={p.id} className="relative h-16 w-16 shrink-0">
                                    <img src={p.preview} alt="" className="h-16 w-16 rounded-xl object-cover" />
                                    {p.uploading && <span className="absolute inset-0 rounded-xl bg-black/40 flex items-center justify-center"><Loader2 className="h-5 w-5 text-white animate-spin" /></span>}
                                    <button type="button" onClick={() => setPending((x) => x.filter((y) => y.id !== p.id))} aria-label="Remove photo"
                                        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-stone-900 text-white flex items-center justify-center !min-h-0"><X className="h-3 w-3" /></button>
                                </div>
                            ))}
                        </div>
                    )}
                    {showEmoji && (
                        <div className="mx-1 mb-2 grid grid-cols-8 gap-1 rounded-2xl border border-stone-100 bg-stone-50 p-2" data-testid="chat-emoji-panel">
                            {EMOJIS.map((e) => (
                                <button key={e} type="button" onClick={() => { setText((t) => t + e); inputRef.current?.focus(); }} className="text-xl leading-none p-1.5 rounded-lg hover:bg-white !min-h-0">{e}</button>
                            ))}
                        </div>
                    )}
                    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2">
                        <div className="flex-1 flex items-end gap-1 rounded-3xl bg-stone-100 px-2 py-1 focus-within:ring-2 focus-within:ring-orange-300 focus-within:bg-white transition">
                            <button type="button" onClick={() => setShowEmoji((v) => !v)} aria-label="Emoji" className={`p-2 rounded-full !min-h-0 ${showEmoji ? 'text-orange-500' : 'text-stone-500'}`} data-testid="chat-emoji"><Smile className="h-5 w-5" /></button>
                            <textarea
                                ref={inputRef}
                                rows={1}
                                value={text}
                                onChange={(e) => { setText(e.target.value); pingTyping(); }}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(); } }}
                                placeholder={chatBlocked ? 'You can’t message this person' : 'Message…'}
                                disabled={loading || chatBlocked}
                                className="flex-1 resize-none bg-transparent py-2 text-base sm:text-[15px] leading-6 max-h-32 focus:outline-none placeholder:text-stone-400"
                                data-testid="chat-input"
                            />
                            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => pickPhotos(e.target.files)} data-testid="chat-file" />
                            <button type="button" onClick={() => fileRef.current?.click()} disabled={chatBlocked || pending.length >= 6} aria-label="Send photo" className="p-2 rounded-full text-stone-500 hover:text-orange-500 !min-h-0" data-testid="chat-attach"><ImagePlus className="h-5 w-5" /></button>
                        </div>
                        <button type="submit" disabled={!canSend} aria-label="Send"
                            className={`h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-white shadow-md transition-all !min-h-0
                                ${canSend ? 'bg-gradient-to-br from-orange-500 to-rose-500 scale-100 hover:scale-105' : 'bg-stone-300 scale-95'}`}
                            data-testid="chat-send">
                            <SendHorizontal className="h-5 w-5" />
                        </button>
                    </form>
                </div>
            )}

            {editReplies && <QuickRepliesEditor replies={ctx?.quick_replies || []} onSave={saveReplies} onClose={() => setEditReplies(false)} />}
            <Lightbox src={lightbox} onClose={() => setLightbox(null)} />
        </div>
    );
};

export default ChatWindow;
