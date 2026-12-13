import { toast } from 'sonner';
import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '../context/AuthContext';
import {
    ChevronLeft, Share, Heart, Star, MapPin, User, Home,
    Wifi, Car, Utensils, Wind, Tv, Coffee, Waves, TreePine, Flame, ShowerHead,
    Grid3X3, X, Globe, Menu, Zap, Award, Clock, CalendarCheck, KeyRound,
    PawPrint, Cigarette, PartyPopper, ShieldCheck, Dumbbell, Sparkles, Mountain,
    WashingMachine, Building, Minus, Plus, Check, MessageCircle, ExternalLink, Users,
    BadgeCheck,
} from 'lucide-react';
import { API, PUBLIC_WEB_URL } from '../lib/config';
import { placeOf } from '../lib/place';
import StayCalendar from '../components/StayCalendar';
import HostChatDialog from '../components/features/HostChatDialog';
import HostContactCard from '../components/chat/HostContactCard';
import MessagesNavLink from '../components/chat/MessagesNavLink';
import { api, errorMessage, formatINR } from '../lib/api';
import useAppConfig from '../hooks/useAppConfig';
import useWishlist from '../hooks/useWishlist';
import PaymentDialog from '../components/features/PaymentDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { fetchPendingReviews } from '../components/ReviewPrompt';
import { track } from '../lib/analytics';
import ReviewsSection from '../components/features/ReviewsSection';
import ReportDialog from '../components/safety/ReportDialog';
import SimilarStays from '../components/features/SimilarStays';
import { LOGO_URL } from '../lib/brand';
import DestinationGuide from '../components/perks/DestinationGuide';
import FlexibleDates from '../components/perks/FlexibleDates';
import { ListingOfferHint } from '../components/perks/HomePerks';
import { addRecentlyViewed, bestOfferFor, fetchOffers } from '../lib/perks';
import { useT } from '../lib/i18n';
import { isGuestFavourite, isInstantBook, mapsUrl, whatsappShareUrl, CANCELLATION_TEXT, formatTime } from '../lib/listing';

const FALLBACK = '/icons/icon-512.png';

// Amenity name (any case) -> icon. Unknown amenities get a check mark.
const AMENITY_ICONS = [
    [/wi-?fi|internet/i, Wifi], [/parking|car/i, Car], [/kitchen|cook/i, Utensils],
    [/\bac\b|air ?condition/i, Wind], [/tv|television/i, Tv], [/coffee|breakfast/i, Coffee],
    [/pool|beach|lake|river/i, Waves], [/garden|lawn/i, TreePine], [/fire|bonfire/i, Flame],
    [/hot water|geyser|shower|hot spring/i, ShowerHead], [/gym|fitness/i, Dumbbell],
    [/spa|massage/i, Sparkles], [/view|mountain/i, Mountain], [/wash/i, WashingMachine],
    [/lift|elevator/i, Building], [/pet/i, PawPrint],
];
const amenityIcon = (name) => (AMENITY_ICONS.find(([re]) => re.test(name || '')) || [null, Check])[1];

const today = () => new Date().toISOString().split('T')[0];

/** Dates, guests, price breakdown and Reserve. Desktop: sticky card. Phone: bottom sheet. */
function BookingPanel({ stayMode = 'night', setStayMode, offer, property, nightsTotal = 0, discountPercent = 0, discountAmount = 0, checkIn, setCheckIn, checkOut, setCheckOut, unavailable, nightPrices = {}, guests, setGuests, nights, subtotal, serviceFee, total, feePercent, reserving, onReserve, onMessageHost }) {
    const maxGuests = property.max_guests || 4;
    const [open, setOpen] = useState(false);
    const nice = (v) => (v ? new Date(v + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Add date');
    return (
        <div>
            <div className="flex items-baseline gap-1 mb-5">
                <span className="text-2xl font-bold">{formatINR(property.price_per_night)}</span>
                <span className="text-stone-500">night</span>
                {property.rating_avg ? (
                    <span className="ml-auto flex items-center gap-1 text-sm"><Star className="h-3.5 w-3.5 fill-stone-900" />
                        <span className="font-medium">{Number(property.rating_avg).toFixed(1)}</span>
                        <span className="text-stone-500">· {property.review_count} review{property.review_count === 1 ? '' : 's'}</span>
                    </span>
                ) : null}
            </div>

            {property.day_use && property.day_use_price > 0 && setStayMode && (
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1 mb-4" data-testid="stay-mode">
                    {[['night', '🌙 Overnight', formatINR(property.price_per_night) + '/night'], ['day', '☀️ Day use', formatINR(property.day_use_price) + ' · ' + (property.day_use_hours || '11:00-17:00').replace('-', '–')]].map(([k, l, sub]) => (
                        <button key={k} type="button" onClick={() => setStayMode(k)} data-testid={`mode-${k}`}
                            className={`rounded-lg py-2 text-sm font-semibold !min-h-0 ${stayMode === k ? 'bg-white shadow text-stone-900' : 'text-stone-500'}`}>
                            {l}<span className="block text-[10px] font-normal text-stone-500">{sub}</span>
                        </button>
                    ))}
                </div>
            )}
            {stayMode === 'day' ? (
                <div className="mb-4 space-y-3" data-testid="day-use-panel">
                    <label className="block border border-stone-300 rounded-2xl p-3">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-stone-700 mb-1">Date</span>
                        <input type="date" min={new Date().toISOString().slice(0, 10)} value={checkIn || ''} onChange={(e) => { setCheckIn(e.target.value); setCheckOut(e.target.value); }}
                            className="w-full text-base bg-transparent focus:outline-none" data-testid="day-use-date" />
                    </label>
                    <p className="text-xs text-stone-500">Relax, work or freshen up between {(property.day_use_hours || '11:00-17:00').replace('-', ' and ')}. No overnight stay.</p>
                    {checkIn && (
                        <div className="space-y-2 text-sm text-stone-700 border-t border-stone-200 pt-3">
                            <div className="flex justify-between"><span>Day use</span><span>{formatINR(property.day_use_price)}</span></div>
                            <div className="flex justify-between"><span>GoBnB service fee ({feePercent}%)</span><span>{formatINR(Math.round(property.day_use_price * feePercent / 100))}</span></div>
                            <div className="flex justify-between font-bold text-stone-900"><span>Total (INR)</span><span>{formatINR(property.day_use_price + Math.round(property.day_use_price * feePercent / 100))}</span></div>
                        </div>
                    )}
                    <Button onClick={onReserve} disabled={reserving || !checkIn} data-testid="day-use-reserve"
                        className="w-full h-12 text-base font-semibold rounded-xl bg-gradient-to-r from-primary to-orange-500 shadow-md shadow-primary/30">
                        {reserving ? 'Checking…' : checkIn ? 'Book day use' : 'Pick a date'}
                    </Button>
                </div>
            ) : (<>
            <div className="border border-stone-300 rounded-2xl mb-4 overflow-hidden">
                <div className="grid grid-cols-2 border-b border-stone-300">
                    <button type="button" onClick={() => setOpen(!open)} className="p-3 border-r border-stone-300 text-left" data-testid="book-check-in">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-stone-700 mb-1">Check-in</span>
                        <span className={`text-sm ${checkIn ? 'text-stone-900' : 'text-stone-400'}`}>{nice(checkIn)}</span>
                    </button>
                    <button type="button" onClick={() => setOpen(!open)} className="p-3 text-left" data-testid="book-check-out">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-stone-700 mb-1">Check-out</span>
                        <span className={`text-sm ${checkOut ? 'text-stone-900' : 'text-stone-400'}`}>{nice(checkOut)}</span>
                    </button>
                </div>
                {open && (
                    <div className="p-3 border-b border-stone-300">
                        <StayCalendar months={1} checkIn={checkIn} checkOut={checkOut} unavailable={unavailable}
                            price={property.price_per_night} weekendPrice={property.weekend_price} prices={nightPrices}
                            onChange={(a, b) => { setCheckIn(a); setCheckOut(b); if (a && b) setOpen(false); }} />
                    </div>
                )}
                <div className="p-3 flex items-center justify-between">
                    <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-stone-700">Guests</span>
                        <span className="text-sm">{guests} guest{guests > 1 ? 's' : ''} <span className="text-stone-400">· max {maxGuests}</span></span>
                    </div>
                    <div className="flex items-center gap-3">
                        <button type="button" aria-label="Fewer guests" disabled={guests <= 1} onClick={() => setGuests(guests - 1)}
                            className="h-9 w-9 min-h-0 rounded-full border border-stone-300 flex items-center justify-center disabled:opacity-30"><Minus className="h-3.5 w-3.5" /></button>
                        <span className="w-4 text-center text-sm font-medium">{guests}</span>
                        <button type="button" aria-label="More guests" disabled={guests >= maxGuests} onClick={() => setGuests(guests + 1)}
                            className="h-9 w-9 min-h-0 rounded-full border border-stone-300 flex items-center justify-center disabled:opacity-30"><Plus className="h-3.5 w-3.5" /></button>
                    </div>
                </div>
            </div>

            <Button id="reserve-button" onClick={onReserve} disabled={reserving}
                className="w-full h-12 text-base font-semibold rounded-xl bg-gradient-to-r from-primary to-orange-500 hover:from-primary/90 hover:to-orange-500/90 shadow-md shadow-primary/30">
                {reserving ? 'Checking dates…' : (checkIn && checkOut ? (isInstantBook(property) ? 'Book now' : 'Request to book') : 'Check availability')}
            </Button>
            <p className="text-center text-sm text-stone-500 mt-3">
                {isInstantBook(property) ? '⚡ Instant Book: confirmed as soon as you pay' : "You'll pay now; full refund if the host declines"}
            </p>
            {onMessageHost && (
                <button type="button" onClick={onMessageHost} className="mt-3 w-full flex items-center justify-center gap-2 h-11 rounded-xl border border-stone-300 text-sm font-semibold text-stone-800 hover:border-stone-500" data-testid="panel-message-host">
                    <MessageCircle className="h-4 w-4" />Have a question? Message the host
                </button>
            )}

            {nights > 0 && (
                <div className="mt-5 pt-5 border-t border-stone-200 space-y-3 text-stone-700" data-testid="price-breakdown">
                    <div className="flex justify-between"><span>{nightsTotal === property.price_per_night * nights ? `${formatINR(property.price_per_night)} × ${nights} night${nights > 1 ? 's' : ''}` : `${nights} night${nights > 1 ? 's' : ''} (prices vary by date)`}</span><span>{formatINR(nightsTotal)}</span></div>
                    {discountAmount > 0 && (
                        <div className="flex justify-between text-emerald-700" data-testid="stay-discount"><span>{nights >= 28 && discountPercent === Number(property.monthly_discount) ? 'Monthly' : 'Weekly'} stay discount ({discountPercent}%)</span><span>− {formatINR(discountAmount)}</span></div>
                    )}
                    <div className="flex justify-between"><span>GoBnB service fee ({feePercent}%)</span><span>{formatINR(serviceFee)}</span></div>
                    <div className="flex justify-between font-bold text-stone-900 pt-3 border-t border-stone-200"><span>Total (INR)</span><span>{formatINR(total)}</span></div>
                </div>
            )}
            {nights > 0 && (
                <FlexibleDates checkIn={checkIn} nights={nights} unavailable={unavailable} currentTotal={nightsTotal}
                    priceOf={(k) => { const d = new Date(`${k}T00:00:00`); const wk = property.weekend_price && (d.getDay() === 5 || d.getDay() === 6) ? property.weekend_price : null; return nightPrices[k] ?? wk ?? property.price_per_night; }}
                    onPick={(a, b) => { setCheckIn(a); setCheckOut(b); }} />
            )}
            </>)}
            {property.part_payment && <p className="mt-3 text-center text-xs font-medium text-emerald-700" data-testid="part-pay-hint">💳 Pay just 25% now, the rest at the property</p>}
            <ListingOfferHint offer={offer} />
        </div>
    );
}

/** Full-width swipeable photo strip for phones, with floating back / share / save buttons. */
function MobileGallery({ images, title, onBack, onShare, saved, onSave, onOpenAll }) {
    const [index, setIndex] = useState(0);
    const ref = useRef(null);
    return (
        <div className="md:hidden relative -mx-4 -mt-0 mb-0 h-[46vh] min-h-[280px] bg-stone-200">
            <div ref={ref} onScroll={() => ref.current && setIndex(Math.round(ref.current.scrollLeft / ref.current.clientWidth))}
                className="flex h-full overflow-x-auto snap-x snap-mandatory scrollbar-hide">
                {images.map((src, i) => (
                    <img key={i} src={src} alt={i === 0 ? title : ''} onClick={onOpenAll}
                        className="h-full w-full shrink-0 snap-center object-cover"
                        onError={(e) => { if (!e.target.src.endsWith(FALLBACK)) e.target.src = FALLBACK; }} />
                ))}
            </div>
            <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/30 to-transparent pointer-events-none" />
            <div className="absolute top-0 inset-x-0 px-4 pt-[max(env(safe-area-inset-top),12px)] flex items-center justify-between">
                <button onClick={onBack} aria-label="Back" className="h-9 w-9 rounded-full bg-white shadow flex items-center justify-center"><ChevronLeft className="h-5 w-5" /></button>
                <div className="flex gap-2">
                    <button onClick={onShare} aria-label="Share" className="h-9 w-9 rounded-full bg-white shadow flex items-center justify-center"><Share className="h-4 w-4" /></button>
                    <button onClick={onSave} aria-label={saved ? 'Remove from saved' : 'Save'} className="h-9 w-9 rounded-full bg-white shadow flex items-center justify-center">
                        <Heart className={`h-4 w-4 ${saved ? 'fill-primary text-primary' : ''}`} />
                    </button>
                </div>
            </div>
            <span className="absolute bottom-8 right-4 rounded-md bg-black/60 text-white text-xs font-medium px-2 py-1">{index + 1} / {images.length}</span>
        </div>
    );
}

const PropertyDetails = () => {
    const { id } = useParams();
    const { user } = useAuth();
    const t = useT();
    const [offers, setOffers] = useState([]);
    useEffect(() => { fetchOffers().then((d) => setOffers(d.offers || [])); }, []);
    const navigate = useNavigate();
    const [property, setProperty] = useState(null);
    const [loading, setLoading] = useState(true);
    // Dates and guests carried over from search / AI trip planner (?check_in=&check_out=&guests=)
    const urlQ = new URLSearchParams(window.location.search);
    const okDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') && d >= new Date().toISOString().slice(0, 10) ? d : '');
    const qIn = okDate(urlQ.get('check_in')), qOut = okDate(urlQ.get('check_out'));
    const [checkIn, setCheckIn] = useState(qIn && qOut && qOut > qIn ? qIn : '');
    const [checkOut, setCheckOut] = useState(qIn && qOut && qOut > qIn ? qOut : '');
    const [guests, setGuests] = useState(Math.min(Math.max(parseInt(urlQ.get('guests'), 10) || 1, 1), 16));
    const [showAllPhotos, setShowAllPhotos] = useState(false);
    const [showAllAmenities, setShowAllAmenities] = useState(false);
    const [bookSheet, setBookSheet] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const { isSaved: isSavedId, toggle: toggleSaved } = useWishlist();
    const isSaved = isSavedId(id);
    const appConfig = useAppConfig();
    const [payBooking, setPayBooking] = useState(null);
    const [hostChat, setHostChat] = useState(false);
    const [stayMode, setStayModeRaw] = useState('night');
    const setStayMode = (m) => { setStayModeRaw(m); setCheckIn(''); setCheckOut(''); };
    const [reserving, setReserving] = useState(false);
    const [unavailable, setUnavailable] = useState(new Set());
    const [nightPrices, setNightPrices] = useState({});
    const loadAvailability = React.useCallback(() => {
        axios.get(`${API}/properties/${id}/availability`).then((r) => {
            setUnavailable(new Set(r.data.unavailable || []));
            setNightPrices(r.data.prices || {});
        }).catch(() => {});
    }, [id]);
    useEffect(() => { loadAvailability(); }, [loadAvailability]);
    // Back from sign-in with ?chat=1: open the chat with the host straight away
    useEffect(() => {
        if (user && property && new URLSearchParams(window.location.search).get('chat') === '1' && String(property.host_id) !== String(user.id)) setHostChat(true);
    }, [user, property]);

    useEffect(() => {
        const fetchDetails = async () => {
            try {
                const res = await axios.get(`${API}/properties/${id}`);
                setProperty(res.data);
                addRecentlyViewed(res.data);
                track('property_view', { property_id: id, title: res.data?.title, price: res.data?.price_per_night, location: res.data?.location });
            } catch (error) {
                console.error(error);
            } finally {
                setLoading(false);
            }
        };
        fetchDetails();
        window.scrollTo(0, 0);
    }, [id]);

    const [reviewGate, setReviewGate] = useState(null);
    const handleReserve = async (skipGate = false) => {
        const token = localStorage.getItem('token');
        if (!user && !token) {
            navigate(`/login?redirect=/properties/${id}`);
            return;
        }
        const dayUse = stayMode === 'day';
        if (!checkIn || (!dayUse && !checkOut)) {
            toast.error(dayUse ? 'Please pick a date' : 'Please select check-in and check-out dates');
            return;
        }
        // Before the next booking, ask the guest to review their last stay (they can skip).
        if (skipGate !== true && !sessionStorage.getItem('gobnb_review_gate_skipped')) {
            const pending = await fetchPendingReviews();
            if (pending.length) { setBookSheet(false); setReviewGate(pending[0]); return; }
        }
        track('booking_start', { property_id: id, nights: Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000), guests });
        setReserving(true);
        try {
            const { data } = await api.post('/bookings', {
                property_id: id,
                check_in: new Date(checkIn + 'T12:00:00').toISOString(),
                check_out: new Date((dayUse ? checkIn : checkOut) + 'T12:00:00').toISOString(),
                guests,
                booking_type: dayUse ? 'day_use' : 'night',
            });
            setBookSheet(false);
            setPayBooking(data);
        } catch (error) {
            if (error.response?.status === 409) loadAvailability();
            if (error.response?.status === 401) {
                navigate(`/login?redirect=/properties/${id}`);
            } else {
                toast.error(errorMessage(error, 'Booking failed. Please try again.'));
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

    const nights = checkIn && checkOut ? Math.max(0, Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000)) : 0;
    const basePrice = property?.price_per_night || 0;
    // Same nightly prices the server charges: host's price for a date, else weekend price (Fri/Sat), else base
    const nightList = [];
    if (nights > 0) {
        for (let i = 0; i < nights; i++) {
            const d = new Date(`${checkIn}T00:00:00`); d.setDate(d.getDate() + i);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const wk = property?.weekend_price && (d.getDay() === 5 || d.getDay() === 6) ? property.weekend_price : null;
            nightList.push(nightPrices[key] ?? wk ?? basePrice);
        }
    }
    const nightsTotal = nightList.reduce((a, b) => a + b, 0);
    // Long-stay discount, same rule as the server: monthly for 28+ nights, weekly for 7+ nights
    const pctOf = (v) => Math.min(90, Math.max(0, Number(v) || 0));
    const discountPercent = nights >= 28 && pctOf(property?.monthly_discount) ? pctOf(property?.monthly_discount)
        : nights >= 7 ? pctOf(property?.weekly_discount) : 0;
    const discountAmount = Math.round(nightsTotal * discountPercent) / 100;
    const subtotal = nightsTotal - discountAmount;
    const feePercent = appConfig?.guest_service_fee_percent ?? 12;
    const serviceFee = Math.round(subtotal * feePercent / 100);
    const total = subtotal + serviceFee;

    if (loading) return (
        <div className="min-h-screen bg-white max-w-7xl mx-auto md:px-8 md:py-10 animate-pulse">
            <div className="h-[46vh] md:h-[420px] bg-stone-200 md:rounded-2xl" />
            <div className="p-4 md:p-0 md:mt-8 space-y-3">
                <div className="h-7 bg-stone-200 rounded w-2/3" />
                <div className="h-4 bg-stone-200 rounded w-1/3" />
                <div className="h-4 bg-stone-200 rounded w-1/2" />
            </div>
        </div>
    );

    if (!property) return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-white px-6 text-center">
            <Home className="h-14 w-14 text-stone-300 mb-4" />
            <h2 className="text-2xl font-semibold text-stone-900 mb-2">This stay isn't available</h2>
            <p className="text-stone-500 mb-6">It may have been removed or is waiting for approval.</p>
            <Button onClick={() => navigate('/')} className="rounded-xl">Explore other stays</Button>
        </div>
    );

    const images = property.images?.length > 0 ? property.images : [FALLBACK];
    const amenities = property.amenities?.length > 0 ? property.amenities : [];
    const host = property.host || { name: 'your host' };
    const policy = CANCELLATION_TEXT[property.cancellation_policy] || CANCELLATION_TEXT.flexible;
    const fav = isGuestFavourite(property);
    const instant = isInstantBook(property);
    const description = property.description || 'Experience a wonderful stay at this beautiful property. Perfect for families, couples, or solo travellers looking for a comfortable retreat.';
    const longDescription = description.length > 280;

    const highlights = [
        instant && { icon: Zap, title: 'Instant Book', text: 'Pay and your stay is confirmed right away. No waiting for the host.' },
        fav && { icon: Award, title: 'Guest favourite', text: `Rated ${Number(property.rating_avg).toFixed(1)} by ${property.review_count} guests, one of the most loved homes on GoBnB.` },
        { icon: KeyRound, title: `Check-in after ${formatTime(property.check_in_time || '14:00')}`, text: `Check out before ${formatTime(property.check_out_time || '11:00')}. Arrival details are shared once the host confirms.` },
        { icon: CalendarCheck, title: `${policy.label} cancellation`, text: policy.text },
    ].filter(Boolean).slice(0, 3);

    const rules = [
        { icon: Clock, text: `Check-in: after ${formatTime(property.check_in_time || '14:00')}` },
        { icon: Clock, text: `Checkout: before ${formatTime(property.check_out_time || '11:00')}` },
        { icon: Users, text: `${property.max_guests} guests maximum` },
        { icon: PawPrint, text: property.pets_allowed ? 'Pets allowed' : 'No pets' },
        property.couple_friendly && { icon: Heart, text: 'Couple friendly: unmarried couples welcome' },
        property.local_id_accepted && { icon: BadgeCheck, text: 'Local ID accepted' },
        { icon: Cigarette, text: property.smoking_allowed ? 'Smoking allowed' : 'No smoking' },
        { icon: PartyPopper, text: property.parties_allowed ? 'Events allowed' : 'No parties or events' },
    ].filter(Boolean);
    const safety = [
        property.smoke_alarm && 'Smoke alarm', property.carbon_monoxide_alarm && 'Carbon monoxide alarm',
        property.fire_extinguisher && 'Fire extinguisher', property.first_aid_kit && 'First aid kit',
    ].filter(Boolean);

    // Full-screen photo tour
    if (showAllPhotos) {
        return (
            <div className="fixed inset-0 bg-white z-50 overflow-y-auto">
                <div className="sticky top-0 bg-white/95 backdrop-blur border-b z-10 px-4 md:px-6 py-3 pt-[max(env(safe-area-inset-top),12px)] flex items-center justify-between">
                    <button onClick={() => setShowAllPhotos(false)} aria-label="Close photos"
                        className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-full transition-colors">
                        <X className="h-5 w-5" /><span className="font-medium hidden sm:inline">Close</span>
                    </button>
                    <span className="text-sm font-medium text-stone-600">{images.length} photos</span>
                    <div className="flex items-center gap-1">
                        <button onClick={handleShare} aria-label="Share" className="hover:bg-stone-100 p-2 rounded-full"><Share className="h-5 w-5" /></button>
                        <button onClick={() => toggleSaved(id)} aria-label="Save" className="hover:bg-stone-100 p-2 rounded-full">
                            <Heart className={`h-5 w-5 ${isSaved ? 'fill-primary text-primary' : ''}`} />
                        </button>
                    </div>
                </div>
                <div className="max-w-4xl mx-auto py-4 md:py-8 px-2 md:px-4 grid grid-cols-2 gap-2">
                    {images.map((img, idx) => (
                        <img key={idx} src={img} alt={`Photo ${idx + 1}`} loading="lazy"
                            className={`w-full object-cover rounded-lg ${idx % 3 === 0 ? 'col-span-2 aspect-[3/2]' : 'aspect-square'}`}
                            onError={(e) => { if (!e.target.src.endsWith(FALLBACK)) e.target.src = FALLBACK; }} />
                    ))}
                </div>
            </div>
        );
    }

    // Airbnb-style "Message host": chat with the host before booking.
    const messageHost = () => {
        if (!user) { navigate(`/login?redirect=${encodeURIComponent(`/properties/${id}?chat=1`)}`); return; }
        if (String(property.host_id) === String(user.id)) { toast.info('This is your own listing'); return; }
        setBookSheet(false);
        setHostChat(true);
    };
    const offer = bestOfferFor(offers, nights > 0 ? subtotal : (property?.price_per_night || 0), nights || 1);
    const panelProps = { stayMode, setStayMode, offer, property, nightsTotal, discountPercent, discountAmount, checkIn, setCheckIn, checkOut, setCheckOut, unavailable, nightPrices, guests, setGuests, nights, subtotal, serviceFee, total, feePercent, reserving, onReserve: handleReserve, onMessageHost: messageHost };
    const shownAmenities = showAllAmenities ? amenities : amenities.slice(0, 8);

    return (
        <div className="min-h-screen bg-white">
            {/* Desktop header */}
            <header className="hidden md:block sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-stone-200">
                <div className="max-w-7xl mx-auto px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <Link to="/" className="flex items-center gap-2">
                            <img src={LOGO_URL} alt="GoBnB" className="h-14" />
                        </Link>
                        <div className="flex items-center gap-4">
                            <MessagesNavLink />
                            <Link to={user ? '/host/dashboard' : '/login?role=host'}
                                className="text-sm font-medium hover:bg-stone-100 px-4 py-2 rounded-full transition-colors">
                                GoBnB your home
                            </Link>
                            <Link to={user ? (user.role === 'host' ? '/host/dashboard' : ['super_admin', 'admin'].includes(user.role) ? '/super-admin' : '/dashboard') : '/login'}
                                className="flex items-center gap-2 border border-stone-300 rounded-full p-1 pl-3 hover:shadow-md transition-shadow">
                                <Menu className="h-4 w-4" />
                                <div className="bg-stone-500 text-white rounded-full p-1.5"><User className="h-4 w-4" /></div>
                            </Link>
                        </div>
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 md:py-6">
                <MobileGallery images={images} title={property.title} saved={isSaved}
                    onBack={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
                    onShare={handleShare} onSave={() => toggleSaved(id)} onOpenAll={() => setShowAllPhotos(true)} />

                {/* Title (sheet look on phones, overlapping the photo) */}
                <div className="relative -mt-5 -mx-4 px-4 md:mx-0 md:px-0 md:mt-0 rounded-t-3xl md:rounded-none bg-white pt-6 md:pt-0 mb-6">
                    <h1 className="text-2xl md:text-3xl font-bold text-stone-900 mb-2 leading-tight">{property.title}</h1>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm leading-6 text-stone-800 min-w-0">
                            <Star className="inline h-4 w-4 -mt-0.5 mr-1 fill-stone-900" />
                            <span className="font-semibold">{property.rating_avg ? Number(property.rating_avg).toFixed(1) : 'New'}</span>
                            <span className="text-stone-400 mx-1.5">·</span>
                            <a href="#reviews" className="underline font-medium">{property.review_count || 0} review{property.review_count === 1 ? '' : 's'}</a>
                            <span className="text-stone-400 mx-1.5">·</span>
                            <a href={mapsUrl(property)} target="_blank" rel="noopener noreferrer" className="underline font-medium" data-testid="view-on-map">
                                <MapPin className="inline h-4 w-4 -mt-0.5 mr-0.5" />{property.location}
                            </a>
                        </p>
                        <div className="hidden md:flex items-center gap-1">
                            <button onClick={handleShare} className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors">
                                <Share className="h-4 w-4" /><span className="underline font-medium text-sm">Share</span>
                            </button>
                            <a href={whatsappShareUrl(property.title, `${PUBLIC_WEB_URL}/properties/${id}`)} target="_blank" rel="noopener noreferrer"
                                className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors" data-testid="share-whatsapp">
                                <MessageCircle className="h-4 w-4 text-green-600" /><span className="underline font-medium text-sm">WhatsApp</span>
                            </a>
                            <button onClick={() => toggleSaved(id)} className="flex items-center gap-2 hover:bg-stone-100 px-3 py-2 rounded-lg transition-colors">
                                <Heart className={`h-4 w-4 ${isSaved ? 'fill-primary text-primary' : ''}`} /><span className="underline font-medium text-sm">{isSaved ? 'Saved' : 'Save'}</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Desktop photo grid */}
                <div className="hidden md:block relative mb-10">
                    {images.length >= 5 ? (
                        <div className="grid grid-cols-4 grid-rows-2 gap-2 h-[440px] rounded-2xl overflow-hidden">
                            {images.slice(0, 5).map((src, i) => (
                                <img key={i} src={src} alt={i === 0 ? property.title : `Photo ${i + 1}`} onClick={() => setShowAllPhotos(true)}
                                    className={`w-full h-full object-cover cursor-pointer hover:brightness-90 transition ${i === 0 ? 'col-span-2 row-span-2' : ''}`}
                                    onError={(e) => { if (!e.target.src.endsWith(FALLBACK)) e.target.src = FALLBACK; }} />
                            ))}
                        </div>
                    ) : (
                        <div className={`grid gap-2 h-[440px] rounded-2xl overflow-hidden ${images.length === 1 ? 'grid-cols-1' : images.length === 2 ? 'grid-cols-[2fr_1fr]' : 'grid-cols-[2fr_1fr] grid-rows-2'}`}>
                            {images.slice(0, 3).map((src, i) => (
                                <img key={i} src={src} alt={i === 0 ? property.title : `Photo ${i + 1}`} onClick={() => setShowAllPhotos(true)}
                                    className={`w-full h-full object-cover cursor-pointer hover:brightness-90 transition ${i === 0 && images.length > 2 ? 'row-span-2' : ''}`}
                                    onError={(e) => { if (!e.target.src.endsWith(FALLBACK)) e.target.src = FALLBACK; }} />
                            ))}
                        </div>
                    )}
                    <button onClick={() => setShowAllPhotos(true)}
                        className="absolute bottom-4 right-4 bg-white border border-stone-900 px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 hover:bg-stone-50 shadow">
                        <Grid3X3 className="h-4 w-4" />Show all photos
                    </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                    <div className="lg:col-span-2">
                        {/* Overview + host */}
                        <div className="flex items-center justify-between gap-4 pb-6 border-b border-stone-200">
                            <div>
                                <h2 className="text-xl md:text-2xl font-semibold">{property.property_type || 'Stay'} in {placeOf(property.location)}</h2>
                                <p className="text-stone-600 mt-1">{property.max_guests} guests · {property.bedrooms} bedroom{property.bedrooms === 1 ? '' : 's'} · {property.bathrooms} bath{property.bathrooms === 1 ? '' : 's'}</p>
                            </div>
                        </div>

                        {fav && (
                            <div className="my-6 flex items-center gap-4 rounded-2xl border border-stone-200 p-4 md:p-5" data-testid="guest-favourite-card">
                                <Award className="h-9 w-9 text-amber-500 shrink-0" />
                                <div className="flex-1">
                                    <p className="font-semibold">Guest favourite</p>
                                    <p className="text-sm text-stone-500">One of the most loved homes on GoBnB, according to guests</p>
                                </div>
                                <div className="text-center border-l border-stone-200 pl-4">
                                    <p className="text-xl font-bold">{Number(property.rating_avg).toFixed(1)}</p>
                                    <p className="text-xs text-stone-500">{property.review_count} reviews</p>
                                </div>
                            </div>
                        )}

                        <HostContactCard propertyId={property.id || id} fallbackHost={host} onMessage={messageHost} />

                        {/* Highlights */}
                        <div className="space-y-6 py-8 border-b border-stone-200">
                            {highlights.map(({ icon: Icon, title, text }) => (
                                <div key={title} className="flex gap-5">
                                    <Icon className="h-7 w-7 text-stone-800 shrink-0" strokeWidth={1.6} />
                                    <div>
                                        <h3 className="font-semibold">{title}</h3>
                                        <p className="text-stone-500 text-sm">{text}</p>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Description */}
                        <div className="py-8 border-b border-stone-200">
                            <p className={`text-stone-700 leading-relaxed whitespace-pre-line ${!expanded && longDescription ? 'line-clamp-5' : ''}`}>{description}</p>
                            {longDescription && (
                                <button onClick={() => setExpanded(!expanded)} className="mt-3 font-semibold underline">{expanded ? 'Show less' : 'Show more'}</button>
                            )}
                        </div>

                        {/* Amenities */}
                        {amenities.length > 0 && (
                            <div className="py-8 border-b border-stone-200">
                                <h2 className="text-xl font-semibold mb-5">{t('What this place offers')}</h2>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                                    {shownAmenities.map((amenity) => {
                                        const Icon = amenityIcon(amenity);
                                        return (
                                            <div key={amenity} className="flex items-center gap-4 py-3">
                                                <Icon className="h-6 w-6 text-stone-700" strokeWidth={1.6} />
                                                <span className="text-stone-800">{amenity}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                                {amenities.length > 8 && (
                                    <Button variant="outline" className="mt-4 rounded-xl border-stone-900" onClick={() => setShowAllAmenities(!showAllAmenities)}>
                                        {showAllAmenities ? 'Show fewer' : `Show all ${amenities.length} amenities`}
                                    </Button>
                                )}
                            </div>
                        )}

                        <div className="py-8 border-b border-stone-200 hidden md:block" data-testid="availability-section">
                            <h2 className="text-xl font-semibold mb-1">
                                {checkIn && checkOut ? `${nights} night${nights > 1 ? 's' : ''} in ${placeOf(property.location)}` : 'Choose your dates'}
                            </h2>
                            <p className="text-sm text-stone-500 mb-5">Crossed-out dates are already booked. Prices shown are per night.</p>
                            <StayCalendar months={2} checkIn={checkIn} checkOut={checkOut} unavailable={unavailable}
                                price={property.price_per_night} weekendPrice={property.weekend_price} prices={nightPrices}
                                onChange={(a, b) => { setCheckIn(a); setCheckOut(b); }} />
                        </div>

                        <ReviewsSection propertyId={id} />

                        {/* Location */}
                        <div className="py-8 border-b border-stone-200">
                            <h2 className="text-xl font-semibold mb-5">{t("Where you'll be")}</h2>
                            <div className="bg-stone-100 rounded-2xl h-[260px] md:h-[320px] overflow-hidden mb-4">
                                <iframe title="Map" className="w-full h-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
                                    src={`https://maps.google.com/maps?q=${encodeURIComponent(property.latitude != null && property.longitude != null ? `${property.latitude},${property.longitude}` : (property.location || ''))}&z=${property.latitude != null ? 15 : 13}&output=embed`} />
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <p className="font-medium text-stone-800 flex items-center gap-2"><MapPin className="h-4 w-4" />{property.location}</p>
                                <a href={mapsUrl(property)} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline inline-flex items-center gap-1 shrink-0">
                                    Open in Maps <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                            </div>
                            <p className="text-sm text-stone-500 mt-1">The exact address is shared after your booking is confirmed.</p>
                        </div>

                        <DestinationGuide place={property.location} />

                        {/* Things to know */}
                        <div className="py-8">
                            <h2 className="text-xl font-semibold mb-5">{t('Things to know')}</h2>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                                <div>
                                    <h3 className="font-semibold mb-3">House rules</h3>
                                    <ul className="space-y-2.5 text-sm text-stone-700">
                                        {rules.map(({ icon: Icon, text }) => (
                                            <li key={text} className="flex items-center gap-2.5"><Icon className="h-4 w-4 text-stone-500" />{text}</li>
                                        ))}
                                    </ul>
                                </div>
                                <div>
                                    <h3 className="font-semibold mb-3">Safety & property</h3>
                                    <ul className="space-y-2.5 text-sm text-stone-700">
                                        {safety.length ? safety.map((s) => (
                                            <li key={s} className="flex items-center gap-2.5"><ShieldCheck className="h-4 w-4 text-green-600" />{s}</li>
                                        )) : <li className="text-stone-500">Ask the host about safety devices before booking.</li>}
                                    </ul>
                                </div>
                                <div>
                                    <h3 className="font-semibold mb-3">Cancellation policy</h3>
                                    <p className="text-sm text-stone-700"><span className="font-medium">{policy.label}.</span> {policy.text}</p>
                                    <p className="text-sm text-stone-500 mt-2">If the host declines or cancels, you get a full refund.</p>
                                </div>
                            </div>
                            <div className="mt-8 pt-6 border-t border-stone-200">
                                <ReportDialog targetType="listing" targetId={property.id || property._id || id} label="Report this listing" className="text-sm" />
                            </div>
                        </div>
                    </div>

                    {/* Desktop booking card */}
                    <div className="hidden lg:block lg:col-span-1">
                        <div className="sticky top-24 bg-white border border-stone-200 rounded-2xl shadow-xl p-6">
                            <BookingPanel {...panelProps} />
                        </div>
                        <p className="text-center text-xs text-stone-500 mt-4 flex items-center justify-center gap-1.5">
                            <ShieldCheck className="h-4 w-4" />Payments secured by Razorpay · UPI, cards, netbanking
                        </p>
                    </div>
                </div>
                <SimilarStays propertyId={id} checkIn={stayMode === 'day' ? '' : checkIn} checkOut={stayMode === 'day' ? '' : checkOut} guests={guests} />
            </main>

            <footer className="hidden md:block bg-stone-100 border-t border-stone-200 mt-16">
                <div className="max-w-7xl mx-auto px-6 lg:px-8 py-8 flex items-center justify-between gap-4 text-sm text-stone-600">
                    <div className="flex items-center gap-4">
                        <span>© {new Date().getFullYear()} GoBnB</span><span>·</span>
                        <Link to="/privacy" className="hover:underline">Privacy</Link><span>·</span>
                        <Link to="/terms" className="hover:underline">Terms</Link>
                    </div>
                    <div className="flex items-center gap-4">
                        <span className="flex items-center gap-2 font-medium"><Globe className="h-4 w-4" />English (IN)</span>
                        <span className="font-medium">₹ INR</span>
                    </div>
                </div>
            </footer>

            {/* Phone / tablet: price + Reserve always visible */}
            <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-stone-200 px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)] flex items-center justify-between shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
                <button className="text-left" onClick={() => setBookSheet(true)}>
                    <p className="font-bold">{formatINR(property.price_per_night)} <span className="font-normal text-stone-500 text-sm">night</span></p>
                    <p className="text-xs text-stone-600 underline">
                        {nights > 0 ? `${formatINR(total)} total · ${nights} night${nights > 1 ? 's' : ''}` : 'Add dates for the total'}
                    </p>
                </button>
                <button type="button" onClick={messageHost} aria-label="Chat with host" data-testid="mobile-chat-host"
                    className="ml-auto mr-2 h-12 w-12 rounded-xl border border-orange-200 bg-orange-50 text-orange-600 flex flex-col items-center justify-center !min-h-0">
                    <MessageCircle className="h-5 w-5" /><span className="text-[9px] font-semibold leading-none mt-0.5">Chat</span>
                </button>
                <Button data-testid="mobile-reserve"
                    className="h-12 px-7 rounded-xl font-semibold bg-gradient-to-r from-primary to-orange-500 shadow-md shadow-primary/30"
                    onClick={() => (checkIn && checkOut ? handleReserve() : setBookSheet(true))}
                    disabled={reserving}>
                    {checkIn && checkOut ? (instant ? 'Book now' : 'Reserve') : 'Check dates'}
                </Button>
            </div>
            <div className="lg:hidden h-24" />

            <Sheet open={bookSheet} onOpenChange={setBookSheet}>
                <SheetContent side="bottom" className="rounded-t-3xl max-h-[90vh] overflow-y-auto pb-[max(env(safe-area-inset-bottom),24px)]">
                    <SheetHeader className="mb-2 text-left"><SheetTitle>Your trip</SheetTitle></SheetHeader>
                    <BookingPanel {...panelProps} />
                </SheetContent>
            </Sheet>

            <HostChatDialog open={hostChat} onOpenChange={setHostChat} propertyId={property.id || id} />

            <PaymentDialog
                onMessageHost={() => setHostChat(true)}
                open={!!payBooking}
                onOpenChange={(v) => !v && setPayBooking(null)}
                booking={payBooking}
                propertyTitle={property.title}
                image={images[0]}
                instant={instant}
                cancellationPolicy={property.cancellation_policy}
                checkInTime={property.check_in_time}
                checkOutTime={property.check_out_time}
                onPaid={() => { track('booking_paid', { property_id: id, amount: payBooking?.total_price }); navigate('/dashboard'); }}
            />

            <Dialog open={!!reviewGate} onOpenChange={(v) => !v && setReviewGate(null)}>
                <DialogContent className="sm:max-w-md" data-testid="review-gate">
                    <DialogHeader>
                        <DialogTitle>Before your next trip…</DialogTitle>
                        <DialogDescription>How was your stay at <b>{reviewGate?.property_title}</b>? It takes 30 seconds and helps other travellers.</DialogDescription>
                    </DialogHeader>
                    {reviewGate?.property_image && <img src={reviewGate.property_image} alt="" className="w-full h-36 object-cover rounded-2xl" />}
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" className="h-11 rounded-xl" data-testid="review-gate-skip"
                            onClick={() => { sessionStorage.setItem('gobnb_review_gate_skipped', '1'); setReviewGate(null); handleReserve(true); }}>Skip, continue booking</Button>
                        <Button className="h-11 rounded-xl" data-testid="review-gate-rate"
                            onClick={() => { const it = reviewGate; setReviewGate(null); window.dispatchEvent(new CustomEvent('gobnb:review', { detail: it })); }}>Rate my stay</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default PropertyDetails;
