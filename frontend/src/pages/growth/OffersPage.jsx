import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, Search, CalendarCheck, TicketPercent, Moon, CalendarDays, Crown, Sparkles } from 'lucide-react';
import SimpleHeader from '../../components/growth/SimpleHeader';
import { CopyCode } from '../../components/perks/HomePerks';
import RewardsPanel from '../../components/perks/RewardsPanel';
import LanguageToggle from '../../components/perks/LanguageToggle';
import { fetchOffers, THEMES } from '../../lib/perks';
import { formatINR } from '../../lib/api';
import { useT } from '../../lib/i18n';

const conditions = (o) => {
  const out = [];
  if (o.first_booking_only) out.push([Sparkles, 'First booking only']);
  if (o.min_nights > 1) out.push([Moon, `${o.min_nights}+ nights`]);
  if (o.min_amount > 0) out.push([TicketPercent, `Stays above ${formatINR(o.min_amount)}`]);
  if (o.weekend_only) out.push([CalendarDays, 'Includes Fri / Sat night']);
  if (o.min_tier) out.push([Crown, `${o.min_tier[0].toUpperCase()}${o.min_tier.slice(1)}+ members`]);
  if (o.max_discount && o.kind === 'percent') out.push([TicketPercent, `Up to ${formatINR(o.max_discount)} off`]);
  if (o.valid_until) out.push([CalendarCheck, `Till ${new Date(o.valid_until).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`]);
  return out;
};

/** /offers: all coupon codes + GoBnB Rewards (MakeMyTrip "Offers" + Agoda VIP style). */
export default function OffersPage() {
  const t = useT();
  const nav = useNavigate();
  const loc = useLocation();
  const [data, setData] = useState(null);
  useEffect(() => { fetchOffers().then(setData); }, []);
  useEffect(() => {
    if (loc.hash === '#rewards') setTimeout(() => document.getElementById('rewards')?.scrollIntoView({ behavior: 'smooth' }), 300);
  }, [loc.hash, data]);

  return (
    <div className="min-h-screen bg-stone-50">
      <SimpleHeader right={<LanguageToggle compact />} />
      <main className="max-w-6xl mx-auto px-4 py-6 pb-24">
        <button type="button" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} className="mb-3 flex items-center gap-1 text-sm font-semibold text-stone-700 !min-h-0">
          <ChevronLeft className="h-4 w-4" />Back
        </button>
        <h1 className="text-3xl md:text-4xl font-extrabold text-stone-900">{t('Offers & rewards')}</h1>
        <p className="text-stone-500 mt-1 mb-8">{t('Deals, coupon codes and GoBnB Rewards in one place')}</p>

        <h2 className="text-xl font-bold text-stone-900 mb-4">{t('All offers')}</h2>
        {!data ? <div className="h-40 rounded-2xl bg-stone-200 animate-pulse" /> : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="offers-grid">
            {data.offers.map((o) => (
              <div key={o.code} className="rounded-2xl bg-white border border-stone-200 overflow-hidden shadow-sm flex flex-col">
                <div className={`p-4 text-white bg-gradient-to-br ${THEMES[o.theme] || THEMES.orange}`}>
                  <p className="text-3xl font-black">{o.kind === 'flat' ? formatINR(o.value) : `${o.value}%`} <span className="text-base font-bold">OFF</span></p>
                  <p className="font-semibold mt-1">{o.title}</p>
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <p className="text-sm text-stone-600">{o.description}</p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {conditions(o).map(([Icon, c]) => <li key={c} className="text-[11px] font-medium rounded-full bg-stone-100 text-stone-700 px-2 py-1 flex items-center gap-1"><Icon className="h-3 w-3" />{c}</li>)}
                  </ul>
                  <div className="mt-auto pt-4 flex items-center justify-between">
                    <CopyCode code={o.code} />
                    <button type="button" onClick={() => nav('/')} className="text-sm font-semibold text-primary flex items-center gap-1 !min-h-0"><Search className="h-4 w-4" />{t('Find a stay')}</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-8 rounded-2xl bg-white border border-stone-200 p-5">
          <h3 className="font-bold text-stone-900 mb-3">{t('How to use a coupon')}</h3>
          <ol className="grid sm:grid-cols-3 gap-3 text-sm">
            {[t('Pick a stay and your dates'), t('Tap Reserve / Book now'), t('Apply the code on the payment screen')].map((s, i) => (
              <li key={s} className="flex items-center gap-3"><span className="h-8 w-8 rounded-full bg-stone-900 text-white font-bold flex items-center justify-center shrink-0">{i + 1}</span>{s}</li>
            ))}
          </ol>
        </div>

        <section id="rewards" className="mt-12 scroll-mt-20">
          <h2 className="text-2xl font-extrabold text-stone-900 mb-4">{t('GoBnB Rewards')}</h2>
          <RewardsPanel />
        </section>
      </main>
    </div>
  );
}
