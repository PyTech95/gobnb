import { isGuestFavourite, isInstantBook } from '../../lib/listing';
import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { GuestBottomNav } from '../../components/MobileAppLayout';
import { 
    Search, MapPin, Star, Heart, ChevronLeft, ChevronRight,
    SlidersHorizontal, X, Home, Building2, TreePine, Waves, 
    Mountain, Tent, Castle, Sailboat, Flame, Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import usePropertySearch, { EMPTY_FILTERS } from '../../hooks/usePropertySearch';
import useWishlist from '../../hooks/useWishlist';
import FiltersDialog from '../../components/features/FiltersDialog';
import NotificationBell from '../../components/features/NotificationBell';
import { HomeHero, PopularDestinations, TrustStrip, HostCta } from '../../components/home/HomeSections';


// Airbnb-style category icons
const CATEGORIES = [
    { id: 'all', name: 'All', icon: Sparkles },
    { id: 'Resort', name: 'Resorts', icon: Building2 },
    { id: 'Villa', name: 'Villas', icon: Home },
    { id: 'Homestay', name: 'Homestays', icon: TreePine },
    { id: 'beachfront', name: 'Beach', icon: Waves },
    { id: 'mountain', name: 'Mountains', icon: Mountain },
    { id: 'camping', name: 'Camping', icon: Tent },
    { id: 'heritage', name: 'Heritage', icon: Castle },
    { id: 'lakefront', name: 'Lakes', icon: Sailboat },
    { id: 'trending', name: 'Trending', icon: Flame },
];

const FALLBACK_IMG = '/icons/icon-512.png';

const MobileLanding = () => {
    const { user } = useAuth();
    const { properties, loading, error, params, update, retry, activeFilterCount } = usePropertySearch();
    const { isSaved, toggle } = useWishlist();
    const { pathname } = useLocation();
    const [showSearch, setShowSearch] = useState(pathname === '/explore');
    const [showFilters, setShowFilters] = useState(false);
    const [draft, setDraft] = useState({ location: '', check_in: '', check_out: '', guests: '' });
    const [imageIndexes, setImageIndexes] = useState({});
    const selectedCategory = params.category;
    const today = new Date().toISOString().slice(0, 10);

    const handleCategoryChange = (categoryId) => update({ category: categoryId });

    const openSearch = () => {
        setDraft({ location: params.location, check_in: params.check_in, check_out: params.check_out, guests: params.guests });
        setShowSearch(true);
    };

    const handleSearch = (e) => {
        e?.preventDefault?.();
        if ((draft.check_in && !draft.check_out) || (!draft.check_in && draft.check_out)) {
            toast.error('Pick both check-in and check-out dates');
            return;
        }
        if (draft.check_in && draft.check_out && draft.check_out <= draft.check_in) {
            toast.error('Check-out must be after check-in');
            return;
        }
        update({ ...draft, location: draft.location.trim() });
        setShowSearch(false);
    };

    const clearSearch = () => {
        update({ location: '', check_in: '', check_out: '', guests: '', filters: EMPTY_FILTERS });
    };

    const fmt = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
    const summary = [
        params.location || 'Anywhere',
        params.check_in && params.check_out ? `${fmt(params.check_in)} – ${fmt(params.check_out)}` : 'Any week',
        params.guests ? `${params.guests} guest${params.guests > 1 ? 's' : ''}` : 'Add guests',
    ].join(' · ');
    const hasSearch = params.location || params.check_in || params.guests || activeFilterCount > 0;
    const showHome = !hasSearch && selectedCategory === 'all';

    const nextImage = (e, propertyId, totalImages) => {
        e.preventDefault();
        e.stopPropagation();
        setImageIndexes(prev => ({ ...prev, [propertyId]: ((prev[propertyId] || 0) + 1) % totalImages }));
    };

    const prevImage = (e, propertyId, totalImages) => {
        e.preventDefault();
        e.stopPropagation();
        setImageIndexes(prev => ({ ...prev, [propertyId]: ((prev[propertyId] || 0) - 1 + totalImages) % totalImages }));
    };

    return (
        <div className="min-h-screen bg-white pb-20">
            {/* Sticky Header */}
            <header className="sticky top-0 z-50 bg-white safe-area-top">
                {/* Search Bar */}
                <div className="px-4 py-3 flex items-center gap-2">
                    <button
                        onClick={openSearch}
                        data-testid="mobile-search-open"
                        className="flex-1 min-w-0 flex items-center gap-3 bg-white border border-stone-300 rounded-full px-4 py-3 shadow-sm"
                    >
                        <Search className="h-5 w-5 text-stone-900 shrink-0" />
                        <div className="flex-1 min-w-0 text-left">
                            <p className="text-sm font-medium text-stone-900">Where to?</p>
                            <p className="text-xs text-stone-500 truncate">{summary}</p>
                        </div>
                    </button>
                    <button
                        onClick={() => setShowFilters(true)}
                        aria-label="Filters"
                        data-testid="mobile-filters-open"
                        className="relative h-11 w-11 shrink-0 flex items-center justify-center border border-stone-300 rounded-full"
                    >
                        <SlidersHorizontal className="h-4 w-4" />
                        {activeFilterCount > 0 && (
                            <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center">{activeFilterCount}</span>
                        )}
                    </button>
                    {user && <NotificationBell />}
                </div>

                {/* Category Icons - Horizontal Scroll */}
                <div className="px-4 pb-3 overflow-x-auto scrollbar-hide">
                    <div className="flex gap-6">
                        {CATEGORIES.map(category => {
                            const Icon = category.icon;
                            const isActive = selectedCategory === category.id;
                            return (
                                <button
                                    key={category.id}
                                    onClick={() => handleCategoryChange(category.id)}
                                    className={`flex flex-col items-center gap-1 min-w-fit pb-2 border-b-2 transition-all ${
                                        isActive 
                                            ? 'border-stone-900 text-stone-900' 
                                            : 'border-transparent text-stone-500'
                                    }`}
                                >
                                    <Icon className={`h-6 w-6 ${isActive ? '' : 'opacity-60'}`} />
                                    <span className="text-[10px] font-medium whitespace-nowrap">{category.name}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="px-4 pt-2">
                {showHome && (
                    <>
                        <HomeHero firstName={user?.name?.split(' ')[0]} onOpenSearch={openSearch} />
                        <PopularDestinations onPick={(place) => { update({ location: place }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
                        <TrustStrip />
                        <h2 className="text-xl font-bold text-stone-900 mb-1">Stays guests love</h2>
                        <p className="text-sm text-stone-500 mb-4">Top-rated homes, villas and resorts</p>
                    </>
                )}
                {loading ? (
                    <div className="space-y-6">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="animate-pulse">
                                <div className="aspect-square bg-stone-200 rounded-2xl mb-3" />
                                <div className="space-y-2">
                                    <div className="h-4 bg-stone-200 rounded w-3/4" />
                                    <div className="h-3 bg-stone-200 rounded w-1/2" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : error ? (
                    <div className="text-center py-20">
                        <p className="text-stone-600 mb-4">{error}</p>
                        <Button variant="outline" onClick={retry}>Try again</Button>
                    </div>
                ) : properties.length === 0 ? (
                    <div className="text-center py-20">
                        <Search className="h-16 w-16 mx-auto mb-4 text-stone-300" />
                        <h3 className="text-lg font-semibold mb-2">No stays found</h3>
                        <p className="text-stone-500 text-sm mb-4">Try other dates, a different place or fewer filters.</p>
                        {hasSearch && <Button variant="outline" onClick={clearSearch}>Clear search</Button>}
                    </div>
                ) : (
                    <div className="space-y-6">
                        {hasSearch && (
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-stone-600">{properties.length} stay{properties.length === 1 ? '' : 's'} found</span>
                                <button onClick={clearSearch} className="font-medium underline">Clear</button>
                            </div>
                        )}
                        {properties.map(property => {
                            const images = property.images?.length > 0 
                                ? property.images 
                                : [FALLBACK_IMG];
                            const currentIndex = imageIndexes[property.id] || 0;
                            const isWishlisted = isSaved(property.id);
                            
                            return (
                                <Link 
                                    to={`/properties/${property.id}`} 
                                    key={property.id}
                                    className="block"
                                >
                                    {/* Image Carousel */}
                                    <div className="relative aspect-square rounded-2xl overflow-hidden mb-3">
                                        <img 
                                            src={images[currentIndex]}
                                            alt={property.title}
                                            className="w-full h-full object-cover"
                                            onError={(e) => {
                                                if (!e.target.src.endsWith(FALLBACK_IMG)) e.target.src = FALLBACK_IMG;
                                            }}
                                        />
                                        
                                        {/* Wishlist Heart */}
                                        <button 
                                            onClick={(e) => toggle(property.id, e)}
                                            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                                            className="absolute top-3 right-3 z-10"
                                        >
                                            <Heart 
                                                className={`h-7 w-7 drop-shadow-lg transition-all ${
                                                    isWishlisted 
                                                        ? 'fill-primary text-primary scale-110' 
                                                        : 'fill-black/40 text-white'
                                                }`} 
                                            />
                                        </button>

                                        {/* Image Navigation */}
                                        {images.length > 1 && (
                                            <>
                                                <button 
                                                    onClick={(e) => prevImage(e, property.id, images.length)}
                                                    className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/90 rounded-full p-1.5 shadow-md"
                                                >
                                                    <ChevronLeft className="h-4 w-4" />
                                                </button>
                                                <button 
                                                    onClick={(e) => nextImage(e, property.id, images.length)}
                                                    className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/90 rounded-full p-1.5 shadow-md"
                                                >
                                                    <ChevronRight className="h-4 w-4" />
                                                </button>
                                                
                                                {/* Image Dots */}
                                                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                                                    {images.slice(0, 5).map((_, idx) => (
                                                        <div 
                                                            key={idx}
                                                            className={`h-1.5 rounded-full transition-all ${
                                                                idx === currentIndex 
                                                                    ? 'bg-white w-2' 
                                                                    : 'bg-white/60 w-1.5'
                                                            }`}
                                                        />
                                                    ))}
                                                </div>
                                            </>
                                        )}

                                        {/* Guest Favorite Badge */}
                                        {(isGuestFavourite(property) || isInstantBook(property)) && (
                                            <div className="absolute top-3 left-3 flex gap-1">
                                                {isGuestFavourite(property) && <span className="bg-white px-3 py-1.5 rounded-full shadow-sm text-xs font-semibold">Guest favourite</span>}
                                                {isInstantBook(property) && <span className="bg-white px-3 py-1.5 rounded-full shadow-sm text-xs font-semibold">⚡ Instant</span>}
                                            </div>
                                        )}
                                    </div>

                                    {/* Property Info - Airbnb Style */}
                                    <div>
                                        <div className="flex items-start justify-between gap-2">
                                            <h3 className="font-semibold text-stone-900">
                                                {property.location || property.title}
                                            </h3>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <Star className="h-4 w-4 fill-stone-900" />
                                                <span className="text-sm font-medium">{property.rating_avg ? Number(property.rating_avg).toFixed(1) : 'New'}</span>
                                            </div>
                                        </div>
                                        <p className="text-stone-500 text-sm mt-0.5">{property.title}</p>
                                        <p className="text-stone-500 text-sm">
                                            {property.bedrooms} beds · {property.bathrooms} baths
                                        </p>
                                        <p className="mt-1">
                                            <span className="font-semibold">₹{property.price_per_night?.toLocaleString('en-IN')}</span>
                                            <span className="text-stone-500"> night</span>
                                        </p>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
                {showHome && !loading && <HostCta />}
            </main>

            {/* Full Screen Search Modal */}
            {showSearch && (
                <div className="fixed inset-0 bg-white z-[60] safe-area-inset animate-in slide-in-from-bottom">
                    <div className="h-full flex flex-col">
                        {/* Modal Header */}
                        <div className="flex items-center gap-4 p-4 border-b border-stone-200">
                            <button 
                                onClick={() => setShowSearch(false)}
                                className="p-2 hover:bg-stone-100 rounded-full"
                            >
                                <X className="h-5 w-5" />
                            </button>
                            <h2 className="font-semibold text-lg">Search</h2>
                        </div>

                        {/* Search Form */}
                        <div className="flex-1 p-4 overflow-y-auto">
                            <form onSubmit={handleSearch} className="space-y-4">
                                {/* Where Card */}
                                <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-sm">
                                    <label htmlFor="m-where" className="block text-xs font-bold text-stone-500 uppercase mb-2">Where</label>
                                    <input
                                        id="m-where"
                                        type="text"
                                        value={draft.location}
                                        onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                                        placeholder="Search destinations"
                                        className="w-full text-lg font-medium placeholder:text-stone-400 focus:outline-none"
                                    />
                                </div>

                                {/* When Card */}
                                <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-sm grid grid-cols-2 gap-3">
                                    <div>
                                        <label htmlFor="m-in" className="block text-xs font-bold text-stone-500 uppercase mb-2">Check in</label>
                                        <input id="m-in" type="date" min={today} value={draft.check_in}
                                            onChange={(e) => setDraft({ ...draft, check_in: e.target.value, check_out: draft.check_out && draft.check_out <= e.target.value ? '' : draft.check_out })}
                                            className="w-full text-base focus:outline-none" />
                                    </div>
                                    <div>
                                        <label htmlFor="m-out" className="block text-xs font-bold text-stone-500 uppercase mb-2">Check out</label>
                                        <input id="m-out" type="date" min={draft.check_in || today} value={draft.check_out}
                                            onChange={(e) => setDraft({ ...draft, check_out: e.target.value })}
                                            className="w-full text-base focus:outline-none" />
                                    </div>
                                </div>

                                {/* Who Card */}
                                <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-bold text-stone-500 uppercase">Guests</p>
                                        <p className="text-base">{draft.guests ? `${draft.guests} guest${draft.guests > 1 ? 's' : ''}` : 'Any'}</p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <button type="button" aria-label="Fewer guests" disabled={!draft.guests}
                                            onClick={() => setDraft({ ...draft, guests: draft.guests > 1 ? draft.guests - 1 : '' })}
                                            className="h-9 w-9 rounded-full border border-stone-300 disabled:opacity-30">−</button>
                                        <span className="w-5 text-center">{draft.guests || 0}</span>
                                        <button type="button" aria-label="More guests"
                                            onClick={() => setDraft({ ...draft, guests: Math.min((draft.guests || 0) + 1, 20) })}
                                            className="h-9 w-9 rounded-full border border-stone-300">+</button>
                                    </div>
                                </div>

                                {/* Popular Destinations */}
                                <div className="mt-6">
                                    <h3 className="font-semibold mb-4">Popular destinations</h3>
                                    <div className="grid grid-cols-2 gap-3">
                                        {['Goa', 'Manali', 'Mumbai', 'Jaipur', 'Kerala', 'Udaipur'].map(city => (
                                            <button
                                                key={city}
                                                type="button"
                                                onClick={() => {
                                                    setDraft({ ...draft, location: city });
                                                }}
                                                className={`flex items-center gap-3 p-3 border rounded-xl transition-colors ${draft.location === city ? 'border-stone-900' : 'border-stone-200'}`}
                                            >
                                                <div className="w-12 h-12 bg-stone-100 rounded-lg flex items-center justify-center">
                                                    <MapPin className="h-5 w-5 text-stone-500" />
                                                </div>
                                                <span className="font-medium">{city}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </form>
                        </div>

                        {/* Search Button */}
                        <div className="p-4 border-t border-stone-200 bg-white">
                            <Button 
                                onClick={handleSearch}
                                data-testid="mobile-search-submit"
                                className="w-full h-14 rounded-xl text-base font-semibold bg-primary hover:bg-primary/90"
                            >
                                <Search className="h-5 w-5 mr-2" />
                                Search
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            <FiltersDialog open={showFilters} onOpenChange={setShowFilters} value={params.filters}
                onApply={(filters) => update({ filters })} />

            {/* Bottom Navigation */}
            <GuestBottomNav />
        </div>
    );
};

export default MobileLanding;
