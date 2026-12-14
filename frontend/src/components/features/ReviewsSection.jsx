import React, { useEffect, useMemo, useState } from 'react';
import { Star, Search, Sparkles, X } from 'lucide-react';
import { api } from '../../lib/api';
import Stars from './Stars';
import ReportDialog from '../safety/ReportDialog';
import { useT } from '../../lib/i18n';

const CATS = [['cleanliness', 'Cleanliness'], ['accuracy', 'Accuracy'], ['location', 'Location'], ['value', 'Value']];

// Topics guests talk about (Booking.com / Airbnb style "guests mention" chips).
const TOPICS = [
  ['Clean', /\b(clean|spotless|tidy|hygien)/i],
  ['Great location', /\b(location|located|walk(ing)? distance|close to|near(by)?|central)/i],
  ['Helpful host', /\b(host|helpful|responsive|caretaker|staff|hospitab|welcom)/i],
  ['Amazing view', /\b(view|sunset|sunrise|scenic|lake|mountain|sea|beach)/i],
  ['Value for money', /\b(value|worth|price|afford|budget|cheap)/i],
  ['Comfortable', /\b(comfort|cozy|cosy|spacious|bed|peaceful|quiet|relax)/i],
  ['Tasty food', /\b(food|breakfast|meal|dinner|cook|tasty|delicious)/i],
  ['Family friendly', /\b(family|kids|children|parents)/i],
  ['Good WiFi', /\b(wifi|wi-fi|internet|work from)/i],
  ['Pool', /\b(pool|swim)/i],
];

export default function ReviewsSection({ propertyId, onSummary }) {
  const t = useT();
  const [data, setData] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [topic, setTopic] = useState('');
  const [q, setQ] = useState('');
  const [zoom, setZoom] = useState(null);

  useEffect(() => {
    api.get(`/properties/${propertyId}/reviews`).then((r) => { setData(r.data); onSummary && onSummary(r.data); }).catch(() => setData({ count: 0, items: [] }));
  }, [propertyId]); // eslint-disable-line

  const topics = useMemo(() => {
    if (!data?.items?.length) return [];
    return TOPICS.map(([label, re]) => [label, re, data.items.filter((r) => re.test(r.comment || '')).length])
      .filter(([, , n]) => n > 0).sort((a, b) => b[2] - a[2]).slice(0, 8);
  }, [data]);
  const dist = useMemo(() => {
    const d = [0, 0, 0, 0, 0];
    (data?.items || []).forEach((r) => { const s = Math.round(r.rating || 0); if (s >= 1 && s <= 5) d[5 - s] += 1; });
    return d;
  }, [data]);

  if (!data) return null;
  if (!data.count) {
    return (
      <section id="reviews" className="py-8 border-b border-stone-200">
        <h2 className="text-xl font-semibold mb-2">{t('Reviews')}</h2>
        <p className="text-stone-500">No reviews yet. Guests can review after their stay.</p>
      </section>
    );
  }
  const re = topic ? TOPICS.find(([l]) => l === topic)?.[1] : null;
  const filtered = data.items.filter((r) => (!re || re.test(r.comment || '')) && (!q || (r.comment || '').toLowerCase().includes(q.toLowerCase())));
  const items = showAll || topic || q ? filtered : filtered.slice(0, 6);
  const total = data.items.length || 1;
  const avg = data.average || 0;
  const label = avg >= 4.8 ? 'Exceptional' : avg >= 4.5 ? 'Excellent' : avg >= 4 ? 'Very good' : avg >= 3.5 ? 'Good' : 'Rated';

  return (
    <section id="reviews" className="py-8 border-b border-stone-200" data-testid="reviews-section">
      <h2 className="text-xl font-semibold mb-5 flex items-center gap-2">
        <Star className="h-5 w-5 fill-stone-900" /> {avg.toFixed(1)} · {data.count} {t('reviews')}
      </h2>

      <div className="grid md:grid-cols-[220px_1fr] gap-6 mb-6">
        <div className="rounded-2xl bg-stone-900 text-white p-4 flex md:flex-col items-center md:items-start gap-4">
          <div>
            <p className="text-4xl font-black leading-none">{avg.toFixed(1)}</p>
            <p className="text-sm font-semibold mt-1">{label}</p>
            <p className="text-xs text-white/70">{data.count} {t('reviews')}</p>
          </div>
          <div className="flex-1 w-full space-y-1" aria-label={t('Rating breakdown')}>
            {dist.map((n, i) => (
              <div key={i} className="flex items-center gap-2 text-[11px]">
                <span className="w-3">{5 - i}</span>
                <span className="flex-1 h-1.5 rounded-full bg-white/20 overflow-hidden"><span className="block h-full bg-white rounded-full" style={{ width: `${(n / total) * 100}%` }} /></span>
                <span className="w-5 text-right text-white/70">{n}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 content-start">
          {CATS.filter(([k]) => data.categories?.[k]).map(([k, lbl]) => (
            <div key={k}>
              <div className="flex justify-between text-sm"><span className="text-stone-600">{lbl}</span><span className="font-semibold">{data.categories[k]}</span></div>
              <div className="h-1.5 rounded-full bg-stone-200 mt-1 overflow-hidden"><div className="h-full bg-stone-900 rounded-full" style={{ width: `${(data.categories[k] / 5) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      </div>

      {data.photos?.length > 0 && (
        <div className="mb-6" data-testid="guest-photos">
          <p className="text-sm font-semibold text-stone-800 mb-2">📸 Guest photos · {data.photos.length}</p>
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {data.photos.map((p) => (
              <button type="button" key={p.url} onClick={() => setZoom(p.url)} className="shrink-0 !min-h-0">
                <img src={p.url} alt={`Photo by ${p.guest_name || 'a guest'}`} className="h-28 w-28 rounded-2xl object-cover bg-stone-100" />
              </button>
            ))}
          </div>
        </div>
      )}
      {zoom && (
        <div className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-4" onClick={() => setZoom(null)} data-testid="review-photo-zoom">
          <img src={zoom} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
      )}
      {topics.length > 0 && (
        <div className="mb-5" data-testid="review-topics">
          <p className="text-sm font-semibold text-stone-800 mb-2 flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-primary" />{t('What guests mention')}</p>
          <div className="flex flex-wrap gap-2">
            {topics.map(([lbl, , n]) => (
              <button key={lbl} type="button" onClick={() => setTopic(topic === lbl ? '' : lbl)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium !min-h-0 ${topic === lbl ? 'bg-stone-900 text-white border-stone-900' : 'border-stone-300 text-stone-700 hover:border-stone-900'}`}>
                {lbl} <span className={topic === lbl ? 'text-white/70' : 'text-stone-400'}>· {n}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {data.items.length > 3 && (
        <div className="relative mb-6 max-w-md">
          <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search reviews')}
            className="w-full h-11 rounded-full border border-stone-300 pl-9 pr-9 text-base sm:text-sm focus:outline-none focus:border-stone-900" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 !min-h-0"><X className="h-4 w-4 text-stone-500" /></button>}
        </div>
      )}

      {items.length === 0 && <p className="text-stone-500 text-sm">{t('No reviews match')}</p>}
      <div className="grid md:grid-cols-2 gap-6">
        {items.map((r) => (
          <div key={r.id}>
            <div className="flex items-center gap-3 mb-2">
              <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold">
                {r.guest_name?.[0] || 'G'}
              </div>
              <div>
                <p className="font-medium">{r.guest_name}</p>
                <p className="text-xs text-stone-500">{new Date(r.created_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}{r.is_demo && <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-500">Sample review</span>}</p>
              </div>
            </div>
            <Stars value={r.rating} size={12} />
            <p className="text-stone-700 mt-1 whitespace-pre-line">{r.comment}</p>
            {r.photos?.length > 0 && (
              <div className="mt-2 flex gap-2 flex-wrap" data-testid="review-photos">
                {r.photos.map((u) => (
                  <button type="button" key={u} onClick={() => setZoom(u)} className="!min-h-0"><img src={u} alt="Guest photo" className="h-20 w-20 rounded-xl object-cover bg-stone-100" /></button>
                ))}
              </div>
            )}
            {!r.is_demo && <ReportDialog targetType="review" targetId={r.id} className="mt-1" />}
            {r.host_reply && (
              <div className="mt-2 ml-3 border-l-2 border-stone-200 pl-3 text-sm text-stone-600">
                <span className="font-medium">Response from host: </span>{r.host_reply}
              </div>
            )}
          </div>
        ))}
      </div>
      {filtered.length > 6 && !showAll && !topic && !q && (
        <button onClick={() => setShowAll(true)} className="mt-6 border border-stone-900 rounded-lg px-5 py-2.5 font-medium hover:bg-stone-50">
          {t('Show all')} {data.count} {t('reviews')}
        </button>
      )}
    </section>
  );
}
