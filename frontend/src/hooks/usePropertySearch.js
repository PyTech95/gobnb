import { useCallback, useEffect, useRef, useState } from 'react';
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

export const EMPTY_FILTERS = { min_price: '', max_price: '', bedrooms: '', amenities: [], sort: '', instant_book: false };

/** Server-side property search with location, dates, guests, category and filters. */
export default function usePropertySearch() {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [params, setParams] = useState({ location: '', check_in: '', check_out: '', guests: '', category: 'all', filters: EMPTY_FILTERS });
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
    try {
      const { data } = await api.get('/search', { params: q });
      if (n === seq.current) setProperties(data);
      if (p.location || p.check_in || p.guests || (p.category && p.category !== 'all')) {
        track('search', { location: p.location || '', check_in: p.check_in || '', check_out: p.check_out || '', guests: p.guests || '', category: p.category, results: data.length });
      }
    } catch (e) {
      if (n === seq.current) setError('Could not load stays. Pull down or tap retry.');
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => { run(params); }, [params, run]);

  const update = useCallback((patch) => setParams((p) => ({ ...p, ...patch })), []);
  const activeFilterCount = (() => {
    const f = params.filters || {};
    return (f.min_price ? 1 : 0) + (f.max_price ? 1 : 0) + (f.bedrooms ? 1 : 0) + (f.amenities?.length || 0) + (f.sort ? 1 : 0) + (f.instant_book ? 1 : 0);
  })();

  return { properties, loading, error, params, update, retry: () => run(params), activeFilterCount };
}
