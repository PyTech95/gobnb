// Offers, coupons, GoBnB Rewards and "recently viewed" helpers.
import { api } from './api';

let offersCache = null;
export const fetchOffers = () => {
  if (!offersCache) {
    offersCache = api.get('/offers').then((r) => r.data).catch(() => { offersCache = null; return { offers: [], welcome_coins: 0 }; });
  }
  return offersCache;
};

export const fetchBookingOffers = (bookingId) => api.get(`/bookings/${bookingId}/offers`).then((r) => r.data);
export const applyCoupon = (bookingId, code) => api.post(`/bookings/${bookingId}/coupon`, { code }).then((r) => r.data);
export const removeCoupon = (bookingId) => api.delete(`/bookings/${bookingId}/coupon`).then((r) => r.data);
export const setCoins = (bookingId, use) => api.post(`/bookings/${bookingId}/coins`, { use }).then((r) => r.data);
export const fetchMyRewards = () => api.get('/rewards/me').then((r) => r.data);

export const offerSaving = (o, amount) => {
  if (!o) return 0;
  let s = o.kind === 'flat' ? o.value : (amount * o.value) / 100;
  if (o.max_discount) s = Math.min(s, o.max_discount);
  return Math.max(0, Math.min(Math.round(s), Math.round(amount)));
};

/** Best public offer for a stay price shown on a listing (skips tier-only offers). */
export const bestOfferFor = (offers, amount, nights) => {
  let best = null;
  (offers || []).forEach((o) => {
    if (o.min_tier) return;
    if (nights && (o.min_nights || 1) > nights) return;
    if (amount < (o.min_amount || 0)) return;
    const saving = offerSaving(o, amount);
    if (!best || saving > best.saving) best = { ...o, saving };
  });
  return best;
};

export const THEMES = {
  orange: 'from-orange-500 to-rose-500',
  rose: 'from-rose-500 to-fuchsia-600',
  emerald: 'from-emerald-500 to-teal-600',
  sky: 'from-sky-500 to-indigo-600',
  amber: 'from-amber-400 to-orange-600',
  violet: 'from-violet-500 to-purple-700',
};

export const TIER_STYLE = {
  explorer: 'from-stone-700 to-stone-900',
  silver: 'from-slate-400 to-slate-600',
  gold: 'from-amber-400 to-yellow-600',
  platinum: 'from-violet-500 to-indigo-700',
};

// ---------------------------------------------------------------- recently viewed

const RV_KEY = 'gobnb_recently_viewed';
export const getRecentlyViewed = () => {
  try { return JSON.parse(localStorage.getItem(RV_KEY) || '[]'); } catch { return []; }
};
export const addRecentlyViewed = (p) => {
  if (!p?.id) return;
  const item = {
    id: p.id, title: p.title, location: p.location, image: (p.images || [])[0] || '',
    price: p.price_per_night, rating: p.rating_avg || p.rating || null, type: p.property_type, at: Date.now(),
  };
  const list = [item, ...getRecentlyViewed().filter((x) => x.id !== p.id)].slice(0, 12);
  try { localStorage.setItem(RV_KEY, JSON.stringify(list)); } catch { /* storage full */ }
  window.dispatchEvent(new Event('gobnb-recent'));
};
export const clearRecentlyViewed = () => {
  localStorage.removeItem(RV_KEY);
  window.dispatchEvent(new Event('gobnb-recent'));
};
