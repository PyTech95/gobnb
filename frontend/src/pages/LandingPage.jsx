import { isGuestFavourite, isInstantBook } from '../lib/listing';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '@/components/ui/button';
import { 
    Search, MapPin, Calendar, Users, Star, Heart,
    ChevronLeft, ChevronRight, Globe, Menu, User,
    Home, Building2, TreePine, Waves, Mountain, 
    Tent, Castle, Sailboat, Flame, Sparkles
} from 'lucide-react';
import usePropertySearch from '../hooks/usePropertySearch';
import useWishlist from '../hooks/useWishlist';
import FiltersDialog from '../components/features/FiltersDialog';
import NotificationBell from '../components/features/NotificationBell';
import { SlidersHorizontal } from 'lucide-react';
import { LOGO_URL } from '../lib/brand';
import { HomeHero, PopularDestinations, TrustStrip, HostCta } from '../components/home/HomeSections';


// Airbnb-style category icons
const CATEGORIES = [
    { id: 'all', name: 'All', icon: Sparkles },
    { id: 'Resort', name: 'Resorts', icon: Building2 },
    { id: 'Villa', name: 'Villas', icon: Home },
    { id: 'Homestay', name: 'Homestays', icon: TreePine },
    { id: 'beachfront', name: 'Beachfront', icon: Waves },
    { id: 'mountain', name: 'Mountains', icon: Mountain },
    { id: 'camping', name: 'Camping', icon: Tent },
    { id: 'heritage', name: 'Heritage', icon: Castle },
    { id: 'lakefront', name: 'Lakefront', icon: Sailboat },
    { id: 'trending', name: 'Trending', icon: Flame },
];

const LandingPage = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const { properties, loading, error, params, update, retry, activeFilterCount } = usePropertySearch();
    const selectedCategory = params.category;
    const [searchOpen, setSearchOpen] = useState(false);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [searchLocation, setSearchLocation] = useState('');
    const [checkInDate, setCheckInDate] = useState('');
    const [checkOutDate, setCheckOutDate] = useState('');
    const [guestCount, setGuestCount] = useState('');
    const { isSaved, toggle } = useWishlist();
    const [imageIndexes, setImageIndexes] = useState({});

    const handleCategoryChange = (categoryId) => update({ category: categoryId });

    const handleSearch = (e) => {
        e.preventDefault();
        update({ location: searchLocation.trim(), check_in: checkInDate, check_out: checkOutDate, guests: guestCount });
        setSearchOpen(false);
    };

    const toggleWishlist = (e, propertyId) => toggle(propertyId, e);
    const showHome = !params.location && !params.check_in && !params.guests && activeFilterCount === 0 && selectedCategory === 'all';
    const pickDestination = (place) => { update({ location: place }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

    const nextImage = (e, propertyId, totalImages) => {
        e.preventDefault();
        e.stopPropagation();
        setImageIndexes(prev => ({
            ...prev,
            [propertyId]: (prev[propertyId] + 1) % totalImages
        }));
    };

    const prevImage = (e, propertyId, totalImages) => {
        e.preventDefault();
        e.stopPropagation();
        setImageIndexes(prev => ({
            ...prev,
            [propertyId]: (prev[propertyId] - 1 + totalImages) % totalImages
        }));
    };

    return (
        <div className="min-h-screen bg-white">
            {/* Airbnb-style Header */}
            <header className="sticky top-0 z-50 bg-white border-b border-stone-200">
                <div className="max-w-[2000px] mx-auto px-6 lg:px-10">
                    {/* Main Header Row */}
                    <div className="flex items-center justify-between h-20">
                        {/* Logo */}
                        <Link to="/" className="flex items-center gap-2">
                            <img 
                                src={LOGO_URL} 
                                alt="GoBnB" 
                                className="h-14"
                            />
                        </Link>

                        {/* Center Search Bar - Airbnb Style */}
                        <div className="hidden md:flex items-center">
                            <button 
                                onClick={() => setSearchOpen(!searchOpen)}
                                className="flex items-center gap-4 px-4 py-2 border border-stone-300 rounded-full shadow-sm hover:shadow-md transition-shadow"
                            >
                                <span className="font-medium text-sm">{params.location || 'Anywhere'}</span>
                                <span className="w-px h-6 bg-stone-300" />
                                <span className="font-medium text-sm">{params.check_in ? `${params.check_in.slice(5)} → ${params.check_out.slice(5)}` : 'Any week'}</span>
                                <span className="w-px h-6 bg-stone-300" />
                                <span className="text-stone-500 text-sm">{params.guests ? `${params.guests} guests` : 'Add guests'}</span>
                                <div className="bg-primary p-2 rounded-full">
                                    <Search className="h-4 w-4 text-white" />
                                </div>
                            </button>
                        </div>

                        {/* Right Side */}
                        <div className="flex items-center gap-4">
                            <Link 
                                to={user ? "/host/dashboard" : "/login?role=host"}
                                className="hidden lg:block text-sm font-medium hover:bg-stone-100 px-4 py-2 rounded-full transition-colors"
                            >
                                GoBnB your home
                            </Link>
                            {user && <NotificationBell />}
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

                    {/* Expanded Search Panel */}
                    {searchOpen && (
                        <div className="absolute left-0 right-0 top-full bg-white border-b border-stone-200 shadow-lg py-6 animate-in slide-in-from-top-2 z-50">
                            <form onSubmit={handleSearch} className="max-w-4xl mx-auto px-4">
                                <div className="flex flex-col md:flex-row items-stretch md:items-center bg-stone-100 rounded-2xl md:rounded-full p-2 gap-2 md:gap-0">
                                    <div className="flex-1 px-4 py-3 bg-white md:bg-transparent rounded-xl md:rounded-none">
                                        <label className="block text-xs font-bold text-stone-800">Where</label>
                                        <input 
                                            type="text"
                                            placeholder="Search destinations (e.g., Goa, Mumbai)"
                                            value={searchLocation}
                                            onChange={(e) => setSearchLocation(e.target.value)}
                                            className="w-full bg-transparent border-none text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
                                        />
                                    </div>
                                    <div className="hidden md:block w-px h-10 bg-stone-300" />
                                    <div className="flex-1 px-4 py-3 bg-white md:bg-transparent rounded-xl md:rounded-none">
                                        <label className="block text-xs font-bold text-stone-800">Check in</label>
                                        <input 
                                            type="date"
                                            value={checkInDate}
                                            onChange={(e) => setCheckInDate(e.target.value)}
                                            min={new Date().toISOString().split('T')[0]}
                                            className="w-full bg-transparent border-none text-sm text-stone-900 focus:outline-none"
                                        />
                                    </div>
                                    <div className="hidden md:block w-px h-10 bg-stone-300" />
                                    <div className="flex-1 px-4 py-3 bg-white md:bg-transparent rounded-xl md:rounded-none">
                                        <label className="block text-xs font-bold text-stone-800">Check out</label>
                                        <input 
                                            type="date"
                                            value={checkOutDate}
                                            onChange={(e) => setCheckOutDate(e.target.value)}
                                            min={checkInDate || new Date().toISOString().split('T')[0]}
                                            className="w-full bg-transparent border-none text-sm text-stone-900 focus:outline-none"
                                        />
                                    </div>
                                    <div className="hidden md:block w-px h-10 bg-stone-300" />
                                    <div className="flex-1 px-4 py-3 bg-white md:bg-transparent rounded-xl md:rounded-none flex items-center justify-between gap-4">
                                        <div className="flex-1">
                                            <label className="block text-xs font-bold text-stone-800">Guests</label>
                                            <select
                                                value={guestCount}
                                                onChange={(e) => setGuestCount(e.target.value)}
                                                className="w-full bg-transparent border-none text-sm text-stone-900 focus:outline-none"
                                            >
                                                <option value="">Add guests</option>
                                                <option value="1">1 guest</option>
                                                <option value="2">2 guests</option>
                                                <option value="3">3 guests</option>
                                                <option value="4">4 guests</option>
                                                <option value="5">5+ guests</option>
                                            </select>
                                        </div>
                                        <Button type="submit" className="bg-primary hover:bg-primary/90 text-white rounded-full px-6 py-3 flex items-center gap-2">
                                            <Search className="h-4 w-4" />
                                            <span className="font-medium">Search</span>
                                        </Button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    )}
                </div>

                {/* Category Filter Bar - Airbnb Style */}
                <div className="max-w-[2000px] mx-auto px-6 lg:px-10 py-4">
                    <div className="flex items-center gap-6">
                    <div className="flex flex-1 items-center gap-8 overflow-x-auto scrollbar-hide pb-2">
                        {CATEGORIES.map(category => {
                            const Icon = category.icon;
                            const isActive = selectedCategory === category.id;
                            return (
                                <button
                                    key={category.id}
                                    onClick={() => handleCategoryChange(category.id)}
                                    className={`flex flex-col items-center gap-2 min-w-fit pb-2 border-b-2 transition-all ${
                                        isActive 
                                            ? 'border-stone-900 text-stone-900' 
                                            : 'border-transparent text-stone-500 hover:text-stone-900 hover:border-stone-300'
                                    }`}
                                >
                                    <Icon className={`h-6 w-6 ${isActive ? '' : 'opacity-70'}`} />
                                    <span className="text-xs font-medium whitespace-nowrap">{category.name}</span>
                                </button>
                            );
                        })}
                    </div>
                    <button onClick={() => setFiltersOpen(true)} data-testid="open-filters"
                        className="shrink-0 flex items-center gap-2 border border-stone-300 rounded-xl px-4 py-3 text-sm font-medium hover:border-stone-900">
                        <SlidersHorizontal className="h-4 w-4" />Filters
                        {activeFilterCount > 0 && <span className="bg-stone-900 text-white rounded-full h-5 w-5 text-xs flex items-center justify-center">{activeFilterCount}</span>}
                    </button>
                    </div>
                </div>
                <FiltersDialog open={filtersOpen} onOpenChange={setFiltersOpen} value={params.filters} onApply={(f) => update({ filters: f })} />
            </header>

            {/* Main Content */}
            <main className="max-w-[2000px] mx-auto px-6 lg:px-10 py-6">
                {showHome && (
                    <>
                        <HomeHero firstName={user?.name?.split(' ')[0]} onSearch={(f) => update(f)} />
                        <TrustStrip />
                        <PopularDestinations onPick={pickDestination} />
                        <h2 className="text-xl md:text-2xl font-bold text-stone-900 mb-1">Stays guests love</h2>
                        <p className="text-sm text-stone-500 mb-5">Top-rated homes, villas and resorts on GoBnB</p>
                    </>
                )}
                {!showHome && !loading && properties.length > 0 && (
                    <div className="flex items-center justify-between mb-5 text-sm">
                        <span className="text-stone-600">{properties.length} stay{properties.length === 1 ? '' : 's'}{params.location ? ` in ${params.location}` : ''}</span>
                        <button className="font-medium underline" onClick={() => update({ location: '', check_in: '', check_out: '', guests: '', category: 'all', filters: { min_price: '', max_price: '', bedrooms: '', amenities: [], sort: '', instant_book: false } })}>Clear search</button>
                    </div>
                )}
                {/* Property Grid - Airbnb Style */}
                {loading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                            <div key={i} className="animate-pulse">
                                <div className="aspect-square bg-stone-200 rounded-xl mb-3" />
                                <div className="space-y-2">
                                    <div className="h-4 bg-stone-200 rounded w-3/4" />
                                    <div className="h-3 bg-stone-200 rounded w-1/2" />
                                    <div className="h-4 bg-stone-200 rounded w-1/3" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : properties.length === 0 ? (
                    <div className="text-center py-20">
                        <div className="w-24 h-24 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-6">
                            <Search className="h-12 w-12 text-stone-400" />
                        </div>
                        <h3 className="text-xl font-semibold text-stone-900 mb-2">{error ? 'Could not load stays' : 'No stays match your search'}</h3>
                        <p className="text-stone-500 mb-4">{error || 'Try other dates, a different place or fewer filters.'}</p>
                        <Button variant="outline" onClick={() => (error ? retry() : update({ location: '', check_in: '', check_out: '', guests: '', category: 'all', filters: { min_price: '', max_price: '', bedrooms: '', amenities: [], sort: '' } }))}>
                            {error ? 'Try again' : 'Clear search'}
                        </Button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
                        {properties.map(property => {
                            const images = property.images?.length > 0 
                                ? property.images 
                                : ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'];
                            const currentIndex = imageIndexes[property.id] || 0;
                            const isWishlisted = isSaved(property.id);
                            
                            return (
                                <Link 
                                    to={`/properties/${property.id}`} 
                                    key={property.id} 
                                    className="group"
                                >
                                    {/* Image Carousel */}
                                    <div className="relative aspect-square rounded-xl overflow-hidden mb-3">
                                        <img 
                                            src={images[currentIndex]}
                                            alt={property.title}
                                            className="w-full h-full object-cover"
                                            onError={(e) => {
                                                e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800';
                                            }}
                                        />
                                        
                                        {/* Wishlist Heart */}
                                        <button 
                                            onClick={(e) => toggleWishlist(e, property.id)}
                                            className="absolute top-3 right-3 z-10"
                                        >
                                            <Heart 
                                                className={`h-6 w-6 drop-shadow-md transition-colors ${
                                                    isWishlisted 
                                                        ? 'fill-primary text-primary' 
                                                        : 'fill-black/50 text-white hover:scale-110'
                                                }`} 
                                            />
                                        </button>

                                        {/* Image Navigation Arrows */}
                                        {images.length > 1 && (
                                            <>
                                                <button 
                                                    onClick={(e) => prevImage(e, property.id, images.length)}
                                                    className="absolute left-2 top-1/2 -translate-y-1/2 bg-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity shadow-md hover:scale-105"
                                                >
                                                    <ChevronLeft className="h-4 w-4" />
                                                </button>
                                                <button 
                                                    onClick={(e) => nextImage(e, property.id, images.length)}
                                                    className="absolute right-2 top-1/2 -translate-y-1/2 bg-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity shadow-md hover:scale-105"
                                                >
                                                    <ChevronRight className="h-4 w-4" />
                                                </button>
                                                
                                                {/* Image Dots */}
                                                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1">
                                                    {images.slice(0, 5).map((_, idx) => (
                                                        <div 
                                                            key={idx}
                                                            className={`w-1.5 h-1.5 rounded-full transition-all ${
                                                                idx === currentIndex 
                                                                    ? 'bg-white w-2' 
                                                                    : 'bg-white/60'
                                                            }`}
                                                        />
                                                    ))}
                                                </div>
                                            </>
                                        )}

                                        {/* Guest Favorite Badge */}
                                        {(isGuestFavourite(property) || isInstantBook(property)) && (
                                            <div className="absolute top-3 left-3 flex gap-1">
                                                {isGuestFavourite(property) && <span className="bg-white px-2 py-1 rounded-full text-xs font-medium shadow-sm">Guest favourite</span>}
                                                {isInstantBook(property) && <span className="bg-white px-2 py-1 rounded-full text-xs font-medium shadow-sm" title="Instant Book">⚡ Instant</span>}
                                            </div>
                                        )}
                                    </div>

                                    {/* Property Info - Airbnb Style */}
                                    <div className="space-y-1">
                                        <div className="flex items-start justify-between gap-2">
                                            <h3 className="font-medium text-stone-900 truncate">
                                                {property.location || property.title}
                                            </h3>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <Star className="h-4 w-4 fill-stone-900" />
                                                <span className="text-sm">{property.rating_avg ? Number(property.rating_avg).toFixed(1) : 'New'}</span>
                                            </div>
                                        </div>
                                        <p className="text-stone-500 text-sm truncate">{property.title}</p>
                                        <p className="text-stone-500 text-sm">
                                            {property.bedrooms} beds · {property.bathrooms} baths
                                        </p>
                                        <p className="pt-1">
                                            <span className="font-semibold">₹{property.price_per_night?.toLocaleString('en-IN')}</span>
                                            <span className="text-stone-500"> night</span>
                                        </p>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
                {showHome && <HostCta />}
            </main>

            {/* Airbnb-style Footer */}
            <footer className="bg-stone-100 border-t border-stone-200 mt-16">
                <div className="max-w-[2000px] mx-auto px-6 lg:px-10 py-12">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        <div>
                            <h4 className="font-semibold mb-4">Support</h4>
                            <ul className="space-y-3 text-sm text-stone-600">
                                <li><a href="#" className="hover:underline">Help Centre</a></li>
                                <li><a href="#" className="hover:underline">Safety information</a></li>
                                <li><Link to="/terms#cancellation" className="hover:underline">Cancellation options</Link></li>
                                <li><a href="#" className="hover:underline">Report a concern</a></li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold mb-4">Hosting</h4>
                            <ul className="space-y-3 text-sm text-stone-600">
                                <li><Link to="/login?role=host" className="hover:underline">GoBnB your home</Link></li>
                                <li><a href="#" className="hover:underline">Cover for Hosts</a></li>
                                <li><a href="#" className="hover:underline">Hosting resources</a></li>
                                <li><a href="#" className="hover:underline">Community forum</a></li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold mb-4">GoBnB</h4>
                            <ul className="space-y-3 text-sm text-stone-600">
                                <li><a href="#" className="hover:underline">Newsroom</a></li>
                                <li><a href="#" className="hover:underline">New features</a></li>
                                <li><a href="#" className="hover:underline">Careers</a></li>
                                <li><a href="#" className="hover:underline">Investors</a></li>
                            </ul>
                        </div>
                    </div>
                    
                    <div className="border-t border-stone-300 mt-8 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-4 text-sm text-stone-600">
                            <span>© 2024 GoBnB, Inc.</span>
                            <span>·</span>
                            <Link to="/privacy" className="hover:underline">Privacy</Link>
                            <span>·</span>
                            <Link to="/terms" className="hover:underline">Terms</Link>
                            <span>·</span>
                            <a href="#" className="hover:underline">Sitemap</a>
                        </div>
                        <div className="flex items-center gap-4">
                            <button className="flex items-center gap-2 text-sm font-medium">
                                <Globe className="h-4 w-4" />
                                English (IN)
                            </button>
                            <span className="font-medium">₹ INR</span>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
};

export default LandingPage;
