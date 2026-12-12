import React, { useEffect, useState } from 'react';
import { Plane, TrainFront, CalendarHeart, Clock, UtensilsCrossed, Lightbulb, MapPin, ExternalLink, Landmark, Mountain, Waves, ShoppingBag, Camera, Sparkles, TreePine, Music } from 'lucide-react';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';

const KIND_ICON = {
  Heritage: Landmark, 'UNESCO site': Landmark, Viewpoint: Camera, Beach: Waves, Lake: Waves, Nature: TreePine,
  Adventure: Mountain, Shopping: ShoppingBag, Food: UtensilsCrossed, Culture: Music, Garden: TreePine,
  Experience: Sparkles, Wellness: Sparkles,
};
const mapLink = (name, city) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${city}`)}`;

/** "Things to do nearby" + trip facts for the listing's city (MakeMyTrip / Agoda destination info). */
export default function DestinationGuide({ place, className = '' }) {
  const t = useT();
  const [g, setG] = useState(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!place) return;
    api.get(`/explore/${encodeURIComponent(place)}`).then((r) => setG(r.data)).catch(() => setG(null));
  }, [place]);
  if (!g) return null;
  const list = all ? g.attractions : g.attractions.slice(0, 4);
  const facts = [
    [CalendarHeart, t('Best time to visit'), g.best_time],
    [Clock, t('Ideal trip'), g.ideal_days],
    [Plane, t('Nearest airport'), g.airport],
    [TrainFront, t('Nearest railway station'), g.rail],
  ];
  return (
    <section className={`py-8 border-b border-stone-200 ${className}`} data-testid="destination-guide">
      <h2 className="text-xl font-semibold">{t('Things to do nearby')}</h2>
      <p className="text-sm text-stone-500 mb-5">{g.city} · {g.tagline}</p>
      <div className="grid sm:grid-cols-2 gap-3">
        {list.map((a) => {
          const Icon = KIND_ICON[a.kind] || MapPin;
          return (
            <a key={a.name} href={mapLink(a.name, g.city)} target="_blank" rel="noopener noreferrer"
              className="flex gap-3 rounded-2xl border border-stone-200 p-3 hover:border-stone-400 hover:shadow-sm transition">
              <span className="h-10 w-10 rounded-xl bg-orange-50 text-primary flex items-center justify-center shrink-0"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-semibold text-stone-900 text-sm">{a.name}<ExternalLink className="h-3 w-3 text-stone-400" /></span>
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-stone-400">{a.kind}</span>
                <span className="block text-xs text-stone-600 mt-0.5">{a.note}</span>
              </span>
            </a>
          );
        })}
      </div>
      {g.attractions.length > 4 && (
        <button type="button" onClick={() => setAll(!all)} className="mt-3 text-sm font-semibold underline !min-h-0">
          {all ? t('Show fewer') : `${t('Show all attractions')} (${g.attractions.length})`}
        </button>
      )}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
        {facts.map(([Icon, label, v]) => (
          <div key={label} className="rounded-2xl bg-stone-50 p-3">
            <Icon className="h-5 w-5 text-stone-500 mb-1" />
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{label}</p>
            <p className="text-sm font-medium text-stone-900 leading-snug">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 grid md:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-stone-200 p-3">
          <p className="text-sm font-semibold flex items-center gap-1.5 mb-2"><UtensilsCrossed className="h-4 w-4 text-primary" />{t('Must-try food')}</p>
          <div className="flex flex-wrap gap-1.5">{g.food.map((f) => <span key={f} className="text-xs rounded-full bg-orange-50 text-orange-800 px-2.5 py-1">{f}</span>)}</div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-semibold flex items-center gap-1.5 mb-1"><Lightbulb className="h-4 w-4 text-amber-600" />{t('Local tip')}</p>
          <p className="text-sm text-stone-700">{g.tip}</p>
        </div>
      </div>
    </section>
  );
}
