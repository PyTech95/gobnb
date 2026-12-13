// Push notifications for the website (Web Push) and the Android app (Firebase).
// Backend: backend/push.py
import { Capacitor } from '@capacitor/core';
import { api } from './api';

const isNative = () => Capacitor.isNativePlatform?.() || false;
// The store apps only register when the build includes Firebase (google-services.json),
// otherwise the plugin would crash the app. The workflow sets this flag.
const NATIVE_PUSH_BUILD = process.env.REACT_APP_NATIVE_PUSH === '1';

let configCache = null;
async function config() {
    if (!configCache) configCache = api.get('/push/config').then((r) => r.data).catch(() => ({ enabled: false }));
    return configCache;
}

function urlB64ToUint8Array(base64) {
    const padding = '='.repeat((4 - (base64.length % 4)) % 4);
    const raw = window.atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function pushSupported() {
    if (isNative()) return NATIVE_PUSH_BUILD;
    return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** 'on' | 'off' | 'blocked' | 'unsupported' */
export async function pushState() {
    if (!pushSupported()) return 'unsupported';
    if (isNative()) return localStorage.getItem('gobnb_native_push') === '1' ? 'on' : 'off';
    if (Notification.permission === 'denied') return 'blocked';
    try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg && (await reg.pushManager.getSubscription());
        return sub && Notification.permission === 'granted' ? 'on' : 'off';
    } catch (e) { return 'off'; }
}

async function swRegistration() {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) reg = await navigator.serviceWorker.register(`${process.env.PUBLIC_URL || ''}/service-worker.js`);
    return navigator.serviceWorker.ready.then(() => reg);
}

/** Ask permission and register this device. Returns the new state. */
export async function enablePush() {
    const cfg = await config();
    if (!cfg.enabled) throw new Error('Notifications are switched off right now');
    if (isNative()) return enableNative(cfg);
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off';
    const reg = await swRegistration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(cfg.web_public_key) });
    await api.post('/push/subscribe', { kind: 'web', subscription: sub.toJSON(), platform: 'web', device: navigator.userAgent.slice(0, 120) });
    return 'on';
}

export async function disablePush() {
    if (isNative()) {
        const token = localStorage.getItem('gobnb_native_push_token');
        if (token) await api.post('/push/unsubscribe', { token }).catch(() => {});
        localStorage.removeItem('gobnb_native_push');
        return 'off';
    }
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) {
        await api.post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
    }
    return 'off';
}

async function enableNative(cfg) {
    if (!NATIVE_PUSH_BUILD || !cfg.native_enabled) return 'unsupported';
    const { PushNotifications } = await import('@capacitor/push-notifications');
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return 'blocked';
    await PushNotifications.createChannel?.({ id: 'gobnb_default', name: 'Bookings & messages', importance: 4 }).catch(() => {});
    const token = await new Promise((resolve, reject) => {
        PushNotifications.addListener('registration', (t) => resolve(t.value));
        PushNotifications.addListener('registrationError', (e) => reject(new Error(e.error || 'Registration failed')));
        PushNotifications.register();
    });
    await api.post('/push/subscribe', { kind: 'fcm', token, platform: Capacitor.getPlatform() });
    localStorage.setItem('gobnb_native_push', '1');
    localStorage.setItem('gobnb_native_push_token', token);
    return 'on';
}

/** Native app: open the right screen when a notification is tapped; re-register on start. */
export async function initNativePush(navigate) {
    if (!isNative() || !NATIVE_PUSH_BUILD) return;
    try {
        const { PushNotifications } = await import('@capacitor/push-notifications');
        PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
            const link = a?.notification?.data?.link;
            if (link && link.startsWith('/')) navigate(link);
        });
        if (localStorage.getItem('gobnb_native_push') === '1' && localStorage.getItem('token')) {
            const cfg = await config();
            if (cfg.native_enabled) enableNative(cfg).catch(() => {});
        }
    } catch (e) { /* plugin missing in this build */ }
}
