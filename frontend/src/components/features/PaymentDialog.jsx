import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, ShieldCheck, FlaskConical, CalendarDays, Users, CheckCircle2, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { createOrder, completeDemoPayment, openRazorpay } from '../../lib/payments';
import { errorMessage, formatINR } from '../../lib/api';

const fmtDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  return isNaN(date) ? '' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Pay for a booking. `booking` needs id, subtotal, service_fee, total_price, nights.
 * Optional `image` (listing photo) and `instant` (Instant Book listing) for the summary.
 * After a verified payment shows a success screen; its button calls onPaid().
 */
export default function PaymentDialog({ open, onOpenChange, booking, propertyTitle, image, instant, onPaid }) {
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [paid, setPaid] = useState(false);

  useEffect(() => {
    if (!open || !booking?.id) return;
    setOrder(null); setErr(''); setPaid(false);
    createOrder(booking.id).then(setOrder).catch((e) => setErr(errorMessage(e)));
  }, [open, booking?.id]);

  const pay = async () => {
    setBusy(true); setErr('');
    try {
      if (order.demo) await completeDemoPayment(booking.id);
      else await openRazorpay(booking.id, order);
      toast.success('Payment successful!');
      setPaid(true);
    } catch (e) {
      setErr(e?.response ? errorMessage(e) : e.message);
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    onOpenChange(false);
    onPaid && onPaid();
  };

  const confirmed = paid && (instant || booking?.status === 'confirmed');

  return (
    <Dialog open={open} onOpenChange={(v) => { if (busy) return; if (!v && paid) finish(); else onOpenChange(v); }}>
      <DialogContent className="sm:max-w-md rounded-2xl" data-testid="payment-dialog">
        {paid ? (
          <div className="text-center py-4" data-testid="payment-success">
            <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle2 className="h-9 w-9 text-green-600" />
            </div>
            <DialogTitle className="text-2xl">{confirmed ? 'You’re booked!' : 'Request sent!'}</DialogTitle>
            <DialogDescription className="mt-2 text-base">
              {confirmed
                ? `Your stay at ${propertyTitle || 'the property'} is confirmed. Check-in details are in your trips.`
                : `Payment received for ${propertyTitle || 'the property'}. The host will confirm within 24 hours. If they decline, you get a full refund.`}
            </DialogDescription>
            <Button className="w-full h-12 rounded-xl text-base mt-6" onClick={finish} data-testid="view-trips">View my trips</Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-xl">Confirm and pay</DialogTitle>
              {!image && <DialogDescription>{propertyTitle}</DialogDescription>}
            </DialogHeader>

            {image && (
              <div className="flex items-center gap-3 rounded-xl border border-stone-200 p-3">
                <img src={image} alt="" className="h-16 w-16 rounded-lg object-cover bg-stone-100" onError={(e) => { e.target.style.visibility = 'hidden'; }} />
                <div className="min-w-0">
                  <p className="font-semibold truncate">{propertyTitle}</p>
                  {instant && <p className="text-xs text-stone-600 flex items-center gap-1"><Zap className="h-3.5 w-3.5 fill-primary text-primary" />Instant Book</p>}
                </div>
              </div>
            )}

            {booking && (
              <>
                {(booking.check_in || booking.guests) && (
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl bg-stone-50 p-3">
                      <p className="text-xs text-stone-500 flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />Dates</p>
                      <p className="font-medium">{fmtDate(booking.check_in)} – {fmtDate(booking.check_out)}</p>
                    </div>
                    <div className="rounded-xl bg-stone-50 p-3">
                      <p className="text-xs text-stone-500 flex items-center gap-1"><Users className="h-3.5 w-3.5" />Guests</p>
                      <p className="font-medium">{booking.guests || 1} guest{(booking.guests || 1) > 1 ? 's' : ''}</p>
                    </div>
                  </div>
                )}
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-stone-600">Stay ({booking.nights} night{booking.nights > 1 ? 's' : ''})</span><span>{formatINR(booking.subtotal)}</span></div>
                  <div className="flex justify-between"><span className="text-stone-600">Service fee</span><span>{formatINR(booking.service_fee)}</span></div>
                  <div className="flex justify-between border-t pt-2 font-bold text-base"><span>Total (INR)</span><span>{formatINR(booking.total_price)}</span></div>
                </div>
              </>
            )}
            <div className="flex items-start gap-2 rounded-xl bg-green-50 p-3 text-xs text-green-900">
              <ShieldCheck className="h-4 w-4 text-green-600 shrink-0" />
              <span>{instant
                ? 'Instant Book: your stay is confirmed as soon as the payment goes through.'
                : 'You pay now. The host has 24 hours to accept. If the host declines, you get a full refund.'}</span>
            </div>
            {order?.demo && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800" data-testid="demo-note">
                <FlaskConical className="h-4 w-4 shrink-0" />
                <span>Test mode: online payments are not switched on yet, so no real money is charged.</span>
              </div>
            )}
            {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
            <Button className="w-full h-12 rounded-xl text-base font-semibold bg-gradient-to-r from-primary to-orange-500" disabled={!order || busy} onClick={pay} data-testid="pay-button">
              {busy || !order ? <Loader2 className="h-5 w-5 animate-spin" /> : `Pay ${formatINR(booking?.total_price)}`}
            </Button>
            {!order?.demo && (
              <div className="flex items-center justify-center gap-2 text-[11px] text-stone-500">
                {['UPI', 'Cards', 'Net banking', 'Wallets'].map((m) => <span key={m} className="rounded-full border border-stone-200 px-2 py-0.5">{m}</span>)}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
