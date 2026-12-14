import React, { useEffect, useState } from 'react';
import { Loader2, TicketPercent, Check, Coins, Crown, X } from 'lucide-react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { errorMessage, formatINR } from '../../lib/api';
import { applyCoupon, fetchBookingOffers, removeCoupon, setCoins } from '../../lib/perks';

/**
 * MakeMyTrip-style "Offers & coupons" block for checkout, plus GoBnB Rewards GoCoins.
 * Calls onChange(summary) with the new total whenever an offer is applied or removed.
 */
export default function CheckoutOffers({ bookingId, onChange }) {
  const [data, setData] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [showAll, setShowAll] = useState(false);

  const load = () => fetchBookingOffers(bookingId).then((d) => { setData(d); onChange && onChange(d.booking); }).catch(() => setData({ coupons: [], booking: null, rewards: {} }));
  useEffect(() => { if (bookingId) load(); }, [bookingId]); // eslint-disable-line

  if (!data) {
    return <div className="h-24 rounded-2xl bg-stone-100 animate-pulse" />;
  }
  const applied = data.booking?.coupon_code;
  const eligible = data.coupons.filter((c) => c.eligible);
  const list = showAll ? data.coupons : data.coupons.slice(0, 3);

  const run = async (key, fn, okMsg) => {
    setBusy(key); setErr('');
    try {
      const summary = await fn();
      setData((d) => ({ ...d, booking: summary }));
      onChange && onChange(summary);
      if (okMsg) toast.success(okMsg(summary));
      await load();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy('');
    }
  };
  const apply = (c) => run(c, () => applyCoupon(bookingId, c), (s) => `${s.coupon_code} applied. You save ${formatINR(s.coupon_discount)}!`);
  const remove = () => run('remove', () => removeCoupon(bookingId));
  const toggleCoins = (use) => run('coins', () => setCoins(bookingId, use), use ? (s) => `${s.coins_used} GoCoins used` : null);

  const r = data.rewards || {};
  return (
    <div className="space-y-4" data-testid="checkout-offers">
      {applied ? (
        <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-50 p-3" data-testid="coupon-applied">
          <span className="h-9 w-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0"><Check className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-emerald-900 text-sm">{applied} applied</p>
            <p className="text-xs text-emerald-800">You save {formatINR(data.booking.coupon_discount)} on this booking</p>
          </div>
          <button type="button" onClick={remove} disabled={!!busy} className="text-xs font-semibold text-stone-600 underline !min-h-0">
            {busy === 'remove' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Remove'}
          </button>
        </div>
      ) : eligible.length > 0 && (
        <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5"><TicketPercent className="h-4 w-4" />{eligible.length} offer{eligible.length > 1 ? 's' : ''} available for this stay</p>
      )}

      <div className="space-y-2">
        {list.map((c) => {
          const isApplied = applied === c.code;
          return (
            <div key={c.code} className={`rounded-xl border p-3 flex items-start gap-3 ${isApplied ? 'border-emerald-500 bg-emerald-50/50' : c.eligible ? 'border-stone-200' : 'border-stone-200 opacity-60'}`} data-testid={`coupon-${c.code}`}>
              <span className="mt-0.5 rounded-md border border-dashed border-primary/60 bg-orange-50 px-2 py-1 text-[11px] font-bold tracking-wide text-primary shrink-0">{c.code}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-stone-900 leading-snug">{c.title}</p>
                <p className="text-xs text-stone-500 leading-snug mt-0.5">{c.eligible ? c.description : c.reason}</p>
                {c.eligible && c.saving > 0 && !isApplied && <p className="text-xs font-bold text-emerald-700 mt-1">Save {formatINR(c.saving)}</p>}
              </div>
              {c.eligible && !isApplied && (
                <button type="button" disabled={!!busy} onClick={() => apply(c.code)} className="text-sm font-bold text-primary shrink-0 !min-h-0 px-1">
                  {busy === c.code ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Apply'}
                </button>
              )}
              {isApplied && <Check className="h-5 w-5 text-emerald-600 shrink-0" />}
            </div>
          );
        })}
        {data.coupons.length > 3 && (
          <button type="button" onClick={() => setShowAll(!showAll)} className="text-sm font-semibold underline !min-h-0">
            {showAll ? 'Show fewer offers' : `View all ${data.coupons.length} offers`}
          </button>
        )}
      </div>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) apply(code.trim()); }}>
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Have a coupon code?"
          className="flex-1 h-11 rounded-xl border border-stone-300 px-3 text-base sm:text-sm uppercase placeholder:normal-case focus:outline-none focus:border-stone-900" data-testid="coupon-input" />
        <button type="submit" disabled={!code.trim() || !!busy} className="h-11 px-4 rounded-xl bg-stone-900 text-white text-sm font-semibold disabled:opacity-40" data-testid="coupon-apply">
          {busy && busy === code.trim() ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Apply'}
        </button>
      </form>
      {err && <p className="text-sm text-red-600 flex items-center gap-1.5" role="alert"><X className="h-4 w-4" />{err}</p>}

      {r.enabled && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 p-3 flex items-center gap-3" data-testid="coins-box">
          <span className="h-10 w-10 rounded-full bg-amber-400 text-white flex items-center justify-center shrink-0"><Coins className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-stone-900">
              {r.usable > 0 ? `Use ${r.usable} GoCoins (save ${formatINR(r.usable)})` : 'GoBnB Rewards'}
            </p>
            <p className="text-xs text-stone-600 flex items-center gap-1">
              <Crown className="h-3 w-3 text-amber-600" />{r.tier?.name} member · balance {r.balance || 0} coins · earn {r.tier?.earn_percent}% back
            </p>
          </div>
          {r.usable > 0 && (
            busy === 'coins' ? <Loader2 className="h-5 w-5 animate-spin" /> :
              <Switch checked={(data.booking?.coins_used || 0) > 0} onCheckedChange={toggleCoins} aria-label="Use GoCoins" data-testid="coins-switch" />
          )}
        </div>
      )}
    </div>
  );
}
