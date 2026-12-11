import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, ChevronRight, CheckCircle2, Eye, Search, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';
import { FALLBACK_IMG } from '../features/ListingCard';

const ringColor = (s) => (s >= 80 ? '#059669' : s >= 50 ? '#f59e0b' : '#ef4444');

function Ring({ score, size = 64 }) {
    const r = (size - 8) / 2;
    const c = 2 * Math.PI * r;
    return (
        <svg width={size} height={size} className="shrink-0 -rotate-90">
            <circle cx={size / 2} cy={size / 2} r={r} stroke="#e7e5e4" strokeWidth="7" fill="none" />
            <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={ringColor(score)} strokeWidth="7" fill="none" strokeLinecap="round"
                strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - score / 100) }} transition={{ duration: 1 }} />
            <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="rotate-90 origin-center fill-stone-900 font-bold" style={{ fontSize: size / 4 }}>{score}</text>
        </svg>
    );
}

/**
 * "Listing health": a score out of 100 per listing with the next things to do (photos, Instant Book,
 * calendar sync, verification, payout) and how many guests searched the host's city this month.
 * `onGo(target)` gets one of: editor | calendar | ota-sync | verification | earnings.
 */
export default function ListingHealthCard({ onGo, compact = false }) {
    const [data, setData] = useState(null);
    const [open, setOpen] = useState(null);
    useEffect(() => { api.get('/host/insights').then((r) => setData(r.data)).catch(() => setData(null)); }, []);
    if (!data || !data.listings?.length) return null;
    const demand = (data.demand || []).filter((d) => d.searches_30d > 0);
    const all = data.listings.every((l) => l.score === 100);

    return (
        <div className="rounded-3xl border border-stone-200 bg-white overflow-hidden" data-testid="listing-health">
            <div className={`flex items-center gap-4 ${compact ? 'p-4' : 'p-5'} bg-gradient-to-r from-orange-50 to-amber-50`}>
                <Ring score={data.average_score} size={compact ? 56 : 68} />
                <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-primary flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" />Listing health</p>
                    <p className="font-bold text-stone-900 text-lg leading-tight">
                        {all ? 'Great job! Your listings are complete' : data.average_score >= 70 ? 'Almost there, a few quick wins left' : 'Finish these steps to get more bookings'}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">Complete listings show higher in search and get booked more often.</p>
                </div>
            </div>
            {demand.length > 0 && (
                <div className="px-5 py-3 border-b border-stone-100 flex flex-wrap gap-2">
                    {demand.map((d) => (
                        <span key={d.city} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-800 px-3 py-1 text-xs font-semibold">
                            <Search className="h-3.5 w-3.5" />{d.searches_30d} searches for {d.city} in the last 30 days
                        </span>
                    ))}
                </div>
            )}
            <ul className="divide-y divide-stone-100">
                {data.listings.map((l) => (
                    <li key={l.id}>
                        <button type="button" onClick={() => setOpen(open === l.id ? null : l.id)} className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-stone-50">
                            <img src={l.image || FALLBACK_IMG} alt="" className="h-12 w-12 rounded-xl object-cover bg-stone-100 shrink-0" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} />
                            <span className="min-w-0 flex-1">
                                <span className="block font-semibold text-sm text-stone-900 truncate">{l.title}</span>
                                <span className="flex items-center gap-2 mt-1">
                                    <span className="h-1.5 flex-1 max-w-[10rem] rounded-full bg-stone-200 overflow-hidden">
                                        <span className="block h-full rounded-full" style={{ width: `${l.score}%`, background: ringColor(l.score) }} />
                                    </span>
                                    <span className="text-xs font-semibold text-stone-700">{l.score}%</span>
                                    {l.status !== 'live' && <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${l.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>{l.status === 'rejected' ? 'Needs changes' : 'In review'}</span>}
                                    {l.views_30d > 0 && <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-stone-500"><Eye className="h-3 w-3" />{l.views_30d} views</span>}
                                </span>
                            </span>
                            {l.tips.length > 0 ? <span className="text-xs font-semibold text-primary shrink-0">{l.tips.length} to do</span> : <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />}
                            <ChevronRight className={`h-4 w-4 text-stone-400 transition-transform ${open === l.id ? 'rotate-90' : ''}`} />
                        </button>
                        {open === l.id && l.tips.length > 0 && (
                            <div className="px-5 pb-4 space-y-2">
                                {l.tips.map((t) => (
                                    <button key={t.key} type="button" onClick={() => onGo?.(t.go, l)} data-testid={`tip-${t.key}`}
                                        className="w-full flex items-center gap-3 rounded-2xl border border-stone-200 px-4 py-3 text-left hover:border-stone-900">
                                        <TrendingUp className="h-4 w-4 text-primary shrink-0" />
                                        <span className="flex-1 text-sm text-stone-800">{t.text}</span>
                                        <span className="text-[11px] font-bold text-emerald-700 shrink-0">+{t.points}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}
