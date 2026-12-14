import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { CalendarClock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { api, errorMessage, formatINR } from '../../lib/api';

const ymd = (d) => { try { return format(new Date(d), 'yyyy-MM-dd'); } catch { return ''; } };

/** Change the dates of a booking (Booking.com style). Unpaid: instant. Paid: request goes to the host. */
export default function ChangeDatesDialog({ open, onOpenChange, booking, onDone }) {
    const [ci, setCi] = useState('');
    const [co, setCo] = useState('');
    const [quote, setQuote] = useState(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (open && booking) { setCi(ymd(booking.check_in)); setCo(ymd(booking.check_out)); setQuote(null); setErr(''); } }, [open, booking]);

    useEffect(() => {
        if (!open || !booking || !ci || !co || (ci === ymd(booking.check_in) && co === ymd(booking.check_out))) { setQuote(null); setErr(''); return undefined; }
        const t = setTimeout(() => {
            api.get(`/bookings/${booking.id}/change-dates/quote`, { params: { check_in: `${ci}T00:00:00`, check_out: `${co}T00:00:00` } })
                .then((r) => { setQuote(r.data); setErr(r.data.allowed ? '' : r.data.message); })
                .catch((e) => { setQuote(null); setErr(errorMessage(e)); });
        }, 300);
        return () => clearTimeout(t);
    }, [ci, co, open, booking]);

    const submit = async () => {
        setBusy(true);
        try {
            const { data } = await api.post(`/bookings/${booking.id}/change-dates`, { check_in: `${ci}T00:00:00`, check_out: `${co}T00:00:00` });
            toast.success(data.applied ? 'Dates changed ✅' : 'Request sent to your host. We’ll let you know when they reply.');
            onOpenChange(false);
            onDone && onDone();
        } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
    };

    if (!booking) return null;
    const pending = booking.date_change?.status === 'pending';
    const today = ymd(new Date());
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md" data-testid="change-dates-dialog">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-primary" />Change dates</DialogTitle>
                    <DialogDescription>{booking.property_name}</DialogDescription>
                </DialogHeader>
                {pending ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                        You asked for {format(new Date(booking.date_change.check_in), 'd MMM')} – {format(new Date(booking.date_change.check_out), 'd MMM')}. Waiting for the host to reply.
                        <button type="button" className="block mt-2 underline font-medium" onClick={async () => { await api.delete(`/bookings/${booking.id}/change-dates`); toast.success('Request withdrawn'); onOpenChange(false); onDone && onDone(); }}>Withdraw request</button>
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-3">
                            <label className="text-sm"><span className="text-stone-500">New check-in</span>
                                <input type="date" min={today} value={ci} onChange={(e) => setCi(e.target.value)} className="mt-1 w-full h-11 rounded-xl border border-stone-300 px-3 text-base" data-testid="change-ci" /></label>
                            <label className="text-sm"><span className="text-stone-500">New checkout</span>
                                <input type="date" min={ci || today} value={co} onChange={(e) => setCo(e.target.value)} className="mt-1 w-full h-11 rounded-xl border border-stone-300 px-3 text-base" data-testid="change-co" /></label>
                        </div>
                        {quote && (
                            <div className="rounded-xl bg-stone-50 p-3 text-sm space-y-1" data-testid="change-quote">
                                <div className="flex justify-between"><span>{quote.nights} night{quote.nights > 1 ? 's' : ''}, new total</span><span className="font-semibold">{formatINR(quote.new_total)}</span></div>
                                <div className="flex justify-between text-stone-500"><span>Now</span><span>{formatINR(quote.current_total)}</span></div>
                                {quote.difference < -1 && <p className="text-emerald-700 font-medium">{formatINR(-quote.difference)} will be refunded once the host accepts.</p>}
                                {quote.paid && quote.allowed && <p className="text-stone-500">Your host needs to accept this change.</p>}
                                {!quote.paid && <p className="text-stone-500">Not paid yet, so the change is instant. Re-apply any coupon at checkout.</p>}
                            </div>
                        )}
                        {err && <p className="text-sm text-rose-600" data-testid="change-error">{err}</p>}
                        <Button className="w-full h-11 rounded-xl" disabled={!quote || !quote.allowed || busy} onClick={submit} data-testid="change-submit">
                            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : quote?.paid ? 'Send request to host' : 'Change dates'}
                        </Button>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
