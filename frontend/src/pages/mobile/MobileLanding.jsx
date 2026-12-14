import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GuestBottomNav } from '../../components/MobileAppLayout';
import { 
    Search,
    SlidersHorizontal, Home, Building2, TreePine, Waves, 
    Mountain, Tent, Castle, Sailboat, Flame, Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import usePropertySearch, { EMPTY_FILTERS } from '../../hooks/usePropertySearch';
import ListingCard from '../../components/features/ListingCard';
import SearchMap from '../../components/map/SearchMap';
import QuickFilterChips from '../../components/search/QuickFilterChips';
import TotalPriceToggle from '../../components/search/TotalPriceToggle';
import TripPlannerBanner from '../../components/ai/TripPlanner';
import { Map as MapIcon } from 'lucide-react';
import FiltersDialog from '../../components/features/FiltersDialog';
import NotificationBell from '../../components/features/NotificationBell';
import { OffersStrip, RecentlyViewed } from '../../components/perks/HomePerks';
import LanguageToggle from '../../components/perks/LanguageToggle';
import { useT } from '../../lib/i18n';
import { HomeHero, PopularDestinations, TrustStrip, HostCta, HostStrip } from '../../components/home/HomeSections';
import { MobileSearchSheet, fmtRange } from '../../components/search/SmartSearch';
import { ResultsHeader, NearbyHint } from '../../components/search/ResultsBits';
import { LOGO_URL } from '../../lib/brand';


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
    const t = useT();
    const { properties, loading, error, params, update, retry, activeFilterCount, correctedTo } = usePropertySearch();
    const { pathname } = useLocation();
    const [showSearch, setShowSearch] = useState(pathname === '/explore');
    const [showFilters, setShowFilters] = useState(false);
    const [showMap, setShowMap] = useState(false);
    const selectedCategory = params.category;

    const handleCategoryChange = (categoryId) => update({ category: categoryId });

    const openSearch = () => setShowSearch(true);

    const clearSearch = () => {
        update({ location: '', check_in: '', check_out: '', guests: '', filters: EMPTY_FILTERS });
    };

    const summary = [
        params.location || 'Anywhere',
        params.check_in && params.check_out ? fmtRange(params.check_in, params.check_out) : 'Any week',
        params.guests ? `${params.guests} guest${params.guests > 1 ? 's' : ''}` : 'Add guests',
    ].join(' · ');
    const hasSearch = params.location || params.check_in || params.guests || activeFilterCount > 0;
    const showHome = !hasSearch && selectedCategory === 'all';

    return (
        <div className="min-h-screen bg-white pb-20">
            {/* Sticky Header */}
            <header className="sticky top-0 z-50 bg-white safe-area-top">
                {/* Brand */}
                <div className="px-4 pt-2 flex items-center gap-2" data-testid="app-home-logo">
                    <img src={LOGO_URL} alt="GoBnB" className="h-11 w-auto" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    <span className="ml-auto text-[11px] font-bold text-emerald-700 bg-emerald-50 rounded-full px-2.5 py-1">0% commission for hosts</span>
                </div>
                {/* Search Bar */}
                <div className="px-4 py-3 flex items-center gap-2">
                    <button
                        onClick={openSearch}
                        data-testid="mobile-search-open"
                        className="flex-1 min-w-0 flex items-center gap-3 bg-white border border-stone-300 rounded-full px-4 py-3 shadow-sm"
                    >
                        <Search className="h-5 w-5 text-stone-900 shrink-0" />
                        <div className="flex-1 min-w-0 text-left">
                            <p className="text-sm font-medium text-stone-900">{t('Where to?')}</p>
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
                    <LanguageToggle compact className="!h-11 !px-2.5 shrink-0" />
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
                        <TripPlannerBanner className="mb-6" onApply={(s) => { update(s); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
                        <RecentlyViewed />
                        <OffersStrip />
                        <PopularDestinations onPick={(place) => { update({ location: place }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
                        <TrustStrip />
                        <h2 className="text-xl font-bold text-stone-900 mb-1">{t('Stays guests love')}</h2>
                        <p className="text-sm text-stone-500 mb-4">{t('Top-rated homes, villas and resorts')}</p>
                    </>
                )}
                <QuickFilterChips filters={params.filters} onChange={(f) => update({ filters: f })} className="-mx-4 px-4 mb-4" />
                {hasSearch && <TotalPriceToggle className="w-full justify-between mb-4" />}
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
                        {params.location && <NearbyHint location={params.location} onPick={(place) => update({ location: place })} />}
                    </div>
                ) : (
                    <div className="space-y-6">
                        {(hasSearch || selectedCategory !== 'all') && (
                            <ResultsHeader count={properties.length} params={params} correctedTo={correctedTo}
                                onSort={(sort) => update({ filters: { ...params.filters, sort } })} onClear={() => { clearSearch(); update({ category: 'all' }); }} />
                        )}
                        {properties.map(property => (
                            <ListingCard key={property.id} property={property} size="lg" checkIn={params.check_in} checkOut={params.check_out} guests={params.guests} />
                        ))}
                    </div>
                )}
                {!loading && properties.length > 0 && (
                    <button type="button" onClick={() => setShowMap(true)} data-testid="toggle-map"
                        className="fixed z-40 bottom-[5.5rem] left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-stone-900 text-white px-5 py-3 text-sm font-semibold shadow-xl">
                        <MapIcon className="h-4 w-4" />Map
                    </button>
                )}
                {showMap && (
                    <div className="fixed inset-0 z-[60] bg-white flex flex-col pt-[env(safe-area-inset-top,0px)]" data-testid="map-overlay">
                        <div className="flex items-center gap-3 px-4 py-3 border-b border-stone-100">
                            <button type="button" onClick={() => setShowMap(false)} className="rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold !min-h-0" data-testid="close-map">Show list</button>
                            <p className="text-sm text-stone-600 truncate">{properties.length} stays{params.location ? ` in ${params.location}` : ''}</p>
                        </div>
                        <SearchMap properties={properties} checkIn={params.check_in} checkOut={params.check_out} className="flex-1" />
                    </div>
                )}
                {showHome && !loading && <HostCta />}
            </main>

            <MobileSearchSheet open={showSearch} onClose={() => setShowSearch(false)} initial={params}
                onSearch={(x) => { update(x); window.scrollTo({ top: 0 }); }} />

            <FiltersDialog open={showFilters} onOpenChange={setShowFilters} value={params.filters}
                onApply={(filters) => update({ filters })} />

            {/* Bottom Navigation */}
            <GuestBottomNav />
        </div>
    );
};

export default MobileLanding;
