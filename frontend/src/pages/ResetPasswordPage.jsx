import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LOGO_URL } from '../lib/brand';
import { api, errorMessage } from '../lib/api';

const ResetPasswordPage = () => {
    const [params] = useSearchParams();
    const token = params.get('token') || '';
    const navigate = useNavigate();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        if (password.length < 6) return toast.error('Password must be at least 6 characters');
        if (password !== confirm) return toast.error('Passwords do not match');
        setBusy(true);
        try {
            const res = await api.post('/auth/reset-password', { token, password });
            toast.success(res.data.message || 'Password updated');
            navigate('/login', { replace: true });
        } catch (err) {
            toast.error(errorMessage(err, 'Could not reset password'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="min-h-screen bg-stone-50 flex items-center justify-center px-4 py-10">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-stone-200 p-6 sm:p-8">
                <Link to="/" className="block mb-6"><img src={LOGO_URL} alt="GoBnB" className="h-10" /></Link>
                <h1 className="text-2xl font-bold mb-1">Set a new password</h1>
                {!token ? (
                    <p className="text-stone-600 mt-4">This link is missing its reset code. Ask for a new link from the{' '}
                        <Link to="/login" className="text-primary underline">sign-in page</Link>.</p>
                ) : (
                    <form onSubmit={submit} className="space-y-4 mt-6">
                        <div className="space-y-2">
                            <Label htmlFor="rp-pass">New password</Label>
                            <div className="relative">
                                <Input id="rp-pass" type={show ? 'text' : 'password'} value={password} minLength={6} required
                                    onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" className="h-12 pr-11" />
                                <button type="button" onClick={() => setShow(!show)} aria-label="Show password"
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-stone-500">
                                    {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                                </button>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="rp-confirm">Confirm password</Label>
                            <Input id="rp-confirm" type={show ? 'text' : 'password'} value={confirm} required
                                onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" className="h-12" />
                        </div>
                        <Button type="submit" className="w-full h-12" disabled={busy} data-testid="reset-submit">
                            {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Update password
                        </Button>
                    </form>
                )}
            </div>
        </div>
    );
};

export default ResetPasswordPage;
