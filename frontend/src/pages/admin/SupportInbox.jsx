import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Headphones, Send, Bot, UserRound, CheckCircle2, Search, CalendarCheck, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';

const FILTERS = [['active', 'Active'], ['waiting_agent', 'Waiting for team'], ['with_agent', 'With team'], ['open', 'AI handling'], ['resolved', 'Resolved'], ['all', 'All']];
const STATUS = {
    open: ['AI handling', 'bg-sky-100 text-sky-700'],
    waiting_agent: ['Needs reply', 'bg-amber-100 text-amber-800'],
    with_agent: ['With team', 'bg-emerald-100 text-emerald-700'],
    resolved: ['Resolved', 'bg-stone-100 text-stone-600'],
};
const when = (iso) => { try { return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };

/** Admin inbox for support chats from guests and hosts. */
export default function SupportInbox() {
    const [filter, setFilter] = useState('active');
    const [data, setData] = useState({ items: [], counts: {} });
    const [q, setQ] = useState('');
    const [active, setActive] = useState(null);
    const [messages, setMessages] = useState([]);
    const [text, setText] = useState('');
    const endRef = useRef(null);

    const load = useCallback(async () => {
        try { const r = await api.get('/admin/support/threads', { params: { status: filter } }); setData(r.data); } catch (e) { toast.error(errorMessage(e)); }
    }, [filter]);
    const open = useCallback(async (id) => {
        try { const r = await api.get(`/support/threads/${id}`); setActive(r.data.thread); setMessages(r.data.messages); } catch (e) { toast.error(errorMessage(e)); }
    }, []);

    useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
    useEffect(() => {
        if (!active) return undefined;
        const t = setInterval(() => open(active.id), 5000);
        return () => clearInterval(t);
    }, [active, open]);
    useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);

    const send = async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        try { await api.post(`/support/threads/${active.id}/messages`, { content: text.trim() }); setText(''); open(active.id); load(); }
        catch (err) { toast.error(errorMessage(err)); }
    };
    const setStatus = async (status) => {
        try { await api.post(`/support/threads/${active.id}/status`, { status }); open(active.id); load(); toast.success('Updated'); }
        catch (err) { toast.error(errorMessage(err)); }
    };

    const items = data.items.filter((t) => !q || `${t.user_name} ${t.user_email} ${t.subject}`.toLowerCase().includes(q.toLowerCase()));
    return (
        <div className="p-4 sm:p-8 space-y-4" data-testid="support-inbox">
            <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 flex items-center gap-2"><Headphones className="h-7 w-7" />Support inbox</h1>
                    <p className="text-stone-500">Chats from guests and hosts. Reply here; they get a notification and email.</p>
                </div>
                <button onClick={load} className="h-10 px-4 rounded-xl border border-stone-300 text-sm font-semibold flex items-center gap-2"><RefreshCw className="h-4 w-4" />Refresh</button>
            </div>
            <div className="flex gap-2 flex-wrap">
                {FILTERS.map(([k, label]) => (
                    <button key={k} onClick={() => setFilter(k)} className={`h-9 px-3 rounded-full text-sm font-medium border ${filter === k ? 'bg-stone-900 text-white border-stone-900' : 'bg-white border-stone-300 text-stone-700'}`}>
                        {label}{k !== 'active' && k !== 'all' && data.counts[k] ? ` (${data.counts[k]})` : ''}
                    </button>
                ))}
            </div>
            <div className="grid lg:grid-cols-[360px_1fr] gap-4 min-h-[600px]">
                <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col">
                    <div className="p-3 border-b border-stone-100 flex items-center gap-2"><Search className="h-4 w-4 text-stone-400" />
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, subject" className="flex-1 text-sm focus:outline-none" /></div>
                    <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
                        {items.length === 0 && <p className="p-6 text-center text-sm text-stone-500">No chats here.</p>}
                        {items.map((t) => (
                            <button key={t.id} onClick={() => open(t.id)} className={`w-full text-left p-3 hover:bg-stone-50 ${active?.id === t.id ? 'bg-orange-50' : ''}`}>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-sm text-stone-900 truncate">{t.user_name} <span className="text-xs font-normal text-stone-500">· {t.user_role}</span></span>
                                    {t.unread_admin > 0 && <span className="h-5 min-w-5 px-1 rounded-full bg-primary text-white text-[11px] font-bold flex items-center justify-center">{t.unread_admin}</span>}
                                </div>
                                <p className="text-sm text-stone-700 truncate">{t.subject}</p>
                                <div className="flex items-center justify-between mt-1">
                                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS[t.status]?.[1]}`}>{STATUS[t.status]?.[0]}</span>
                                    <span className="text-[11px] text-stone-400">{when(t.last_at)}</span>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
                <div className="bg-white rounded-2xl border border-stone-200 flex flex-col overflow-hidden">
                    {!active ? (
                        <div className="flex-1 flex items-center justify-center text-stone-400 text-sm">Select a chat</div>
                    ) : (
                        <>
                            <div className="p-4 border-b border-stone-100 flex items-start justify-between gap-3 flex-wrap">
                                <div>
                                    <p className="font-bold text-stone-900">{active.subject}</p>
                                    <p className="text-sm text-stone-500">{active.user_name} · {active.user_email} · {active.user_role}</p>
                                    {active.booking && <p className="mt-1 text-xs text-stone-600 flex items-center gap-1"><CalendarCheck className="h-3.5 w-3.5" />{active.booking.property} · {active.booking.check_in} → {active.booking.check_out} · {active.booking.status} · {active.booking.payment_status} · ₹{active.booking.total}</p>}
                                </div>
                                <div className="flex gap-2">
                                    {active.status !== 'resolved'
                                        ? <button onClick={() => setStatus('resolved')} className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4" />Mark resolved</button>
                                        : <button onClick={() => setStatus('with_agent')} className="h-9 px-3 rounded-xl border border-stone-300 text-sm font-semibold">Reopen</button>}
                                </div>
                            </div>
                            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50 max-h-[520px]">
                                {messages.map((m) => {
                                    const user = m.sender === 'user';
                                    return (
                                        <div key={m.id} className={`flex ${user ? 'justify-start' : 'justify-end'} gap-2`}>
                                            <div className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${user ? 'bg-white border border-stone-200' : m.sender === 'agent' ? 'bg-emerald-600 text-white' : 'bg-stone-800 text-white'}`}>
                                                <p className={`text-[11px] font-semibold mb-0.5 flex items-center gap-1 ${user ? 'text-stone-500' : 'text-white/70'}`}>
                                                    {m.sender === 'bot' ? <Bot className="h-3 w-3" /> : <UserRound className="h-3 w-3" />}{m.sender_name} · {when(m.created_at)}
                                                </p>
                                                {m.content}
                                            </div>
                                        </div>
                                    );
                                })}
                                <div ref={endRef} />
                            </div>
                            <form onSubmit={send} className="p-3 border-t border-stone-200 flex gap-2">
                                <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply as GoBnB team…"
                                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e); } }}
                                    className="flex-1 resize-none rounded-xl border border-stone-300 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" data-testid="admin-reply" />
                                <button type="submit" className="h-11 w-11 self-end rounded-xl bg-primary text-white flex items-center justify-center" aria-label="Send"><Send className="h-4 w-4" /></button>
                            </form>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
