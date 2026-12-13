import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Crown, Check, ChevronRight, Lock } from 'lucide-react';
import { fetchMyRewards, TIER_STYLE } from '../../lib/perks';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';

export function TierLadder({ tiers, current }) {
  const t = useT();
  const idx = tiers.findIndex((x) => x.key === current);
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" data-testid="tier-ladder">
      {tiers.map((tier, i) => (
        <div key={tier.key} className={`rounded-2xl border p-4 ${tier.key === current ? 'border-stone-900 ring-2 ring-stone-900' : 'border-stone-200'} ${i > idx && idx >= 0 ? 'bg-stone-50' : 'bg-white'}`}>
          <div className={`h-9 w-9 rounded-full bg-gradient-to-br ${TIER_STYLE[tier.key]} text-white flex items-center justify-center mb-2`}>
            {i > idx && idx >= 0 ? <Lock className="h-4 w-4" /> : <Crown className="h-4 w-4" />}
          </div>
          <p className="font-bold text-stone-900">{tier.name}</p>
          <p className="text-xs text-stone-500 mb-2">{tier.min_stays === 0 ? 'On sign-up' : `${tier.min_stays}+ ${t('Stays').toLowerCase()}`} · {tier.earn_percent}% {t('back as GoCoins')}</p>
          <ul className="space-y-1">
            {tier.perks.map((p) => <li key={p} className="text-xs text-stone-700 flex gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />{p}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Member card: tier, GoCoins balance, progress to the next tier, perks. */
export default function RewardsPanel({ showLadder = true }) {
  const t = useT();
  const [me, setMe] = useState(null);
  const [program, setProgram] = useState(null);
  const signedIn = !!localStorage.getItem('token');

  useEffect(() => {
    if (signedIn) fetchMyRewards().then(setMe).catch(() => setMe(false));
    api.get('/rewards/program').then((r) => setProgram(r.data)).catch(() => {});
  }, [signedIn]);

  if (signedIn && me === null) return <div className="h-48 rounded-3xl bg-stone-100 animate-pulse" />;
  if (program && !program.enabled) return null;
  const tiers = me?.tiers || program?.tiers || [];

  if (!me) {
    return (
      <div className="space-y-6" data-testid="rewards-panel">
        <div className="rounded-3xl bg-gradient-to-br from-stone-800 to-stone-950 text-white p-6 relative overflow-hidden">
          <span className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-400/20" />
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300">{t('GoBnB Rewards')}</p>
          <p className="text-2xl font-extrabold mt-1 flex items-center gap-2"><Coins className="h-6 w-6 text-amber-300" />{program?.welcome_coins || 0} {t('free GoCoins')}</p>
          <p className="text-sm text-white/80 mt-1 max-w-md">{t('Join free, earn up to 5% back on every stay and unlock Silver, Gold and Platinum perks.')}</p>
          <Link to="/login?mode=register" className="mt-4 inline-flex items-center gap-1 rounded-xl bg-white text-stone-900 font-semibold px-4 h-11">{t('Sign in to see your coins')}<ChevronRight className="h-4 w-4" /></Link>
        </div>
        {showLadder && tiers.length > 0 && <TierLadder tiers={tiers} current={null} />}
      </div>
    );
  }

  const nxt = me.next_tier;
  const progress = nxt ? Math.min(100, Math.round((me.completed_stays / nxt.min_stays) * 100)) : 100;
  return (
    <div className="space-y-6" data-testid="rewards-panel">
      <div className={`rounded-3xl bg-gradient-to-br ${TIER_STYLE[me.tier.key]} text-white p-6 relative overflow-hidden shadow-lg`}>
        <span className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10" />
        <span className="absolute right-10 -bottom-16 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white/80">{t('GoBnB Rewards')}</p>
            <p className="text-3xl font-extrabold mt-1 flex items-center gap-2" data-testid="tier-name"><Crown className="h-7 w-7" />{me.tier.name}</p>
            <p className="text-sm text-white/85 mt-1">{t('Completed stays')}: {me.completed_stays}{me.upcoming_stays ? ` · ${me.upcoming_stays} upcoming` : ''}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold text-white/80">{t('GoCoins balance')}</p>
            <p className="text-4xl font-black flex items-center gap-2 justify-end" data-testid="coins-balance"><Coins className="h-8 w-8" />{me.coins.balance}</p>
            <p className="text-[11px] text-white/80">{t('1 GoCoin = ₹1. Use them at checkout.')}</p>
          </div>
        </div>
        <div className="relative mt-5">
          {nxt ? (
            <>
              <div className="h-2.5 rounded-full bg-white/25 overflow-hidden"><div className="h-full rounded-full bg-white" style={{ width: `${progress}%` }} /></div>
              <p className="text-xs mt-2 text-white/90"><b>{nxt.stays_needed}</b> {nxt.stays_needed === 1 ? t('more stay to reach') : t('more stays to reach')} <b>{nxt.name}</b></p>
            </>
          ) : <p className="text-sm font-semibold">{t('You are at the top tier!')}</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        {[[t('Welcome bonus'), me.coins.welcome], [t('Earned from stays'), me.coins.earned], [t('Used'), me.coins.spent + me.coins.held], [t('Coming after your upcoming stays'), me.coins.pending]].map(([label, v]) => (
          <div key={label} className="rounded-2xl border border-stone-200 bg-white p-3">
            <p className="text-xs text-stone-500 leading-snug min-h-[2rem]">{label}</p>
            <p className="text-lg font-bold text-stone-900 flex items-center gap-1"><Coins className="h-4 w-4 text-amber-500" />{v}</p>
          </div>
        ))}
      </div>

      <div>
        <h3 className="font-bold text-stone-900 mb-2">{t('Your perks')}</h3>
        <ul className="grid sm:grid-cols-3 gap-2">
          {me.tier.perks.map((p) => <li key={p} className="rounded-xl bg-emerald-50 text-emerald-900 text-sm px-3 py-2 flex gap-2"><Check className="h-4 w-4 shrink-0 mt-0.5" />{p}</li>)}
        </ul>
      </div>

      {showLadder && (
        <div>
          <h3 className="font-bold text-stone-900 mb-2">{t('All tiers')}</h3>
          <TierLadder tiers={tiers} current={me.tier.key} />
        </div>
      )}
      <Link to="/" className="inline-flex items-center gap-1 rounded-xl bg-stone-900 text-white font-semibold px-5 h-11">{t('Find a stay')}<ChevronRight className="h-4 w-4" /></Link>
    </div>
  );
}
