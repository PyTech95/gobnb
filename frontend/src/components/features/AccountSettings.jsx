import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import BlockedUsers from '../safety/BlockedUsers';

/** Profile, password and account deletion. Used by guest, host and admin. */
export default function AccountSettings() {
  const { user, logout, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [del, setDel] = useState({ open: false, password: '', confirm: '' });
  const [busy, setBusy] = useState('');

  const saveProfile = async (e) => {
    e.preventDefault(); setBusy('profile');
    try { await api.put('/auth/me', { name, phone }); refreshUser && refreshUser(); toast.success('Profile saved'); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
  };
  const changePw = async (e) => {
    e.preventDefault();
    if (pw.next.length < 6) return toast.error('New password must be at least 6 characters');
    setBusy('pw');
    try { await api.post('/auth/change-password', { current_password: pw.current, new_password: pw.next }); setPw({ current: '', next: '' }); toast.success('Password changed'); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
  };
  const deleteAccount = async () => {
    setBusy('del');
    try {
      await api.delete('/auth/me', { data: { password: del.password, confirm: del.confirm.trim().toUpperCase() } });
      toast.success('Your account has been deleted');
      logout();
      window.location.href = '/';
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
  };

  return (
    <div className="space-y-6 max-w-2xl" data-testid="account-settings">
      <Card>
        <CardHeader><CardTitle>Profile</CardTitle><CardDescription>{user?.email}</CardDescription></CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
            <div><Label htmlFor="acc-name">Full name</Label><Input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} required /></div>
            <div><Label htmlFor="acc-phone">Mobile number</Label><Input id="acc-phone" type="tel" inputMode="tel" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            <Button type="submit" disabled={busy === 'profile'}>{busy === 'profile' ? 'Saving…' : 'Save profile'}</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Password</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={changePw} className="space-y-4">
            <div><Label htmlFor="acc-cur">Current password</Label><Input id="acc-cur" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
            <div><Label htmlFor="acc-new">New password</Label><Input id="acc-new" type="password" autoComplete="new-password" minLength={6} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required /></div>
            <Button type="submit" disabled={busy === 'pw'}>{busy === 'pw' ? 'Saving…' : 'Change password'}</Button>
          </form>
        </CardContent>
      </Card>
      {!['super_admin', 'admin'].includes(user?.role) && <BlockedUsers />}
      <Card className="border-red-200">
        <CardHeader><CardTitle className="text-red-700">Delete account</CardTitle>
          <CardDescription>Your profile and saved places are removed permanently. Booking records are kept anonymously for tax and legal reasons.</CardDescription></CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button variant="destructive" onClick={() => setDel({ open: true, password: '', confirm: '' })}>Delete my account</Button>
          <Link to="/privacy" className="text-sm text-stone-500 underline">Privacy policy</Link>
          <Link to="/terms" className="text-sm text-stone-500 underline">Terms</Link>
        </CardContent>
      </Card>
      <Dialog open={del.open} onOpenChange={(v) => setDel({ ...del, open: v })}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Delete your account?</DialogTitle><DialogDescription>This cannot be undone.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div><Label htmlFor="del-pw">Password <span className="font-normal text-stone-500">(leave empty if you sign in with OTP)</span></Label><Input id="del-pw" type="password" autoComplete="current-password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} /></div>
            <div><Label htmlFor="del-confirm">Type DELETE to confirm</Label><Input id="del-confirm" autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} value={del.confirm} onChange={(e) => setDel({ ...del, confirm: e.target.value })} /></div>
            <Button variant="destructive" className="w-full" disabled={del.confirm.trim().toUpperCase() !== 'DELETE' || busy === 'del'} onClick={deleteAccount}>
              {busy === 'del' ? 'Deleting…' : 'Delete account permanently'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
