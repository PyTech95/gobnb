import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { api, errorMessage, formatINR } from '../../lib/api';

export default function CancelBookingDialog({ open, onOpenChange, booking, onDone }) {
  const [preview, setPreview] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !booking) return;
    setPreview(null);
    api.get(`/bookings/${booking.id}/cancel-preview`).then((r) => setPreview(r.data)).catch((e) => toast.error(errorMessage(e)));
  }, [open, booking]);

  const cancel = async () => {
    setBusy(true);
    try {
      const { data } = await api.post(`/bookings/${booking.id}/cancel`, { reason });
      toast.success(data.refund?.status === 'processed'
        ? `Booking cancelled. Refund of ${formatINR(data.refund.refund_amount)} started.`
        : 'Booking cancelled.');
      onOpenChange(false); setReason('');
      onDone && onDone();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel this booking?</DialogTitle>
          <DialogDescription>{booking?.property_name}</DialogDescription>
        </DialogHeader>
        {preview ? (
          <div className="rounded-lg bg-stone-50 p-4 text-sm space-y-1" data-testid="refund-preview">
            {preview.paid ? (
              <>
                <p>You paid <b>{formatINR(preview.total_price)}</b>.</p>
                <p>Refund: <b className="text-green-700">{formatINR(preview.refund_amount)}</b> ({preview.refund_percent}%), {preview.policy} policy.</p>
                <p className="text-stone-500 text-xs">Refunds reach your account in 5-7 working days.</p>
              </>
            ) : <p>You have not paid for this booking, so nothing will be charged.</p>}
          </div>
        ) : <p className="text-sm text-stone-500">Checking refund…</p>}
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" />
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Keep booking</Button>
          <Button variant="destructive" className="flex-1" onClick={cancel} disabled={busy || !preview}>{busy ? 'Cancelling…' : 'Cancel booking'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
