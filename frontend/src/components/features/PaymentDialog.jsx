import React, { useEffect, useMemo, useState } from 'react';
import { PushPrompt } from './NotificationSettings';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Loader2, ShieldCheck, FlaskConical, CheckCircle2, Zap, ChevronLeft, X, Lock, Headphones,
  CalendarCheck, Clock3, Users, BadgePercent, Info, MessageCircle, Wallet, CreditCard, Landmark, Smartphone,
} from 'lucide-react';
import { toast } from 'sonner';
import { createOrder, completeDemoPayment, openRazorpay } from '../../lib/payments';
import { errorMessage, formatINR } from '../../lib/api';
import { CANCELLATION_TEXT, formatTime } from '../../lib/listing';
import CheckoutOffers from '../perks/CheckoutOffers';
import { Coins, TicketPercent } from 'lucide-react';

const asDate = (d) => {
  if (!d) return null;
  const date = new Date(d);
  return isNaN(date) ? null : date;
};
const dayLabel = (d) => d?.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) || '';
const shortDate = (d) => d?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) || '';

// Same refund steps as the backend (features.CANCELLATION_POLICIES): days before check-in -> refund %.
const POLICY_STEPS = {
  flexible: [[1, 100]],
  moderate: [[5, 100], [1, 50]],
  strict: [[14, 100], [7, 50]],
};

/** "Free cancellation before 11 Dec" style lines for the chosen policy and dates. */
function cancellationLines(policy, checkIn) {
  const steps = POLICY_STEPS[policy] || POLICY_STEPS.flexible;
  if (!checkIn) return [];
  const now = new Date();
  const lines = [];
  steps.forEach(([days, pct]) => {
    const until = new Date(checkIn.getTime() - days * 86400000);
    if (until > now) lines.push({ pct, until });
  });
  return lines;
}

const STEPS = ['Review', 'Pay', 'Confirmed'];

const Stepper = ({ step }) => (
  <ol className="flex items-center gap-2 text-[11px] font-semibold" aria-label="Booking steps">
    {STEPS.map((s, i) => (
      <li key={s} className="flex items-center gap-2 flex-1 last:flex-none">
        <span className={`flex items-center gap-1.5 whitespace-nowrap ${i <= step ? 'text-stone-900' : 'text-stone-400'}`}>
          <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] ${i < step ? 'bg-emerald-600 text-white' : i === step ? 'bg-stone-900 text-white' : 'bg-stone-200 text-stone-500'}`}>
            {i < step ? '✓' : i + 1}
          </span>
          {s}
        </span>
        {i < STEPS.length - 1 && <span className={`h-px flex-1 ${i < step ? 'bg-emerald-600' : 'bg-stone-200'}`} />}
      </li>
    ))}
  </ol>
);

const Section = ({ title, children, right }) => (
  <section className="px-5 py-5 border-b-8 border-stone-100 last:border-b-0">
    {title && (
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-sans text-base font-bold text-stone-900">{title}</h3>
        {right}
      </div>
    )}
    {children}
  </section>
);

/**
 * Pay for a booking. `booking` needs id, subtotal, service_fee, total_price, nights.
 * Optional: `image` (listing photo), `instant` (Instant Book), `cancellationPolicy`,
 * `checkInTime` / `checkOutTime` ("14:00"). Phone: full screen checkout with a sticky
 * pay bar; desktop: centred card. After a verified payment shows a success screen;
 * its button calls onPaid().
 */
export default function PaymentDialog({
  open, onOpenChange, booking, propertyTitle, image, instant, onPaid,
  cancellationPolicy, checkInTime, checkOutTime, onMessageHost,
}) {
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [paid, setPaid] = useState(false);
  const [showFee, setShowFee] = useState(false);
  const [extras, setExtras] = useState(null); // coupon / GoCoins applied at checkout
  const [plan, setPlan] = useState('full'); // 'part' = pay 25% now, rest at the property
  const lastTotal = React.useRef(null);

  useEffect(() => {
    if (!open || !booking?.id) return;
    setOrder(null); setErr(''); setPaid(false); setShowFee(false); setExtras(null); setPlan('full'); lastTotal.current = null;
    createOrder(booking.id).then(setOrder).catch((e) => setErr(errorMessage(e)));
  }, [open, booking?.id]);

  // The amount to pay changed (coupon / coins): make a fresh payment order for the new amount.
  const onOffers = (summary) => {
    if (!summary) return;
    setExtras(summary);
    const prev = lastTotal.current ?? booking?.total_price;
    lastTotal.current = summary.total_price;
    if (summary.total_price !== prev) {
      setOrder(null);
      createOrder(booking.id, plan).then(setOrder).catch((e) => setErr(errorMessage(e)));
    }
  };
  const choosePlan = (p) => {
    if (p === plan) return;
    setPlan(p); setOrder(null);
    createOrder(booking.id, p).then(setOrder).catch((e) => { setErr(errorMessage(e)); setPlan('full'); });
  };
  const partInfo = order?.part_payment;
  const payTotal = extras?.total_price ?? booking?.total_price;
  const couponOff = extras ? (extras.coupon_discount || 0) : (booking?.coupon_discount || 0);
  const coinsOff = extras ? (extras.coins_used || 0) : (booking?.coins_used || 0);
  const couponCode = extras ? extras.coupon_code : booking?.coupon_code;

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

  const close = () => { if (busy) return; if (paid) finish(); else onOpenChange(false); };

  const confirmed = paid && (instant || booking?.status === 'confirmed');
  const checkIn = asDate(booking?.check_in);
  const checkOut = asDate(booking?.check_out);
  const nights = booking?.nights || 1;
  const policyKey = cancellationPolicy || booking?.cancellation_policy || 'flexible';
  const policy = CANCELLATION_TEXT[policyKey] || CANCELLATION_TEXT.flexible;
  const refundLines = useMemo(() => cancellationLines(policyKey, checkIn), [policyKey, checkIn?.getTime()]); // eslint-disable-line
  const nightsTotal = booking?.nights_total || (booking?.discount_amount ? booking.subtotal + booking.discount_amount : booking?.subtotal);
  const perNight = nightsTotal && nights ? nightsTotal / nights : 0;
  const discount = booking?.discount_amount || 0;
  const guests = booking?.guests || 1;
  const step = paid ? 2 : 1;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(v) => { if (!v) close(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-black/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          data-testid="payment-dialog"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="fixed z-[71] inset-0 flex flex-col bg-white outline-none
            data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom-8 data-[state=closed]:fade-out-0
            sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-md sm:max-h-[90vh] sm:rounded-3xl sm:shadow-2xl sm:overflow-hidden"
        >
          {/* Header */}
          <div className="shrink-0 border-b border-stone-200 bg-white pt-[env(safe-area-inset-top,0px)]">
            <div className="flex items-center h-14 px-2">
              <button onClick={close} className="h-11 w-11 flex items-center justify-center rounded-full hover:bg-stone-100 active:scale-95" aria-label={paid ? 'Close' : 'Back'} data-testid="payment-close">
                {paid ? <X className="h-5 w-5" /> : <ChevronLeft className="h-6 w-6" />}
              </button>
              <DialogPrimitive.Title className="flex-1 text-center font-sans text-base font-bold text-stone-900 pr-11">
                {paid ? 'Booking status' : 'Confirm and pay'}
              </DialogPrimitive.Title>
            </div>
            <div className="px-5 pb-3"><Stepper step={step} /></div>
          </div>

          {paid ? (
            <div className="flex-1 overflow-y-auto px-6 py-10 text-center" data-testid="payment-success">
              <div className="mx-auto mb-5 h-20 w-20 rounded-full bg-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="h-11 w-11 text-emerald-600" />
              </div>
              <h2 className="text-2xl font-bold text-stone-900">{confirmed ? 'You’re booked!' : 'Request sent!'}</h2>
              <p className="mt-2 text-stone-600">
                {confirmed
                  ? `Your stay at ${propertyTitle || 'the property'} is confirmed. Check-in details are in your trips.`
                  : `Payment received for ${propertyTitle || 'the property'}. The host will confirm within 24 hours. If they decline, you get a full refund.`}
              </p>
              {checkIn && (
                <div className="mt-6 rounded-2xl border border-stone-200 p-4 text-left text-sm space-y-1">
                  <p className="font-semibold text-stone-900 truncate">{propertyTitle}</p>
                  <p className="text-stone-600">{dayLabel(checkIn)} → {dayLabel(checkOut)} · {guests} guest{guests > 1 ? 's' : ''}</p>
                  <p className="text-stone-600">Paid {formatINR(plan === 'part' && order?.amount ? order.amount / 100 : payTotal)}{plan === 'part' && order?.amount ? ` · ${formatINR(payTotal - order.amount / 100)} at the property` : ''}</p>
                </div>
              )}
              <PushPrompt className="mt-4" text={confirmed ? 'Get trip reminders on this device' : 'Notify me when the host confirms'} />
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {/* Listing */}
              <Section>
                <div className="flex items-center gap-4">
                  {image && <img src={image} alt="" className="h-20 w-24 rounded-xl object-cover bg-stone-100 shrink-0" onError={(e) => { e.target.style.visibility = 'hidden'; }} />}
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900 leading-snug line-clamp-2">{propertyTitle}</p>
                    {instant
                      ? <p className="mt-1 text-xs text-stone-600 flex items-center gap-1"><Zap className="h-3.5 w-3.5 fill-primary text-primary" />Instant Book · confirmed right away</p>
                      : <p className="mt-1 text-xs text-stone-600">Host confirms within 24 hours</p>}
                  </div>
                </div>
                {onMessageHost && (
                  <button type="button" onClick={onMessageHost} className="mt-4 w-full flex items-center justify-center gap-2 h-11 rounded-xl border border-stone-300 text-sm font-semibold text-stone-800 hover:border-stone-500" data-testid="checkout-message-host">
                    <MessageCircle className="h-4 w-4" />Questions before you pay? Message the host
                  </button>
                )}
              </Section>

              {/* Trip */}
              {booking && (checkIn || booking.guests) && (
                <Section title="Your trip">
                  <div className="grid grid-cols-2 rounded-2xl border border-stone-200 overflow-hidden text-sm">
                    <div className="p-3 border-r border-stone-200">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Check-in</p>
                      <p className="font-semibold text-stone-900 mt-0.5">{dayLabel(checkIn)}</p>
                      <p className="text-xs text-stone-500">After {formatTime(checkInTime || '14:00')}</p>
                    </div>
                    <div className="p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Check-out</p>
                      <p className="font-semibold text-stone-900 mt-0.5">{dayLabel(checkOut)}</p>
                      <p className="text-xs text-stone-500">Before {formatTime(checkOutTime || '11:00')}</p>
                    </div>
                    <div className="col-span-2 border-t border-stone-200 p-3 flex items-center gap-4 text-stone-700">
                      <span className="flex items-center gap-1.5"><Clock3 className="h-4 w-4 text-stone-400" />{nights} night{nights > 1 ? 's' : ''}</span>
                      <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-stone-400" />{guests} guest{guests > 1 ? 's' : ''}</span>
                    </div>
                  </div>
                </Section>
              )}

              {/* Price */}
              {booking && (
                <Section title="Price details">
                  <div className="space-y-2.5 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="text-stone-600">{formatINR(perNight)} × {nights} night{nights > 1 ? 's' : ''}</span>
                      <span className="text-stone-900">{formatINR(nightsTotal)}</span>
                    </div>
                    {discount > 0 && (
                      <div className="flex justify-between gap-3 text-emerald-700">
                        <span className="flex items-center gap-1.5"><BadgePercent className="h-4 w-4" />{booking.discount_percent ? `${booking.discount_percent}% ` : ''}long-stay discount</span>
                        <span>−{formatINR(discount)}</span>
                      </div>
                    )}
                    <div>
                      <button type="button" onClick={() => setShowFee(!showFee)} className="w-full flex justify-between gap-3 text-left !min-h-0">
                        <span className="text-stone-600 flex items-center gap-1 underline decoration-dotted underline-offset-2">GoBnB service fee<Info className="h-3.5 w-3.5" /></span>
                        <span className="text-stone-900">{formatINR(booking.service_fee)}</span>
                      </button>
                      {showFee && <p className="mt-1.5 text-xs text-stone-500">Covers secure payments, 24×7 support and booking protection. Hosts pay 0% commission.</p>}
                    </div>
                    {couponOff > 0 && (
                      <div className="flex justify-between gap-3 text-emerald-700" data-testid="price-coupon">
                        <span className="flex items-center gap-1.5"><TicketPercent className="h-4 w-4" />Coupon {couponCode}</span>
                        <span>−{formatINR(couponOff)}</span>
                      </div>
                    )}
                    {coinsOff > 0 && (
                      <div className="flex justify-between gap-3 text-amber-700" data-testid="price-coins">
                        <span className="flex items-center gap-1.5"><Coins className="h-4 w-4" />GoCoins</span>
                        <span>−{formatINR(coinsOff)}</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-3 border-t border-stone-200 pt-3 text-base font-bold text-stone-900">
                      <span>Total <span className="font-normal text-xs text-stone-500">(INR, incl. all fees)</span></span>
                      <span data-testid="checkout-total">{formatINR(payTotal)}</span>
                    </div>
                    {discount + couponOff + coinsOff > 0 && <p className="rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold px-3 py-2">🎉 You save {formatINR(discount + couponOff + coinsOff)} on this stay</p>}
                  </div>
                </Section>
              )}

              {/* Offers & coupons + GoCoins */}
              {booking?.id && (
                <Section title="Offers & coupons">
                  <CheckoutOffers bookingId={booking.id} onChange={onOffers} />
                </Section>
              )}

              {/* Pay part now, rest at the property */}
              {(partInfo?.allowed || plan === 'part') && (
                <Section title="Choose how to pay">
                  <div className="space-y-2" data-testid="pay-plan">
                    {[['full', `Pay ${formatINR(payTotal)} now`, 'Nothing to pay at the property'],
                      ['part', `Pay ${formatINR(partInfo?.advance)} now (${partInfo?.percent || 25}%)`, `Rest ${formatINR(partInfo?.balance)} at the property, in cash or UPI`]].map(([k, title, sub]) => (
                      <label key={k} className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${plan === k ? 'border-stone-900 bg-stone-50' : 'border-stone-200'}`}>
                        <input type="radio" name="plan" className="mt-1 accent-[#e07b39]" checked={plan === k} onChange={() => choosePlan(k)} data-testid={`plan-${k}`} />
                        <span><span className="block text-sm font-semibold text-stone-900">{title}</span><span className="text-xs text-stone-500">{sub}</span></span>
                      </label>
                    ))}
                  </div>
                </Section>
              )}

              {/* Cancellation */}
              <Section title="Cancellation policy" right={<span className="text-xs font-semibold text-stone-500">{policy.label}</span>}>
                <div className="flex gap-3 text-sm">
                  <CalendarCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    {refundLines.length > 0 ? refundLines.map((l) => (
                      <p key={l.pct} className="text-stone-800">
                        <b>{l.pct === 100 ? 'Free cancellation' : `${l.pct}% refund`}</b> before {shortDate(l.until)}
                      </p>
                    )) : <p className="text-stone-800"><b>Non-refundable</b> once paid (check-in is too close).</p>}
                    <p className="text-xs text-stone-500">{policy.text} The service fee is refunded only on a full refund.</p>
                  </div>
                </div>
              </Section>

              {/* How it works / trust */}
              <Section title="Good to know">
                <ul className="space-y-3 text-sm text-stone-700">
                  <li className="flex gap-3">
                    <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
                    <span>{instant
                      ? 'Instant Book: your stay is confirmed as soon as the payment goes through.'
                      : 'You pay now. The host has 24 hours to accept. If the host declines, you get a full refund.'}</span>
                  </li>
                  <li className="flex gap-3"><Lock className="h-5 w-5 text-stone-500 shrink-0" /><span>Payments are encrypted and processed securely. We never see your card or UPI PIN.</span></li>
                  <li className="flex gap-3"><Headphones className="h-5 w-5 text-stone-500 shrink-0" /><span>Help is one tap away in the app, 8 AM – 11 PM every day.</span></li>
                </ul>
              </Section>

              {/* Payment method */}
              <Section title="Pay with">
                {order?.demo ? (
                  <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800" data-testid="demo-note">
                    <FlaskConical className="h-4 w-4 shrink-0" />
                    <span>Test mode: online payments are not switched on yet, so no real money is charged.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2 text-[11px] text-stone-600">
                    {[[Smartphone, 'UPI'], [CreditCard, 'Cards'], [Landmark, 'Net banking'], [Wallet, 'Wallets']].map(([Icon, m]) => (
                      <span key={m} className="flex flex-col items-center gap-1 rounded-xl border border-stone-200 py-2.5"><Icon className="h-5 w-5 text-stone-500" />{m}</span>
                    ))}
                  </div>
                )}
                <p className="mt-4 text-[11px] leading-relaxed text-stone-500">
                  By selecting Pay, I agree to the host’s house rules, the cancellation policy above and GoBnB’s{' '}
                  <Link to="/terms" className="underline !min-h-0" onClick={() => onOpenChange(false)}>Terms</Link> and{' '}
                  <Link to="/privacy" className="underline !min-h-0" onClick={() => onOpenChange(false)}>Privacy Policy</Link>.
                </p>
              </Section>
            </div>
          )}

          {/* Sticky action bar */}
          <div className="shrink-0 border-t border-stone-200 bg-white px-5 pt-3 pb-[max(env(safe-area-inset-bottom),12px)] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
            {paid ? (
              <Button className="w-full h-12 rounded-xl text-base font-semibold" onClick={finish} data-testid="view-trips">View my trips</Button>
            ) : (
              <>
                {err && <p className="text-sm text-red-600 mb-2" role="alert">{err}</p>}
                <div className="flex items-center gap-4">
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-stone-900 leading-tight" data-testid="pay-now-amount">{formatINR(plan === 'part' && order?.amount ? order.amount / 100 : payTotal)}</p>
                    {plan === 'part' && partInfo?.balance > 0 && <p className="text-[11px] text-stone-600">+ {formatINR(partInfo.balance)} at the property</p>}
                    {couponOff + coinsOff > 0 && <p className="text-[11px] font-semibold text-emerald-700">Saved {formatINR(couponOff + coinsOff)} with offers</p>}
                    <p className="text-[11px] text-stone-500 flex items-center gap-1"><Lock className="h-3 w-3" />Secure checkout</p>
                  </div>
                  <Button className="flex-1 h-12 rounded-xl text-base font-semibold bg-gradient-to-r from-primary to-orange-500 shadow-md shadow-primary/30" disabled={!order || busy} onClick={pay} data-testid="pay-button">
                    {busy || !order ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Pay now'}
                  </Button>
                </div>
              </>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
