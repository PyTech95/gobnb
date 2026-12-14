import React, { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage, formatINR } from '../../lib/api';

/** Host: guests' requests to change the dates of a paid booking. Accept = dates swap (+ refund if cheaper). */
export default function DateChangeRequests({ onChanged, className = '' }) {
    const [items, setItems] = useState([]);
    const [busy, setBusy] = useState('');
    const load = useCallback(() => {
        api.get('/bookings/host').then((r) => setItems((r.data || []).filter((b) => b.date_change?.status === 'pending'))).catch(() => {});
    }, []);
    useEffect(load, [load]);
    const respond = async (b, approve) => {
        setBusy(b.id);
        try {
            await api.post(`/bookings/${b.id}/change-dates/respond`, { approve });
            toast.success(approve ? 'New dates confirmed. The guest has been told.' : 'Request declined');
            load(); onChanged && onChanged();
        } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(''); }
    };
    if (!items.length) return null;
    const d = (s) => format(new Date(s), 'd MMM');
    return (
        <div className={`space-y-3 ${className}`} data-testid="date-change-requests">
            {items.map((b) => (
                <div key={b.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="font-semibold text-stone-900 flex items-center gap-2"><CalendarClock className="h-4 w-4 text-amber-600" />{b.guest_name || 'Guest'} wants to change dates</p>
                    <p className="text-sm text-stone-600 mt-1">{b.property_name || b.property_title}</p>
                    <p className="text-sm mt-1"><span className="line-through text-stone-400">{d(b.check_in)} – {d(b.check_out)}</span> → <b>{d(b.date_change.check_in)} – {d(b.date_change.check_out)}</b> ({b.date_change.nights} night{b.date_change.nights > 1 ? 's' : ''})</p>
                    {b.date_change.difference < -1 && <p className="text-xs text-stone-500 mt-1">Guest gets {formatINR(-b.date_change.difference)} back; your payout changes to the new nights.</p>}
                    <div className="mt-3 flex gap-2">
                        <button type="button" disabled={busy === b.id} onClick={() => respond(b, true)} className="rounded-full bg-stone-900 text-white px-4 py-2 text-sm font-semibold" data-testid="date-change-accept">Accept</button>
                        <button type="button" disabled={busy === b.id} onClick={() => respond(b, false)} className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold" data-testid="date-change-decline">Decline</button>
                    </div>
                </div>
            ))}
        </div>
    );
}
