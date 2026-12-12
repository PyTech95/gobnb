import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Wallet, TrendingUp, Copy, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { api, errorMessage, formatINR } from '../../lib/api';

const STATUS_LABEL = { pending: 'Due', upcoming: 'Upcoming', completed: 'Paid', scheduled: 'Auto (Razorpay)' };
const STATUS_COLOR = {
    pending: 'bg-amber-100 text-amber-800',
    upcoming: 'bg-stone-100 text-stone-700',
    completed: 'bg-green-100 text-green-700',
    scheduled: 'bg-blue-100 text-blue-700',
};

const copy = (text) => {
    navigator.clipboard?.writeText(text).then(() => toast.success('Copied'), () => {});
};

const MarkPaidDialog = ({ payout, onClose, onDone }) => {
    const [reference, setReference] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { setReference(''); }, [payout]);
    if (!payout) return null;
    const bank = payout.bank;

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            await api.post(`/admin/payouts/${payout.booking_id}/mark-paid`, { reference });
            toast.success(`Payout to ${payout.host_name} marked as paid`);
            onDone();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={!!payout} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Send payout of {formatINR(payout.net_amount)}</DialogTitle>
                    <DialogDescription>
                        Transfer the money from your bank or UPI app, then enter the UTR / transaction reference here.
                    </DialogDescription>
                </DialogHeader>
                {bank ? (
                    <div className="rounded-lg border bg-stone-50 p-3 text-sm space-y-1.5">
                        {[
                            ['Account holder', bank.account_holder],
                            ['Account number', bank.account_number],
                            ['IFSC', bank.ifsc],
                            ['UPI ID', bank.upi_id],
                        ].filter(([, v]) => v).map(([k, v]) => (
                            <div key={k} className="flex items-center justify-between gap-2">
                                <span className="text-stone-500">{k}</span>
                                <button type="button" onClick={() => copy(v)} className="font-mono flex items-center gap-1 hover:text-primary">
                                    {v} <Copy className="h-3 w-3" />
                                </button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm flex gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                        The host has not added bank or UPI details yet. Ask them to add these in Host Settings.
                    </div>
                )}
                <form onSubmit={submit} className="space-y-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="payout-ref">UTR / reference</Label>
                        <Input id="payout-ref" value={reference} onChange={(e) => setReference(e.target.value)}
                            minLength={3} maxLength={60} required placeholder="e.g. 412345678901" />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={busy || reference.trim().length < 3} data-testid="mark-paid-submit">
                            {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Mark as paid
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

const PayoutManagement = () => {
    const [payouts, setPayouts] = useState([]);
    const [walletStats, setWalletStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState('pending');
    const [paying, setPaying] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [p, w] = await Promise.all([api.get('/admin/payouts'), api.get('/admin/wallet-stats')]);
            setPayouts(p.data);
            setWalletStats(w.data);
        } catch (err) {
            toast.error(errorMessage(err, 'Could not load payouts'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const count = (s) => payouts.filter((p) => p.status === s).length;
    const filtered = filterStatus === 'all' ? payouts : payouts.filter((p) => p.status === filterStatus);

    const stats = [
        { label: 'Platform earnings', sub: 'Service fees + commission', value: walletStats?.totalBalance, icon: Wallet, cls: 'bg-gradient-to-br from-primary/10 to-primary/5' },
        { label: 'Payouts due', sub: `${count('pending')} stays checked in`, value: walletStats?.pendingPayouts, color: 'text-amber-600' },
        { label: 'Payouts sent', sub: 'All time', value: walletStats?.completedPayouts, color: 'text-green-600' },
        { label: 'Refunded to guests', sub: 'All time', value: walletStats?.refunded, color: 'text-stone-700', trend: true },
    ];

    return (
        <div className="p-4 sm:p-8 space-y-6">
            <div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Payouts & Wallet</h1>
                <p className="text-stone-500 mt-1">A payout is due once the guest has checked in. Send it by bank or UPI, then mark it paid. Hosts connected to automatic payouts are paid by Razorpay Route after check-in (switch it on in System Settings › Payouts).</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                {stats.map((s) => (
                    <Card key={s.label} className={s.cls}>
                        <CardContent className="pt-6">
                            <div className={`text-xl sm:text-2xl font-bold ${s.color || ''}`}>{formatINR(s.value || 0)}</div>
                            <div className="text-sm text-stone-600">{s.label}</div>
                            <div className="text-xs text-stone-400 mt-1 flex items-center gap-1">
                                {s.trend && <TrendingUp className="h-3 w-3" />}{s.sub}
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <Tabs value={filterStatus} onValueChange={setFilterStatus}>
                <TabsList className="flex-wrap h-auto">
                    <TabsTrigger value="pending">Due ({count('pending')})</TabsTrigger>
                    <TabsTrigger value="upcoming">Upcoming ({count('upcoming')})</TabsTrigger>
                    <TabsTrigger value="scheduled">Automatic ({count('scheduled')})</TabsTrigger>
                    <TabsTrigger value="completed">Paid ({count('completed')})</TabsTrigger>
                    <TabsTrigger value="all">All</TabsTrigger>
                </TabsList>
            </Tabs>

            <Card>
                <CardContent className="p-0 overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Host</TableHead>
                                <TableHead>Stay</TableHead>
                                <TableHead>Stay price</TableHead>
                                <TableHead>Commission</TableHead>
                                <TableHead>Payout</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center py-8">
                                        <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                                    </TableCell>
                                </TableRow>
                            ) : filtered.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center py-8 text-stone-500">Nothing here right now.</TableCell>
                                </TableRow>
                            ) : filtered.map((p) => (
                                <TableRow key={p.id}>
                                    <TableCell>
                                        <div className="font-semibold text-stone-900">{p.host_name}</div>
                                        <div className="text-xs text-stone-500">{p.host_email}</div>
                                        {!p.bank && <div className="text-xs text-amber-700 mt-0.5">No bank details yet</div>}
                                    </TableCell>
                                    <TableCell>
                                        <div className="text-sm">{p.property_name}</div>
                                        <div className="text-xs text-stone-500">
                                            {p.check_in ? format(new Date(p.check_in), 'dd MMM') : '-'} – {p.checkout_date ? format(new Date(p.checkout_date), 'dd MMM yyyy') : '-'}
                                        </div>
                                    </TableCell>
                                    <TableCell>{formatINR(p.booking_amount)}</TableCell>
                                    <TableCell className="text-stone-600">{formatINR(p.commission)}</TableCell>
                                    <TableCell className="font-bold text-green-700">{formatINR(p.net_amount)}</TableCell>
                                    <TableCell>
                                        <Badge className={STATUS_COLOR[p.status]}>{STATUS_LABEL[p.status] || p.status}</Badge>
                                        {p.payment_status === 'partially_refunded' && <div className="text-xs text-stone-500 mt-1">After partial refund</div>}
                                        {p.status === 'scheduled' && p.auto_release_at && <div className="text-xs text-stone-500 mt-1">Releases {format(new Date(p.auto_release_at), 'dd MMM')}</div>}
                                        {p.status !== 'scheduled' && p.status !== 'completed' && p.auto_error && <div className="text-xs text-amber-700 mt-1 max-w-[180px]">Auto payout: {p.auto_error}</div>}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {p.status === 'completed' ? (
                                            <span className="text-xs text-stone-500">Ref {p.reference}</span>
                                        ) : p.status === 'scheduled' ? (
                                            <span className="text-xs text-stone-500">{p.route_transfer_id}</span>
                                        ) : (
                                            <Button size="sm" variant={p.status === 'pending' ? 'default' : 'outline'} onClick={() => setPaying(p)}>
                                                Mark paid
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <MarkPaidDialog payout={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); load(); }} />
        </div>
    );
};

export default PayoutManagement;
