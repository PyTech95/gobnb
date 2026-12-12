import React, { useCallback, useEffect, useState } from 'react';
import { Flag, Trash2, Ban, CheckCircle2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '../../lib/api';

const FILTERS = [['open', 'Open'], ['resolved', 'Action taken'], ['dismissed', 'Dismissed'], ['all', 'All']];
const TYPE = { review: 'Review', message: 'Chat message', listing: 'Listing', user: 'User' };
const when = (iso) => { try { return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };

/** Admin > Reported content: reports from guests and hosts (App Store / Play UGC rules: act within 24h). */
export default function ContentReports() {
    const [filter, setFilter] = useState('open');
    const [data, setData] = useState({ items: [], counts: {} });
    const [busy, setBusy] = useState('');

    const load = useCallback(async () => {
        try { const r = await api.get('/admin/reports', { params: { status: filter } }); setData(r.data); }
        catch (e) { toast.error(errorMessage(e)); }
    }, [filter]);
    useEffect(() => { load(); }, [load]);

    const act = async (r, action) => {
        const ask = { remove: `Remove this ${TYPE[r.target_type].toLowerCase()}?`, suspend: `Suspend ${r.owner_name || 'this user'}? They will be signed out and their listings hidden.` }[action];
        if (ask && !window.confirm(ask)) return;
        setBusy(r.id + action);
        try { const { data: d } = await api.post(`/admin/reports/${r.id}/resolve`, { action }); toast.success(d.message); load(); }
        catch (e) { toast.error(errorMessage(e)); } finally { setBusy(''); }
    };

    return (
        <div className="p-6 lg:p-8 max-w-5xl" data-testid="content-reports">
            <div className="flex items-center justify-between mb-2">
                <h1 className="text-2xl font-bold flex items-center gap-2"><Flag className="h-6 w-6 text-primary" /> Reported content</h1>
                <Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-4 w-4 mr-1" /> Refresh</Button>
            </div>
            <p className="text-sm text-stone-500 mb-5">Reports of reviews, chat messages, listings and users. Please act on open reports within 24 hours (App Store and Play Store rule).</p>
            <div className="flex flex-wrap gap-2 mb-5">
                {FILTERS.map(([id, label]) => (
                    <button key={id} onClick={() => setFilter(id)}
                        className={`px-3 py-1.5 rounded-full text-sm border ${filter === id ? 'bg-stone-900 text-white border-stone-900' : 'border-stone-200 text-stone-600'}`}>
                        {label}{data.counts?.[id] != null ? ` (${data.counts[id]})` : ''}
                    </button>
                ))}
            </div>
            {!data.items.length ? (
                <div className="text-center py-16 text-stone-500 bg-white rounded-xl border border-stone-200">
                    <CheckCircle2 className="h-10 w-10 mx-auto mb-2 text-green-500" /> Nothing here.
                </div>
            ) : (
                <div className="space-y-3">
                    {data.items.map((r) => (
                        <div key={r.id} className="bg-white border border-stone-200 rounded-xl p-4">
                            <div className="flex flex-wrap items-center gap-2 text-xs mb-2">
                                <span className="px-2 py-0.5 rounded-full bg-stone-100 font-medium">{TYPE[r.target_type]}</span>
                                <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700">{r.reason_label}</span>
                                <span className="text-stone-500">{when(r.created_at)} · reported by {r.reporter_name}</span>
                                {r.status !== 'open' && <span className="ml-auto text-stone-500">{r.status === 'resolved' ? `Action: ${r.action}` : 'Dismissed'} by {r.resolved_by}</span>}
                            </div>
                            <p className="text-sm text-stone-800 whitespace-pre-line bg-stone-50 rounded-lg p-3">"{r.snapshot || '(empty)'}"</p>
                            <p className="text-xs text-stone-500 mt-1">Posted by: {r.owner_name || 'unknown'}{r.details ? ` · Reporter's note: ${r.details}` : ''}</p>
                            {r.status === 'open' && (
                                <div className="flex flex-wrap gap-2 mt-3">
                                    {r.target_type !== 'user' && (
                                        <Button size="sm" variant="destructive" disabled={!!busy} onClick={() => act(r, 'remove')}>
                                            <Trash2 className="h-4 w-4 mr-1" /> {r.target_type === 'listing' ? 'Hide listing' : 'Remove'}
                                        </Button>
                                    )}
                                    <Button size="sm" variant="outline" className="text-red-700 border-red-200" disabled={!!busy} onClick={() => act(r, 'suspend')}>
                                        <Ban className="h-4 w-4 mr-1" /> Suspend user
                                    </Button>
                                    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(r, 'dismiss')}>Dismiss</Button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
