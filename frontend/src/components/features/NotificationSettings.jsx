import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Bell, BellOff, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '../../lib/api';
import { disablePush, enablePush, pushState } from '../../lib/push';

const KINDS = [
    ['bookings', 'Bookings & payments', 'Confirmations, date changes, refunds, check-in reminders'],
    ['messages', 'Messages', 'When a host, guest or GoBnB support writes to you'],
    ['hosting', 'Hosting', 'Listing approved, payouts, verification'],
    ['deals', 'Deals & price drops', 'Saved stays that got cheaper, offers, Refer & Earn'],
];

/** "Notifications on this device" + which kinds. Used in Account settings (guest, host, admin). */
export default function NotificationSettings() {
    const [state, setState] = useState('loading');
    const [prefs, setPrefs] = useState(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        pushState().then(setState);
        api.get('/push/prefs').then(({ data }) => setPrefs(data.prefs)).catch(() => {});
    }, []);
    const toggle = async (on) => {
        setBusy(true);
        try {
            const s = on ? await enablePush() : await disablePush();
            setState(s);
            if (s === 'on') { toast.success('Notifications are on for this device'); api.post('/push/test').catch(() => {}); }
            if (s === 'blocked') toast.error('Notifications are blocked. Allow them for gobnb.co.in in your browser or phone settings.');
        } catch (e) { toast.error(e.message || errorMessage(e)); } finally { setBusy(false); }
    };
    const setKind = async (k, v) => {
        setPrefs((p) => ({ ...p, [k]: v }));
        try { const { data } = await api.put('/push/prefs', { [k]: v }); setPrefs(data.prefs); } catch (e) { toast.error(errorMessage(e)); }
    };
    if (state === 'unsupported') return null;
    return (
        <Card className="mt-6" data-testid="notification-settings">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">{state === 'on' ? <Bell className="h-5 w-5 text-primary" /> : <BellOff className="h-5 w-5 text-stone-400" />}Notifications</CardTitle>
                <CardDescription>Get a pop-up on this phone or computer, even when GoBnB is closed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 p-3">
                    <div>
                        <p className="font-medium text-sm">Notifications on this device</p>
                        <p className="text-xs text-stone-500">{state === 'blocked' ? 'Blocked in your browser / phone settings' : state === 'on' ? 'On' : 'Off'}</p>
                    </div>
                    {busy || state === 'loading' ? <Loader2 className="h-5 w-5 animate-spin text-stone-400" /> :
                        <Switch checked={state === 'on'} disabled={state === 'blocked'} onCheckedChange={toggle} data-testid="push-device-switch" />}
                </div>
                {prefs && KINDS.map(([k, label, hint]) => (
                    <div key={k} className="flex items-center justify-between gap-3">
                        <div><p className="text-sm font-medium">{label}</p><p className="text-xs text-stone-500">{hint}</p></div>
                        <Switch checked={prefs[k] !== false} onCheckedChange={(v) => setKind(k, v)} data-testid={`push-kind-${k}`} />
                    </div>
                ))}
                {state === 'on' && <Button variant="outline" size="sm" onClick={() => api.post('/push/test').then(({ data }) => toast[data.ok ? 'success' : 'error'](data.ok ? 'Test notification sent' : 'Could not reach this device'))}>Send a test notification</Button>}
            </CardContent>
        </Card>
    );
}

/** Small one-tap prompt for key moments (after booking, in chat). Hidden when on/unsupported/blocked. */
export function PushPrompt({ text = 'Get a notification when the host replies', className = '' }) {
    const [state, setState] = useState('loading');
    useEffect(() => { pushState().then(setState); }, []);
    if (state !== 'off') return null;
    const go = async () => {
        try { const s = await enablePush(); setState(s); if (s === 'on') toast.success('Done! We will notify you on this device.'); }
        catch (e) { toast.error(e.message || 'Could not turn on notifications'); }
    };
    return (
        <button type="button" onClick={go} data-testid="push-prompt"
            className={`w-full flex items-center justify-center gap-2 h-11 rounded-xl border border-orange-200 bg-orange-50 text-sm font-semibold text-orange-800 hover:bg-orange-100 ${className}`}>
            <Bell className="h-4 w-4" />{text}
        </button>
    );
}
