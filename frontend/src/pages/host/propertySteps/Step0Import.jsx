import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link2, ClipboardPaste, PlayCircle, Loader2, CheckCircle2, AlertTriangle, Sparkles, PenLine, X, Pause, Play, CalendarSync, ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { api, errorMessage } from '../../../lib/api';
import { track } from '../../../lib/analytics';

const OTAS = [
    { name: 'Airbnb', color: '#FF385C', example: 'https://www.airbnb.co.in/rooms/12345678' },
    { name: 'MakeMyTrip', color: '#0B5ED7', example: 'https://www.makemytrip.com/hotels/...' },
    { name: 'Goibibo', color: '#EF6614', example: 'https://www.goibibo.com/hotels/...' },
    { name: 'Booking.com', color: '#003580', example: 'https://www.booking.com/hotel/in/...' },
    { name: 'Agoda', color: '#5C2D91', example: 'https://www.agoda.com/...' },
];

const FIELD_NAMES = {
    title: 'Title', description: 'Description', property_type: 'Property type', address: 'Address', city: 'City', state: 'State',
    pincode: 'Pincode', max_guests: 'Guests', bedrooms: 'Bedrooms', bathrooms: 'Bathrooms', price_per_night: 'Price', amenities: 'Amenities', images: 'Photos',
};

// ---------------------------------------------------------------- explainer "video"
const SCENES = [
    { t: '1. Open your listing', d: 'Open your property page on Airbnb, MakeMyTrip, Goibibo or Booking.com.', mock: 'browser' },
    { t: '2. Copy the link', d: 'Tap Share → Copy link (app), or copy the address bar (website).', mock: 'copy' },
    { t: '3. Paste it on GoBnB', d: 'Paste the link here and tap Import. We fill title, photos, amenities and more.', mock: 'paste' },
    { t: '4. Check & complete', d: 'Review each step, add your exact address and price. Nothing goes live until you submit.', mock: 'review' },
    { t: '5. Sync your calendar', d: 'Paste your OTA calendar (iCal) link in Calendar sync. Booked dates block automatically, both ways.', mock: 'sync' },
];
const SCENE_MS = 4200;

function SceneMock({ kind }) {
    if (kind === 'browser' || kind === 'copy') return (
        <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl overflow-hidden text-left">
            <div className="flex items-center gap-1.5 px-3 py-2 bg-stone-100">
                {['bg-red-400', 'bg-amber-400', 'bg-green-400'].map((c) => <span key={c} className={`h-2.5 w-2.5 rounded-full ${c}`} />)}
                <motion.span className={`ml-2 flex-1 rounded-md px-2 py-1 text-[10px] font-mono truncate ${kind === 'copy' ? 'bg-sky-200 text-sky-900' : 'bg-white text-stone-500'}`}
                    animate={kind === 'copy' ? { scale: [1, 1.04, 1] } : {}} transition={{ duration: 1.2, repeat: Infinity }}>airbnb.co.in/rooms/52814379</motion.span>
            </div>
            <div className="h-28 bg-gradient-to-br from-sky-300 to-emerald-300" />
            <div className="p-3"><div className="h-3 w-2/3 bg-stone-200 rounded" /><div className="h-2 w-1/3 bg-stone-200 rounded mt-2" /></div>
            {kind === 'copy' && <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }} className="mx-3 mb-3 rounded-lg bg-stone-900 text-white text-xs py-2 text-center">Link copied ✓</motion.div>}
        </div>
    );
    if (kind === 'paste') return (
        <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl p-4 text-left">
            <p className="text-xs font-bold text-stone-700">Import from another site</p>
            <div className="mt-2 rounded-xl border-2 border-primary px-3 py-2 text-[11px] font-mono text-stone-700 overflow-hidden">
                <motion.span initial={{ width: 0 }} animate={{ width: '100%' }} transition={{ duration: 1.4 }} className="inline-block whitespace-nowrap overflow-hidden align-bottom">https://airbnb.co.in/rooms/52814379</motion.span>
            </div>
            <motion.div initial={{ scale: 1 }} animate={{ scale: [1, 0.95, 1] }} transition={{ delay: 1.6, duration: 0.4 }} className="mt-3 rounded-xl bg-primary text-white text-sm font-semibold py-2 text-center">Import</motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.2 }} className="mt-3 flex items-center gap-2 text-xs text-emerald-700"><Loader2 className="h-3.5 w-3.5 animate-spin" />Reading your listing…</motion.div>
        </div>
    );
    if (kind === 'review') return (
        <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl p-4 text-left space-y-2">
            {['Title', 'Photos (12)', 'Amenities (14)', 'Guests & rooms', 'Description'].map((f, n) => (
                <motion.div key={f} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: n * 0.35 }} className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />{f}<span className="ml-auto text-[10px] text-emerald-700 bg-emerald-50 rounded-full px-2">imported</span>
                </motion.div>
            ))}
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }} className="flex items-center gap-2 text-sm text-amber-700"><PenLine className="h-4 w-4" />Add exact address & price</motion.div>
        </div>
    );
    return (
        <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl p-4 text-left">
            <div className="flex items-center justify-around">
                {['Airbnb', 'GoBnB', 'MMT'].map((n, i) => (
                    <div key={n} className="flex flex-col items-center gap-1">
                        <span className={`h-12 w-12 rounded-2xl flex items-center justify-center text-white text-xs font-bold ${i === 1 ? 'bg-primary' : i === 0 ? 'bg-rose-500' : 'bg-blue-600'}`}>{n.slice(0, 2)}</span>
                        <span className="text-[10px] text-stone-500">{n}</span>
                    </div>
                ))}
            </div>
            <motion.div className="mt-3 flex items-center justify-center gap-2 text-xs text-stone-600" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.6, repeat: Infinity }}>
                <CalendarSync className="h-4 w-4 text-primary" />Dates sync every 3 hours
            </motion.div>
        </div>
    );
}

export function OtaExplainer({ open, onOpenChange }) {
    // Recorded walkthrough (public/videos/ota-import.mp4, ~1 min, Hindi + English captions).
    // REACT_APP_OTA_VIDEO_URL can point to another video (YouTube/Vimeo embed or .mp4).
    const videoUrl = process.env.REACT_APP_OTA_VIDEO_URL || `${process.env.PUBLIC_URL || ''}/videos/ota-import.mp4`;
    const [i, setI] = useState(0);
    const [playing, setPlaying] = useState(true);
    useEffect(() => { if (open) { setI(0); setPlaying(true); track('ota_video_open'); } }, [open]);
    useEffect(() => {
        if (!open || !playing || videoUrl) return undefined;
        const t = setTimeout(() => { if (i < SCENES.length - 1) setI(i + 1); else setPlaying(false); }, SCENE_MS);
        return () => clearTimeout(t);
    }, [open, playing, i, videoUrl]);
    const s = SCENES[i];
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl p-0 overflow-hidden border-0 [&>button.absolute]:hidden" data-testid="ota-explainer">
                <DialogTitle className="sr-only">How to import your listing</DialogTitle>
                <DialogDescription className="sr-only">A short animated guide showing how to copy your listing link and import it.</DialogDescription>
                {videoUrl ? (
                    /youtube|youtu\.be|vimeo/.test(videoUrl)
                        ? <iframe title="How to import your listing" src={videoUrl} className="w-full aspect-video" allow="autoplay; fullscreen" allowFullScreen />
                        : (
                            <div className="relative bg-black">
                                <video src={videoUrl} poster={`${process.env.PUBLIC_URL || ''}/videos/ota-import-poster.jpg`} className="w-full aspect-video bg-black" controls autoPlay playsInline muted data-testid="ota-video" />
                                <button onClick={() => onOpenChange(false)} className="absolute right-2 top-2 h-9 w-9 rounded-full bg-black/60 text-white flex items-center justify-center" aria-label="Close"><X className="h-4 w-4" /></button>
                            </div>
                        )
                ) : (
                    <div className="relative bg-gradient-to-br from-stone-900 via-stone-800 to-orange-900 text-white">
                        <div className="aspect-video flex flex-col md:flex-row items-center justify-center gap-6 p-6 md:p-10">
                            <AnimatePresence mode="wait">
                                <motion.div key={i} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.4 }}
                                    className="flex flex-col md:flex-row items-center gap-6 w-full">
                                    <div className="md:w-1/2 text-center md:text-left">
                                        <p className="text-xs uppercase tracking-widest text-orange-300 font-bold">How to import</p>
                                        <h3 className="text-2xl font-bold mt-2">{s.t}</h3>
                                        <p className="text-white/80 mt-2 text-sm">{s.d}</p>
                                    </div>
                                    <div className="md:w-1/2 flex justify-center"><SceneMock kind={s.mock} /></div>
                                </motion.div>
                            </AnimatePresence>
                        </div>
                        <div className="flex items-center gap-3 px-4 pb-4">
                            <button onClick={() => (i === SCENES.length - 1 && !playing ? (setI(0), setPlaying(true)) : setPlaying(!playing))} className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center" aria-label={playing ? 'Pause' : 'Play'}>
                                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                            </button>
                            <div className="flex-1 flex gap-1.5">
                                {SCENES.map((_, n) => (
                                    <button key={n} onClick={() => { setI(n); setPlaying(true); }} className="flex-1 h-1.5 rounded-full bg-white/20 overflow-hidden" aria-label={`Step ${n + 1}`}>
                                        <motion.span className="block h-full bg-white" key={`${n}-${i}-${playing}`}
                                            initial={{ width: n < i || (n === i && !playing) ? '100%' : '0%' }}
                                            animate={{ width: n <= i ? '100%' : '0%' }}
                                            transition={{ duration: n === i && playing ? SCENE_MS / 1000 : 0, ease: 'linear' }} />
                                    </button>
                                ))}
                            </div>
                            <button onClick={() => onOpenChange(false)} className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center" aria-label="Close"><X className="h-4 w-4" /></button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

// ---------------------------------------------------------------- step
const Step0Import = ({ formData, updateFormData, onSkip }) => {
    const [url, setUrl] = useState('');
    const [text, setText] = useState('');
    const [showText, setShowText] = useState(false);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(formData._import || null);
    const [video, setVideo] = useState(false);
    const [owner, setOwner] = useState(true);

    const run = async () => {
        if (!url.trim() && text.trim().length < 30) return toast.error('Paste your listing link (or the listing text)');
        if (!owner) return toast.error('Please confirm this is your own listing');
        setBusy(true);
        try {
            const { data } = await api.post('/host/import-listing', { url: url.trim() || undefined, text: text.trim() || undefined }, { timeout: 90000 });
            setResult(data);
            track('ota_import', { source: data.source, method: data.method, filled: data.filled.length });
            if (!data.ok) {
                setShowText(true);
                toast.error('We could not read that page. Paste the listing text below instead.');
                return;
            }
            const f = data.fields;
            const patch = { _import: data, import_source: data.source, import_url: url.trim() || null };
            ['title', 'description', 'property_type', 'address', 'city', 'state', 'pincode', 'landmark', 'check_in_time', 'check_out_time'].forEach((k) => { if (f[k]) patch[k] = String(f[k]); });
            ['max_guests', 'bedrooms', 'bathrooms', 'price_per_night'].forEach((k) => { if (f[k]) patch[k] = Number(f[k]); });
            if (f.amenities?.length) patch.amenities = Array.from(new Set([...(formData.amenities || []), ...f.amenities]));
            if (f.images?.length) patch.images = Array.from(new Set([...(formData.images || []), ...f.images]));
            if (typeof f.pets_allowed === 'boolean') patch.pets_allowed = f.pets_allowed;
            if (typeof f.smoking_allowed === 'boolean') patch.smoking_allowed = f.smoking_allowed;
            if (f.house_rules?.length) patch.additional_rules = f.house_rules.join('\n');
            updateFormData(patch);
            toast.success(`Imported ${data.filled.length} details from ${data.source}`);
        } catch (e) {
            toast.error(errorMessage(e, 'Import failed. Try pasting the listing text.'));
            setShowText(true);
        } finally { setBusy(false); }
    };

    return (
        <div className="space-y-5" data-testid="step-import">
            <div className="rounded-3xl bg-gradient-to-br from-orange-50 via-amber-50 to-emerald-50 border border-orange-100 p-5">
                <div className="flex items-start gap-3">
                    <span className="rounded-2xl bg-white shadow-sm p-3"><Sparkles className="h-6 w-6 text-primary" /></span>
                    <div className="flex-1">
                        <p className="font-bold text-lg text-stone-900">Already listed on another site?</p>
                        <p className="text-sm text-stone-600">Paste your listing link and we'll fill this form for you: title, description, photos, amenities, rooms. Takes about a minute.</p>
                        <button type="button" onClick={() => setVideo(true)} className="mt-3 inline-flex items-center gap-2 rounded-full bg-stone-900 text-white text-sm font-semibold px-4 py-2" data-testid="ota-video-open">
                            <PlayCircle className="h-4 w-4" />Watch how (1 min)
                        </button>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                    {OTAS.map((o) => <span key={o.name} className="text-xs font-semibold rounded-full bg-white border px-3 py-1" style={{ color: o.color, borderColor: `${o.color}40` }}>{o.name}</span>)}
                </div>
            </div>

            <div>
                <label htmlFor="ota-url" className="text-sm font-semibold text-stone-800">Your listing link</label>
                <div className="mt-1.5 flex flex-col sm:flex-row gap-2">
                    <div className="flex-1 flex items-center gap-2 rounded-xl border-2 border-stone-200 focus-within:border-primary px-3 bg-white">
                        <Link2 className="h-4 w-4 text-stone-400 shrink-0" />
                        <input id="ota-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.airbnb.co.in/rooms/…" inputMode="url"
                            className="flex-1 h-12 bg-transparent text-sm focus:outline-none" data-testid="ota-url" />
                    </div>
                    <button type="button" onClick={run} disabled={busy} className="h-12 px-6 rounded-xl bg-primary text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60" data-testid="ota-import">
                        {busy ? <><Loader2 className="h-4 w-4 animate-spin" />Importing…</> : 'Import'}
                    </button>
                </div>
                <button type="button" onClick={() => setShowText(!showText)} className="mt-2 text-sm text-stone-600 inline-flex items-center gap-1.5 underline underline-offset-4">
                    <ClipboardPaste className="h-4 w-4" />Link not working? Paste the listing text instead
                </button>
                <AnimatePresence>
                    {showText && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                            <p className="text-xs text-stone-500 mt-3 mb-1.5">Open your listing (e.g. MakeMyTrip), select all (Ctrl+A or long-press → Select all), copy, and paste here.</p>
                            <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} maxLength={30000}
                                className="w-full rounded-xl border-2 border-stone-200 focus:border-primary p-3 text-sm focus:outline-none" placeholder="Paste the listing page text…" data-testid="ota-text" />
                        </motion.div>
                    )}
                </AnimatePresence>
                <label className="mt-3 flex items-start gap-2 text-xs text-stone-600">
                    <input type="checkbox" checked={owner} onChange={(e) => setOwner(e.target.checked)} className="mt-0.5" />
                    This is my own property listing and I have the right to use its photos and text.
                </label>
            </div>

            <AnimatePresence>
                {result && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`rounded-2xl border p-4 ${result.ok ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`} data-testid="import-result">
                        <p className={`font-semibold flex items-center gap-2 ${result.ok ? 'text-emerald-800' : 'text-amber-800'}`}>
                            {result.ok ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
                            {result.ok ? `Imported from ${result.source}${result.ai ? ' (AI-assisted)' : ''}` : `Could not read ${result.source}`}
                        </p>
                        {result.filled?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-3">
                                {result.filled.map((k) => <span key={k} className="text-xs bg-white border border-emerald-200 text-emerald-800 rounded-full px-2.5 py-1">✓ {FIELD_NAMES[k] || k}{k === 'images' ? ` (${result.fields.images?.length || 0})` : ''}</span>)}
                            </div>
                        )}
                        {result.notes?.length > 0 && <ul className="mt-3 space-y-1 text-xs text-stone-600 list-disc pl-4">{result.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
                        {result.ok && <p className="text-xs text-stone-600 mt-3">Tap <b>Next</b> to review each step. You can change anything before submitting.</p>}
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="grid sm:grid-cols-3 gap-3 text-xs text-stone-600">
                <div className="rounded-xl bg-stone-50 p-3"><b className="block text-stone-900 mb-0.5">Real import</b>Public title, description, photos, amenities, rating and city from the page.</div>
                <div className="rounded-xl bg-stone-50 p-3"><b className="block text-stone-900 mb-0.5">You add</b>Exact address and your GoBnB price (OTAs hide or change these).</div>
                <div className="rounded-xl bg-stone-50 p-3"><b className="block text-stone-900 mb-0.5 flex items-center gap-1"><CalendarSync className="h-3.5 w-3.5" />Calendar sync</b>Connect iCal in the last step to block dates booked elsewhere.</div>
            </div>

            <button type="button" onClick={onSkip} className="w-full rounded-2xl border-2 border-dashed border-stone-300 p-4 text-left hover:border-stone-500 flex items-center gap-3" data-testid="import-skip">
                <span className="rounded-xl bg-stone-100 p-2.5"><ImagePlus className="h-5 w-5 text-stone-600" /></span>
                <span><span className="block font-semibold text-stone-900">Not listed anywhere yet? Start from scratch</span><span className="block text-xs text-stone-500">Fill in the details step by step</span></span>
            </button>
            <OtaExplainer open={video} onOpenChange={setVideo} />
        </div>
    );
};

export default Step0Import;
