import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, Upload, Loader2, CheckCircle2, Clock, XCircle, ShieldCheck, Sparkles, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import { BACKEND_URL } from '../../lib/config';

// Required documents must be uploaded before a new listing can be submitted (Add listing > Verification).
export const REQUIRED_DOC_TYPES = ['id_proof', 'address_proof', 'ownership_proof'];

const DOCS = [
    { type: 'id_proof', title: 'Government photo ID', hint: 'Aadhaar, PAN, Passport, Driving Licence or Voter ID', required: true },
    { type: 'address_proof', title: 'Address proof', hint: 'Electricity bill, bank statement or rent agreement', required: true },
    { type: 'ownership_proof', title: 'Property ownership / authority', hint: 'Sale deed, property tax receipt, lease or owner NOC, hotel licence', required: true },
    { type: 'business_proof', title: 'Business registration (hotels)', hint: 'GST certificate, trade licence or Udyam (optional for homestays)' },
];

const BADGE = {
    checking: { icon: Loader2, text: 'AI checking…', cls: 'bg-sky-50 text-sky-700 border-sky-200', spin: true },
    verified: { icon: CheckCircle2, text: 'Verified', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    needs_review: { icon: Clock, text: 'Team review (24h)', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    rejected: { icon: XCircle, text: 'Please re-upload', cls: 'bg-red-50 text-red-700 border-red-200' },
};

/** Upload host documents; each one is checked by AI (and by the team when unsure). */
export default function HostDocuments({ propertyId, compact = false, onChange }) {
    const [items, setItems] = useState([]);
    const [busy, setBusy] = useState('');
    const inputs = useRef({});

    const load = useCallback(async () => {
        try {
            const { data } = await api.get('/host/documents');
            setItems(data.items);
            onChange && onChange(data);
        } catch { /* ignore */ }
    }, [onChange]);

    useEffect(() => { load(); }, [load]);
    // Poll while a check is running
    useEffect(() => {
        if (!items.some((d) => d.status === 'checking')) return undefined;
        const t = setInterval(load, 3000);
        return () => clearInterval(t);
    }, [items, load]);

    const upload = async (type, file) => {
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) return toast.error('File is larger than 10 MB');
        setBusy(type);
        const fd = new FormData();
        fd.append('file', file);
        fd.append('doc_type', type);
        if (propertyId) fd.append('property_id', propertyId);
        try {
            await api.post('/host/documents', fd, { timeout: 60000 });
            toast.success('Uploaded. Checking your document…');
            load();
        } catch (e) { toast.error(errorMessage(e, 'Upload failed')); } finally { setBusy(''); }
    };

    const view = async (doc) => {
        try {
            const r = await api.get(`/documents/${doc.id}/file`, { responseType: 'blob' });
            window.open(URL.createObjectURL(r.data), '_blank');
        } catch { toast.error('Could not open the file'); }
    };

    const verified = items.some((d) => d.doc_type === 'id_proof' && d.status === 'verified');
    return (
        <div className="space-y-4" data-testid="host-documents">
            {!compact && (
                <div className={`rounded-2xl p-4 flex items-start gap-3 ${verified ? 'bg-emerald-50 border border-emerald-200' : 'bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100'}`}>
                    {verified ? <ShieldCheck className="h-6 w-6 text-emerald-600 shrink-0" /> : <Sparkles className="h-6 w-6 text-sky-600 shrink-0" />}
                    <div className="text-sm">
                        <p className="font-semibold text-stone-900">{verified ? 'You are a verified host' : 'Instant AI document check'}</p>
                        <p className="text-stone-600">{verified ? 'Guests see a "Verified host" badge on your listings.' : 'Upload a clear photo or PDF. Our AI checks it in under a minute; unclear cases go to the GoBnB team. Documents are private and only used for verification.'}</p>
                    </div>
                </div>
            )}
            <div className="grid gap-3">
                {DOCS.map((d) => {
                    const doc = items.find((x) => x.doc_type === d.type);
                    const b = doc ? BADGE[doc.status] || BADGE.needs_review : null;
                    const Icon = b?.icon;
                    return (
                        <motion.div key={d.type} layout className="rounded-2xl border border-stone-200 bg-white p-4">
                            <div className="flex items-start gap-3">
                                <span className="rounded-xl bg-stone-100 p-2.5"><FileText className="h-5 w-5 text-stone-600" /></span>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-stone-900 text-sm">{d.title}{d.required && <span className="text-red-500"> *</span>}</p>
                                    <p className="text-xs text-stone-500">{d.hint}</p>
                                    {doc && (
                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                            <span className={`inline-flex items-center gap-1 text-xs font-semibold border rounded-full px-2.5 py-1 ${b.cls}`}>
                                                <Icon className={`h-3.5 w-3.5 ${b.spin ? 'animate-spin' : ''}`} />{b.text}
                                            </span>
                                            <button type="button" onClick={() => view(doc)} className="text-xs text-stone-500 inline-flex items-center gap-1 hover:text-stone-800"><Eye className="h-3.5 w-3.5" />{doc.filename || 'View'}</button>
                                        </div>
                                    )}
                                    {doc?.check_note && doc.status !== 'checking' && <p className="text-xs text-stone-600 mt-1.5">{doc.check_note}</p>}
                                </div>
                                <input type="file" accept="image/*,application/pdf" className="hidden" ref={(el) => { inputs.current[d.type] = el; }}
                                    onChange={(e) => { upload(d.type, e.target.files?.[0]); e.target.value = ''; }} data-testid={`doc-input-${d.type}`} />
                                <button type="button" onClick={() => inputs.current[d.type]?.click()} disabled={busy === d.type}
                                    className="shrink-0 h-9 px-3 rounded-xl border border-stone-300 text-sm font-semibold flex items-center gap-1.5 hover:bg-stone-50">
                                    {busy === d.type ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{doc ? 'Replace' : 'Upload'}
                                </button>
                            </div>
                        </motion.div>
                    );
                })}
            </div>
        </div>
    );
}

export const documentUrl = (id) => `${BACKEND_URL}/api/documents/${id}/file`;
