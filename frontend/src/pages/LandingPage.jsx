import React, { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '@/components/ui/button';
import { 
    Search, MapPin, Calendar, Users,
    Globe, Menu, User,
    Home, Building2, TreePine, Waves, Mountain, 
    Tent, Castle, Sailboat, Flame, Sparkles
} from 'lucide-react';
import usePropertySearch, { EMPTY_FILTERS } from '../hooks/usePropertySearch';
import { CompactSearch } from '../components/search/SmartSearch';
import { ResultsHeader, NearbyHint } from '../components/search/ResultsBits';
import FiltersDialog from '../components/features/FiltersDialog';
import NotificationBell from '../components/features/NotificationBell';
import MessagesNavLink from '../components/chat/MessagesNavLink';
import { SlidersHorizontal, TicketPercent } from 'lucide-react';
import { LOGO_URL } from '../lib/brand';
import ListingCard from '../components/features/ListingCard';
import SearchMap from '../components/map/SearchMap';
import QuickFilterChips from '../components/search/QuickFilterChips';
import TotalPriceToggle from '../components/search/TotalPriceToggle';
import TripPlannerBanner from '../components/ai/TripPlanner';
import { Map as MapIcon, LayoutGrid } from 'lucide-react';
import { HomeHero, PopularDestinations, TrustStrip, HostCta, HostButton, HostStrip } from '../components/home/HomeSections';
import { openSupport } from '../components/SupportWidget';
import { OffersStrip, RecentlyViewed } from '../components/perks/HomePerks';
import LanguageToggle from '../components/perks/LanguageToggle';
import { useT, setLang } from '../lib/i18n';
import { openCookieSettings } from '../components/CookieConsent';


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
    const t = useT();
    const navigate = useNavigate();
    const { properties, loading, error, params, update, retry, activeFilterCount, correctedTo } = usePropertySearch();
    const selectedCategory = params.category;
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [showMap, setShowMap] = useState(false);

    const handleCategoryChange = (categoryId) => update({ category: categoryId });

    const showHome = !params.location && !params.check_in && !params.guests && activeFilterCount === 0 && selectedCategory === 'all';
    const clearAll = () => update({ location: '', check_in: '', check_out: '', guests: '', category: 'all', filters: EMPTY_FILTERS });
    const pickDestination = (place) => { update({ location: place }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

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
                            <CompactSearch params={params} onSearch={(s) => { update(s); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
                        </div>

                        {/* Right Side */}
                        <div className="flex items-center gap-4">
                            <Link to="/offers" className="hidden xl:inline-flex items-center gap-1.5 text-sm font-semibold hover:bg-stone-100 px-3 py-2 rounded-full" data-testid="header-offers"><TicketPercent className="h-4 w-4 text-primary" />{t('Offers')}</Link>
                            <LanguageToggle compact className="hidden md:inline-flex" />
                            {!(user && ['host', 'super_admin'].includes(user.role)) && <HostButton className="hidden lg:inline-flex" />}
                            {user && user.role === 'host' && <Link to="/host/dashboard" className="hidden lg:block text-sm font-semibold hover:bg-stone-100 px-4 py-2 rounded-full">Switch to hosting</Link>}
                            {!user && <Link to="/login" className="hidden md:block text-sm font-semibold hover:bg-stone-100 px-4 py-2 rounded-full" data-testid="header-login">Log in</Link>}
                            <MessagesNavLink className="hidden md:inline-flex" />
                            {user && <NotificationBell />}
                            <Link 
                                to={user ? (user.role === 'host' ? '/host/dashboard' : ['super_admin', 'admin'].includes(user.role) ? '/super-admin' : '/dashboard') : '/login'}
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
                        <TripPlannerBanner className="mb-8" onApply={(s) => { update(s); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
                        <HostStrip />
                        <TrustStrip />
                        <RecentlyViewed />
                        <OffersStrip />
                        <PopularDestinations onPick={pickDestination} />
                        <h2 className="text-xl md:text-2xl font-bold text-stone-900 mb-1">{t('Stays guests love')}</h2>
                        <p className="text-sm text-stone-500 mb-5">{t('Top-rated homes, villas and resorts on GoBnB')}</p>
                    </>
                )}
                {!showHome && !loading && properties.length > 0 && (
                    <ResultsHeader count={properties.length} params={params} correctedTo={correctedTo}
                        onSort={(sort) => update({ filters: { ...params.filters, sort } })} onClear={clearAll} />
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                    <QuickFilterChips filters={params.filters} onChange={(f) => update({ filters: f })} className="min-w-0 flex-1" />
                    <TotalPriceToggle className="shrink-0" />
                </div>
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
                        <Button variant="outline" onClick={() => (error ? retry() : clearAll())}>
                            {error ? 'Try again' : 'Clear search'}
                        </Button>
                        {!error && params.location && <NearbyHint location={params.location} onPick={(place) => update({ location: place })} />}
                    </div>
                ) : showMap ? (
                    <div className="flex gap-6 items-start" data-testid="map-split">
                        <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                            {properties.map(property => (
                                <ListingCard key={property.id} property={property} checkIn={params.check_in} checkOut={params.check_out} guests={params.guests} />
                            ))}
                        </div>
                        <SearchMap properties={properties} checkIn={params.check_in} checkOut={params.check_out}
                            className="hidden md:block w-[42%] shrink-0 sticky top-24 h-[calc(100vh-8rem)] rounded-2xl border border-stone-200" />
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
                        {properties.map(property => (
                            <ListingCard key={property.id} property={property} checkIn={params.check_in} checkOut={params.check_out} guests={params.guests} />
                        ))}
                    </div>
                )}
                {!loading && properties.length > 0 && (
                    <button type="button" onClick={() => { setShowMap((v) => !v); window.scrollTo({ top: 0, behavior: 'smooth' }); }} data-testid="toggle-map"
                        className="fixed z-40 bottom-8 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-stone-900 text-white px-5 py-3 text-sm font-semibold shadow-xl hover:scale-105 transition">
                        {showMap ? <><LayoutGrid className="h-4 w-4" />Show list</> : <><MapIcon className="h-4 w-4" />Show map</>}
                    </button>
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
                                <li><button onClick={() => openSupport()} className="hover:underline">Help Centre & chat</button></li>
                                <li><Link to="/terms" className="hover:underline">Safety information</Link></li>
                                <li><Link to="/terms#cancellation" className="hover:underline">Cancellation options</Link></li>
                                <li><button onClick={() => openSupport({ category: 'general', message: 'I want to report a concern: ' })} className="hover:underline">Report a concern</button></li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold mb-4">Hosting</h4>
                            <ul className="space-y-3 text-sm text-stone-600">
                                <li><Link to="/login?role=host&mode=register" className="hover:underline font-semibold text-emerald-700">Host your property · 0% commission</Link></li>
                                <li><Link to="/host-your-home" className="hover:underline">How hosting works</Link></li>
                                <li><Link to="/host-your-home#import" className="hover:underline">Import from Airbnb / MakeMyTrip</Link></li>
                                <li><button onClick={() => openSupport({ category: 'listing' })} className="hover:underline">Hosting help</button></li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold mb-4">GoBnB</h4>
                            <ul className="space-y-3 text-sm text-stone-600">
                                <li><Link to="/privacy" className="hover:underline">Privacy policy</Link></li>
                                <li><Link to="/terms" className="hover:underline">Terms of service</Link></li>
                                <li><button onClick={openCookieSettings} className="hover:underline">Cookie settings</button></li>
                                <li><a href="mailto:support@gobnb.co.in" className="hover:underline">support@gobnb.co.in</a></li>
                            </ul>
                        </div>
                    </div>
                    
                    <div className="border-t border-stone-300 mt-8 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-4 text-sm text-stone-600">
                            <span>© {new Date().getFullYear()} GoBnB</span>
                            <span>·</span>
                            <Link to="/privacy" className="hover:underline">Privacy</Link>
                            <span>·</span>
                            <Link to="/terms" className="hover:underline">Terms</Link>

                        </div>
                        <div className="flex items-center gap-4">
                            <button type="button" onClick={() => setLang(t.lang === 'hi' ? 'en' : 'hi')} className="flex items-center gap-2 text-sm font-medium" data-testid="footer-lang">
                                <Globe className="h-4 w-4" />
                                {t.lang === 'hi' ? 'हिंदी (IN) · Switch to English' : 'English (IN) · हिंदी में देखें'}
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
