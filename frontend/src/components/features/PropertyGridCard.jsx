import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, Star } from 'lucide-react';
import useWishlist from '../../hooks/useWishlist';
import { formatINR } from '../../lib/api';
import { isGuestFavourite, isInstantBook } from '../../lib/listing';

const FALLBACK = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800';

export default function PropertyGridCard({ property, onUnsave }) {
  const { isSaved, toggle } = useWishlist();
  const saved = isSaved(property.id);
  return (
    <Link to={`/properties/${property.id}`} className="group block">
      <div className="relative aspect-square rounded-xl overflow-hidden mb-3 bg-stone-100">
        <img src={property.images?.[0] || FALLBACK} alt={property.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform"
          onError={(e) => { e.target.src = FALLBACK; }} />
        {(isGuestFavourite(property) || isInstantBook(property)) && (
          <div className="absolute top-3 left-3 flex gap-1">
            {isGuestFavourite(property) && <span className="bg-white px-2 py-1 rounded-full text-xs font-medium shadow-sm">Guest favourite</span>}
            {isInstantBook(property) && <span className="bg-white px-2 py-1 rounded-full text-xs font-medium shadow-sm">⚡ Instant</span>}
          </div>
        )}
        <button onClick={(e) => { toggle(property.id, e); if (saved && onUnsave) onUnsave(); }} aria-label={saved ? 'Remove from saved' : 'Save'} className="absolute top-3 right-3 p-1">
          <Heart className={`h-6 w-6 drop-shadow-md ${saved ? 'fill-primary text-primary' : 'fill-black/50 text-white'}`} />
        </button>
      </div>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-medium text-stone-900 truncate">{property.location || property.title}</h3>
        <span className="flex items-center gap-1 text-sm shrink-0"><Star className="h-4 w-4 fill-stone-900" />{property.rating_avg ? Number(property.rating_avg).toFixed(1) : 'New'}</span>
      </div>
      <p className="text-stone-500 text-sm truncate">{property.title}</p>
      <p className="pt-1"><span className="font-semibold">{formatINR(property.price_per_night)}</span><span className="text-stone-500"> night</span></p>
    </Link>
  );
}
