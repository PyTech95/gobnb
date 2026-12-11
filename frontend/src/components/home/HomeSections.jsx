import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Search, MapPin, Calendar, Users, ShieldCheck, Zap, BadgeIndianRupee, Headphones,
    Waves, Mountain, Castle, Sailboat, TreePine, Tent, Building2, Sun, ArrowRight, Home,
    Star, BadgePercent, Link2, CalendarSync, Wallet, Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { track } from '../../lib/analytics';

const ROTATING = ['homestays', 'villas', 'resorts', 'treehouses', 'beach huts'];

/** Where "Host your property" should go for this user. */
export const hostLink = (user) => (user && ['host', 'super_admin'].includes(user.role) ? '/host/dashboard?list=1' : user ? '/host-your-home' : '/login?role=host&mode=register');

/** Eye-catching button used in headers. */
export function HostButton({ className = '', compact = false }) {
    const { user } = useAuth();
    return (
        <Link to={hostLink(user)} onClick={() => track('host_cta', { where: 'header' })} data-testid="host-your-property"
            className={`group relative inline-flex items-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-emerald-600 to-lime-500 text-white font-semibold shadow-md shadow-emerald-200 hover:shadow-lg transition-shadow ${compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'} ${className}`}>
            <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/40 to-transparent" />
            <Building2 className="h-4 w-4 relative" />
            <span className="relative">Host your property</span>
            <span className="relative rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-bold tracking-wide">0% COMMISSION</span>
        </Link>
    );
}

/** Slim green strip: list your property free. */
export function HostStrip() {
    const { user } = useAuth();
    if (user && ['host', 'super_admin'].includes(user.role)) return null;
    return (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-5">
            <Link to={hostLink(user)} onClick={() => track('host_cta', { where: 'strip' })} data-testid="host-strip"
                className="relative flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-700 via-emerald-600 to-lime-500 p-3 pr-4 text-white">
                <motion.span className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                    animate={{ x: ['-120%', '520%'] }} transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', repeatDelay: 1.5 }} />
                <span className="relative rounded-xl bg-white/20 p-2"><BadgePercent className="h-5 w-5" /></span>
                <span className="relative flex-1 min-w-0">
                    <span className="block font-bold text-sm sm:text-base">Own a home, villa or hotel? Host it with 0% commission</span>
                    <span className="block text-xs text-white/85">Listing is free · keep 100% of your price · import from Airbnb / MakeMyTrip</span>
                </span>
                <ArrowRight className="relative h-5 w-5 shrink-0" />
            </Link>
        </motion.div>
    );
}

// Popular Indian destinations. Free-licence Unsplash photos; if a photo can't load, the gradient + icon tile shows instead.
const destPhoto = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=500&h=600&q=70`;
export const DESTINATIONS = [
    { name: 'Goa', photo: 'photo-1512343879784-a960bf40e7f2', tag: 'Beaches & villas', icon: Waves, from: '#0ea5e9', to: '#22d3ee' },
    { name: 'Manali', photo: 'photo-1712388430474-ace0c16051e2', tag: 'Snow & mountains', icon: Mountain, from: '#6366f1', to: '#a5b4fc' },
    { name: 'Jaipur', photo: 'photo-1477587458883-47145ed94245', tag: 'Havelis & forts', icon: Castle, from: '#e07b39', to: '#f59e0b' },
    { name: 'Udaipur', photo: 'photo-1589901164570-f9de6556e1c1', tag: 'City of lakes', icon: Sailboat, from: '#0d9488', to: '#5eead4' },
    { name: 'Coorg', photo: 'photo-1560357647-62a43d9897bb', tag: 'Coffee estates', icon: TreePine, from: '#15803d', to: '#86efac' },
    { name: 'Rishikesh', photo: 'photo-1720819029162-8500607ae232', tag: 'Camps & yoga', icon: Tent, from: '#b45309', to: '#fcd34d' },
    { name: 'Mumbai', photo: 'photo-1569758267239-d08deb78bb1a', tag: 'City stays', icon: Building2, from: '#334155', to: '#94a3b8' },
    { name: 'Kerala', photo: 'photo-1602216056096-3b40cc0c9944', tag: 'Backwaters', icon: Sun, from: '#059669', to: '#fde047' },
];

const TRUST = [
    { icon: ShieldCheck, title: 'Verified stays', text: 'Every listing is checked by our team' },
    { icon: Zap, title: 'Instant Book', text: 'Confirmed as soon as you pay' },
    { icon: BadgeIndianRupee, title: 'UPI, cards, netbanking', text: 'Secure payments by Razorpay' },
    { icon: Headphones, title: 'Help when you need it', text: 'Chat with host and support' },
];

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Big welcome banner with the search card (MakeMyTrip-style on desktop).
 * On phones pass `onOpenSearch` to open the full-screen search sheet instead of the inline form.
 */
export function HomeHero({ onSearch, onOpenSearch, firstName }) {
    const [f, setF] = useState({ location: '', check_in: '', check_out: '', guests: '' });
    const submit = (e) => { e.preventDefault(); onSearch?.({ ...f, location: f.location.trim() }); };

    return (
        <section className="relative overflow-hidden rounded-3xl text-white mb-8" data-testid="home-hero"
            style={{ background: 'linear-gradient(135deg, #9a3412 0%, #ea580c 40%, #f59e0b 100%)' }}>
            {/* animated light blobs */}
            <motion.div aria-hidden className="absolute -top-24 -right-16 h-80 w-80 rounded-full bg-amber-300/40 blur-3xl"
                animate={{ x: [0, -40, 0], y: [0, 30, 0] }} transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }} />
            <motion.div aria-hidden className="absolute -bottom-32 left-10 h-96 w-96 rounded-full bg-rose-500/30 blur-3xl"
                animate={{ x: [0, 50, 0], y: [0, -20, 0] }} transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }} />
            <svg className="absolute bottom-0 inset-x-0 w-full h-32 opacity-20 pointer-events-none" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 800 120">
                <path d="M0 90 L120 30 L210 70 L330 0 L460 60 L560 20 L800 90 L800 120 L0 120 Z" fill="white" />
            </svg>
            {/* floating proof cards (desktop) */}
            <motion.div className="hidden xl:flex absolute right-12 top-12 items-center gap-2 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 px-4 py-3"
                animate={{ y: [0, -10, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}>
                <Star className="h-5 w-5 fill-amber-300 text-amber-300" /><span className="text-sm font-semibold">Guest favourites, 4.7+ rated</span>
            </motion.div>
            <motion.div className="hidden xl:flex absolute right-40 top-32 items-center gap-2 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 px-4 py-3"
                animate={{ y: [0, 10, 0] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}>
                <Zap className="h-5 w-5 text-yellow-200" /><span className="text-sm font-semibold">Instant Book · UPI</span>
            </motion.div>
            <div className="relative px-5 py-8 md:px-12 md:py-14">
                <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-sm md:text-base font-medium text-white/90 mb-2">
                    {firstName ? `Namaste, ${firstName}!` : 'Namaste!'} 🙏
                </motion.p>
                <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="text-3xl md:text-5xl font-bold leading-tight max-w-3xl">
                    Find <RotatingWord /><br />across India
                </motion.h1>
                <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="mt-3 text-white/90 text-base md:text-lg max-w-2xl">
                    Book trusted stays from local hosts. Pay with UPI, get instant confirmation.
                </motion.p>

                {onOpenSearch ? (
                    <button onClick={onOpenSearch} data-testid="hero-search-open"
                        className="mt-6 w-full flex items-center gap-3 bg-white text-stone-900 rounded-2xl px-4 py-4 shadow-xl text-left">
                        <span className="bg-primary rounded-full p-2.5"><Search className="h-5 w-5 text-white" /></span>
                        <span className="min-w-0">
                            <span className="block font-semibold">Where do you want to go?</span>
                            <span className="block text-xs text-stone-500 truncate">Destination · Dates · Guests</span>
                        </span>
                    </button>
                ) : (
                    <form onSubmit={submit} data-testid="hero-search"
                        className="mt-8 bg-white text-stone-900 rounded-2xl shadow-2xl p-2 grid grid-cols-1 md:grid-cols-[1.4fr_1fr_1fr_0.9fr_auto] gap-1 max-w-5xl">
                        <label className="px-4 py-3 rounded-xl hover:bg-stone-50">
                            <span className="flex items-center gap-1 text-xs font-bold text-stone-700"><MapPin className="h-3.5 w-3.5" />Where</span>
                            <input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })}
                                placeholder="Goa, Manali, Jaipur…" className="w-full bg-transparent text-base focus:outline-none placeholder:text-stone-400" />
                        </label>
                        <label className="px-4 py-3 rounded-xl hover:bg-stone-50">
                            <span className="flex items-center gap-1 text-xs font-bold text-stone-700"><Calendar className="h-3.5 w-3.5" />Check in</span>
                            <input type="date" min={today()} value={f.check_in} onChange={(e) => setF({ ...f, check_in: e.target.value })}
                                className="w-full bg-transparent text-sm focus:outline-none" />
                        </label>
                        <label className="px-4 py-3 rounded-xl hover:bg-stone-50">
                            <span className="flex items-center gap-1 text-xs font-bold text-stone-700"><Calendar className="h-3.5 w-3.5" />Check out</span>
                            <input type="date" min={f.check_in || today()} value={f.check_out} onChange={(e) => setF({ ...f, check_out: e.target.value })}
                                className="w-full bg-transparent text-sm focus:outline-none" />
                        </label>
                        <label className="px-4 py-3 rounded-xl hover:bg-stone-50">
                            <span className="flex items-center gap-1 text-xs font-bold text-stone-700"><Users className="h-3.5 w-3.5" />Guests</span>
                            <select value={f.guests} onChange={(e) => setF({ ...f, guests: e.target.value })} className="w-full bg-transparent text-sm focus:outline-none">
                                <option value="">Add guests</option>
                                {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n} guest{n > 1 ? 's' : ''}</option>)}
                            </select>
                        </label>
                        <button type="submit" className="m-1 rounded-xl bg-primary hover:bg-primary/90 text-white font-semibold px-8 py-3 flex items-center justify-center gap-2">
                            <Search className="h-5 w-5" />Search
                        </button>
                    </form>
                )}
            </div>
        </section>
    );
}

function RotatingWord() {
    const [i, setI] = useState(0);
    useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % ROTATING.length), 2200); return () => clearInterval(t); }, []);
    return (
        <span className="relative inline-block text-amber-200">
            <AnimatePresence mode="wait">
                <motion.span key={ROTATING[i]} initial={{ y: '60%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-60%', opacity: 0 }} transition={{ duration: 0.35 }}>
                    {ROTATING[i]}
                </motion.span>
            </AnimatePresence>
        </span>
    );
}

/** Horizontal row of destination tiles; tapping one searches that place. */
export function PopularDestinations({ onPick }) {
    return (
        <section className="mb-10" data-testid="popular-destinations">
            <div className="flex items-end justify-between mb-4">
                <div>
                    <h2 className="text-xl md:text-2xl font-bold text-stone-900">Popular destinations</h2>
                    <p className="text-sm text-stone-500">Handpicked places travellers love right now</p>
                </div>
            </div>
            <div className="flex gap-3 md:gap-4 overflow-x-auto scrollbar-hide pb-2 -mx-1 px-1 snap-x">
                {DESTINATIONS.map((d, n) => {
                    const Icon = d.icon;
                    return (
                        <motion.button key={d.name} onClick={() => onPick(d.name)}
                            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: n * 0.05 }}
                            whileHover={{ y: -4 }}
                            className="group snap-start shrink-0 w-36 md:w-48 h-44 md:h-56 rounded-2xl relative overflow-hidden text-left text-white shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all"
                            style={{ background: `linear-gradient(160deg, ${d.from}, ${d.to})` }}>
                            <Icon className="absolute -right-4 -top-2 h-28 w-28 md:h-36 md:w-36 opacity-25" strokeWidth={1.25} />
                            {d.photo && <img src={destPhoto(d.photo)} alt={d.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                            <span className="absolute bottom-0 left-0 right-0 p-3 md:p-4 bg-gradient-to-t from-black/70 via-black/25 to-transparent">
                                <span className="block text-lg md:text-xl font-bold">{d.name}</span>
                                <span className="block text-xs md:text-sm text-white/90">{d.tag}</span>
                            </span>
                        </motion.button>
                    );
                })}
            </div>
        </section>
    );
}

/** Four reasons to book on GoBnB. */
export function TrustStrip() {
    return (
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-10" data-testid="trust-strip">
            {TRUST.map(({ icon: Icon, title, text }, n) => (
                <motion.div key={title} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: n * 0.07 }}
                    className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50/60 p-3 md:p-4">
                    <span className="shrink-0 rounded-xl bg-primary/10 p-2"><Icon className="h-5 w-5 text-primary" /></span>
                    <span>
                        <span className="block text-sm font-semibold text-stone-900">{title}</span>
                        <span className="block text-xs text-stone-500">{text}</span>
                    </span>
                </motion.div>
            ))}
        </section>
    );
}

/** Big "host with 0% commission" section on the home page. */
export function HostCta() {
    const { user } = useAuth();
    const steps = [
        { icon: Link2, t: 'Paste your OTA link', d: 'Import title, photos and amenities from Airbnb, MakeMyTrip, Booking.com' },
        { icon: CalendarSync, t: 'Sync calendars', d: 'iCal sync blocks dates booked elsewhere, so no double bookings' },
        { icon: Wallet, t: 'Get paid in full', d: '0% commission. Payout to your bank or UPI after check-in' },
    ];
    return (
        <section className="my-12 rounded-3xl overflow-hidden bg-stone-950 text-white relative" data-testid="host-cta">
            <motion.div aria-hidden className="absolute -right-20 -top-20 h-80 w-80 rounded-full bg-emerald-500/30 blur-3xl"
                animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 8, repeat: Infinity }} />
            <div className="relative grid lg:grid-cols-[1.2fr_1fr] gap-8 p-6 md:p-10">
                <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 text-emerald-300 px-3 py-1 text-xs font-bold tracking-wide">
                        <Sparkles className="h-3.5 w-3.5" />GOBNB FOR HOSTS
                    </span>
                    <h2 className="text-3xl md:text-4xl font-bold leading-tight mt-4">Host your property with <span className="text-lime-300">0% commission</span>. It's free.</h2>
                    <p className="mt-3 text-white/70 text-sm md:text-base max-w-xl">Homestays, villas, resorts and hotels. You keep 100% of your room price; guests pay a small service fee.</p>
                    <div className="mt-6 grid sm:grid-cols-3 gap-3">
                        {steps.map(({ icon: Icon, t, d }, n) => (
                            <motion.div key={t} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: n * 0.1 }}
                                className="rounded-2xl bg-white/5 border border-white/10 p-4">
                                <Icon className="h-5 w-5 text-lime-300" />
                                <p className="font-semibold mt-2 text-sm">{t}</p>
                                <p className="text-xs text-white/60 mt-1">{d}</p>
                            </motion.div>
                        ))}
                    </div>
                    <div className="mt-6 flex flex-wrap gap-3">
                        <Link to={hostLink(user)} onClick={() => track('host_cta', { where: 'home_section' })} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 px-6 py-3 font-semibold text-stone-950 hover:opacity-95" data-testid="host-cta-button">
                            List your property free <ArrowRight className="h-4 w-4" />
                        </Link>
                        <Link to="/host-your-home" className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-6 py-3 font-semibold hover:bg-white/5">How it works</Link>
                    </div>
                </div>
                <div className="rounded-3xl bg-white/5 border border-white/10 p-6 self-center">
                    <p className="text-sm text-white/70">On a ₹10,000 booking you receive</p>
                    {[
                        { label: 'Typical OTA (15-25% commission)', pct: 80, amt: '₹7,500 - ₹8,500', cls: 'bg-white/30' },
                        { label: 'GoBnB (0% commission)', pct: 100, amt: '₹10,000', cls: 'bg-gradient-to-r from-emerald-400 to-lime-300' },
                    ].map((r, n) => (
                        <div key={r.label} className="mt-4">
                            <div className="flex justify-between text-sm"><span className="text-white/80">{r.label}</span><span className="font-bold">{r.amt}</span></div>
                            <div className="h-3 rounded-full bg-white/10 mt-2 overflow-hidden">
                                <motion.div className={`h-full rounded-full ${r.cls}`} initial={{ width: 0 }} whileInView={{ width: `${r.pct}%` }} viewport={{ once: true }} transition={{ duration: 1.1, delay: 0.2 + n * 0.25 }} />
                            </div>
                        </div>
                    ))}
                    <p className="mt-5 text-xs text-white/50">GoBnB earns from the guest service fee shown at checkout, not from hosts.</p>
                </div>
            </div>
        </section>
    );
}
