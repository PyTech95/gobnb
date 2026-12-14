import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Check, ChevronRight, Clock, Star, X, Coins, Gift } from 'lucide-react';
import { toast } from 'sonner';
import { fetchOffers, getRecentlyViewed, clearRecentlyViewed, THEMES } from '../../lib/perks';
import { formatINR } from '../../lib/api';
import { placeOf } from '../../lib/place';
import { useT } from '../../lib/i18n';

export function CopyCode({ code, light = false }) {
  const [done, setDone] = useState(false);
  const copy = (e) => {
    e.preventDefault(); e.stopPropagation();
    const ok = () => { setDone(true); toast.success(`${code} copied. Apply it at checkout.`); setTimeout(() => setDone(false), 1800); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(ok).catch(ok); else ok();
  };
  return (
    <button type="button" onClick={copy} data-testid={`copy-${code}`}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1 text-xs font-bold tracking-wide !min-h-0 ${light ? 'border-white/70 bg-white/15 text-white' : 'border-primary/60 bg-orange-50 text-primary'}`}>
      {code}{done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

/** Horizontal strip of offer cards (home page), like MakeMyTrip / Agoda deals. */
export function OffersStrip() {
  const t = useT();
  const [data, setData] = useState(null);
  useEffect(() => { fetchOffers().then(setData); }, []);
  const offers = (data?.offers || []).slice(0, 6);
  if (!offers.length) return null;
  return (
    <section className="mb-10" data-testid="offers-strip">
      <div className="flex items-end justify-between mb-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-stone-900">{t('Offers for you')}</h2>
          <p className="text-sm text-stone-500">{t('Copy a code and apply it at checkout')}</p>
        </div>
        <Link to="/offers" className="text-sm font-semibold underline flex items-center gap-0.5 shrink-0">{t('View all')}<ChevronRight className="h-4 w-4" /></Link>
      </div>
      <div className="flex gap-4 overflow-x-auto scrollbar-hide snap-x -mx-4 px-4 md:mx-0 md:px-0 pb-1">
        {offers.map((o) => (
          <Link to="/offers" key={o.code} className={`snap-start shrink-0 w-[78%] sm:w-[300px] rounded-2xl p-4 text-white bg-gradient-to-br ${THEMES[o.theme] || THEMES.orange} shadow-md relative overflow-hidden`}>
            <span className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/15" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">{o.first_booking_only ? t('New users') : o.min_tier ? t('Rewards members') : t('Limited offer')}</p>
            <p className="mt-1 text-lg font-extrabold leading-snug">{o.title}</p>
            <p className="mt-1 text-xs text-white/85 line-clamp-2 min-h-[2rem]">{o.description}</p>
            <div className="mt-3 flex items-center justify-between">
              <CopyCode code={o.code} light />
              <span className="text-xs font-semibold text-white/90">{t('T&C apply')}</span>
            </div>
          </Link>
        ))}
        {data?.welcome_coins > 0 && (
          <Link to="/offers#rewards" className="snap-start shrink-0 w-[78%] sm:w-[300px] rounded-2xl p-4 bg-stone-900 text-white shadow-md relative overflow-hidden">
            <span className="absolute -right-4 -bottom-6 h-24 w-24 rounded-full bg-amber-400/20" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">GoBnB Rewards</p>
            <p className="mt-1 text-lg font-extrabold leading-snug flex items-center gap-2"><Coins className="h-5 w-5 text-amber-300" />{data.welcome_coins} {t('free GoCoins')}</p>
            <p className="mt-1 text-xs text-white/80">{t('Join free, earn up to 5% back on every stay and unlock Silver, Gold and Platinum perks.')}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-amber-300">{t('See how it works')}<ChevronRight className="h-4 w-4" /></span>
          </Link>
        )}
      </div>
    </section>
  );
}

/** "Recently viewed" row from this device (Booking.com / Agoda style). */
export function RecentlyViewed() {
  const t = useT();
  const [items, setItems] = useState(getRecentlyViewed);
  useEffect(() => {
    const on = () => setItems(getRecentlyViewed());
    window.addEventListener('gobnb-recent', on);
    window.addEventListener('focus', on);
    return () => { window.removeEventListener('gobnb-recent', on); window.removeEventListener('focus', on); };
  }, []);
  if (!items.length) return null;
  return (
    <section className="mb-10" data-testid="recently-viewed">
      <div className="flex items-end justify-between mb-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-stone-900 flex items-center gap-2"><Clock className="h-5 w-5 text-stone-400" />{t('Recently viewed')}</h2>
          <p className="text-sm text-stone-500">{t('Pick up where you left off')}</p>
        </div>
        <button type="button" onClick={() => clearRecentlyViewed()} className="text-sm font-semibold text-stone-500 underline flex items-center gap-1 !min-h-0"><X className="h-4 w-4" />{t('Clear')}</button>
      </div>
      <div className="flex gap-4 overflow-x-auto scrollbar-hide snap-x -mx-4 px-4 md:mx-0 md:px-0 pb-1">
        {items.map((p) => (
          <Link key={p.id} to={`/properties/${p.id}`} className="snap-start shrink-0 w-40 sm:w-52 group" data-testid="recent-item">
            <div className="aspect-[4/3] rounded-xl overflow-hidden bg-stone-200">
              {p.image && <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition-transform" onError={(e) => { e.target.style.visibility = 'hidden'; }} />}
            </div>
            <p className="mt-2 text-sm font-semibold text-stone-900 line-clamp-1">{p.title}</p>
            <p className="text-xs text-stone-500 line-clamp-1">{placeOf(p.location)}</p>
            <p className="text-xs text-stone-800 mt-0.5 flex items-center gap-1">
              <b>{formatINR(p.price)}</b>{t('/night')}
              {p.rating ? <span className="ml-auto flex items-center gap-0.5"><Star className="h-3 w-3 fill-stone-900" />{Number(p.rating).toFixed(1)}</span> : null}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Small banner on the booking panel: best coupon for this stay. */
export function ListingOfferHint({ offer }) {
  const t = useT();
  if (!offer || !offer.saving) return null;
  return (
    <div className="mt-3 rounded-xl border border-dashed border-emerald-400 bg-emerald-50 px-3 py-2 flex items-center gap-2 text-xs text-emerald-900" data-testid="listing-offer">
      <Gift className="h-4 w-4 text-emerald-600 shrink-0" />
      <span className="flex-1">{t('Use')} <b>{offer.code}</b> {t('at checkout and save')} <b>{formatINR(offer.saving)}</b>{offer.first_booking_only ? ` (${t('first booking')})` : ''}</span>
    </div>
  );
}
