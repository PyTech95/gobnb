import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { track } from '../lib/analytics';

// Category chips -> search parameters
export const CATEGORY_QUERY = {
  all: {},
  Resort: { property_type: 'Resort' },
  Villa: { property_type: 'Villa' },
  Homestay: { property_type: 'Homestay' },
  beachfront: { keyword: 'beach|sea|coast|goa' },
  mountain: { keyword: 'mountain|hill|himalaya|manali|shimla|snow|valley' },
  camping: { keyword: 'camp|tent|glamp' },
  heritage: { keyword: 'heritage|haveli|palace|fort|vineyard' },
  lakefront: { keyword: 'lake' },
  trending: { sort: 'rating' },
};

// On/off stay filters (MakeMyTrip / OYO style): key in filters + URL -> /api/search parameter
export const TOGGLE_FILTERS = [
  { key: 'couple_friendly', param: 'couple_friendly', label: 'Couple friendly', emoji: '💑', hint: 'Unmarried couples welcome' },
  { key: 'local_id', param: 'local_id', label: 'Local ID accepted', emoji: '🪪', hint: 'Guests from the same city can book' },
  { key: 'free_cancellation', param: 'free_cancellation', label: 'Free cancellation', emoji: '↩️', hint: 'Flexible policy: full refund up to 24 h before check-in' },
  { key: 'pets', param: 'pets', label: 'Pet friendly', emoji: '🐾', hint: 'Bring your pet along' },
  { key: 'star_host', param: 'star_host', label: 'Star Hosts', emoji: '⭐', hint: 'Top-rated hosts who reply fast' },
  { key: 'day_use', param: 'day_use', label: 'Day use', emoji: '☀️', hint: 'Book for a few hours during the day' },
  { key: 'part_payment', param: 'part_payment', label: 'Pay at property', emoji: '💵', hint: 'Pay 25% now, the rest at check-in' },
];
export const EMPTY_FILTERS = { min_price: '', max_price: '', bedrooms: '', amenities: [], sort: '', instant_book: false,
  couple_friendly: false, local_id: false, free_cancellation: false, pets: false, star_host: false,
  day_use: false, part_payment: false };

// Search lives in the address bar (?location=Goa&check_in=...), so it can be shared, bookmarked
// and opened from any page (e.g. the search box in the top bar of a listing page).
const URL_KEYS = ['location', 'check_in', 'check_out', 'guests', 'category'];
function fromUrl() {
  const base = { location: '', check_in: '', check_out: '', guests: '', category: 'all', filters: EMPTY_FILTERS };
  if (typeof window === 'undefined') return base;
  const u = new URLSearchParams(window.location.search);
  URL_KEYS.forEach((k) => { if (u.get(k)) base[k] = k === 'guests' ? Number(u.get(k)) || '' : u.get(k); });
  if (!CATEGORY_QUERY[base.category]) base.category = 'all';
  const f = { ...EMPTY_FILTERS };
  ['min_price', 'max_price', 'bedrooms', 'sort'].forEach((k) => { if (u.get(k)) f[k] = u.get(k); });
  if (u.get('amenities')) f.amenities = u.get('amenities').split(',');
  if (u.get('instant_book') === '1') f.instant_book = true;
  TOGGLE_FILTERS.forEach(({ key }) => { if (u.get(key) === '1') f[key] = true; });
  base.filters = f;
  return base;
}
function toUrl(p) {
  const u = new URLSearchParams(window.location.search);
  const keep = ['ref', 'utm_source', 'utm_medium', 'utm_campaign'];
  [...u.keys()].forEach((k) => { if (!keep.includes(k)) u.delete(k); });
  URL_KEYS.forEach((k) => { if (p[k] && !(k === 'category' && p[k] === 'all')) u.set(k, p[k]); });
  const f = p.filters || {};
  ['min_price', 'max_price', 'bedrooms', 'sort'].forEach((k) => { if (f[k]) u.set(k, f[k]); });
  if (f.amenities?.length) u.set('amenities', f.amenities.join(','));
  if (f.instant_book) u.set('instant_book', '1');
  TOGGLE_FILTERS.forEach(({ key }) => { if (f[key]) u.set(key, '1'); });
  const qs = u.toString();
  const next = window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash;
  if (next !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(window.history.state, '', next);
}

/** Server-side property search with location, dates, guests, category and filters. */
export default function usePropertySearch({ syncUrl = true } = {}) {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [params, setParams] = useState(fromUrl);
  const [correctedTo, setCorrectedTo] = useState('');
  const seq = useRef(0);

  const run = useCallback(async (p) => {
    const n = ++seq.current;
    setLoading(true); setError('');
    const q = { limit: 60, ...CATEGORY_QUERY[p.category || 'all'] };
    if (p.location) q.location = p.location;
    if (p.check_in && p.check_out) { q.check_in = p.check_in; q.check_out = p.check_out; }
    if (p.guests) q.guests = p.guests;
    const f = p.filters || {};
    if (f.min_price) q.min_price = f.min_price;
    if (f.max_price) q.max_price = f.max_price;
    if (f.bedrooms) q.bedrooms = f.bedrooms;
    if (f.amenities?.length) q.amenities = f.amenities.join(',');
    if (f.sort) q.sort = f.sort;
    if (f.instant_book) q.instant_book = true;
    TOGGLE_FILTERS.forEach(({ key, param }) => { if (f[key]) q[param] = true; });
    try {
      const res = await api.get('/search', { params: q });
      const data = res.data;
      if (n === seq.current) { setProperties(data); setCorrectedTo(res.headers?.['x-search-location'] || ''); }
      if (p.location || p.check_in || p.guests || (p.category && p.category !== 'all')) {
        track('search', { location: p.location || '', check_in: p.check_in || '', check_out: p.check_out || '', guests: p.guests || '', category: p.category, results: data.length });
      }
    } catch (e) {
      if (n === seq.current) setError('Could not load stays. Pull down or tap retry.');
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => { run(params); if (syncUrl) toUrl(params); }, [params, run, syncUrl]);

  // A real navigation to this page with a new ?location=... (e.g. from the top-bar search) starts that search.
  const routerLoc = useLocation();
  const firstNav = useRef(true);
  useEffect(() => {
    if (firstNav.current) { firstNav.current = false; return; }
    if (syncUrl) setParams(fromUrl());
  }, [routerLoc.key, syncUrl]);

  const update = useCallback((patch) => setParams((p) => ({ ...p, ...patch })), []);
  const activeFilterCount = (() => {
    const f = params.filters || {};
    return (f.min_price ? 1 : 0) + (f.max_price ? 1 : 0) + (f.bedrooms ? 1 : 0) + (f.amenities?.length || 0) + (f.sort ? 1 : 0) + (f.instant_book ? 1 : 0)
      + TOGGLE_FILTERS.filter(({ key }) => f[key]).length;
  })();

  return { properties, loading, error, params, update, retry: () => run(params), activeFilterCount, correctedTo };
}
