import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Star, ChevronLeft, ChevronRight, Zap, Award } from 'lucide-react';
import useWishlist from '../../hooks/useWishlist';
import { formatINR } from '../../lib/api';
import { placeShort } from '../../lib/place';
import { isGuestFavourite, isInstantBook } from '../../lib/listing';
import useTotalPrice from '../../hooks/useTotalPrice';
import useAppConfig from '../../hooks/useAppConfig';

export const FALLBACK_IMG = '/icons/icon-512.png';

const nightsBetween = (a, b) => {
    if (!a || !b) return 0;
    const n = Math.round((new Date(b) - new Date(a)) / 86400000);
    return n > 0 ? n : 0;
};

/**
 * One listing tile used on every list of stays (home, search, wishlist).
 * Swipe through photos on phones (scroll-snap), arrows on hover on desktop.
 * Pass `checkIn`/`checkOut` to show the total for the stay like Airbnb does.
 */
export default function ListingCard({ property, checkIn, checkOut, guests, onUnsave, size = 'md', priceDrop = null }) {
    const { isSaved, toggle } = useWishlist();
    const saved = isSaved(property.id);
    const images = property.images?.length ? property.images.slice(0, 6) : [FALLBACK_IMG];
    const [index, setIndex] = useState(0);
    const track = useRef(null);
    const nights = nightsBetween(checkIn, checkOut);
    const [showTotal] = useTotalPrice();
    const appConfig = useAppConfig();
    const feeMult = 1 + (appConfig?.guest_service_fee_percent ?? 12) / 100;
    const fav = isGuestFavourite(property);
    const instant = isInstantBook(property);
    const tags = [property.couple_friendly && 'Couple friendly', property.local_id_accepted && 'Local ID OK',
        (!property.cancellation_policy || property.cancellation_policy === 'flexible') && 'Free cancellation',
        property.day_use && property.day_use_price && `Day use ₹${Number(property.day_use_price).toLocaleString('en-IN')}`,
        property.part_payment && 'Pay at property'].filter(Boolean);
    const rating = property.rating_avg ? Number(property.rating_avg).toFixed(2).replace(/0$/, '') : null;

    const go = (e, dir) => {
        e.preventDefault();
        e.stopPropagation();
        const el = track.current;
        if (!el) return;
        const next = Math.max(0, Math.min(images.length - 1, index + dir));
        el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
    };

    const onScroll = () => {
        const el = track.current;
        if (el && el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
    };

    return (
        <Link to={`/properties/${property.id}${checkIn && checkOut ? `?check_in=${checkIn}&check_out=${checkOut}${guests ? `&guests=${guests}` : ''}` : ''}`} className="group block" data-testid="listing-card">
            <div className={`relative ${size === 'lg' ? 'aspect-[4/3.6]' : 'aspect-square'} rounded-2xl overflow-hidden mb-3 bg-stone-100 shadow-sm`}>
                <div ref={track} onScroll={onScroll}
                    className="flex h-full w-full overflow-x-auto snap-x snap-mandatory scrollbar-hide">
                    {images.map((src, i) => (
                        <img key={i} src={src} alt={i === 0 ? property.title : ''} loading={i === 0 ? 'eager' : 'lazy'} draggable="false"
                            className="h-full w-full shrink-0 snap-center object-cover transition-transform duration-500 md:group-hover:scale-[1.03]"
                            onError={(e) => { if (!e.target.src.endsWith(FALLBACK_IMG)) e.target.src = FALLBACK_IMG; }} />
                    ))}
                </div>

                {/* soft gradient so badges and dots stay readable on bright photos */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/25 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/30 to-transparent" />

                {(fav || instant || property.star_host) && (
                    <div className="absolute top-3 left-3 right-12 flex flex-wrap gap-1.5">
                        {property.star_host && !fav && (
                            <span className="inline-flex items-center gap-1 bg-gradient-to-r from-amber-300 to-amber-400 px-2.5 py-1 rounded-full text-[11px] font-bold text-amber-950 shadow" data-testid="star-host-badge">
                                ★ Star Host
                            </span>
                        )}
                        {fav && (
                            <span className="inline-flex items-center gap-1 bg-white/95 backdrop-blur px-2.5 py-1 rounded-full text-[11px] font-semibold text-stone-900 shadow">
                                <Award className="h-3.5 w-3.5 text-amber-500" />Guest favourite
                            </span>
                        )}
                        {instant && (
                            <span className="inline-flex items-center gap-1 bg-white/95 backdrop-blur px-2.5 py-1 rounded-full text-[11px] font-semibold text-stone-900 shadow">
                                <Zap className="h-3.5 w-3.5 fill-primary text-primary" />Instant
                            </span>
                        )}
                    </div>
                )}

                <button onClick={(e) => { toggle(property.id, e); if (saved && onUnsave) onUnsave(); }}
                    aria-label={saved ? 'Remove from saved' : 'Save'}
                    className="absolute top-2.5 right-2.5 p-1.5 rounded-full active:scale-90 transition-transform">
                    <Heart className={`h-6 w-6 drop-shadow-md transition-all ${saved ? 'fill-primary text-primary scale-110' : 'fill-black/40 text-white'}`} />
                </button>

                {images.length > 1 && (
                    <>
                        {index > 0 && (
                            <button onClick={(e) => go(e, -1)} aria-label="Previous photo"
                                className="hidden md:flex absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow opacity-0 group-hover:opacity-100 transition-opacity">
                                <ChevronLeft className="h-4 w-4" />
                            </button>
                        )}
                        {index < images.length - 1 && (
                            <button onClick={(e) => go(e, 1)} aria-label="Next photo"
                                className="hidden md:flex absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow opacity-0 group-hover:opacity-100 transition-opacity">
                                <ChevronRight className="h-4 w-4" />
                            </button>
                        )}
                        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1.5">
                            {images.map((_, i) => (
                                <span key={i} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />
                            ))}
                        </div>
                    </>
                )}
            </div>

            <div className="px-0.5">
                <div className="flex items-start justify-between gap-2">
                    <h3 className="font-sans font-semibold text-stone-900 truncate">{placeShort(property.location) || property.title}</h3>
                    <span className="flex items-center gap-1 text-sm shrink-0">
                        <Star className="h-3.5 w-3.5 fill-stone-900" />
                        {rating ? (
                            <>
                                <span className="font-medium">{rating}</span>
                                {property.review_count > 0 && <span className="text-stone-500">({property.review_count})</span>}
                            </>
                        ) : <span className="font-medium">New</span>}
                    </span>
                </div>
                <p className="text-stone-500 text-sm truncate">{property.title}</p>
                <p className="text-stone-500 text-sm truncate">
                    {[property.property_type, property.bedrooms ? `${property.bedrooms} bedroom${property.bedrooms > 1 ? 's' : ''}` : null, property.max_guests ? `${property.max_guests} guests` : null].filter(Boolean).join(' · ')}
                </p>
                {tags.length > 0 && (
                    <p className="text-emerald-700 text-xs font-medium truncate" data-testid="stay-tags">{tags.join(' · ')}</p>
                )}
                {priceDrop && (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800" data-testid="price-drop">
                        ↓ ₹{priceDrop.drop.toLocaleString('en-IN')} cheaper since you saved it
                    </p>
                )}
                {showTotal ? (
                    <p className="pt-1 text-stone-900" data-testid="card-total-price">
                        <span className="font-semibold">{formatINR(Math.round(property.price_per_night * Math.max(nights, 1) * feeMult))}</span>
                        <span className="text-stone-500"> {nights > 0 ? `total for ${nights} night${nights > 1 ? 's' : ''}` : 'night'} · incl. fees</span>
                    </p>
                ) : (
                    <p className="pt-1 text-stone-900">
                        <span className="font-semibold">{formatINR(property.price_per_night)}</span>
                        <span className="text-stone-500"> night</span>
                        {nights > 0 && (
                            <span className="text-stone-500"> · <span className="underline">{formatINR(property.price_per_night * nights)} total</span></span>
                        )}
                    </p>
                )}
            </div>
        </Link>
    );
}
