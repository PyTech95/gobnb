import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, ShieldCheck, FlaskConical } from 'lucide-react';
import { toast } from 'sonner';
import { createOrder, completeDemoPayment, openRazorpay } from '../../lib/payments';
import { errorMessage, formatINR } from '../../lib/api';

/**
 * Pay for a booking. `booking` needs id, subtotal, service_fee, total_price, nights.
 * Calls onPaid() after a verified payment.
 */
export default function PaymentDialog({ open, onOpenChange, booking, propertyTitle, onPaid }) {
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open || !booking?.id) return;
    setOrder(null); setErr('');
    createOrder(booking.id).then(setOrder).catch((e) => setErr(errorMessage(e)));
  }, [open, booking?.id]);

  const pay = async () => {
    setBusy(true); setErr('');
    try {
      if (order.demo) await completeDemoPayment(booking.id);
      else await openRazorpay(booking.id, order);
      toast.success('Payment successful! The host has been notified.');
      onOpenChange(false);
      onPaid && onPaid();
    } catch (e) {
      setErr(e?.response ? errorMessage(e) : e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md" data-testid="payment-dialog">
        <DialogHeader>
          <DialogTitle>Confirm and pay</DialogTitle>
          <DialogDescription>{propertyTitle}</DialogDescription>
        </DialogHeader>
        {booking && (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-stone-600">Stay ({booking.nights} night{booking.nights > 1 ? 's' : ''})</span><span>{formatINR(booking.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-stone-600">Service fee</span><span>{formatINR(booking.service_fee)}</span></div>
            <div className="flex justify-between border-t pt-2 font-semibold text-base"><span>Total (INR)</span><span>{formatINR(booking.total_price)}</span></div>
          </div>
        )}
        <div className="flex items-start gap-2 rounded-lg bg-stone-50 p-3 text-xs text-stone-600">
          <ShieldCheck className="h-4 w-4 text-green-600 shrink-0" />
          <span>You pay now. The host has 24 hours to accept. If the host declines, you get a full refund.</span>
        </div>
        {order?.demo && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800" data-testid="demo-note">
            <FlaskConical className="h-4 w-4 shrink-0" />
            <span>Test mode: online payments are not switched on yet, so no real money is charged.</span>
          </div>
        )}
        {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        <Button className="w-full h-12 rounded-xl text-base" disabled={!order || busy} onClick={pay} data-testid="pay-button">
          {busy || !order ? <Loader2 className="h-5 w-5 animate-spin" /> : `Pay ${formatINR(booking?.total_price)}`}
        </Button>
        {!order?.demo && <p className="text-center text-xs text-stone-400">UPI, cards, net banking and wallets via Razorpay</p>}
      </DialogContent>
    </Dialog>
  );
}
