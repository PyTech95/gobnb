import React, { useEffect, useState } from 'react';
import { Copy, Gift, Share2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api';

const SITE = 'https://gobnb.co.in';

/** Refer & earn: share your code; friends get GoCoins on sign-up, you get GoCoins after their first booking. */
export default function ReferEarnCard({ className = '' }) {
    const [r, setR] = useState(null);
    useEffect(() => { api.get('/referrals/me').then((x) => setR(x.data)).catch(() => {}); }, []);
    if (!r) return null;
    const link = `${SITE}/login?mode=register&ref=${r.code}`;
    const text = `I book homestays & villas on GoBnB 🏡 Sign up with my code ${r.code} and get ${r.new_user_coins} GoCoins (₹${r.new_user_coins}) off your first stay: ${link}`;
    const copy = async () => {
        try { await navigator.clipboard.writeText(r.code); toast.success('Code copied'); } catch { toast.message(r.code); }
    };
    const share = async () => {
        if (navigator.share) { try { await navigator.share({ title: 'GoBnB', text }); return; } catch { /* closed */ } }
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    };
    return (
        <div className={`rounded-3xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-rose-500 text-white p-5 md:p-6 shadow-lg ${className}`} data-testid="refer-card">
            <div className="flex items-start gap-3">
                <span className="h-11 w-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0"><Gift className="h-6 w-6" /></span>
                <div>
                    <h3 className="text-lg font-bold">Refer &amp; earn GoCoins</h3>
                    <p className="text-sm text-white/85">Friends get <b>{r.new_user_coins} GoCoins</b> when they join. You get <b>{r.inviter_coins} GoCoins</b> after their first booking.</p>
                </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
                <div className="flex-1 rounded-2xl bg-white/15 border border-white/25 px-4 py-3 font-mono text-lg font-bold tracking-widest" data-testid="refer-code">{r.code}</div>
                <button type="button" onClick={copy} aria-label="Copy code" className="h-12 w-12 rounded-2xl bg-white/15 flex items-center justify-center !min-h-0"><Copy className="h-5 w-5" /></button>
            </div>
            <button type="button" onClick={share} className="mt-3 w-full rounded-2xl bg-white text-fuchsia-700 font-semibold py-3 inline-flex items-center justify-center gap-2" data-testid="refer-share">
                <Share2 className="h-5 w-5" />Invite on WhatsApp
            </button>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[['Invited', r.invited], ['Booked', r.friends_booked], ['Coins earned', r.earned]].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-white/10 py-2"><p className="text-lg font-bold">{v}</p><p className="text-[11px] text-white/80">{k}</p></div>
                ))}
            </div>
            {r.joined_bonus > 0 && <p className="mt-3 text-xs text-white/85 flex items-center gap-1"><Users className="h-3.5 w-3.5" />You joined with a friend's code: +{r.joined_bonus} GoCoins added.</p>}
        </div>
    );
}
