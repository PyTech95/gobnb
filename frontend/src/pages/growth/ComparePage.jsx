import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, X, Star, Heart } from 'lucide-react';
import { api, formatINR } from '../../lib/api';
import { placeShort } from '../../lib/place';
import { CANCELLATION_TEXT, formatTime } from '../../lib/listing';
import SimpleHeader from '../../components/growth/SimpleHeader';
import { FALLBACK_IMG } from '../../components/features/ListingCard';

const MAX = 4;
const yes = (v) => (v ? <Check className="h-5 w-5 text-emerald-600 mx-auto" aria-label="Yes" /> : <X className="h-5 w-5 text-stone-300 mx-auto" aria-label="No" />);

// Side-by-side comparison of up to 4 saved places: /compare?ids=a,b,c
export default function ComparePage() {
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const [saved, setSaved] = useState(null);
    const [items, setItems] = useState([]);
    const ids = useMemo(() => (params.get('ids') || '').split(',').filter(Boolean).slice(0, MAX), [params]);

    useEffect(() => {
        if (!localStorage.getItem('token')) { navigate('/login?redirect=/compare'); return; }
        api.get('/wishlist').then((r) => setSaved(r.data)).catch(() => setSaved([]));
    }, [navigate]);

    useEffect(() => {
        if (saved && !params.get('ids') && saved.length) {
            setParams({ ids: saved.slice(0, Math.min(3, MAX)).map((p) => p.id).join(',') }, { replace: true });
        }
    }, [saved, params, setParams]);

    useEffect(() => {
        let alive = true;
        Promise.all(ids.map((id) => api.get(`/properties/${id}`).then((r) => r.data).catch(() => null)))
            .then((rows) => alive && setItems(rows.filter(Boolean)));
        return () => { alive = false; };
    }, [ids]);

    const toggle = (id) => {
        const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-MAX);
        setParams({ ids: next.join(',') });
    };

    const allAmenities = useMemo(() => {
        const count = {};
        items.forEach((p) => (p.amenities || []).forEach((a) => { count[a] = (count[a] || 0) + 1; }));
        return Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 14);
    }, [items]);

    const cheapest = items.length > 1 ? Math.min(...items.map((p) => p.price_per_night || Infinity)) : null;
    const bestRated = items.length > 1 ? Math.max(...items.map((p) => Number(p.rating_avg || 0))) : null;

    const rows = [
        ['Price per night', (p) => <span className={p.price_per_night === cheapest ? 'font-bold text-emerald-700' : ''}>{formatINR(p.price_per_night)}{p.price_per_night === cheapest && <span className="block text-xs">Lowest</span>}</span>],
        ['Rating', (p) => p.review_count ? <span className={Number(p.rating_avg) === bestRated && bestRated > 0 ? 'font-bold text-emerald-700' : ''}><Star className="inline h-4 w-4 fill-current text-amber-500 -mt-0.5" /> {Number(p.rating_avg).toFixed(1)} ({p.review_count})</span> : <span className="text-stone-400">New</span>],
        ['Type', (p) => p.property_type],
        ['Guests', (p) => p.max_guests],
        ['Bedrooms', (p) => p.bedrooms],
        ['Bathrooms', (p) => p.bathrooms],
        ['Instant Book', (p) => yes(p.instant_book)],
        ['Cancellation', (p) => <span className="text-xs">{CANCELLATION_TEXT[p.cancellation_policy]?.label || p.cancellation_policy || '—'}</span>],
        ['Check-in / out', (p) => `${formatTime(p.check_in_time || '14:00')} / ${formatTime(p.check_out_time || '11:00')}`],
        ['Parking', (p) => yes(p.has_parking)],
        ['Pets allowed', (p) => yes(p.pets_allowed)],
        ...allAmenities.map((a) => [a, (p) => yes((p.amenities || []).includes(a))]),
    ];

    return (
        <div className="min-h-screen bg-stone-50">
            <SimpleHeader right={<Link to="/dashboard" className="text-stone-700 hover:text-stone-900">My trips</Link>} />
            <main className="max-w-6xl mx-auto px-4 py-8">
                <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">Compare saved places</h1>
                <p className="text-stone-600 mt-1">Pick up to {MAX} places from your saved list.</p>

                {saved === null ? <div className="h-24 mt-6 rounded-xl bg-stone-200 animate-pulse" /> : saved.length === 0 ? (
                    <div className="mt-6 bg-white rounded-xl border border-stone-200 p-8 text-center">
                        <Heart className="h-8 w-8 mx-auto text-stone-400" />
                        <p className="mt-3 text-stone-700">Save places with the heart button, then compare them here.</p>
                        <Link to="/" className="inline-block mt-4 px-4 py-2 rounded-full bg-stone-900 text-white text-sm">Explore stays</Link>
                    </div>
                ) : (
                    <div className="mt-5 flex gap-2 overflow-x-auto pb-2" data-testid="compare-picker">
                        {saved.map((p) => (
                            <button key={p.id} onClick={() => toggle(p.id)}
                                className={`shrink-0 px-3 py-1.5 rounded-full border text-sm ${ids.includes(p.id) ? 'bg-stone-900 text-white border-stone-900' : 'bg-white border-stone-300 text-stone-700'}`}>
                                {p.title?.slice(0, 32)}
                            </button>
                        ))}
                    </div>
                )}

                {items.length > 0 && (
                    <div className="mt-6 overflow-x-auto bg-white rounded-xl border border-stone-200">
                        <table className="w-full text-sm text-center" data-testid="compare-table">
                            <thead>
                                <tr>
                                    <th className="w-40" />
                                    {items.map((p) => (
                                        <th key={p.id} className="p-3 align-top font-normal min-w-[180px]">
                                            <Link to={`/properties/${p.id}`}>
                                                <img src={p.images?.[0] || FALLBACK_IMG} alt="" className="w-full h-28 object-cover rounded-lg" />
                                                <div className="mt-2 font-semibold text-stone-900 text-left line-clamp-2">{p.title}</div>
                                                <div className="text-xs text-stone-500 text-left">{placeShort(p.location)}</div>
                                            </Link>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map(([label, render]) => (
                                    <tr key={label} className="border-t border-stone-100">
                                        <td className="p-3 text-left text-stone-600 capitalize">{label}</td>
                                        {items.map((p) => <td key={p.id} className="p-3">{render(p)}</td>)}
                                    </tr>
                                ))}
                                <tr className="border-t border-stone-100">
                                    <td />
                                    {items.map((p) => (
                                        <td key={p.id} className="p-3">
                                            <Link to={`/properties/${p.id}`} className="inline-block px-4 py-2 rounded-full bg-orange-600 text-white text-sm">View & book</Link>
                                        </td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>
                    </div>
                )}
            </main>
        </div>
    );
}
