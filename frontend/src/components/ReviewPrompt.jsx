import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Star, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import ReviewDialog from './features/ReviewDialog';

const SESSION_KEY = 'gobnb_review_prompted';

export const fetchPendingReviews = async () => {
    try { return (await api.get('/reviews/pending')).data.items || []; } catch { return []; }
};

/**
 * "How was your stay?" card shown after check-out (once per visit), or when the user
 * opens a review link from the email (?review=<booking id>).
 * Other screens can open it with: window.dispatchEvent(new CustomEvent('gobnb:review', { detail: pendingItem }))
 */
const ReviewPrompt = () => {
    const { user } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [item, setItem] = useState(null);
    const [open, setOpen] = useState(false);
    const [stars, setStars] = useState(0);

    const showFor = useCallback((it) => { setItem(it); setStars(0); }, []);

    useEffect(() => {
        if (!user || ['super_admin', 'admin'].includes(user.role)) return undefined;
        const wanted = new URLSearchParams(location.search).get('review');
        if (!wanted && sessionStorage.getItem(SESSION_KEY)) return undefined;
        let cancelled = false;
        const t = setTimeout(async () => {
            const items = await fetchPendingReviews();
            if (cancelled || !items.length) return;
            const pick = items.find((i) => i.booking_id === wanted) || (!wanted ? items[0] : null);
            if (pick) {
                sessionStorage.setItem(SESSION_KEY, '1');
                showFor(pick);
                if (wanted) setOpen(true);
            }
        }, wanted ? 300 : 2500);
        return () => { cancelled = true; clearTimeout(t); };
        // eslint-disable-next-line
    }, [user?.id, location.search]);

    useEffect(() => {
        const h = (e) => { if (e.detail) { showFor(e.detail); setOpen(true); } };
        window.addEventListener('gobnb:review', h);
        return () => window.removeEventListener('gobnb:review', h);
    }, [showFor]);

    const later = async () => {
        if (item) api.post(`/reviews/pending/${item.booking_id}/later`).catch(() => {});
        setItem(null);
    };
    const clearParam = () => {
        const p = new URLSearchParams(location.search);
        if (p.has('review')) { p.delete('review'); navigate({ search: p.toString() }, { replace: true }); }
    };

    if (!item) return null;
    return (
        <>
            <AnimatePresence>
                {!open && (
                    <motion.div initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 40 }}
                        className="fixed z-[65] inset-x-3 bottom-24 sm:inset-x-auto sm:right-6 sm:bottom-24 sm:w-[380px]" data-testid="review-prompt">
                        <div className="rounded-3xl bg-white shadow-2xl border border-stone-200 overflow-hidden">
                            <div className="flex gap-3 p-4">
                                {item.property_image
                                    ? <img src={item.property_image} alt="" className="h-16 w-16 rounded-2xl object-cover" />
                                    : <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-orange-400 to-amber-300" />}
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs font-semibold text-primary">Your stay is over</p>
                                    <p className="font-bold text-stone-900 leading-snug">How was {item.property_title}?</p>
                                    <p className="text-xs text-stone-500">{item.check_in} → {item.check_out}</p>
                                </div>
                                <button onClick={later} aria-label="Later" className="self-start p-1 text-stone-400 hover:text-stone-700"><X className="h-4 w-4" /></button>
                            </div>
                            <div className="flex items-center justify-center gap-2 pb-3">
                                {[1, 2, 3, 4, 5].map((n) => (
                                    <motion.button key={n} whileHover={{ scale: 1.2 }} whileTap={{ scale: 0.9 }} aria-label={`${n} stars`}
                                        onClick={() => { setStars(n); setOpen(true); }} data-testid={`prompt-star-${n}`}>
                                        <Star className={`h-9 w-9 ${n <= stars ? 'fill-amber-400 text-amber-400' : 'text-stone-300'}`} />
                                    </motion.button>
                                ))}
                            </div>
                            <div className="grid grid-cols-2 border-t border-stone-100 text-sm font-semibold">
                                <button onClick={later} className="py-3 text-stone-500 hover:bg-stone-50">Remind me later</button>
                                <button onClick={() => setOpen(true)} className="py-3 text-primary hover:bg-orange-50 border-l border-stone-100">Write review</button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
            <ReviewDialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) clearParam(); }}
                booking={{ id: item.booking_id, property_name: item.property_title }} initialRating={stars}
                onDone={() => { setItem(null); clearParam(); window.dispatchEvent(new Event('gobnb:review-done')); }} />
        </>
    );
};

export default ReviewPrompt;
