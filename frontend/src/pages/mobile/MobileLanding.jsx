import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { GuestBottomNav } from '../../components/MobileAppLayout';
import { 
    Search, MapPin,
    SlidersHorizontal, X, Home, Building2, TreePine, Waves, 
    Mountain, Tent, Castle, Sailboat, Flame, Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import usePropertySearch, { EMPTY_FILTERS } from '../../hooks/usePropertySearch';
import ListingCard from '../../components/features/ListingCard';
import FiltersDialog from '../../components/features/FiltersDialog';
import NotificationBell from '../../components/features/NotificationBell';
import { HomeHero, PopularDestinations, TrustStrip, HostCta, HostStrip, DESTINATIONS } from '../../components/home/HomeSections';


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


const MobileLanding = () => {
    const { user } = useAuth();
    const { properties, loading, error, params, update, retry, activeFilterCount } = usePropertySearch();
    const { pathname } = useLocation();
    const [showSearch, setShowSearch] = useState(pathname === '/explore');
    const [showFilters, setShowFilters] = useState(false);
    const [draft, setDraft] = useState({ location: '', check_in: '', check_out: '', guests: '' });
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
                        <HostStrip />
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
                        {properties.map(property => (
                            <ListingCard key={property.id} property={property} size="lg" checkIn={params.check_in} checkOut={params.check_out} />
                        ))}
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
                                        {DESTINATIONS.slice(0, 6).map(({ name: city, tag, icon: Icon, from, to }) => (
                                            <button
                                                key={city}
                                                type="button"
                                                onClick={() => setDraft({ ...draft, location: city })}
                                                className={`flex items-center gap-3 p-2 border-2 rounded-2xl text-left transition-colors ${draft.location === city ? 'border-stone-900 bg-stone-50' : 'border-stone-100'}`}
                                            >
                                                <span className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm"
                                                    style={{ background: `linear-gradient(150deg, ${from}, ${to})` }}>
                                                    <Icon className="h-6 w-6" strokeWidth={1.75} />
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block font-semibold text-sm">{city}</span>
                                                    <span className="block text-[11px] text-stone-500 truncate">{tag}</span>
                                                </span>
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
