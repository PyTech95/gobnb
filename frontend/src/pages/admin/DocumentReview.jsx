import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Sparkles, CheckCircle2, XCircle, Clock, Loader2, Eye, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';

const FILTERS = [['needs_review', 'Needs review'], ['checking', 'Checking'], ['verified', 'Verified'], ['rejected', 'Rejected'], ['all', 'All']];
const BADGE = {
    checking: ['AI checking', 'bg-sky-100 text-sky-700', Loader2],
    verified: ['Verified', 'bg-emerald-100 text-emerald-700', CheckCircle2],
    needs_review: ['Needs review', 'bg-amber-100 text-amber-800', Clock],
    rejected: ['Rejected', 'bg-red-100 text-red-700', XCircle],
};

/** Host document queue: AI result + admin decision. */
export default function DocumentReview() {
    const [filter, setFilter] = useState('needs_review');
    const [data, setData] = useState({ items: [], counts: {}, types: {}, ai_enabled: false });
    const [preview, setPreview] = useState(null);
    const [note, setNote] = useState({});

    const load = useCallback(async () => {
        try { const r = await api.get('/admin/documents', { params: { status: filter } }); setData(r.data); } catch (e) { toast.error(errorMessage(e)); }
    }, [filter]);
    useEffect(() => { load(); }, [load]);

    const view = async (d) => {
        try { const r = await api.get(`/documents/${d.id}/file`, { responseType: 'blob' }); setPreview({ url: URL.createObjectURL(r.data), type: d.content_type, doc: d }); }
        catch { toast.error('Could not open the file'); }
    };
    const decide = async (d, status) => {
        try { await api.post(`/admin/documents/${d.id}/decision`, { status, note: note[d.id] || undefined }); toast.success(status === 'verified' ? 'Verified' : 'Updated'); load(); }
        catch (e) { toast.error(errorMessage(e)); }
    };
    const reverify = async (d) => {
        try { await api.post(`/admin/documents/${d.id}/reverify`); toast.success('AI check started'); setTimeout(load, 4000); } catch (e) { toast.error(errorMessage(e)); }
    };

    return (
        <div className="p-4 sm:p-8 space-y-4" data-testid="document-review">
            <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 flex items-center gap-2"><ShieldCheck className="h-7 w-7" />Host verification</h1>
                <p className="text-stone-500">Documents hosts upload are checked by AI first. You decide on anything unclear.</p>
            </div>
            {!data.ai_enabled && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex gap-2">
                    <Sparkles className="h-5 w-5 shrink-0" />AI verification is off. Add your Claude API key in System Settings → AI to check documents automatically. Until then every document waits here for you.
                </div>
            )}
            <div className="flex gap-2 flex-wrap">
                {FILTERS.map(([k, label]) => (
                    <button key={k} onClick={() => setFilter(k)} className={`h-9 px-3 rounded-full text-sm font-medium border ${filter === k ? 'bg-stone-900 text-white border-stone-900' : 'bg-white border-stone-300 text-stone-700'}`}>
                        {label}{k !== 'all' && data.counts[k] ? ` (${data.counts[k]})` : ''}
                    </button>
                ))}
            </div>
            {data.items.length === 0 && <div className="rounded-2xl bg-white border border-stone-200 p-10 text-center text-stone-500">Nothing here.</div>}
            <div className="grid gap-3">
                {data.items.map((d) => {
                    const [label, cls, Icon] = BADGE[d.status] || BADGE.needs_review;
                    const ai = d.ai;
                    return (
                        <div key={d.id} className="bg-white rounded-2xl border border-stone-200 p-4">
                            <div className="flex items-start justify-between gap-3 flex-wrap">
                                <div>
                                    <p className="font-semibold text-stone-900">{d.host_name} · <span className="font-normal text-stone-600">{data.types[d.doc_type] || d.doc_type}</span></p>
                                    <p className="text-xs text-stone-500">{new Date(d.created_at).toLocaleString('en-IN')} · {d.filename}</p>
                                </div>
                                <span className={`inline-flex items-center gap-1 text-xs font-semibold rounded-full px-2.5 py-1 ${cls}`}><Icon className={`h-3.5 w-3.5 ${d.status === 'checking' ? 'animate-spin' : ''}`} />{label}</span>
                            </div>
                            {ai && (
                                <div className="mt-3 rounded-xl bg-stone-50 p-3 text-sm grid sm:grid-cols-2 gap-x-6 gap-y-1">
                                    <p><span className="text-stone-500">AI verdict:</span> <b>{ai.verdict}</b> ({Math.round((ai.confidence || 0) * 100)}%)</p>
                                    <p><span className="text-stone-500">Detected:</span> {ai.document_kind}</p>
                                    <p><span className="text-stone-500">Name on document:</span> {ai.name_on_document || '-'} {ai.name_matches_host === false && <b className="text-red-600">(doesn't match)</b>}</p>
                                    <p><span className="text-stone-500">ID last 4:</span> {ai.id_last4 || '-'}</p>
                                    <p><span className="text-stone-500">Readable:</span> {ai.is_legible ? 'Yes' : 'No'} · <span className="text-stone-500">Tampering signs:</span> {ai.signs_of_tampering ? <b className="text-red-600">Yes</b> : 'No'}</p>
                                    <p><span className="text-stone-500">Expiry:</span> {ai.expiry_date || '-'} {ai.is_expired && <b className="text-red-600">(expired)</b>}</p>
                                    {ai.reasons?.length > 0 && <ul className="sm:col-span-2 list-disc pl-5 text-stone-600 mt-1">{ai.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
                                </div>
                            )}
                            {d.admin_note && <p className="text-xs text-stone-500 mt-2">Note: {d.admin_note} ({d.decided_by})</p>}
                            <div className="mt-3 flex flex-wrap gap-2 items-center">
                                <button onClick={() => view(d)} className="h-9 px-3 rounded-xl border border-stone-300 text-sm font-semibold flex items-center gap-1.5"><Eye className="h-4 w-4" />View</button>
                                <input value={note[d.id] || ''} onChange={(e) => setNote({ ...note, [d.id]: e.target.value })} placeholder="Note to host (optional)" className="h-9 flex-1 min-w-[180px] rounded-xl border border-stone-300 px-3 text-sm" />
                                <button onClick={() => decide(d, 'verified')} className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Approve</button>
                                <button onClick={() => decide(d, 'rejected')} className="h-9 px-3 rounded-xl bg-red-600 text-white text-sm font-semibold">Reject</button>
                                {data.ai_enabled && <button onClick={() => reverify(d)} className="h-9 px-3 rounded-xl border border-stone-300 text-sm font-semibold flex items-center gap-1.5"><RefreshCw className="h-4 w-4" />Re-check with AI</button>}
                            </div>
                        </div>
                    );
                })}
            </div>
            {preview && (
                <div className="fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
                    <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-auto p-2" onClick={(e) => e.stopPropagation()}>
                        {preview.type === 'application/pdf'
                            ? <iframe title="Document" src={preview.url} className="w-full h-[80vh]" />
                            : <img src={preview.url} alt="Document" className="w-full h-auto" />}
                        <button onClick={() => setPreview(null)} className="mt-2 w-full h-10 rounded-xl bg-stone-900 text-white font-semibold">Close</button>
                    </div>
                </div>
            )}
        </div>
    );
}
