import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Landmark } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import AccountSettings from '../../components/features/AccountSettings';
import NotificationSettings from '../../components/features/NotificationSettings';

const PayoutDetails = () => {
    const [d, setD] = useState(null);
    const [f, setF] = useState({ account_holder: '', account_number: '', ifsc: '', upi_id: '', pan: '' });
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        api.get('/host/payout-details').then(({ data }) => {
            setD(data);
            setF({ account_holder: data.account_holder, account_number: '', ifsc: data.ifsc, upi_id: data.upi_id, pan: data.pan });
        }).catch(() => setD({}));
    }, []);

    const save = async (e) => {
        e.preventDefault(); setBusy(true);
        try {
            const { data } = await api.put('/host/payout-details', { ...f, account_number: f.account_number || null });
            setD(data); setF({ ...f, account_number: '' });
            toast.success('Payout details saved');
        } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
    };

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2"><Landmark className="h-5 w-5" />Payout details</CardTitle>
                    {d && <Badge className={d.complete ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}>{d.complete ? 'Ready for payouts' : 'Add details to get paid'}</Badge>}
                </div>
                <CardDescription>Your earnings are sent here after each guest checks in. Add a bank account or a UPI ID.</CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={save} className="space-y-4">
                    <div><Label htmlFor="pd-name">Account holder name</Label><Input id="pd-name" value={f.account_holder} onChange={(e) => setF({ ...f, account_holder: e.target.value })} required /></div>
                    <div className="grid sm:grid-cols-2 gap-4">
                        <div><Label htmlFor="pd-acct">Bank account number</Label>
                            <Input id="pd-acct" inputMode="numeric" autoComplete="off" placeholder={d?.account_number_masked ? `Saved (${d.account_number_masked})` : '1234567890'} value={f.account_number} onChange={(e) => setF({ ...f, account_number: e.target.value })} /></div>
                        <div><Label htmlFor="pd-ifsc">IFSC</Label><Input id="pd-ifsc" placeholder="HDFC0001234" value={f.ifsc} onChange={(e) => setF({ ...f, ifsc: e.target.value.toUpperCase() })} /></div>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                        <div><Label htmlFor="pd-upi">UPI ID (optional)</Label><Input id="pd-upi" placeholder="name@okhdfcbank" value={f.upi_id} onChange={(e) => setF({ ...f, upi_id: e.target.value })} /></div>
                        <div><Label htmlFor="pd-pan">PAN (for TDS)</Label><Input id="pd-pan" placeholder="ABCDE1234F" value={f.pan} onChange={(e) => setF({ ...f, pan: e.target.value.toUpperCase() })} /></div>
                    </div>
                    <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save payout details'}</Button>
                </form>
            </CardContent>
        </Card>
    );
};

const HostSettings = () => (
    <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
        <div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Settings</h1>
            <p className="text-stone-500 mt-1">Payouts, profile and security</p>
        </div>
        <PayoutDetails />
        <AccountSettings />
        <NotificationSettings />
    </div>
);

export default HostSettings;
