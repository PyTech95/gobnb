import { toast } from 'sonner';
import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { useAuth } from '../context/AuthContext';
import { 
    ChevronLeft, Share, Heart, Star, MapPin, User, Home, 
    BedDouble, Bath, Users, Wifi, Car, Utensils, Wind, Tv,
    Coffee, Waves, TreePine, Flame, ShowerHead, ChevronRight,
    Grid3X3, X, Globe, Menu
} from 'lucide-react';
import { API, PUBLIC_WEB_URL } from '../lib/config';
import { api, errorMessage, formatINR } from '../lib/api';
import useAppConfig from '../hooks/useAppConfig';
import useWishlist from '../hooks/useWishlist';
import PaymentDialog from '../components/features/PaymentDialog';
import ReviewsSection from '../components/features/ReviewsSection';
import { LOGO_URL } from '../lib/brand';
import { isGuestFavourite, isInstantBook, mapsUrl, whatsappShareUrl } from '../lib/listing';


// Map amenity names to icons
const amenityIcons = {
    'WiFi': Wifi,
    'Wifi': Wifi,
    'wifi': Wifi,
    'Parking': Car,
    'parking': Car,
    'Kitchen': Utensils,
    'kitchen': Utensils,
    'AC': Wind,
    'Air Conditioning': Wind,
    'TV': Tv,
    'Coffee': Coffee,
    'Pool': Waves,
    'pool': Waves,
    'Garden': TreePine,
    'Fireplace': Flame,
    'Hot Water': ShowerHead,
};

const PropertyDetails = () => {
    const { id } = useParams();
    const { user } = useAuth();
    const navigate = useNavigate();
    const [property, setProperty] = useState(null);
    const [loading, setLoading] = useState(true);
    const [checkIn, setCheckIn] = useState('');
    const [checkOut, setCheckOut] = useState('');
    const [guests, setGuests] = useState(1);
    const [showAllPhotos, setShowAllPhotos] = useState(false);
    const { isSaved: isSavedId, toggle: toggleSaved } = useWishlist();
    const isSaved = isSavedId(id);
    const setIsSaved = () => toggleSaved(id);
    const appConfig = useAppConfig();
    const [payBooking, setPayBooking] = useState(null);
    const [reserving, setReserving] = useState(false);
    const [reviewSummary, setReviewSummary] = useState(null);
    const [currentImageIndex, setCurrentImageIndex] = useState(0);

    useEffect(() => {
        const fetchDetails = async () => {
            try {
                const res = await axios.get(`${API}/properties/${id}`);
                setProperty(res.data);
            } catch (error) {
                console.error(error);
            } finally {
                setLoading(false);
            }
        };
        fetchDetails();
    }, [id]);

    const handleReserve = async () => {
        // Check both user context and localStorage token
        const token = localStorage.getItem('token');
        if (!user && !token) {
            // Redirect to login with return URL
            navigate(`/login?redirect=/properties/${id}`);
            return;
        }
        if (!checkIn || !checkOut) {
            toast.error("Please select check-in and check-out dates");
            return;
        }
        setReserving(true);
        try {
            const { data } = await api.post('/bookings', {
                property_id: id,
                check_in: new Date(checkIn + 'T12:00:00').toISOString(),
                check_out: new Date(checkOut + 'T12:00:00').toISOString(),
                guests: guests
            });
            setPayBooking(data);
        } catch (error) {
            if (error.response?.status === 401) {
                navigate(`/login?redirect=/properties/${id}`);
            } else {
                toast.error(errorMessage(error, "Booking failed. Please try again."));
            }
        } finally {
            setReserving(false);
        }
    };

    const handleShare = async () => {
        const url = `${PUBLIC_WEB_URL}/properties/${id}`;
        try {
            if (navigator.share) {
                await navigator.share({ title: property?.title, text: `${property?.title} on GoBnB`, url });
            } else {
                await navigator.clipboard.writeText(url);
                toast.success('Link copied');
            }
        } catch (e) { /* user closed the share sheet */ }
    };

    const calculateNights = () => {
        if (!checkIn || !checkOut) return 0;
        const start = new Date(checkIn);
        const end = new Date(checkOut);
        return Math.ceil((end - start) / (1000 * 60 * 60 * 24));
    };

    const nights = calculateNights();
    const basePrice = property?.price_per_night || 0;
    const subtotal = basePrice * nights;
    const serviceFee = Math.round(subtotal * (appConfig?.guest_service_fee_percent ?? 12) / 100);
    const total = subtotal + serviceFee;

    if (loading) return (
        <div className="flex items-center justify-center min-h-screen bg-white">
            <div className="animate-spin h-12 w-12 border-4 border-primary border-t-transparent rounded-full"></div>
        </div>
    );
    
    if (!property) return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-white">
            <h2 className="text-2xl font-semibold text-stone-900 mb-4">Property not found</h2>
            <Button onClick={() => navigate('/')} className="rounded-lg">Go back home</Button>
        </div>
    );

    const images = property.images?.length > 0 
        ? property.images 
        : ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'];

    // Photo Gallery Modal
    if (showAllPhotos) {
        return (
            <div className="fixed inset-0 bg-white z-50 overflow-y-auto">
                <div className="sticky top-0 bg-white border-b z-10 px-6 py-4 flex items-center justify-between">
                    <button 
                        onClick={() => setShowAllPhotos(false)}
                        className="flex items-center gap-2 text-stone-900 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors"
                    >
                        <X className="h-5 w-5" />
                        <span className="font-medium">Close</span>
                    </button>
                    <div className="flex items-center gap-4">
                        <button onClick={handleShare} className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors">
                            <Share className="h-5 w-5" />
                            <span className="underline font-medium">Share</span>
                        </button>
                        <button 
                            onClick={() => setIsSaved(!isSaved)}
                            className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors"
                        >
                            <Heart className={`h-5 w-5 ${isSaved ? 'fill-primary text-primary' : ''}`} />
                            <span className="underline font-medium">Save</span>
                        </button>
                    </div>
                </div>
                <div className="max-w-4xl mx-auto py-8 px-4">
                    <div className="grid gap-2">
                        {images.map((img, idx) => (
                            <img 
                                key={idx}
                                src={img} 
                                alt={`Photo ${idx + 1}`}
                                className="w-full rounded-lg"
                                onError={(e) => {
                                    e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800';
                                }}
                            />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white">
            {/* Airbnb-style Header */}
            <header className="sticky top-0 z-40 bg-white border-b border-stone-200">
                <div className="max-w-7xl mx-auto px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        {/* Logo */}
                        <Link to="/" className="flex items-center gap-2">
                            <img 
                                src={LOGO_URL} 
                                alt="GoBnB" 
                                className="h-14"
                            />
                        </Link>

                        {/* Right Side */}
                        <div className="flex items-center gap-4">
                            <Link 
                                to={user ? "/host/dashboard" : "/login?role=host"}
                                className="hidden md:block text-sm font-medium hover:bg-stone-100 px-4 py-2 rounded-full transition-colors"
                            >
                                GoBnB your home
                            </Link>
                            <button className="hidden md:flex items-center gap-1 hover:bg-stone-100 p-2 rounded-full transition-colors">
                                <Globe className="h-5 w-5" />
                            </button>
                            <Link 
                                to={user ? (user.role === 'host' ? '/host/dashboard' : user.role === 'super_admin' ? '/super-admin' : '/dashboard') : '/login'}
                                className="flex items-center gap-2 border border-stone-300 rounded-full p-1 pl-3 hover:shadow-md transition-shadow"
                            >
                                <Menu className="h-4 w-4" />
                                <div className="bg-stone-500 text-white rounded-full p-1.5">
                                    <User className="h-4 w-4" />
                                </div>
                            </Link>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-6 lg:px-8 py-6">
                {/* Title Section */}
                <div className="mb-6">
                    <h1 className="text-2xl md:text-3xl font-semibold text-stone-900 mb-2">{property.title}</h1>
                    {(isGuestFavourite(property) || isInstantBook(property)) && (
                        <div className="flex flex-wrap gap-2 mb-2" data-testid="listing-badges">
                            {isGuestFavourite(property) && <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 px-3 py-1 text-sm font-medium">🏆 Guest favourite</span>}
                            {isInstantBook(property) && <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 px-3 py-1 text-sm font-medium">⚡ Instant Book</span>}
                        </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-2 text-sm">
                            <div className="flex items-center gap-1">
                                <Star className="h-4 w-4 fill-stone-900" />
                                <span className="font-medium">{property.rating_avg ? Number(property.rating_avg).toFixed(1) : 'New'}</span>
                            </div>
                            <span className="text-stone-400">·</span>
                            <a href="#reviews" className="underline font-medium">{property.review_count || 0} review{property.review_count === 1 ? '' : 's'}</a>
                            <span className="text-stone-400">·</span>
                            <a href={mapsUrl(property)} target="_blank" rel="noopener noreferrer" className="underline font-medium inline-flex items-center gap-1" data-testid="view-on-map"><MapPin className="h-4 w-4" />{property.location}</a>
                        </div>
                        <div className="flex items-center gap-4">
                            <button onClick={handleShare} className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors">
                                <Share className="h-4 w-4" />
                                <span className="underline font-medium text-sm">Share</span>
                            </button>
                            <a href={whatsappShareUrl(property.title, `${PUBLIC_WEB_URL}/properties/${id}`)} target="_blank" rel="noopener noreferrer"
                                className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors" data-testid="share-whatsapp">
                                <span className="underline font-medium text-sm">WhatsApp</span>
                            </a>
                            <button 
                                onClick={() => setIsSaved(!isSaved)}
                                className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors"
                            >
                                <Heart className={`h-4 w-4 ${isSaved ? 'fill-primary text-primary' : ''}`} />
                                <span className="underline font-medium text-sm">Save</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Photo Gallery */}
                <div className="relative mb-8">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-2 rounded-xl overflow-hidden">
                        {/* Main Image */}
                        <div className="md:col-span-2 md:row-span-2 aspect-square md:aspect-auto md:h-[400px]">
                            <img 
                                src={images[0]} 
                                alt="Main" 
                                className="w-full h-full object-cover cursor-pointer hover:brightness-90 transition-all"
                                onClick={() => setShowAllPhotos(true)}
                                onError={(e) => {
                                    e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800';
                                }}
                            />
                        </div>
                        {/* Secondary Images */}
                        {images.slice(1, 5).map((img, idx) => (
                            <div key={idx} className="hidden md:block aspect-square md:h-[196px]">
                                <img 
                                    src={img} 
                                    alt={`Photo ${idx + 2}`}
                                    className="w-full h-full object-cover cursor-pointer hover:brightness-90 transition-all"
                                    onClick={() => setShowAllPhotos(true)}
                                    onError={(e) => {
                                        e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800';
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                    {/* Show all photos button */}
                    <button 
                        onClick={() => setShowAllPhotos(true)}
                        className="absolute bottom-4 right-4 bg-white border border-stone-900 px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 hover:bg-stone-50 transition-colors"
                    >
                        <Grid3X3 className="h-4 w-4" />
                        Show all photos
                    </button>
                </div>

                {/* Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                    {/* Left Column - Details */}
                    <div className="lg:col-span-2 space-y-8">
                        {/* Host Info */}
                        <div className="flex items-center justify-between pb-8 border-b border-stone-200">
                            <div>
                                <h2 className="text-xl md:text-2xl font-semibold">
                                    {property.property_type} hosted by Owner
                                </h2>
                                <p className="text-stone-500 mt-1">
                                    {property.max_guests} guests · {property.bedrooms} bedrooms · {property.bathrooms} baths
                                </p>
                            </div>
                            <div className="h-14 w-14 rounded-full bg-stone-900 flex items-center justify-center text-white text-xl font-semibold flex-shrink-0">
                                H
                            </div>
                        </div>

                        {/* Key Features */}
                        <div className="space-y-6 pb-8 border-b border-stone-200">
                            <div className="flex gap-6">
                                <Home className="h-8 w-8 text-stone-700 flex-shrink-0" />
                                <div>
                                    <h3 className="font-medium">Entire home</h3>
                                    <p className="text-stone-500 text-sm">You'll have the {property.property_type?.toLowerCase()} to yourself.</p>
                                </div>
                            </div>
                            <div className="flex gap-6">
                                <Star className="h-8 w-8 text-stone-700 flex-shrink-0" />
                                <div>
                                    <h3 className="font-medium">Highly rated host</h3>
                                    <p className="text-stone-500 text-sm">This host has received 5-star ratings from recent guests.</p>
                                </div>
                            </div>
                            <div className="flex gap-6">
                                <MapPin className="h-8 w-8 text-stone-700 flex-shrink-0" />
                                <div>
                                    <h3 className="font-medium">Great location</h3>
                                    <p className="text-stone-500 text-sm">100% of recent guests gave the location a 5-star rating.</p>
                                </div>
                            </div>
                        </div>

                        {/* Description */}
                        <div className="pb-8 border-b border-stone-200">
                            <p className="text-stone-700 leading-relaxed whitespace-pre-line">
                                {property.description || 'Experience a wonderful stay at this beautiful property. Perfect for families, couples, or solo travelers looking for a comfortable retreat.'}
                            </p>
                        </div>

                        {/* Amenities */}
                        <div className="pb-8 border-b border-stone-200">
                            <h2 className="text-xl font-semibold mb-6">What this place offers</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {(property.amenities && property.amenities.length > 0 ? property.amenities : ['WiFi', 'Kitchen', 'Parking']).map((amenity, idx) => {
                                    const IconComponent = amenityIcons[amenity] || Wifi;
                                    return (
                                        <div key={idx} className="flex items-center gap-4 py-3">
                                            <IconComponent className="h-6 w-6 text-stone-700" />
                                            <span className="text-stone-700">{amenity}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <ReviewsSection propertyId={id} onSummary={setReviewSummary} />

                        {/* Location */}
                        <div>
                            <h2 className="text-xl font-semibold mb-6">Where you'll be</h2>
                            <div className="bg-stone-100 rounded-xl h-[300px] overflow-hidden mb-4">
                                <iframe
                                    title="Map"
                                    className="w-full h-full border-0"
                                    loading="lazy"
                                    referrerPolicy="no-referrer-when-downgrade"
                                    src={`https://maps.google.com/maps?q=${encodeURIComponent(property.location || '')}&z=13&output=embed`}
                                />
                            </div>
                            <p className="font-medium text-stone-700 flex items-center gap-2"><MapPin className="h-4 w-4" />{property.location}</p>
                            <p className="text-stone-700">{property.location}</p>
                        </div>
                    </div>

                    {/* Right Column - Booking Widget */}
                    <div className="lg:col-span-1">
                        <div className="sticky top-24 bg-white border border-stone-200 rounded-xl shadow-lg p-6">
                            {/* Price */}
                            <div className="flex items-baseline gap-1 mb-6">
                                <span className="text-2xl font-semibold">₹{basePrice.toLocaleString('en-IN')}</span>
                                <span className="text-stone-500">night</span>
                            </div>

                            {/* Date/Guest Picker */}
                            <div className="border border-stone-300 rounded-xl mb-4 overflow-hidden">
                                <div className="grid grid-cols-2 border-b border-stone-300">
                                    <div className="p-3 border-r border-stone-300">
                                        <label className="block text-[10px] font-bold uppercase text-stone-700 mb-1">Check-in</label>
                                        <input 
                                            type="date"
                                            value={checkIn}
                                            onChange={(e) => setCheckIn(e.target.value)}
                                            min={new Date().toISOString().split('T')[0]}
                                            className="w-full text-sm outline-none bg-transparent"
                                        />
                                    </div>
                                    <div className="p-3">
                                        <label className="block text-[10px] font-bold uppercase text-stone-700 mb-1">Check-out</label>
                                        <input 
                                            type="date"
                                            value={checkOut}
                                            onChange={(e) => setCheckOut(e.target.value)}
                                            min={checkIn || new Date().toISOString().split('T')[0]}
                                            className="w-full text-sm outline-none bg-transparent"
                                        />
                                    </div>
                                </div>
                                <div className="p-3">
                                    <label className="block text-[10px] font-bold uppercase text-stone-700 mb-1">Guests</label>
                                    <select 
                                        value={guests}
                                        onChange={(e) => setGuests(Number(e.target.value))}
                                        className="w-full text-sm outline-none bg-transparent"
                                    >
                                        {[...Array(property.max_guests || 4)].map((_, i) => (
                                            <option key={i + 1} value={i + 1}>{i + 1} guest{i > 0 ? 's' : ''}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Reserve Button */}
                            <Button 
                                id="reserve-button"
                                onClick={handleReserve}
                                disabled={reserving}
                                className="w-full h-12 text-base font-semibold rounded-lg bg-gradient-to-r from-primary to-orange-500 hover:from-primary/90 hover:to-orange-500/90"
                            >
                                {reserving ? 'Checking dates…' : 'Reserve'}
                            </Button>
                            <p className="text-center text-sm text-stone-500 mt-3">
                                {isInstantBook(property) ? '⚡ Instant Book: confirmed as soon as you pay' : 'Full refund if the host declines'}
                            </p>

                            {/* Price Breakdown */}
                            {nights > 0 && (
                                <div className="mt-6 pt-6 border-t border-stone-200 space-y-3">
                                    <div className="flex justify-between text-stone-700">
                                        <span className="underline">₹{basePrice.toLocaleString('en-IN')} x {nights} nights</span>
                                        <span>₹{subtotal.toLocaleString('en-IN')}</span>
                                    </div>
                                    <div className="flex justify-between text-stone-700">
                                        <span className="underline">Service fee</span>
                                        <span>₹{serviceFee.toLocaleString('en-IN')}</span>
                                    </div>
                                    <div className="flex justify-between font-semibold pt-3 border-t border-stone-200">
                                        <span>Total</span>
                                        <span>₹{total.toLocaleString('en-IN')}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </main>

            {/* Footer */}
            <footer className="bg-stone-100 border-t border-stone-200 mt-16">
                <div className="max-w-7xl mx-auto px-6 lg:px-8 py-8">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-stone-600">
                        <div className="flex items-center gap-4">
                            <span>© {new Date().getFullYear()} GoBnB</span>
                            <span>·</span>
                            <Link to="/privacy" className="hover:underline">Privacy</Link>
                            <span>·</span>
                            <Link to="/terms" className="hover:underline">Terms</Link>
                        </div>
                        <div className="flex items-center gap-4">
                            <button className="flex items-center gap-2 font-medium">
                                <Globe className="h-4 w-4" />
                                English (IN)
                            </button>
                            <span className="font-medium">₹ INR</span>
                        </div>
                    </div>
                </div>
            </footer>
            {/* Mobile: price + Reserve always visible */}
            <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-stone-200 px-4 py-3 flex items-center justify-between safe-area-bottom">
                <div>
                    <p className="font-semibold">{formatINR(property.price_per_night)} <span className="font-normal text-stone-500 text-sm">night</span></p>
                    {nights > 0 && <p className="text-xs text-stone-500">{formatINR(total)} total · {nights} night{nights > 1 ? 's' : ''}</p>}
                </div>
                <Button
                    className="h-11 px-6 rounded-lg font-semibold"
                    onClick={() => (checkIn && checkOut ? handleReserve() : document.getElementById('reserve-button')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))}
                    disabled={reserving}
                >
                    {checkIn && checkOut ? 'Reserve' : 'Choose dates'}
                </Button>
            </div>
            <div className="lg:hidden h-20" />

            <PaymentDialog
                open={!!payBooking}
                onOpenChange={(v) => !v && setPayBooking(null)}
                booking={payBooking}
                propertyTitle={property.title}
                onPaid={() => navigate('/dashboard')}
            />
        </div>
    );
};

export default PropertyDetails;
