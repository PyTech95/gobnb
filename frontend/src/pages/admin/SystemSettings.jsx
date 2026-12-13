import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { CreditCard, ExternalLink, Copy, CheckCircle2, XCircle, Loader2, MessageSquare, Sparkles, Images, Mail, Wallet, Image as ImageIcon, Bell } from 'lucide-react';
import { LOGO_URL } from '../../lib/brand';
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
    const [form, setForm] = useState({ authkey: '', template: '', wa_number: '', wa_template: '', wa_namespace: '', wa_lang: 'en' });
    const [phone, setPhone] = useState('');
    const [busy, setBusy] = useState('');
    const [test, setTest] = useState(null);

    useEffect(() => {
        api.get('/admin/settings/sms').then(({ data }) => { setS(data); setForm({ authkey: '', template: data.msg91_template_id || '', wa_number: data.wa_number || '', wa_template: data.wa_template || '', wa_namespace: data.wa_namespace || '', wa_lang: data.wa_lang || 'en' }); })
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

    const runTest = async (channel = 'sms') => {
        setBusy(`test-${channel}`);
        try { const { data } = await api.post('/admin/settings/sms/test', { phone, channel }); setTest(data); }
        catch (err) { setTest({ ok: false, message: errorMessage(err) }); } finally { setBusy(''); }
    };

    if (!s) return <Card><CardContent className="py-10 text-center text-stone-500">Loading…</CardContent></Card>;
    return (
        <Card data-testid="sms-settings">
            <CardHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" />Mobile OTP login: SMS + WhatsApp (MSG91)</CardTitle>
                    <Badge className={s.channels?.length ? 'bg-green-100 text-green-700' : s.demo_active ? 'bg-amber-100 text-amber-800' : 'bg-stone-100 text-stone-600'}>{s.channels?.length ? `On (${s.channels.map((c) => (c === 'whatsapp' ? 'WhatsApp' : 'SMS')).join(' + ')})` : s.demo_active ? 'Demo codes' : 'Off'}</Badge>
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
                <div className="flex items-center justify-between border-t pt-4">
                    <div><div className="font-medium">Demo OTP until SMS is ready</div>
                        <div className="text-sm text-stone-500">Shows the code on screen instead of sending an SMS (admins can't use it). Turn off at launch.</div></div>
                    <Switch checked={!!s.demo_otp} onCheckedChange={(v) => save({ demo_otp: v })} aria-label="Demo OTP" />
                </div>
                <form className="space-y-3 border-t pt-4" data-testid="wa-settings" onSubmit={(e) => { e.preventDefault(); save({ msg91_authkey: form.authkey.trim() || null, wa_number: form.wa_number, wa_template: form.wa_template, wa_namespace: form.wa_namespace, wa_lang: form.wa_lang }); }}>
                    <div>
                        <div className="font-medium flex items-center gap-2">WhatsApp OTP {s.wa_ready && <Badge className="bg-green-100 text-green-700">On</Badge>}</div>
                        <div className="text-sm text-stone-500">Same MSG91 Auth Key. Connect a WhatsApp Business number in MSG91 &gt; WhatsApp, and get an
                            Authentication template approved (body has the code, with a "Copy code" button). When SMS is also on, WhatsApp is tried first and SMS is the backup.</div>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                        <div><Label htmlFor="wa-num">WhatsApp number (in MSG91)</Label>
                            <Input id="wa-num" inputMode="numeric" placeholder="91XXXXXXXXXX" value={form.wa_number} onChange={(e) => setForm({ ...form, wa_number: e.target.value })} /></div>
                        <div><Label htmlFor="wa-tpl">Template name</Label>
                            <Input id="wa-tpl" placeholder="gobnb_login_otp" value={form.wa_template} onChange={(e) => setForm({ ...form, wa_template: e.target.value })} /></div>
                        <div><Label htmlFor="wa-ns">Namespace (if MSG91 shows one)</Label>
                            <Input id="wa-ns" value={form.wa_namespace} onChange={(e) => setForm({ ...form, wa_namespace: e.target.value })} /></div>
                        <div><Label htmlFor="wa-lang">Template language code</Label>
                            <Input id="wa-lang" placeholder="en" value={form.wa_lang} onChange={(e) => setForm({ ...form, wa_lang: e.target.value })} /></div>
                    </div>
                    <Button type="submit" variant="outline" disabled={busy === 'save'}>Save WhatsApp settings</Button>
                </form>
                <div className="flex items-center justify-between">
                    <div><div className="font-medium">Send codes on WhatsApp</div>
                        <div className="text-sm text-stone-500">Turn on after the test WhatsApp message arrives.</div></div>
                    <Switch checked={!!s.wa_enabled} onCheckedChange={(v) => save({ wa_enabled: v })} aria-label="WhatsApp OTP" />
                </div>
                <div className="flex gap-2 border-t pt-4 flex-wrap">
                    <Input className="flex-1 min-w-[10rem]" placeholder="Your mobile number" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    <Button variant="outline" onClick={() => runTest('sms')} disabled={!phone || busy === 'test-sms'}>{busy === 'test-sms' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send test SMS'}</Button>
                    <Button variant="outline" onClick={() => runTest('whatsapp')} disabled={!phone || busy === 'test-whatsapp'} data-testid="wa-test">{busy === 'test-whatsapp' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send test WhatsApp'}</Button>
                </div>
                {test && <p className={`text-sm flex items-center gap-2 ${test.ok ? 'text-green-700' : 'text-red-600'}`}>
                    {test.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{test.message}</p>}
            </CardContent>
        </Card>
    );
};

// Claude AI key: document verification, listing import clean-up, support assistant.
const PRESETS = [
    ['Gmail', 'smtp.gmail.com', 587, 'Use an App Password (Google Account > Security > 2-Step Verification > App passwords).'],
    ['Brevo', 'smtp-relay.brevo.com', 587, 'Brevo > SMTP & API > SMTP: login and SMTP key. Free 300 emails/day.'],
    ['Zoho Mail', 'smtp.zoho.in', 587, 'Your Zoho mailbox and password (or app password).'],
    ['Hostinger Mail', 'smtp.hostinger.com', 465, 'Your Hostinger email address and its password.'],
];

const EmailSettings = () => {
    const [s, setS] = useState(null);
    const [f, setF] = useState({ smtp_host: '', smtp_port: 587, smtp_user: '', smtp_password: '', from_email: '', from_name: 'GoBnB' });
    const [to, setTo] = useState('');
    const [busy, setBusy] = useState('');
    const [test, setTest] = useState(null);
    const [log, setLog] = useState([]);
    const [hint, setHint] = useState('');
    const loadLog = () => api.get('/admin/email-log', { params: { limit: 10 } }).then(({ data }) => setLog(data.items || [])).catch(() => {});
    useEffect(() => {
        api.get('/admin/settings/email').then(({ data }) => { setS(data); setF({ smtp_host: data.smtp_host || '', smtp_port: data.smtp_port || 587, smtp_user: data.smtp_user || '', smtp_password: '', from_email: data.from_email || '', from_name: data.from_name || 'GoBnB' }); })
            .catch((e) => toast.error(errorMessage(e)));
        loadLog();
    }, []);
    const save = async (e) => {
        e?.preventDefault(); setBusy('save'); setTest(null);
        try { const { data } = await api.put('/admin/settings/email', { ...f, smtp_password: f.smtp_password || null, smtp_port: Number(f.smtp_port) || 587 }); setS(data); setF({ ...f, smtp_password: '' }); toast.success('Email settings saved'); }
        catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
    };
    const runTest = async () => {
        setBusy('test');
        try { const { data } = await api.post('/admin/settings/email/test', { to }); setTest(data); loadLog(); }
        catch (err) { setTest({ ok: false, message: errorMessage(err) }); } finally { setBusy(''); }
    };
    if (!s) return null;
    const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
    return (
        <Card data-testid="email-settings">
            <CardHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <CardTitle className="flex items-center gap-2"><Mail className="h-5 w-5" />Email (SMTP)</CardTitle>
                    <Badge className={s.ready ? 'bg-green-100 text-green-700' : 'bg-stone-100 text-stone-600'}>{s.ready ? 'On' : 'Not set up'}</Badge>
                </div>
                <CardDescription>
                    Sends welcome emails, booking receipts to guests and hosts, booking accepted/declined, review requests, support replies and password resets.
                    The password is stored encrypted.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                    {PRESETS.map(([name, host, port, help]) => (
                        <button key={name} type="button" onClick={() => { setF({ ...f, smtp_host: host, smtp_port: port }); setHint(help); }}
                            className={`rounded-full border px-3 py-1.5 text-sm ${f.smtp_host === host ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 hover:border-stone-500'}`}>{name}</button>
                    ))}
                </div>
                {hint && <p className="text-sm text-stone-600 bg-stone-50 rounded-lg p-3">{hint}</p>}
                <form className="grid sm:grid-cols-2 gap-4" onSubmit={save}>
                    <div><Label>SMTP server</Label><Input value={f.smtp_host} onChange={set('smtp_host')} placeholder="smtp.gmail.com" /></div>
                    <div><Label>Port</Label><Input value={f.smtp_port} onChange={set('smtp_port')} inputMode="numeric" /></div>
                    <div><Label>Username / email</Label><Input value={f.smtp_user} onChange={set('smtp_user')} autoComplete="off" /></div>
                    <div><Label>Password / app password</Label><Input type="password" autoComplete="new-password" value={f.smtp_password} onChange={set('smtp_password')} placeholder={s.smtp_password_masked || 'Paste password'} /></div>
                    <div><Label>Send from (email)</Label><Input value={f.from_email} onChange={set('from_email')} placeholder="bookings@gobnb.co.in" /></div>
                    <div><Label>Sender name</Label><Input value={f.from_name} onChange={set('from_name')} /></div>
                    <div className="sm:col-span-2"><Button type="submit" disabled={busy === 'save'}>{busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}</Button></div>
                </form>
                <div className="flex gap-2 border-t pt-4">
                    <Input placeholder="Send a test email to…" type="email" value={to} onChange={(e) => setTo(e.target.value)} />
                    <Button variant="outline" onClick={runTest} disabled={!to || busy === 'test'}>{busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send test'}</Button>
                </div>
                {test && <p className={`text-sm flex items-center gap-2 ${test.ok ? 'text-green-700' : 'text-red-600'}`}>
                    {test.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{test.message}</p>}
                {log.length > 0 && (
                    <div className="border-t pt-4">
                        <p className="text-sm font-semibold mb-2">Recent emails</p>
                        <ul className="space-y-1.5 text-sm">
                            {log.map((m) => (
                                <li key={m.id} className="flex items-center gap-2">
                                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${m.status === 'sent' ? 'bg-green-100 text-green-700' : m.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-stone-100 text-stone-600'}`}>
                                        {m.status === 'not_configured' ? 'not sent (no SMTP)' : m.status}</span>
                                    <span className="truncate">{m.subject}</span><span className="text-stone-400 truncate">→ {m.to}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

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

// Push notifications: website works out of the box; store apps need a Firebase service account.
const PushSettings = () => {
    const [s, setS] = useState(null);
    const [json, setJson] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { api.get('/admin/settings/push').then(({ data }) => setS(data)).catch(() => {}); }, []);
    const save = async (patch) => {
        setBusy(true);
        try { const { data } = await api.put('/admin/settings/push', patch); setS(data); setJson(''); toast.success('Push settings saved'); }
        catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
    };
    if (!s) return null;
    const total = Object.values(s.devices || {}).reduce((a, b) => a + b, 0);
    return (
        <Card data-testid="push-settings">
            <CardHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5" />Push notifications</CardTitle>
                    <Badge className={s.enabled ? 'bg-green-100 text-green-700' : 'bg-stone-100 text-stone-600'}>{s.enabled ? 'On' : 'Off'}</Badge>
                </div>
                <CardDescription>
                    Booking updates, messages and price drops pop up on users' phones and computers. Website and Android Chrome work automatically.
                    For the Play Store / App Store apps, paste a Firebase service account (Firebase console &gt; Project settings &gt; Service accounts &gt; Generate new private key).
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                    <div><div className="font-medium">Send push notifications</div><div className="text-sm text-stone-500">{total} device{total === 1 ? '' : 's'} signed up{total ? ` (${Object.entries(s.devices).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''}</div></div>
                    <Switch checked={s.enabled} disabled={busy} onCheckedChange={(v) => save({ enabled: v })} aria-label="Send push notifications" />
                </div>
                <div className="border-t pt-4 space-y-2">
                    <div className="font-medium">Mobile apps (Firebase)</div>
                    {s.fcm_project
                        ? <p className="text-sm text-green-700 flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />Connected to Firebase project {s.fcm_project}</p>
                        : <p className="text-sm text-stone-500">Not connected. The apps keep working, they just don't get pop-ups yet.</p>}
                    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (json.trim()) save({ fcm_service_account: json.trim() }); }}>
                        <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={3} autoComplete="off" spellCheck={false}
                            placeholder='{"type": "service_account", "project_id": "...", ...}' className="w-full rounded-md border border-stone-300 p-2 font-mono text-xs" aria-label="Firebase service account JSON" />
                        <div className="flex gap-2">
                            <Button type="submit" disabled={!json.trim() || busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}</Button>
                            {s.fcm_project && <Button type="button" variant="ghost" className="text-red-600" onClick={() => save({ clear_fcm: true })}>Disconnect</Button>}
                        </div>
                    </form>
                </div>
            </CardContent>
        </Card>
    );
};

// Automatic host payouts (Razorpay Route). Manual "Mark paid" keeps working for everyone else.
const PayoutAutoSettings = () => {
    const [s, setS] = useState(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => { api.get('/admin/settings/payouts').then(({ data }) => setS(data)).catch(() => {}); }, []);
    const save = async (patch) => {
        setBusy(true);
        try { const { data } = await api.put('/admin/settings/payouts', patch); setS(data); toast.success('Payout settings saved'); }
        catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
    };
    if (!s) return null;
    const badge = s.active ? ['On', 'bg-green-100 text-green-700'] : s.enabled ? ['Waiting for live keys', 'bg-amber-100 text-amber-800'] : ['Off (manual payouts)', 'bg-stone-100 text-stone-600'];
    return (
        <Card data-testid="payout-settings">
            <CardHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" />Automatic host payouts (Razorpay Route)</CardTitle>
                    <Badge className={badge[1]}>{badge[0]}</Badge>
                </div>
                <CardDescription>
                    When on, hosts who connect their bank in Earnings get each payout from Razorpay automatically, the day after the guest checks in.
                    Hosts who have not connected are still paid by you with "Mark paid" (UTR). Needs live Razorpay keys and Route enabled on your Razorpay account.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <p className="font-medium text-sm">Turn on automatic payouts</p>
                        <p className="text-xs text-stone-500">{s.live ? 'Live keys saved.' : `Current payment mode: ${s.payment_mode}. It starts working only with rzp_live_ keys.`}</p>
                    </div>
                    <Switch checked={s.enabled} disabled={busy} onCheckedChange={(v) => save({ auto_enabled: v })} data-testid="auto-payouts-switch" />
                </div>
                <div className="flex items-center gap-3">
                    <Label htmlFor="hold-days" className="text-sm">Release payout</Label>
                    <Input id="hold-days" type="number" min={0} max={14} className="w-20" defaultValue={s.hold_days_after_checkin}
                        onBlur={(e) => { const v = Math.max(0, Math.min(14, parseInt(e.target.value, 10) || 0)); if (v !== s.hold_days_after_checkin) save({ hold_days_after_checkin: v }); }} />
                    <span className="text-sm text-stone-500">day(s) after check-in</span>
                </div>
                <p className="text-xs text-stone-500">Hosts connected: {s.connected_hosts} · waiting for Razorpay check: {s.pending_hosts}</p>
            </CardContent>
        </Card>
    );
};

// Site logo, served from our own server.
const BrandSettings = () => {
    const [s, setS] = useState(null);
    const [busy, setBusy] = useState(false);
    const [v, setV] = useState(Date.now());
    useEffect(() => { api.get('/admin/settings/brand').then(({ data }) => setS(data)).catch(() => {}); }, []);
    const upload = async (file) => {
        if (!file) return;
        setBusy(true);
        try {
            const fd = new FormData(); fd.append('file', file);
            const { data } = await api.post('/admin/settings/brand/logo', fd, { timeout: 60000 });
            setS(data); setV(Date.now()); toast.success('Logo updated. It shows everywhere within an hour (refresh to see it now).');
        } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
    };
    const reset = async () => {
        setBusy(true);
        try { const { data } = await api.delete('/admin/settings/brand/logo'); setS(data); setV(Date.now()); toast.success('Original logo restored'); }
        catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
    };
    if (!s) return null;
    return (
        <Card data-testid="brand-settings">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><ImageIcon className="h-5 w-5" />Logo</CardTitle>
                <CardDescription>The logo on the website, admin panel and emails is served from GoBnB's own server. Upload a new one any time (PNG, JPG or WEBP, under 1 MB; a transparent PNG looks best).</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-4 flex-wrap">
                <div className="h-20 w-40 rounded-lg border border-stone-200 bg-white flex items-center justify-center p-2">
                    <img src={`${LOGO_URL}${LOGO_URL.includes('?') ? '&' : '?'}v=${v}`} alt="Current logo" className="max-h-full max-w-full object-contain" />
                </div>
                <div className="flex gap-2 flex-wrap">
                    <label className="inline-flex">
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busy}
                            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} data-testid="logo-file" />
                        <span className={`inline-flex items-center h-9 px-4 rounded-md text-sm font-medium cursor-pointer ${busy ? 'bg-stone-200 text-stone-500' : 'bg-primary text-white hover:bg-primary/90'}`}>{busy ? 'Uploading…' : 'Upload new logo'}</span>
                    </label>
                    {s.custom_logo && <Button variant="outline" size="sm" className="h-9" disabled={busy} onClick={reset}>Use original logo</Button>}
                </div>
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
        <PayoutAutoSettings />
        <SmsSettings />
        <EmailSettings />
        <AiSettings />
        <PushSettings />
        <DemoListings />
        <InvoiceSettingsCard />
        <BrandSettings />
        <h2 className="text-xl font-semibold pt-4">Your admin account</h2>
        <AccountSettings />
    </div>
);

export default SystemSettings;
