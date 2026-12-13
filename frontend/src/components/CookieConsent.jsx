import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Cookie, ShieldCheck, X } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { getConsent, saveConsent, track } from '../lib/analytics';
import { useAuth } from '../context/AuthContext';
import { permissionsPending } from './app/AppLaunch';

/** Records a page view on every route change, and links the visitor to the signed-in user. */
export const RouteTracker = () => {
    const { pathname, search } = useLocation();
    const { user } = useAuth();
    useEffect(() => { track('page_view'); }, [pathname, search]);
    useEffect(() => { if (user?.id) track('identify', { role: user.role }); }, [user?.id, user?.role]);
    return null;
};

export const openCookieSettings = () => window.dispatchEvent(new Event('gobnb:cookie-settings'));

/** Cookie banner (DPDP/GDPR style): Accept all, Only necessary, or choose. */
const CookieConsent = () => {
    const [show, setShow] = useState(false);
    const [custom, setCustom] = useState(false);
    const [prefs, setPrefs] = useState({ analytics: true, marketing: false });
    const { pathname } = useLocation();

    useEffect(() => {
        // In the app the first-launch permissions sheet asks about analytics instead.
        const check = () => setShow(!getConsent() && !permissionsPending());
        const t = setTimeout(check, 1200);
        window.addEventListener('gobnb:permissions-done', check);
        const open = () => { const c = getConsent(); if (c) setPrefs({ analytics: c.analytics, marketing: c.marketing }); setCustom(true); setShow(true); };
        window.addEventListener('gobnb:cookie-settings', open);
        return () => { clearTimeout(t); window.removeEventListener('gobnb:cookie-settings', open); window.removeEventListener('gobnb:permissions-done', check); };
    }, []);

    if (pathname.startsWith('/super-admin') || pathname.startsWith('/welcome')) return null;
    const done = (c) => { saveConsent(c); setShow(false); setCustom(false); };

    return (
        <AnimatePresence>
            {show && (
                <motion.div initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }}
                    transition={{ type: 'spring', damping: 24, stiffness: 260 }}
                    className="fixed z-[70] left-3 right-3 bottom-3 sm:left-6 sm:right-auto sm:bottom-6 sm:max-w-md"
                    style={{ marginBottom: 'env(safe-area-inset-bottom)' }} data-testid="cookie-banner">
                    <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-stone-200 p-4 sm:p-5">
                        <div className="flex items-start gap-3">
                            <span className="hidden sm:block shrink-0 rounded-2xl bg-amber-100 p-2.5"><Cookie className="h-6 w-6 text-amber-600" /></span>
                            <div className="flex-1 min-w-0">
                                <p className="font-bold text-stone-900">We value your privacy</p>
                                <p className="text-xs sm:text-sm text-stone-600 mt-1">
                                    We use necessary cookies to keep you signed in. With your OK we also use analytics cookies to improve GoBnB. <Link to="/privacy#cookies" className="underline">Cookie policy</Link>
                                </p>
                            </div>
                            {custom && <button aria-label="Close" onClick={() => { if (getConsent()) setShow(false); setCustom(false); }} className="p-1 text-stone-400"><X className="h-4 w-4" /></button>}
                        </div>
                        {custom && (
                            <div className="mt-4 space-y-3 rounded-2xl bg-stone-50 p-3">
                                {[
                                    ['necessary', 'Necessary', 'Sign-in, security, your bookings. Always on.', true],
                                    ['analytics', 'Analytics', 'Pages visited, searches, device type. Helps us improve GoBnB.', false],
                                    ['marketing', 'Marketing', 'Measure ads and show relevant offers.', false],
                                ].map(([k, t, d, locked]) => (
                                    <label key={k} className="flex items-center justify-between gap-3">
                                        <span><span className="block text-sm font-semibold text-stone-900">{t}</span><span className="block text-xs text-stone-500">{d}</span></span>
                                        <Switch checked={locked || prefs[k]} disabled={locked} onCheckedChange={(v) => setPrefs({ ...prefs, [k]: v })} data-testid={`consent-${k}`} />
                                    </label>
                                ))}
                            </div>
                        )}
                        <div className="mt-4 grid grid-cols-2 gap-2">
                            {custom ? (
                                <>
                                    <button onClick={() => done(prefs)} className="h-11 rounded-xl border border-stone-300 font-semibold text-sm hover:bg-stone-50" data-testid="consent-save">Save choices</button>
                                    <button onClick={() => done({ analytics: true, marketing: true })} className="h-11 rounded-xl bg-stone-900 text-white font-semibold text-sm">Accept all</button>
                                </>
                            ) : (
                                <>
                                    <button onClick={() => done({ analytics: false, marketing: false })} className="h-11 rounded-xl border border-stone-300 font-semibold text-sm hover:bg-stone-50" data-testid="consent-necessary">Only necessary</button>
                                    <button onClick={() => done({ analytics: true, marketing: true })} className="h-11 rounded-xl bg-stone-900 text-white font-semibold text-sm hover:bg-stone-800" data-testid="consent-accept">Accept all</button>
                                </>
                            )}
                        </div>
                        {!custom && <button onClick={() => setCustom(true)} className="mt-2 w-full text-xs text-stone-500 flex items-center justify-center gap-1 py-1"><ShieldCheck className="h-3.5 w-3.5" />Choose what to allow</button>}
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default CookieConsent;
