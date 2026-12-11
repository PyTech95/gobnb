import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { Eye, EyeOff, Loader2, User, Building2, ChevronLeft, Mail, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useAuth } from '../context/AuthContext';
import { GOOGLE_ENABLED } from '../lib/config';
import { LOGO_URL } from '../lib/brand';
import { api, errorMessage } from '../lib/api';

// Sign in (or sign up) with a one-time code sent by SMS. Shown only when the admin
// has switched on MSG91 in System Settings.
const OtpForm = ({ role, onDone }) => {
    const { otpLogin } = useAuth();
    const [step, setStep] = useState('phone'); // phone -> code -> details
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState('');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [busy, setBusy] = useState(false);
    const [wait, setWait] = useState(0);

    useEffect(() => {
        if (wait <= 0) return undefined;
        const t = setTimeout(() => setWait(wait - 1), 1000);
        return () => clearTimeout(t);
    }, [wait]);

    const send = async (e) => {
        e?.preventDefault();
        setBusy(true);
        try {
            await api.post('/auth/otp/send', { phone });
            toast.success('Code sent by SMS');
            setStep('code'); setWait(30);
        } catch (err) { toast.error(errorMessage(err, 'Could not send the code')); }
        finally { setBusy(false); }
    };

    const verify = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const extra = step === 'details' ? { name: name.trim(), email: email.trim() || undefined, role } : {};
            const r = await otpLogin(phone, otp.trim(), extra);
            if (r?.need_details) { setStep('details'); return; }
            toast.success(`Welcome${r.name ? `, ${r.name.split(' ')[0]}` : ''}!`);
            onDone(r);
        } catch (err) { toast.error(errorMessage(err, 'Could not verify the code')); }
        finally { setBusy(false); }
    };

    if (step === 'phone') return (
        <form onSubmit={send} className="space-y-4">
            <div><Label htmlFor="otp-phone">Mobile number</Label>
                <div className="flex gap-2">
                    <span className="h-12 px-3 flex items-center rounded-md border bg-stone-50 text-stone-600">+91</span>
                    <Input id="otp-phone" type="tel" inputMode="numeric" autoComplete="tel-national" className="h-12 text-base" placeholder="98765 43210"
                        value={phone} onChange={(e) => setPhone(e.target.value)} required data-testid="otp-phone" />
                </div></div>
            <Button type="submit" className="w-full h-12 rounded-xl text-base font-semibold" disabled={busy} data-testid="otp-send">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Send code'}
            </Button>
        </form>
    );
    return (
        <form onSubmit={verify} className="space-y-4">
            <p className="text-sm text-stone-600">Code sent to +91 {phone.replace(/\D/g, '').slice(-10)}. <button type="button" className="text-primary font-medium" onClick={() => { setStep('phone'); setOtp(''); }}>Change</button></p>
            <div><Label htmlFor="otp-code">6-digit code</Label>
                <Input id="otp-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="h-12 text-base tracking-[0.4em] text-center"
                    value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} required disabled={step === 'details'} data-testid="otp-code" /></div>
            {step === 'details' && (
                <>
                    <p className="text-sm text-stone-600">New here? Tell us your name to create your account.</p>
                    <div><Label htmlFor="otp-name">{role === 'host' ? 'Your name (or business name)' : 'Full name'}</Label>
                        <Input id="otp-name" autoComplete="name" className="h-12 text-base" value={name} onChange={(e) => setName(e.target.value)} required /></div>
                    <div><Label htmlFor="otp-email">Email (optional, for booking receipts)</Label>
                        <Input id="otp-email" type="email" autoComplete="email" className="h-12 text-base" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                </>
            )}
            <Button type="submit" className="w-full h-12 rounded-xl text-base font-semibold" disabled={busy} data-testid="otp-verify">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : step === 'details' ? 'Create account' : 'Verify & continue'}
            </Button>
            <p className="text-sm text-center text-stone-500">
                {wait > 0 ? `Resend code in ${wait}s` : <button type="button" className="text-primary font-medium" onClick={send} disabled={busy}>Resend code</button>}
            </p>
        </form>
    );
};

export const homeFor = (role) =>
    role === 'super_admin' ? '/super-admin'
        : role === 'host' ? '/host/dashboard'
        : role === 'admin' ? '/admin/dashboard'
        : '/dashboard';

const PasswordInput = ({ id, value, onChange, autoComplete, placeholder }) => {
    const [show, setShow] = useState(false);
    return (
        <div className="relative">
            <Input id={id} type={show ? 'text' : 'password'} value={value} onChange={onChange} required minLength={6}
                autoComplete={autoComplete} placeholder={placeholder} className="h-12 pr-11 text-base" />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-stone-500">
                {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
        </div>
    );
};

const ForgotPasswordDialog = ({ open, onOpenChange, defaultEmail }) => {
    const [email, setEmail] = useState(defaultEmail || '');
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (open) { setEmail(defaultEmail || ''); setSent(false); } }, [open, defaultEmail]);
    const submit = async (e) => {
        e.preventDefault(); setBusy(true);
        try { await api.post('/auth/forgot-password', { email }); setSent(true); }
        catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
    };
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Reset your password</DialogTitle>
                    <DialogDescription>We will email you a link to set a new password.</DialogDescription>
                </DialogHeader>
                {sent ? (
                    <div className="text-center space-y-3 py-2" data-testid="reset-sent">
                        <Mail className="h-10 w-10 mx-auto text-primary" />
                        <p>If an account exists for <b>{email}</b>, a reset link is on its way. Check your inbox and spam folder.</p>
                        <Button className="w-full" onClick={() => onOpenChange(false)}>Back to sign in</Button>
                    </div>
                ) : (
                    <form onSubmit={submit} className="space-y-4">
                        <div><Label htmlFor="fp-email">Email</Label>
                            <Input id="fp-email" type="email" inputMode="email" autoComplete="email" className="h-12 text-base" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
                        <Button type="submit" className="w-full h-12" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</Button>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
};

/** One sign-in / sign-up screen for guests, hosts (hoteliers) and admins, on web and in the app. */
const AuthPage = () => {
    const [searchParams] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();
    const { login, register, googleLogin, user, loading } = useAuth();

    const roleParam = searchParams.get('role');
    const redirectUrl = searchParams.get('redirect') || location.state?.from || '';
    const isBookingFlow = redirectUrl.includes('/properties/');

    const [mode, setMode] = useState((searchParams.get('mode') || searchParams.get('tab')) === 'register' || roleParam === 'host' ? 'register' : 'login');
    const [role, setRole] = useState(roleParam === 'host' ? 'host' : 'guest');
    const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
    const [busy, setBusy] = useState(false);
    const [forgotOpen, setForgotOpen] = useState(false);
    const [otpEnabled, setOtpEnabled] = useState(false);
    const [useOtp, setUseOtp] = useState(false);
    const checked = useRef(false);
    useEffect(() => {
        if (searchParams.get('expired')) toast.info('Your session has expired. Please log in again.');
        // eslint-disable-next-line
    }, []);

    useEffect(() => {
        api.get('/auth/otp/status').then((r) => { setOtpEnabled(!!r.data.enabled); setUseOtp(!!r.data.enabled); }).catch(() => {});
    }, []);

    const goAfterAuth = (u) => {
        const target = redirectUrl && redirectUrl !== '/login' && redirectUrl !== '/' && (u.role === 'guest' || !isBookingFlow)
            ? redirectUrl : homeFor(u.role);
        navigate(target, { replace: true });
    };

    useEffect(() => {
        if (!checked.current && !loading && user) { checked.current = true; goAfterAuth(user); }
        // eslint-disable-next-line
    }, [user, loading]);

    const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            let u;
            if (mode === 'login') {
                u = await login(form.email.trim(), form.password);
                toast.success(`Welcome back, ${u.name?.split(' ')[0] || ''}!`);
            } else {
                u = await register(form.name.trim(), form.email.trim(), form.password, role, form.phone.trim() || undefined);
                toast.success(role === 'host' ? 'Account created! Let\'s list your first property.' : 'Account created!');
            }
            checked.current = true;
            goAfterAuth(u);
        } catch (err) {
            toast.error(errorMessage(err, mode === 'login' ? 'Sign in failed' : 'Could not create the account'));
        } finally { setBusy(false); }
    };

    const onGoogle = async (cred) => {
        setBusy(true);
        try { const u = await googleLogin(cred.credential); checked.current = true; goAfterAuth(u); }
        catch (err) { toast.error(errorMessage(err, 'Google sign in failed')); } finally { setBusy(false); }
    };

    const title = mode === 'login' ? 'Welcome back'
        : role === 'host' ? 'List your property on GoBnB' : 'Create your account';
    const subtitle = mode === 'login'
        ? (isBookingFlow ? 'Sign in to finish your booking' : 'Guests, hosts and admins sign in here')
        : (isBookingFlow ? 'Create an account to finish your booking' : role === 'host' ? 'Hotels, resorts, villas and homestays' : 'Book stays across India');

    return (
        <div className="min-h-[100dvh] bg-stone-50 flex flex-col">
            <div className="safe-area-top" />
            <header className="flex items-center justify-between px-4 h-14">
                <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Back" className="p-2 -ml-2 rounded-full hover:bg-stone-100">
                    <ChevronLeft className="h-6 w-6" />
                </button>
                <Link to="/"><img src={LOGO_URL} alt="GoBnB" className="h-9" /></Link>
                <span className="w-10" />
            </header>
            <main className="flex-1 flex items-start sm:items-center justify-center px-4 pb-10">
                <div className="w-full max-w-md bg-white sm:rounded-2xl sm:shadow-xl sm:border border-stone-100 sm:p-8 py-4" data-testid="auth-page">
                    <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{title}</h1>
                    <p className="text-stone-500 mt-1 mb-6">{subtitle}</p>

                    <div className="grid grid-cols-2 bg-stone-100 rounded-xl p-1 mb-6" role="tablist">
                        {[['login', 'Sign in'], ['register', 'Create account']].map(([k, label]) => (
                            <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)}
                                className={`h-10 rounded-lg text-sm font-semibold transition ${mode === k ? 'bg-white shadow text-stone-900' : 'text-stone-500'}`}>
                                {label}
                            </button>
                        ))}
                    </div>

                    {otpEnabled && (
                        <div className="grid grid-cols-2 gap-2 mb-4">
                            {[[true, Smartphone, 'Mobile OTP'], [false, Mail, 'Email']].map(([v, Icon, label]) => (
                                <button key={label} type="button" onClick={() => setUseOtp(v)} data-testid={`auth-method-${v ? 'otp' : 'email'}`}
                                    className={`h-10 rounded-lg border text-sm font-medium flex items-center justify-center gap-2 ${useOtp === v ? 'border-primary text-primary bg-primary/5' : 'border-stone-200 text-stone-600'}`}>
                                    <Icon className="h-4 w-4" />{label}
                                </button>
                            ))}
                        </div>
                    )}

                    {otpEnabled && useOtp && mode === 'register' && (
                        <div className="grid grid-cols-2 gap-3 mb-4">
                            {[['guest', User, 'I want to book'], ['host', Building2, 'I am a host']].map(([r, Icon, t]) => (
                                <button key={r} type="button" onClick={() => setRole(r)}
                                    className={`p-3 rounded-xl border-2 text-left transition ${role === r ? 'border-primary bg-primary/5' : 'border-stone-200'}`}>
                                    <Icon className={`h-5 w-5 mb-1 ${role === r ? 'text-primary' : 'text-stone-400'}`} />
                                    <div className="font-semibold text-sm text-stone-900">{t}</div>
                                </button>
                            ))}
                        </div>
                    )}

                    {otpEnabled && useOtp ? (
                        <OtpForm role={mode === 'register' ? role : 'guest'} onDone={(u) => { checked.current = true; goAfterAuth(u); }} />
                    ) : (
                    <form onSubmit={submit} className="space-y-4">
                        {mode === 'register' && (
                            <>
                                <div className="grid grid-cols-2 gap-3">
                                    {[['guest', User, 'I want to book', 'Find & book stays'], ['host', Building2, 'I am a host', 'Hotel, resort, home']].map(([r, Icon, t, d]) => (
                                        <button key={r} type="button" onClick={() => setRole(r)} data-testid={`role-${r}`}
                                            className={`p-3 rounded-xl border-2 text-left transition ${role === r ? 'border-primary bg-primary/5' : 'border-stone-200'}`}>
                                            <Icon className={`h-5 w-5 mb-1 ${role === r ? 'text-primary' : 'text-stone-400'}`} />
                                            <div className="font-semibold text-sm text-stone-900">{t}</div>
                                            <div className="text-xs text-stone-500">{d}</div>
                                        </button>
                                    ))}
                                </div>
                                <div><Label htmlFor="au-name">{role === 'host' ? 'Your name (or business name)' : 'Full name'}</Label>
                                    <Input id="au-name" autoComplete="name" className="h-12 text-base" value={form.name} onChange={set('name')} required /></div>
                            </>
                        )}
                        <div><Label htmlFor="au-email">Email</Label>
                            <Input id="au-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" className="h-12 text-base" placeholder="you@example.com" value={form.email} onChange={set('email')} required /></div>
                        {mode === 'register' && (
                            <div><Label htmlFor="au-phone">Mobile number {role === 'host' ? '' : '(optional)'}</Label>
                                <Input id="au-phone" type="tel" inputMode="tel" autoComplete="tel" className="h-12 text-base" placeholder="+91 98765 43210" value={form.phone} onChange={set('phone')} required={role === 'host'} /></div>
                        )}
                        <div>
                            <div className="flex items-center justify-between">
                                <Label htmlFor="au-pass">Password</Label>
                                {mode === 'login' && <button type="button" className="text-sm text-primary font-medium" onClick={() => setForgotOpen(true)}>Forgot password?</button>}
                            </div>
                            <PasswordInput id="au-pass" value={form.password} onChange={set('password')}
                                autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'register' ? 'At least 6 characters' : ''} />
                        </div>
                        <Button type="submit" className="w-full h-12 rounded-xl text-base font-semibold" disabled={busy} data-testid="auth-submit">
                            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : mode === 'login' ? 'Sign in' : 'Create account'}
                        </Button>
                    </form>
                    )}

                    {GOOGLE_ENABLED && (
                        <>
                            <div className="relative my-6"><div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
                                <div className="relative flex justify-center text-xs uppercase"><span className="bg-white px-2 text-stone-500">or</span></div></div>
                            <div className="flex justify-center"><GoogleLogin onSuccess={onGoogle} onError={() => toast.error('Google sign in failed')} shape="pill" width="320" /></div>
                        </>
                    )}

                    <p className="text-xs text-stone-500 text-center mt-6">
                        By continuing you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.
                    </p>
                    {mode === 'login' && role !== 'host' && (
                        <p className="text-sm text-center mt-4">Own a hotel or homestay? <button className="text-primary font-semibold" onClick={() => { setMode('register'); setRole('host'); }}>Become a host</button></p>
                    )}
                </div>
            </main>
            <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} defaultEmail={form.email} />
        </div>
    );
};

export default AuthPage;
