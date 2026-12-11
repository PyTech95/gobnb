import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, Mail, Smartphone, Sparkles, ShieldCheck, Zap, BadgePercent } from 'lucide-react';
import { LOGO_URL } from '../../lib/brand';
import { track } from '../../lib/analytics';

const SLIDES = [
    { title: 'Stays you\'ll love, across India', text: 'Homestays, villas and resorts from trusted local hosts.', icon: Sparkles, from: '#f97316', to: '#fbbf24' },
    { title: 'Book in seconds', text: 'Pay with UPI or card. Instant Book stays are confirmed right away.', icon: Zap, from: '#0ea5e9', to: '#22d3ee' },
    { title: 'Host with 0% commission', text: 'List your property free and keep 100% of your room price.', icon: BadgePercent, from: '#059669', to: '#84cc16' },
];

/** First screen of the Android / iOS app: sign in or sign up before anything else. */
const AppWelcome = () => {
    const navigate = useNavigate();
    const [i, setI] = useState(0);
    useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 3500); return () => clearInterval(t); }, []);
    useEffect(() => { track('app_welcome'); }, []);
    const s = SLIDES[i];
    const Icon = s.icon;
    const go = (path) => { sessionStorage.setItem('gobnb_welcome_done', '1'); navigate(path); };

    return (
        <div className="min-h-[100dvh] flex flex-col bg-white overflow-hidden" data-testid="app-welcome">
            <div className="safe-area-top" />
            <div className="relative flex-1 flex flex-col">
                <motion.div className="absolute inset-0" animate={{ background: `radial-gradient(120% 70% at 50% 0%, ${s.from}33 0%, #ffffff 60%)` }} transition={{ duration: 0.8 }} />
                <div className="relative flex justify-center pt-6"><img src={LOGO_URL} alt="GoBnB" className="h-14" /></div>
                <div className="relative flex-1 flex flex-col items-center justify-center px-8 text-center">
                    <AnimatePresence mode="wait">
                        <motion.div key={i} initial={{ opacity: 0, y: 24, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -24 }} transition={{ duration: 0.45 }}>
                            <motion.div className="mx-auto mb-8 h-40 w-40 rounded-[2.5rem] flex items-center justify-center shadow-2xl"
                                style={{ background: `linear-gradient(135deg, ${s.from}, ${s.to})` }}
                                animate={{ rotate: [0, -4, 4, 0], y: [0, -8, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}>
                                <Icon className="h-20 w-20 text-white" strokeWidth={1.5} />
                            </motion.div>
                            <h1 className="text-3xl font-bold text-stone-900 leading-tight">{s.title}</h1>
                            <p className="mt-3 text-stone-500 text-base">{s.text}</p>
                        </motion.div>
                    </AnimatePresence>
                    <div className="flex gap-2 mt-8">
                        {SLIDES.map((_, n) => (
                            <button key={n} onClick={() => setI(n)} aria-label={`Slide ${n + 1}`} className="p-1 flex items-center">
                                <span className={`block h-2 rounded-full transition-all ${n === i ? 'w-8 bg-stone-900' : 'w-2 bg-stone-300'}`} />
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}
                className="px-5 pb-6 pt-4 space-y-3 bg-white" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
                <button onClick={() => go('/login?method=otp')} className="w-full h-14 rounded-2xl bg-stone-900 text-white font-semibold text-base flex items-center justify-center gap-2" data-testid="welcome-phone">
                    <Smartphone className="h-5 w-5" />Continue with mobile number
                </button>
                <button onClick={() => go('/login?method=email')} className="w-full h-14 rounded-2xl border-2 border-stone-200 font-semibold text-base flex items-center justify-center gap-2" data-testid="welcome-email">
                    <Mail className="h-5 w-5" />Continue with email
                </button>
                <button onClick={() => go('/login?role=host&mode=register')} className="w-full h-14 rounded-2xl bg-gradient-to-r from-emerald-600 to-lime-500 text-white font-semibold text-base flex items-center justify-center gap-2 shadow-lg shadow-emerald-200" data-testid="welcome-host">
                    <Building2 className="h-5 w-5" />List your property · 0% commission
                </button>
                <div className="flex items-center justify-between pt-1 text-sm">
                    <span className="flex items-center gap-1 text-stone-400"><ShieldCheck className="h-4 w-4" />Secure sign in</span>
                    <button onClick={() => go('/explore')} className="font-semibold text-stone-600 underline underline-offset-4" data-testid="welcome-skip">Explore first</button>
                </div>
                <p className="text-[11px] text-center text-stone-400">By continuing you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>
            </motion.div>
        </div>
    );
};

export default AppWelcome;
