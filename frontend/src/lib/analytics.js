// First-party visitor analytics with cookie consent.
// Nothing personal is sent until the visitor accepts analytics cookies;
// before that only an anonymous page-view count is sent (no ids are stored).
import { API } from './config';
import { isNativeApp, nativePlatform } from './native';

const CONSENT_KEY = 'gobnb_consent';
const VID_KEY = 'gobnb_vid';
const SID_KEY = 'gobnb_sid';
const SESSION_MINUTES = 30;

const rid = (p) => `${p}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;

export const getConsent = () => {
    try { return JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null'); } catch { return null; }
};

const setCookie = (name, value, days) => {
    try {
        const exp = new Date(Date.now() + days * 864e5).toUTCString();
        document.cookie = `${name}=${encodeURIComponent(value)}; expires=${exp}; path=/; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
    } catch { /* ignore */ }
};

const visitorId = () => {
    let v = localStorage.getItem(VID_KEY);
    if (!v) { v = rid('v'); localStorage.setItem(VID_KEY, v); }
    setCookie(VID_KEY, v, 395);
    return v;
};

const sessionId = () => {
    try {
        const raw = JSON.parse(sessionStorage.getItem(SID_KEY) || localStorage.getItem(SID_KEY) || 'null');
        if (raw && Date.now() - raw.t < SESSION_MINUTES * 60000) {
            raw.t = Date.now();
            localStorage.setItem(SID_KEY, JSON.stringify(raw));
            return raw.id;
        }
    } catch { /* ignore */ }
    const s = { id: rid('s'), t: Date.now() };
    localStorage.setItem(SID_KEY, JSON.stringify(s));
    return s.id;
};

const utmFromUrl = () => {
    const p = new URLSearchParams(window.location.search);
    const out = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'].forEach((k) => { if (p.get(k)) out[k] = p.get(k).slice(0, 100); });
    if (Object.keys(out).length) sessionStorage.setItem('gobnb_utm', JSON.stringify(out));
    try { return JSON.parse(sessionStorage.getItem('gobnb_utm') || 'null'); } catch { return null; }
};

let queue = [];
let timer = null;
const firstReferrer = typeof document !== 'undefined' && document.referrer && !document.referrer.includes(window.location.host) ? document.referrer : '';

const flush = (useBeacon = false) => {
    if (!queue.length) return;
    const consent = getConsent();
    const ok = !!consent?.analytics;
    const events = queue.splice(0, 50);
    const body = {
        // Without consent a throwaway id is sent and nothing per-visitor is stored on the server.
        vid: ok ? visitorId() : rid('anon'),
        sid: ok ? sessionId() : null,
        consent: { analytics: ok, marketing: !!consent?.marketing },
        referrer: firstReferrer || null,
        utm: ok ? utmFromUrl() : null,
        screen: ok ? `${window.screen?.width || 0}x${window.screen?.height || 0}` : null,
        lang: ok ? navigator.language : null,
        tz: ok ? Intl.DateTimeFormat().resolvedOptions().timeZone : null,
        app: isNativeApp ? nativePlatform : 'web',
        events: ok ? events : events.filter((e) => e.type === 'page_view' || e.type === 'consent').map((e) => ({ type: e.type })),
    };
    const token = localStorage.getItem('token');
    const url = `${API}/track`;
    const json = JSON.stringify(body);
    if (useBeacon && navigator.sendBeacon && !token) {
        navigator.sendBeacon(url, new Blob([json], { type: 'application/json' }));
        return;
    }
    fetch(url, {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: json,
    }).catch(() => {});
    if (queue.length) flush(useBeacon);
};

/** Record an event: page_view, search, property_view, booking_start, booking_paid, signup, login, host_start... */
export const track = (type, props = {}) => {
    try {
        queue.push({ type, path: window.location.pathname + window.location.search, title: document.title, props, ts: new Date().toISOString() });
        clearTimeout(timer);
        timer = setTimeout(() => flush(false), type === 'page_view' ? 1500 : 800);
    } catch { /* never break the app */ }
};

export const saveConsent = (c) => {
    const value = { necessary: true, analytics: !!c.analytics, marketing: !!c.marketing, at: new Date().toISOString(), v: 1 };
    localStorage.setItem(CONSENT_KEY, JSON.stringify(value));
    setCookie(CONSENT_KEY, `${value.analytics ? 1 : 0}${value.marketing ? 1 : 0}`, 180);
    if (!value.analytics) {
        localStorage.removeItem(VID_KEY);
        setCookie(VID_KEY, '', -1);
    }
    track('consent', { analytics: value.analytics, marketing: value.marketing });
    window.dispatchEvent(new CustomEvent('gobnb:consent', { detail: value }));
    return value;
};

if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => flush(true));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
}
