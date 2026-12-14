import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { format, isToday, isYesterday } from 'date-fns';
import { MessageCircleHeart, Search, X } from 'lucide-react';
import ChatWindow, { ChatAvatar } from '../ChatWindow';
import { api } from '../../lib/api';

/*
 * Messages inbox for guests and hosts: search, All / Unread / Enquiries / Trips filters, unread badges,
 * online dots, listing photo. Two panes on desktop; list then full-screen chat on phones.
 * role: 'guest' | 'host' limits the list to conversations where I am that side (null = both).
 */
const when = (s) => {
    const d = s ? new Date(s) : null;
    if (!d || isNaN(d)) return '';
    return isToday(d) ? format(d, 'h:mm a') : isYesterday(d) ? 'Yesterday' : format(d, 'd MMM');
};

export default function Inbox({ role = null, openConversationId = null, openBookingId = null, onOpenChange, title = 'Messages', className = '' }) {
    const [items, setItems] = useState(null);
    const [q, setQ] = useState('');
    const [filter, setFilter] = useState('all');
    const [active, setActive] = useState(openConversationId ? { id: openConversationId } : openBookingId ? { bookingId: openBookingId } : null);

    const load = useCallback(() => {
        api.get('/chat/inbox')
            .then((r) => setItems((r.data || []).filter((c) => !role || c.my_role === role)))
            .catch(() => setItems((x) => x || []));
    }, [role]);

    useEffect(() => {
        load();
        const t = setInterval(() => { if (!document.hidden) load(); }, 8000);
        return () => clearInterval(t);
    }, [load]);
    useEffect(() => { if (openConversationId) setActive({ id: openConversationId }); }, [openConversationId]);

    const open = (c) => {
        setActive(c);
        setItems((list) => (list || []).map((x) => (x.id === c?.id ? { ...x, unread_count: 0 } : x)));
        onOpenChange && onOpenChange(c);
    };

    const shown = useMemo(() => {
        const term = q.trim().toLowerCase();
        return (items || []).filter((c) => {
            if (filter === 'unread' && !c.unread_count) return false;
            if (filter === 'enquiries' && c.kind !== 'inquiry') return false;
            if (filter === 'trips' && c.kind === 'inquiry') return false;
            if (!term) return true;
            return [c.other_name, c.property_name, c.last_message].some((v) => (v || '').toLowerCase().includes(term));
        });
    }, [items, q, filter]);

    const unreadTotal = (items || []).reduce((n, c) => n + (c.unread_count || 0), 0);
    const filters = [['all', 'All'], ['unread', `Unread${unreadTotal ? ` (${unreadTotal})` : ''}`], ['enquiries', 'Enquiries'], ['trips', role === 'host' ? 'Bookings' : 'Trips']];

    return (
        <div className={`flex h-full min-h-0 bg-white md:rounded-2xl md:border md:border-stone-200 md:shadow-sm overflow-hidden ${className}`} data-testid="inbox">
            {/* List */}
            <div className={`${active ? 'hidden md:flex' : 'flex'} w-full md:w-[22rem] md:border-r border-stone-100 flex-col min-h-0`}>
                <div className="px-4 pt-4 pb-3 shrink-0">
                    <div className="flex items-center justify-between">
                        <h2 className="text-xl font-bold text-stone-900">{title}</h2>
                        {unreadTotal > 0 && <span className="rounded-full bg-rose-500 text-white text-xs font-bold px-2 py-0.5">{unreadTotal} new</span>}
                    </div>
                    <div className="mt-3 flex items-center gap-2 rounded-full bg-stone-100 px-3 focus-within:ring-2 focus-within:ring-orange-300">
                        <Search className="h-4 w-4 text-stone-400" />
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, stay or message"
                            className="flex-1 bg-transparent py-2 text-base sm:text-sm focus:outline-none" data-testid="inbox-search" />
                        {q && <button type="button" onClick={() => setQ('')} aria-label="Clear" className="!min-h-0"><X className="h-4 w-4 text-stone-400" /></button>}
                    </div>
                    <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar">
                        {filters.map(([k, label]) => (
                            <button key={k} type="button" onClick={() => setFilter(k)}
                                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold border transition !min-h-0 ${filter === k ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'}`}
                                data-testid={`inbox-filter-${k}`}>{label}</button>
                        ))}
                    </div>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto">
                    {items === null ? (
                        <div className="space-y-2 px-4">{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-stone-100 animate-pulse" />)}</div>
                    ) : shown.length === 0 ? (
                        <div className="flex flex-col items-center text-center px-8 py-12" data-testid="inbox-empty">
                            <span className="h-16 w-16 rounded-full bg-gradient-to-br from-orange-100 to-rose-100 flex items-center justify-center mb-3">
                                <MessageCircleHeart className="h-8 w-8 text-orange-500" />
                            </span>
                            <p className="font-semibold text-stone-900">{items.length ? 'No chats match' : 'No messages yet'}</p>
                            <p className="text-sm text-stone-500 mt-1">{role === 'host' ? 'When guests ask about your place, their messages show up here.' : 'Tap “Message host” on any stay to ask about dates, food, parking and more.'}</p>
                        </div>
                    ) : shown.map((c) => (
                        <button key={c.id} type="button" onClick={() => open(c)} data-testid="inbox-item"
                            className={`w-full flex items-center gap-3 px-4 py-3 text-left transition hover:bg-orange-50/60 ${active?.id === c.id ? 'bg-orange-50' : ''}`}>
                            <span className="relative shrink-0">
                                <ChatAvatar name={c.other_name} src={c.other_avatar} online={c.online} size="h-12 w-12" />
                                {c.property_image && <img src={c.property_image} alt="" className="absolute -bottom-1 -right-1 h-6 w-6 rounded-md object-cover ring-2 ring-white" onError={(e) => { e.target.style.display = 'none'; }} />}
                            </span>
                            <span className="flex-1 min-w-0">
                                <span className="flex items-center justify-between gap-2">
                                    <span className={`truncate ${c.unread_count ? 'font-bold text-stone-900' : 'font-semibold text-stone-800'}`}>{c.other_name}</span>
                                    <span className={`text-[11px] shrink-0 ${c.unread_count ? 'text-rose-500 font-semibold' : 'text-stone-400'}`}>{when(c.last_message_time)}</span>
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-stone-500 truncate">
                                    <span className={`shrink-0 rounded px-1.5 py-px text-[10px] font-semibold ${c.kind === 'inquiry' ? 'bg-violet-100 text-violet-700' : 'bg-emerald-100 text-emerald-700'}`}>{c.kind === 'inquiry' ? 'Enquiry' : (c.booking?.status || 'Trip')}</span>
                                    <span className="truncate">{c.property_name}</span>
                                </span>
                                <span className="flex items-center justify-between gap-2">
                                    <span className={`text-sm truncate ${c.unread_count ? 'text-stone-900 font-medium' : 'text-stone-500'}`}>{c.last_message || 'Say hello 👋'}</span>
                                    {c.unread_count > 0 && <span className="h-5 min-w-5 px-1.5 rounded-full bg-gradient-to-br from-orange-500 to-rose-500 text-white text-[11px] font-bold flex items-center justify-center shrink-0">{c.unread_count}</span>}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Conversation */}
            <div className={`${active ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 min-h-0 flex-col`}>
                {active ? (
                    <div className="flex-1 min-h-0 [&>div]:rounded-none [&>div]:border-0 [&>div]:shadow-none">
                        <ChatWindow
                            key={active.id || active.bookingId}
                            conversationId={active.id}
                            bookingId={active.id ? undefined : active.bookingId}
                            onBack={() => { open(null); load(); }}
                        />
                    </div>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-10 bg-[#FBF6F0]"
                        style={{ backgroundImage: 'radial-gradient(rgba(237,122,27,0.08) 1px, transparent 1px)', backgroundSize: '18px 18px' }}>
                        <span className="h-20 w-20 rounded-full bg-white shadow flex items-center justify-center mb-4"><MessageCircleHeart className="h-10 w-10 text-orange-500" /></span>
                        <p className="text-lg font-semibold text-stone-900">Pick a chat to start</p>
                        <p className="text-sm text-stone-500 mt-1 max-w-xs">Send photos, quick replies and emoji. Phone and WhatsApp unlock once a booking is confirmed.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
