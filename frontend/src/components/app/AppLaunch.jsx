// What the Android / iOS app shows when it opens:
// 1. the "Zero commission for hosts" banner (every app launch, once per launch), then
// 2. on the first launch only, a permissions sheet: location, notifications and app analytics.
// On the website nothing is shown (add ?app_launch=1 to the URL to preview it in a browser).
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, MapPin, Bell, BarChart3, Check, ArrowRight } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '../../context/AuthContext';
import { LOGO_URL } from '../../lib/brand';
import { isNativeApp, nativePlatform } from '../../lib/native';
import { getConsent, saveConsent, track } from '../../lib/analytics';
import { pushSupported, enablePush } from '../../lib/push';
import { hostLink } from '../home/HomeSections';

const PERMS_KEY = 'gobnb_perms_asked';
const PROMO_KEY = 'gobnb_promo_seen'; // sessionStorage: once per app launch
const LOC_KEY = 'gobnb_last_location';

const previewOnWeb = () => {
    try {
        if (new URLSearchParams(window.location.search).get('app_launch') === '1') sessionStorage.setItem('gobnb_app_launch_preview', '1');
        return sessionStorage.getItem('gobnb_app_launch_preview') === '1';
    } catch { return false; }
};

export const appLaunchActive = () => isNativeApp || previewOnWeb();
export const permissionsPending = () => appLaunchActive() && !localStorage.getItem(PERMS_KEY);

/** Asks the phone for location and remembers a rough position (about 1 km) for nearby stays and analytics. */
export async function requestLocation() {
    try {
        if (isNativeApp) {
            const { Geolocation } = await import('@capacitor/geolocation');
            let p = await Geolocation.checkPermissions();
            if (p.location !== 'granted' && p.coarseLocation !== 'granted') p = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
            if (p.location !== 'granted' && p.coarseLocation !== 'granted') return 'denied';
            const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
            saveLocation(pos.coords);
            return 'granted';
        }
        if (!navigator.geolocation) return 'unsupported';
        return await new Promise((resolve) => navigator.geolocation.getCurrentPosition(
            (pos) => { saveLocation(pos.coords); resolve('granted'); },
            () => resolve('denied'), { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 }));
    } catch (e) {
        return 'denied';
    }
}

function saveLocation(c) {
    const loc = { lat: Math.round(c.latitude * 100) / 100, lng: Math.round(c.longitude * 100) / 100, t: Date.now() };
    localStorage.setItem(LOC_KEY, JSON.stringify(loc));
    track('app_location', { lat: loc.lat, lng: loc.lng });
}

// ------------------------------------------------------------------ banner

export function ZeroCommissionBanner({ open, onClose }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const go = () => { track('host_cta', { where: 'app_launch_banner' }); onClose(); navigate(hostLink(user)); };
    return (
        <AnimatePresence>
            {open && (
                <motion.div className="fixed inset-0 z-[90] flex items-center justify-center p-5 bg-black/60 backdrop-blur-sm"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} data-testid="zero-commission-banner">
                    <motion.div role="dialog" aria-modal="true" aria-label="Zero commission for hosts"
                        className="relative w-full max-w-sm overflow-hidden rounded-[2rem] text-white shadow-2xl"
                        style={{ background: 'linear-gradient(135deg,#B93A0B 0%,#E2621A 38%,#ED7A1B 60%,#F6A23F 100%)' }}
                        initial={{ scale: 0.85, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 30, opacity: 0 }}
                        transition={{ type: 'spring', damping: 20, stiffness: 240 }} onClick={(e) => e.stopPropagation()}>
                        <span className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
                        <span className="absolute -left-10 -bottom-10 h-36 w-36 rounded-full bg-white/10" />
                        <button onClick={onClose} aria-label="Close" data-testid="zero-commission-close"
                            className="absolute right-3 top-3 z-10 h-9 w-9 rounded-full bg-black/20 flex items-center justify-center"><X className="h-5 w-5" /></button>
                        <div className="relative p-6 pt-5">
                            <div className="flex items-center gap-2">
                                <span className="h-10 w-10 rounded-xl bg-white flex items-center justify-center p-1 ring-2 ring-white/80">
                                    <img src={LOGO_URL} alt="" className="max-h-full max-w-full object-contain" />
                                </span>
                                <span className="font-serif font-extrabold text-2xl">GoBnB</span>
                            </div>
                            <span className="mt-5 inline-block rounded-full bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-orange-700">For property owners</span>
                            <div className="mt-2 flex items-end gap-4">
                                <motion.div className="flex items-start font-black drop-shadow-lg"
                                    initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.15, type: 'spring', damping: 10 }}>
                                    <span className="font-serif leading-[0.85] text-[6.5rem]">0</span>
                                    <span className="font-sans font-extrabold text-[2.4rem] leading-none mt-2 ml-0.5">%</span>
                                </motion.div>
                                <div className="pb-2">
                                    <p className="font-serif font-extrabold text-[1.7rem] leading-[1.05]">Zero<br />Commission</p>
                                </div>
                            </div>
                            <p className="mt-2 text-[15px] font-semibold leading-snug">
                                List your property free. You keep <b className="rounded bg-white/25 px-1">100%</b> of your room price.
                            </p>
                            <div className="mt-4 rounded-2xl bg-white p-4 text-stone-900 shadow-xl">
                                <div className="flex justify-between text-sm font-semibold text-stone-500 py-0.5"><span>Your room price</span><b className="text-stone-900">₹5,000</b></div>
                                <div className="flex justify-between text-sm font-semibold text-stone-500 py-0.5"><span>GoBnB commission</span><b className="text-teal-600">₹0</b></div>
                                <div className="mt-1.5 flex justify-between border-t border-dashed border-stone-200 pt-2 font-extrabold"><span>You get</span><span className="text-orange-500 text-lg">₹5,000</span></div>
                            </div>
                            <button onClick={go} data-testid="zero-commission-cta"
                                className="mt-5 w-full py-3.5 rounded-2xl bg-teal-600 font-extrabold text-base flex items-center justify-center gap-2 shadow-lg shadow-teal-900/30">
                                List your property free <ArrowRight className="h-5 w-5" />
                            </button>
                            <button onClick={onClose} className="mt-2 w-full py-2 text-sm font-semibold text-white/90" data-testid="zero-commission-skip">I'm here to book a stay</button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

// ------------------------------------------------------------------ permissions

export function PermissionsSheet({ open, onDone }) {
    const canPush = pushSupported();
    const [analytics, setAnalytics] = useState(getConsent()?.analytics ?? true);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState({});

    const finish = (asked) => {
        localStorage.setItem(PERMS_KEY, new Date().toISOString());
        if (!getConsent()) saveConsent({ analytics: asked ? analytics : false, marketing: false });
        track('app_permissions', { asked, ...result });
        onDone();
    };

    const allow = async () => {
        setBusy(true);
        if (!getConsent() || getConsent().analytics !== analytics) saveConsent({ analytics, marketing: !!getConsent()?.marketing });
        const out = { location: await requestLocation() };
        setResult((r) => ({ ...r, location: out.location }));
        if (canPush) {
            try { out.notifications = await enablePush(); } catch { out.notifications = 'off'; }
            setResult((r) => ({ ...r, notifications: out.notifications }));
        }
        track('app_permissions', { asked: true, platform: nativePlatform, ...out });
        localStorage.setItem(PERMS_KEY, new Date().toISOString());
        setBusy(false);
        onDone();
    };

    const rows = [
        { key: 'location', icon: MapPin, title: 'Location', text: 'Show stays near you and the distance to each one.' },
        canPush && { key: 'notifications', icon: Bell, title: 'Notifications', text: 'Booking confirmations, host replies and check-in reminders.' },
    ].filter(Boolean);

    return (
        <AnimatePresence>
            {open && (
                <motion.div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/50"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-testid="permissions-sheet">
                    <motion.div role="dialog" aria-modal="true" aria-label="App permissions"
                        className="w-full sm:max-w-md bg-white rounded-t-[2rem] sm:rounded-[2rem] p-6 shadow-2xl"
                        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
                        initial={{ y: 400 }} animate={{ y: 0 }} exit={{ y: 400 }} transition={{ type: 'spring', damping: 26, stiffness: 260 }}>
                        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-stone-200 sm:hidden" />
                        <h2 className="text-2xl font-bold text-stone-900">Get the best of GoBnB</h2>
                        <p className="mt-1 text-sm text-stone-500">Your phone will ask you to allow these. You can change them any time in your phone settings.</p>
                        <div className="mt-5 space-y-4">
                            {rows.map(({ key, icon: Icon, title, text }) => (
                                <div key={key} className="flex items-start gap-3">
                                    <span className="h-11 w-11 shrink-0 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center"><Icon className="h-5 w-5" /></span>
                                    <div className="flex-1"><p className="font-semibold text-stone-900 flex items-center gap-2">{title}{result[key] === 'granted' || result[key] === 'on' ? <Check className="h-4 w-4 text-emerald-600" /> : null}</p>
                                        <p className="text-sm text-stone-500">{text}</p></div>
                                </div>
                            ))}
                            <label className="flex items-start gap-3">
                                <span className="h-11 w-11 shrink-0 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center"><BarChart3 className="h-5 w-5" /></span>
                                <span className="flex-1"><span className="block font-semibold text-stone-900">App usage analytics</span>
                                    <span className="block text-sm text-stone-500">Screens you open and searches you make, so we can improve GoBnB. Never sold.</span></span>
                                <Switch checked={analytics} onCheckedChange={setAnalytics} aria-label="App usage analytics" data-testid="perm-analytics" />
                            </label>
                        </div>
                        <button onClick={allow} disabled={busy} data-testid="permissions-continue"
                            className="mt-6 w-full h-14 rounded-2xl bg-stone-900 text-white font-semibold text-base disabled:opacity-60">
                            {busy ? 'Please wait…' : 'Continue'}
                        </button>
                        <button onClick={() => finish(false)} disabled={busy} className="mt-2 w-full py-2 text-sm font-semibold text-stone-500" data-testid="permissions-later">Not now</button>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

// ------------------------------------------------------------------ launcher

export default function AppLaunch() {
    const { user, loading } = useAuth();
    const { pathname } = useLocation();
    const [step, setStep] = useState(''); // '' | 'promo' | 'perms' | 'done'
    const active = appLaunchActive();
    const blockedPath = pathname.startsWith('/super-admin') || pathname.startsWith('/admin');

    useEffect(() => {
        if (!active || loading || step || blockedPath) return undefined;
        const isHostOrAdmin = user && ['host', 'super_admin', 'admin', 'sub_admin'].includes(user.role);
        const t = setTimeout(() => {
            if (!isHostOrAdmin && !sessionStorage.getItem(PROMO_KEY)) {
                sessionStorage.setItem(PROMO_KEY, '1');
                track('app_launch_banner');
                setStep('promo');
            } else setStep(permissionsPending() ? 'perms' : 'done');
        }, 700);
        return () => clearTimeout(t);
    }, [active, loading, step, blockedPath, user]);

    if (!active) return null;
    return (
        <>
            <ZeroCommissionBanner open={step === 'promo'} onClose={() => setStep(permissionsPending() ? 'perms' : 'done')} />
            <PermissionsSheet open={step === 'perms'} onDone={() => { setStep('done'); window.dispatchEvent(new Event('gobnb:permissions-done')); }} />
        </>
    );
}
