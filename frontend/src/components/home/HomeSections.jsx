import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Search, MapPin, Calendar, Users, ShieldCheck, Zap, BadgeIndianRupee, Headphones,
    Waves, Mountain, Castle, Sailboat, TreePine, Tent, Building2, Sun, ArrowRight, Home,
} from 'lucide-react';

// Popular Indian destinations. Tiles are drawn with gradients + icons (no outside images to load).
export const DESTINATIONS = [
    { name: 'Goa', tag: 'Beaches & villas', icon: Waves, from: '#0ea5e9', to: '#22d3ee' },
    { name: 'Manali', tag: 'Snow & mountains', icon: Mountain, from: '#6366f1', to: '#a5b4fc' },
    { name: 'Jaipur', tag: 'Havelis & forts', icon: Castle, from: '#e07b39', to: '#f59e0b' },
    { name: 'Udaipur', tag: 'City of lakes', icon: Sailboat, from: '#0d9488', to: '#5eead4' },
    { name: 'Coorg', tag: 'Coffee estates', icon: TreePine, from: '#15803d', to: '#86efac' },
    { name: 'Rishikesh', tag: 'Camps & yoga', icon: Tent, from: '#b45309', to: '#fcd34d' },
    { name: 'Mumbai', tag: 'City stays', icon: Building2, from: '#334155', to: '#94a3b8' },
    { name: 'Kerala', tag: 'Backwaters', icon: Sun, from: '#059669', to: '#fde047' },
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
            style={{ background: 'linear-gradient(135deg, #c2410c 0%, #e07b39 45%, #f59e0b 100%)' }}>
            {/* decorative shapes */}
            <svg className="absolute inset-0 w-full h-full opacity-20 pointer-events-none" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 800 400">
                <circle cx="700" cy="60" r="140" fill="white" />
                <circle cx="80" cy="380" r="120" fill="white" />
                <path d="M0 330 L120 250 L210 300 L330 200 L460 290 L560 230 L800 330 L800 400 L0 400 Z" fill="white" />
            </svg>
            <div className="relative px-5 py-8 md:px-12 md:py-14">
                <p className="text-sm md:text-base font-medium text-white/90 mb-2">
                    {firstName ? `Namaste, ${firstName}!` : 'Namaste!'} 🙏
                </p>
                <h1 className="text-3xl md:text-5xl font-bold leading-tight max-w-3xl">
                    Find homestays, villas & resorts across India
                </h1>
                <p className="mt-3 text-white/90 text-base md:text-lg max-w-2xl">
                    Book trusted stays from local hosts. Pay with UPI, get instant confirmation.
                </p>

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
                {DESTINATIONS.map((d) => {
                    const Icon = d.icon;
                    return (
                        <button key={d.name} onClick={() => onPick(d.name)}
                            className="snap-start shrink-0 w-36 md:w-48 h-44 md:h-56 rounded-2xl relative overflow-hidden text-left text-white shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all"
                            style={{ background: `linear-gradient(160deg, ${d.from}, ${d.to})` }}>
                            <Icon className="absolute -right-4 -top-2 h-28 w-28 md:h-36 md:w-36 opacity-25" strokeWidth={1.25} />
                            <span className="absolute bottom-0 left-0 right-0 p-3 md:p-4 bg-gradient-to-t from-black/45 to-transparent">
                                <span className="block text-lg md:text-xl font-bold">{d.name}</span>
                                <span className="block text-xs md:text-sm text-white/90">{d.tag}</span>
                            </span>
                        </button>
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
            {TRUST.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50/60 p-3 md:p-4">
                    <span className="shrink-0 rounded-xl bg-primary/10 p-2"><Icon className="h-5 w-5 text-primary" /></span>
                    <span>
                        <span className="block text-sm font-semibold text-stone-900">{title}</span>
                        <span className="block text-xs text-stone-500">{text}</span>
                    </span>
                </div>
            ))}
        </section>
    );
}

/** Bottom banner that invites owners to list their place (same app, host mode). */
export function HostCta() {
    return (
        <section className="my-12 rounded-3xl overflow-hidden bg-stone-900 text-white grid md:grid-cols-[1.3fr_1fr]" data-testid="host-cta">
            <div className="p-6 md:p-10">
                <p className="text-primary font-semibold text-sm mb-2">GoBnB for hosts</p>
                <h2 className="text-2xl md:text-3xl font-bold leading-tight">Earn from your home, villa or homestay</h2>
                <p className="mt-3 text-white/75 text-sm md:text-base">List for free, choose your price and rules, and get paid to your bank. Switch between travelling and hosting in the same app.</p>
                <Link to="/host-your-home" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-semibold hover:bg-primary/90">
                    Become a host <ArrowRight className="h-4 w-4" />
                </Link>
            </div>
            <div className="hidden md:flex items-center justify-center p-10" style={{ background: 'radial-gradient(circle at 30% 30%, #e07b39 0%, #7c2d12 70%)' }}>
                <Home className="h-40 w-40 text-white/90" strokeWidth={1} />
            </div>
        </section>
    );
}
