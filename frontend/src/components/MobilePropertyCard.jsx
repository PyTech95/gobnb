import React from 'react';
import { Heart, Star, MapPin, Users, Bed, Bath } from 'lucide-react';
import { placeShort } from '../lib/place';
import { Card } from './ui/card';

const MobilePropertyCard = ({ property, onClick }) => {
    return (
        <Card 
            className="overflow-hidden hover:shadow-lg transition-all cursor-pointer"
            onClick={onClick}
        >
            {/* Image */}
            <div className="relative aspect-[4/3]">
                <img 
                    src={property.images?.[0] || 'https://via.placeholder.com/400x300'}
                    alt={property.title}
                    className="w-full h-full object-cover"
                />
                {/* Favorite Button */}
                <button className="absolute top-2 right-2 p-2 bg-white/90 rounded-full hover:bg-white">
                    <Heart className="h-4 w-4" />
                </button>
                {/* Status Badge */}
                {property.is_approved && (
                    <div className="absolute top-2 left-2 bg-green-500 text-white text-xs px-2 py-1 rounded-full font-medium">
                        Active
                    </div>
                )}
                {!property.is_approved && (
                    <div className="absolute top-2 left-2 bg-yellow-500 text-white text-xs px-2 py-1 rounded-full font-medium">
                        Pending
                    </div>
                )}
            </div>

            {/* Content */}
            <div className="p-3">
                {/* Title & Rating */}
                <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="font-semibold text-sm line-clamp-2 flex-1">{property.title}</h3>
                    <div className="flex items-center gap-1 text-xs shrink-0">
                        <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                        <span className="font-medium">4.9</span>
                    </div>
                </div>

                {/* Location */}
                <div className="flex items-center gap-1 text-xs text-stone-500 mb-2">
                    <MapPin className="h-3 w-3" />
                    <span className="line-clamp-1">{placeShort(property.location)}</span>
                </div>

                {/* Property Details */}
                <div className="flex items-center gap-3 text-xs text-stone-600 mb-2">
                    <div className="flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        <span>{property.max_guests}</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <Bed className="h-3 w-3" />
                        <span>{property.bedrooms}</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <Bath className="h-3 w-3" />
                        <span>{property.bathrooms}</span>
                    </div>
                </div>

                {/* Price */}
                <div className="flex items-baseline gap-1">
                    <span className="text-lg font-bold">₹{property.price_per_night?.toLocaleString('en-IN')}</span>
                    <span className="text-xs text-stone-500">/night</span>
                </div>
            </div>
        </Card>
    );
};

export default MobilePropertyCard;