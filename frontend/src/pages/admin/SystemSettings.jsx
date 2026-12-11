import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { CreditCard, ExternalLink, Copy, CheckCircle2, XCircle, Loader2, MessageSquare, Sparkles, Images } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import { refreshAppConfig } from '../../hooks/useAppConfig';
import AccountSettings from '../../components/features/AccountSettings';
import InvoiceSettingsCard from '../../components/growth/InvoiceSettingsCard';

const MODE = {
    live: ['Live payments', 'bg-green-100 text-green-700'],
    test: ['Razorpay test mode', 'bg-blue-100 text-blue-700'],
    demo: ['Demo mode (no real money)', 'bg-amber-100 text-amber-800'],
    disabled: ['Payments off', 'bg-red-100 text-red-700'],
};

const PaymentSettings = () => {
    const [s, setS] = useState(null);
    const [form, setForm] = useState({ key_id: '', key_secret: '', webhook_secret: '', fee: '', commission: '' });
    const [busy, setBusy] = useState('');
    const [test, setTest] = useState(null);

    const load = () => api.get('/admin/settings/payments').then(({ data }) => {
        setS(data);
        setForm({ key_id: data.razorpay_key_id || '', key_secret: '', webhook_secret: '', fee: data.guest_service_fee_percent, commission: data.host_commission_percent });
    }).catch((e) => toast.error(errorMessage(e)));
    useEffect(() => { load(); }, []);

    const save = async (e) => {
        e.preventDefault();
        setBusy('save'); setTest(null);
        try {
            const { data } = await api.put('/admin/settings/payments', {
                razorpay_key_id: form.key_id.trim(),
                razorpay_key_secret: form.key_secret.trim() || null,
                razorpay_webhook_secret: form.webhook_secret.trim() || null,
                guest_service_fee_percent: Number(form.fee),
                host_commission_percent: Number(form.commission),
            });
            setS(data); setForm({ ...form, key_secret: '', webhook_secret: '' });
            refreshAppConfig();
            toast.success('Payment settings saved');
        } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
    };

    const runTest = async () => {
        setBusy('test');
        try { const { data } = await api.post('/admin/settings/payments/test'); setTest(data); }
        catch (err) { setTest({ ok: false, message: errorMessage(err) }); } finally { setBusy(''); }
    };

    const setDemo = async (v) => {
        try { const { data } = await api.put('/admin/settings/payments', { allow_demo: v }); setS(data); refreshAppConfig(); }
        catch (err) { toast.error(errorMessage(err)); }
    };

    const clearKeys = async () => {
        try { const { data } = await api.put('/admin/settings/payments', { clear_keys: true }); setS(data); setForm({ ...form, key_id: '' }); refreshAppConfig(); toast.success('Razorpay keys removed'); }
        catch (err) { toast.error(errorMessage(err)); }
    };

    if (!s) return <Card><CardContent className="py-10 text-center text-stone-500">Loading…</CardContent></Card>;
    const [modeLabel, modeClass] = MODE[s.mode] || MODE.disabled;

    return (
        <Card data-testid="payment-settings">
            <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" />Payments (Razorpay)</CardTitle>
                    <Badge className={modeClass}>{modeLabel}</Badge>
                </div>
                <CardDescription>
                    Get your keys from the Razorpay Dashboard → Account &amp; Settings → API Keys.
                    Use <b>rzp_test_</b> keys first, then switch to <b>rzp_live_</b> keys after KYC.{' '}
                    <a className="text-primary inline-flex items-center gap-1" href="https://dashboard.razorpay.com/app/keys" target="_blank" rel="noreferrer">Open Razorpay <ExternalLink className="h-3 w-3" /></a>
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={save} className="space-y-4">
                    <div>
                        <Label htmlFor="rzp-id">Key ID</Label>
                        <Input id="rzp-id" placeholder="rzp_test_xxxxxxxxxxxx" value={form.key_id} onChange={(e) => setForm({ ...form, key_id: e.target.value })} autoComplete="off" />
                    </div>
                    <div>
                        <Label htmlFor="rzp-secret">Key Secret</Label>
                        <Input id="rzp-secret" type="password" autoComplete="new-password" placeholder={s.razorpay_key_secret_masked ? `Saved (${s.razorpay_key_secret_masked}). Leave empty to keep it.` : 'Paste the Key Secret'}
                            value={form.key_secret} onChange={(e) => setForm({ ...form, key_secret: e.target.value })} />
                        <p className="text-xs text-stone-500 mt-1">Stored encrypted. It is never shown again after saving.</p>
                    </div>
                    <div>
                        <Label htmlFor="rzp-wh">Webhook secret (recommended)</Label>
                        <Input id="rzp-wh" type="password" autoComplete="new-password" placeholder={s.razorpay_webhook_secret_masked ? `Saved (${s.razorpay_webhook_secret_masked})` : 'Optional'}
                            value={form.webhook_secret} onChange={(e) => setForm({ ...form, webhook_secret: e.target.value })} />
                        <div className="text-xs text-stone-500 mt-1 flex flex-wrap items-center gap-1">
                            In Razorpay → Webhooks, add this URL with events payment.captured and order.paid:
                            <code className="bg-stone-100 px-1.5 py-0.5 rounded break-all">{s.webhook_url}</code>
                            <button type="button" aria-label="Copy webhook URL" onClick={() => { navigator.clipboard.writeText(s.webhook_url); toast.success('Copied'); }}><Copy className="h-3.5 w-3.5" /></button>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <Label htmlFor="fee">Guest service fee (%)</Label>
                            <Input id="fee" type="number" step="0.5" min="0" max="50" value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} />
                        </div>
                        <div>
                            <Label htmlFor="comm">Host commission (%)</Label>
                            <Input id="comm" type="number" step="0.5" min="0" max="50" value={form.commission} onChange={(e) => setForm({ ...form, commission: e.target.value })} />
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button type="submit" disabled={busy === 'save'}>{busy === 'save' ? 'Saving…' : 'Save settings'}</Button>
                        <Button type="button" variant="outline" onClick={runTest} disabled={busy === 'test' || !s.razorpay_key_id}>
                            {busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test connection'}
                        </Button>
                        {s.razorpay_key_id && <Button type="button" variant="ghost" className="text-red-600" onClick={clearKeys}>Remove keys</Button>}
                    </div>
                    {test && (
                        <p className={`text-sm flex items-center gap-2 ${test.ok ? 'text-green-700' : 'text-red-600'}`} role="status">
                            {test.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{test.message}
                        </p>
                    )}
                </form>
                <div className="mt-6 pt-4 border-t flex items-center justify-between gap-4">
                    <div>
                        <p className="font-medium text-sm">Allow demo payments when no keys are saved</p>
                        <p className="text-xs text-stone-500">For testing only. Turn this off before going live.</p>
                    </div>
                    <Switch checked={s.allow_demo} onCheckedChange={setDemo} aria-label="Allow demo payments" />
                </div>
            </CardContent>
        </Card>
    );
};

// MSG91 settings for mobile OTP sign-in.
const SmsSettings = () => {
    const [s, setS] = useState(null);
    const [form, setForm] = useState({ authkey: '', template: '' });
    const [phone, setPhone] = useState('');
    const [busy, setBusy] = useState('');
    const [test, setTest] = useState(null);

    useEffect(() => {
        api.get('/admin/settings/sms').then(({ data }) => { setS(data); setForm({ authkey: '', template: data.msg91_template_id || '' }); })
            .catch((e) => toast.error(errorMessage(e)));
    }, []);

    const save = async (patch) => {
        setBusy('save'); setTest(null);
        try {
            const { data } = await api.put('/admin/settings/sms', patch);
            setS(data); setForm((f) => ({ ...f, authkey: '' }));
            toast.success('SMS settings saved');
        } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
    };

    const runTest = async () => {
        setBusy('test');
        try { const { data } = await api.post('/admin/settings/sms/test', { phone }); setTest(data); }
        catch (err) { setTest({ ok: false, message: errorMessage(err) }); } finally { setBusy(''); }
    };

    if (!s) return <Card><CardContent className="py-10 text-center text-stone-500">Loading…</CardContent></Card>;
    return (
        <Card data-testid="sms-settings">
            <CardHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" />Mobile OTP login (MSG91)</CardTitle>
                    <Badge className={s.ready ? 'bg-green-100 text-green-700' : 'bg-stone-100 text-stone-600'}>{s.ready ? 'On' : 'Off'}</Badge>
                </div>
                <CardDescription>
                    Guests and hosts can sign in with a 6-digit SMS code. Needs your MSG91 Auth Key and a DLT-approved OTP template
                    (MSG91 &gt; OTP &gt; Templates; the message must contain ##OTP##).
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save({ msg91_authkey: form.authkey.trim() || null, msg91_template_id: form.template.trim() }); }}>
                    <div><Label htmlFor="sms-key">Auth Key</Label>
                        <Input id="sms-key" type="password" autoComplete="off" placeholder={s.msg91_authkey_masked || 'Paste from MSG91 > Auth Key'}
                            value={form.authkey} onChange={(e) => setForm({ ...form, authkey: e.target.value })} /></div>
                    <div><Label htmlFor="sms-tpl">OTP Template ID</Label>
                        <Input id="sms-tpl" value={form.template} onChange={(e) => setForm({ ...form, template: e.target.value })} /></div>
                    <Button type="submit" disabled={busy === 'save'}>{busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}</Button>
                </form>
                <div className="flex items-center justify-between border-t pt-4">
                    <div><div className="font-medium">Show "Mobile OTP" on the sign-in page</div>
                        <div className="text-sm text-stone-500">Turn on after the test SMS arrives.</div></div>
                    <Switch checked={s.enabled} onCheckedChange={(v) => save({ enabled: v })} />
                </div>
                <div className="flex gap-2 border-t pt-4">
                    <Input placeholder="Your mobile number" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    <Button variant="outline" onClick={runTest} disabled={!phone || busy === 'test'}>{busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send test SMS'}</Button>
                </div>
                {test && <p className={`text-sm flex items-center gap-2 ${test.ok ? 'text-green-700' : 'text-red-600'}`}>
                    {test.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{test.message}</p>}
            </CardContent>
        </Card>
    );
};

// Claude AI key: document verification, listing import clean-up, support assistant.
const DemoListings = () => {
    const [s, setS] = useState(null);
    const [busy, setBusy] = useState('');
    const load = () => api.get('/admin/demo-listings').then(({ data }) => setS(data)).catch(() => {});
    useEffect(() => { load(); }, []);
    const run = async (kind) => {
        setBusy(kind);
        try {
            if (kind === 'add') { const { data } = await api.post('/admin/demo-listings'); toast.success(`${data.added} sample listings added`); }
            else { const { data } = await api.delete('/admin/demo-listings'); toast.success(`${data.removed} sample listings removed`); }
            load();
        } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
    };
    if (!s) return null;
    return (
        <Card data-testid="demo-listings">
            <CardHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <CardTitle className="flex items-center gap-2"><Images className="h-5 w-5" />Sample listings</CardTitle>
                    <Badge className={s.count ? 'bg-amber-100 text-amber-800' : 'bg-stone-100 text-stone-600'}>{s.count ? `${s.count} on the site` : 'None'}</Badge>
                </div>
                <CardDescription>
                    Demo stays (Jaipur, Udaipur, Goa, Manali, Kerala and more) from the "GoBnB Stays" account, so the site doesn't look empty.
                    Remove them once real hosts have listed. Guests can book them, so remove them before taking real payments.
                </CardDescription>
            </CardHeader>
            <CardContent className="flex gap-3 flex-wrap">
                <Button variant="outline" disabled={!!busy || s.count >= s.available} onClick={() => run('add')}>
                    {busy === 'add' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Add sample listings
                </Button>
                <Button variant="outline" className="text-red-600 border-red-200 hover:bg-red-50" disabled={!!busy || !s.count} onClick={() => run('remove')}>
                    {busy === 'remove' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Remove all sample listings
                </Button>
            </CardContent>
        </Card>
    );
};

const AiSettings = () => {
    const [s, setS] = useState(null);
    const [key, setKey] = useState('');
    const [busy, setBusy] = useState('');
    const [test, setTest] = useState(null);
    useEffect(() => { api.get('/admin/settings/ai').then(({ data }) => setS(data)).catch((e) => toast.error(errorMessage(e))); }, []);
    const save = async (patch) => {
        setBusy('save'); setTest(null);
        try { const { data } = await api.put('/admin/settings/ai', patch); setS(data); setKey(''); toast.success('AI settings saved'); }
        catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
    };
    const runTest = async () => {
        setBusy('test');
        try { const { data } = await api.post('/admin/settings/ai/test'); setTest(data); }
        catch (err) { setTest({ ok: false, message: errorMessage(err) }); } finally { setBusy(''); }
    };
    if (!s) return <Card><CardContent className="py-10 text-center text-stone-500">Loading…</CardContent></Card>;
    return (
        <Card data-testid="ai-settings">
            <CardHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5" />AI (Claude)</CardTitle>
                    <Badge className={s.has_key && s.enabled ? 'bg-green-100 text-green-700' : 'bg-stone-100 text-stone-600'}>{s.has_key && s.enabled ? 'On' : 'Off'}</Badge>
                </div>
                <CardDescription>
                    Powers host document verification, smarter listing import and the "Gia" support assistant. Create a key at console.anthropic.com (API Keys) and paste it here; it is stored encrypted. Without a key, documents go to manual review and support chats go straight to your team.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (key.trim()) save({ api_key: key.trim() }); }}>
                    <Input type="password" autoComplete="off" placeholder={s.api_key_masked || (s.from_env ? 'Using key from server environment' : 'sk-ant-…')} value={key} onChange={(e) => setKey(e.target.value)} aria-label="Anthropic API key" />
                    <Button type="submit" disabled={!key.trim() || busy === 'save'}>{busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}</Button>
                </form>
                <div className="flex items-center justify-between border-t pt-4">
                    <div><div className="font-medium">Use AI</div><div className="text-sm text-stone-500">Document checks and listing import (model {s.model})</div></div>
                    <Switch checked={s.enabled} onCheckedChange={(v) => save({ enabled: v })} aria-label="Use AI" />
                </div>
                <div className="flex items-center justify-between border-t pt-4">
                    <div><div className="font-medium">AI first reply in support chat</div><div className="text-sm text-stone-500">Answers common questions instantly, hands over to your team when needed</div></div>
                    <Switch checked={s.support_bot} onCheckedChange={(v) => save({ support_bot: v })} aria-label="AI support assistant" />
                </div>
                <div className="flex gap-2 border-t pt-4 items-center">
                    <Button variant="outline" onClick={runTest} disabled={!s.has_key || busy === 'test'}>{busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test connection'}</Button>
                    {s.api_key_masked && <Button variant="ghost" className="text-red-600" onClick={() => save({ clear_key: true })}>Remove key</Button>}
                </div>
                {test && <p className={`text-sm flex items-center gap-2 ${test.ok ? 'text-green-700' : 'text-red-600'}`}>{test.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{test.message}</p>}
            </CardContent>
        </Card>
    );
};

const SystemSettings = () => (
    <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
        <div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">System Settings</h1>
            <p className="text-stone-500 mt-1">Payments, SMS login, AI, fees and your admin account</p>
        </div>
        <PaymentSettings />
        <SmsSettings />
        <AiSettings />
        <DemoListings />
        <InvoiceSettingsCard />
        <h2 className="text-xl font-semibold pt-4">Your admin account</h2>
        <AccountSettings />
    </div>
);

export default SystemSettings;
