import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, ShieldCheck, BadgePercent, Headphones } from 'lucide-react';
import { api, formatINR } from '../../lib/api';
import ListingCard from '../../components/features/ListingCard';
import SimpleHeader from '../../components/growth/SimpleHeader';
import DestinationGuide from '../../components/perks/DestinationGuide';

const setMeta = (name, content) => {
    let el = document.querySelector(`meta[name="${name}"]`);
    if (!el) { el = document.createElement('meta'); el.setAttribute('name', name); document.head.appendChild(el); }
    el.setAttribute('content', content);
};

// SEO landing page for one destination: /stays/goa, /stays/jaipur ...
export default function CityPage() {
    const { city } = useParams();
    const [dest, setDest] = useState(null);
    const [listings, setListings] = useState(null);
    const [others, setOthers] = useState([]);
    const [sort, setSort] = useState('');

    useEffect(() => {
        let alive = true;
        setListings(null);
        api.get(`/seo/destinations/${encodeURIComponent(city)}`).then(({ data }) => {
            if (!alive) return;
            setDest(data);
            const params = { location: data.name, limit: 60 };
            if (sort) params.sort = sort;
            return api.get('/search', { params }).then((r) => alive && setListings(r.data));
        }).catch(() => alive && setListings([]));
        api.get('/seo/destinations').then((r) => alive && setOthers(r.data)).catch(() => {});
        return () => { alive = false; };
    }, [city, sort]);

    useEffect(() => {
        if (!dest) return;
        const prev = document.title;
        document.title = `Homestays, villas & stays in ${dest.name} | GoBnB`;
        setMeta('description', `Book verified homestays, villas and resorts in ${dest.name} on GoBnB. ${dest.count ? `${dest.count} stays` : 'Stays'}${dest.min_price ? ` from ${formatINR(dest.min_price)} a night` : ''}. Secure UPI payment, free cancellation on many stays.`);
        return () => { document.title = prev; };
    }, [dest]);

    const name = dest?.name || city.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const minPrice = listings?.length ? Math.min(...listings.map((p) => p.price_per_night || Infinity)) : null;

    return (
        <div className="min-h-screen bg-stone-50">
            <SimpleHeader />
            <section className="bg-gradient-to-br from-orange-50 to-amber-100 border-b border-amber-200">
                <div className="max-w-6xl mx-auto px-4 py-10 sm:py-14">
                    <nav className="text-sm text-stone-500 mb-3"><Link to="/" className="hover:underline">Home</Link> / Stays / <span className="text-stone-800 capitalize">{name}</span></nav>
                    <h1 className="text-3xl sm:text-4xl font-bold text-stone-900" data-testid="city-title">Stays in {name}</h1>
                    <p className="text-stone-600 mt-2 max-w-2xl">
                        {listings === null ? 'Finding stays…' : listings.length
                            ? `${listings.length} verified homestays, villas and resorts${minPrice && isFinite(minPrice) ? `, from ${formatINR(minPrice)} a night` : ''}.`
                            : `No stays listed in ${name} yet. New hosts join every week.`}
                    </p>
                    <div className="flex flex-wrap gap-4 mt-5 text-sm text-stone-700">
                        <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" />Every listing checked by GoBnB</span>
                        <span className="flex items-center gap-1.5"><BadgePercent className="h-4 w-4 text-orange-600" />Pay by UPI, cards or netbanking</span>
                        <span className="flex items-center gap-1.5"><Headphones className="h-4 w-4 text-sky-600" />Help chat, 7 days a week</span>
                    </div>
                </div>
            </section>

            <main className="max-w-6xl mx-auto px-4 py-8">
                <div className="flex items-center justify-between mb-5">
                    <h2 className="text-lg font-semibold text-stone-900">Places to stay</h2>
                    <select value={sort} onChange={(e) => setSort(e.target.value)} className="border border-stone-300 rounded-lg px-3 py-1.5 text-sm bg-white" aria-label="Sort">
                        <option value="">Recommended</option>
                        <option value="price_asc">Price: low to high</option>
                        <option value="price_desc">Price: high to low</option>
                        <option value="rating">Top rated</option>
                    </select>
                </div>
                {listings === null ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">{[0, 1, 2, 3].map((i) => <div key={i} className="h-72 rounded-xl bg-stone-200 animate-pulse" />)}</div>
                ) : listings.length === 0 ? (
                    <div className="bg-white rounded-xl border border-stone-200 p-8 text-center">
                        <MapPin className="h-8 w-8 mx-auto text-stone-400" />
                        <p className="mt-3 text-stone-700">No stays in {name} yet.</p>
                        <div className="mt-4 flex justify-center gap-3">
                            <Link to="/" className="px-4 py-2 rounded-full bg-stone-900 text-white text-sm">Explore all stays</Link>
                            <Link to="/host-your-home" className="px-4 py-2 rounded-full border border-stone-300 text-sm">List your property in {name}</Link>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" data-testid="city-listings">
                        {listings.map((p) => <ListingCard key={p.id} property={p} />)}
                    </div>
                )}

                <DestinationGuide place={name} className="mt-10 border-b-0" />

                {others.filter((d) => d.slug !== dest?.slug).length > 0 && (
                    <section className="mt-12">
                        <h2 className="text-lg font-semibold text-stone-900 mb-3">More destinations</h2>
                        <div className="flex flex-wrap gap-2">
                            {others.filter((d) => d.slug !== dest?.slug).map((d) => (
                                <Link key={d.slug} to={`/stays/${d.slug}`} className="px-3 py-1.5 rounded-full bg-white border border-stone-200 text-sm hover:border-stone-400">
                                    {d.name} <span className="text-stone-400">({d.count})</span>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}

                <section className="mt-12 bg-white rounded-xl border border-stone-200 p-6">
                    <h2 className="text-lg font-semibold text-stone-900 mb-3">Own a home in {name}?</h2>
                    <p className="text-stone-600">List it on GoBnB for free. Hosts pay 0% commission and keep the full stay price.</p>
                    <Link to="/host-your-home" className="inline-block mt-4 px-5 py-2 rounded-full bg-orange-600 text-white text-sm font-medium">Start hosting</Link>
                </section>
            </main>
        </div>
    );
}
