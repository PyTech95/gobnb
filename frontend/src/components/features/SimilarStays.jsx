import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import ListingCard from './ListingCard';

/** "More stays like this" strip at the bottom of a listing page. */
export default function SimilarStays({ propertyId, checkIn, checkOut, guests }) {
    const [rows, setRows] = useState([]);
    useEffect(() => {
        let alive = true;
        api.get(`/properties/${propertyId}/similar`).then(({ data }) => { if (alive) setRows(Array.isArray(data) ? data : []); }).catch(() => {});
        return () => { alive = false; };
    }, [propertyId]);
    if (!rows.length) return null;
    return (
        <section className="mt-12 pt-10 border-t border-stone-200" data-testid="similar-stays">
            <h2 className="text-xl md:text-2xl font-semibold mb-1">More stays like this</h2>
            <p className="text-sm text-stone-500 mb-5">Similar homes nearby that guests love</p>
            <div className="-mx-4 px-4 md:mx-0 md:px-0 flex md:grid md:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-6 overflow-x-auto no-scrollbar snap-x">
                {rows.slice(0, 8).map((p) => (
                    <div key={p.id} className="w-[72%] sm:w-[45%] md:w-auto shrink-0 snap-start">
                        <ListingCard property={p} checkIn={checkIn} checkOut={checkOut} guests={guests} />
                    </div>
                ))}
            </div>
        </section>
    );
}
