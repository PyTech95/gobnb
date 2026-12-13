import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Heart } from 'lucide-react';
import ListingCard from '../components/features/ListingCard';
import { api } from '../lib/api';
import { LOGO_URL } from '../lib/brand';

/** Public page for a shared wishlist: /saved/:token (plan a trip with friends and family). */
export default function SharedWishlist() {
    const { token } = useParams();
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        api.get(`/wishlists/shared/${token}`).then((r) => setData(r.data)).catch(() => setError('This list is not available any more.'));
    }, [token]);
    return (
        <div className="min-h-screen bg-white" data-testid="shared-wishlist">
            <header className="border-b border-stone-200">
                <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
                    <Link to="/"><img src={LOGO_URL} alt="GoBnB" className="h-12" /></Link>
                    <Link to="/" className="text-sm font-semibold rounded-full border border-stone-300 px-4 py-2">Explore stays</Link>
                </div>
            </header>
            <main className="max-w-6xl mx-auto px-4 py-8">
                {error ? <p className="text-stone-600">{error}</p> : !data ? <div className="h-40 rounded-2xl bg-stone-100 animate-pulse" /> : (
                    <>
                        <p className="text-sm font-semibold text-primary flex items-center gap-1.5"><Heart className="h-4 w-4 fill-primary" />Shared wishlist</p>
                        <h1 className="text-2xl md:text-3xl font-bold text-stone-900 mt-1">{data.owner}’s saved stays</h1>
                        <p className="text-stone-500 mt-1 mb-6">{data.items.length} place{data.items.length === 1 ? '' : 's'} · tap one to see dates and prices</p>
                        {data.items.length === 0 ? <p className="text-stone-500">Nothing saved yet.</p> : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                {data.items.map((p) => <ListingCard key={p.id} property={p} />)}
                            </div>
                        )}
                    </>
                )}
            </main>
        </div>
    );
}
