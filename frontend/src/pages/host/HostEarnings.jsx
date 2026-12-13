import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api, formatINR } from '../../lib/api';

const Stat = ({ label, value, hint }) => (
    <Card><CardContent className="p-4 sm:p-5">
        <p className="text-sm text-stone-500">{label}</p>
        <p className="text-2xl font-bold text-stone-900 mt-1">{value}</p>
        {hint && <p className="text-xs text-stone-500 mt-1">{hint}</p>}
    </CardContent></Card>
);

const AUTO_STATUS = {
    activated: ['Connected', 'bg-green-100 text-green-700', 'Payouts reach your bank automatically the day after guest check-in.'],
    created: ['Checking', 'bg-amber-100 text-amber-800', 'Razorpay is checking your bank details. This usually takes 1-2 working days.'],
    under_review: ['Checking', 'bg-amber-100 text-amber-800', 'Razorpay is checking your bank details. This usually takes 1-2 working days.'],
    needs_clarification: ['Action needed', 'bg-red-100 text-red-700', 'Razorpay needs more details. Check your email from Razorpay or contact GoBnB support.'],
    suspended: ['Paused', 'bg-red-100 text-red-700', 'Razorpay has paused this account. GoBnB will send your payouts by bank transfer.'],
};

// Shown only when GoBnB has switched on automatic payouts (live Razorpay Route).
const AutoPayoutsCard = () => {
    const [st, setSt] = useState(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    useEffect(() => { api.get('/host/auto-payouts').then((r) => setSt(r.data)).catch(() => {}); }, []);
    if (!st || (!st.available && st.status === 'not_connected')) return null;
    const run = async (path) => {
        setBusy(true); setErr('');
        try { const r = await api.post(path); setSt(r.data); } catch (e) { setErr(e.response?.data?.detail || 'Something went wrong'); }
        setBusy(false);
    };
    const [label, cls, text] = AUTO_STATUS[st.status] || [];
    return (
        <Card data-testid="auto-payouts-card"><CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div>
                <p className="font-semibold text-stone-900">Automatic payouts {label && <Badge className={`ml-2 ${cls}`}>{label}</Badge>}</p>
                <p className="text-sm text-stone-500 mt-0.5">{text || 'Get every payout straight to your bank account by Razorpay, the day after check-in. Uses the bank account in your payout details.'}</p>
                {st.message && <p className="text-xs text-amber-700 mt-1">{st.message}</p>}
                {err && <p className="text-xs text-red-600 mt-1">{err}</p>}
            </div>
            {st.status === 'not_connected'
                ? <Button onClick={() => run('/host/auto-payouts/connect')} disabled={busy} className="shrink-0">{busy ? 'Connecting…' : 'Turn on'}</Button>
                : st.status !== 'activated' && <Button variant="outline" onClick={() => run('/host/auto-payouts/refresh')} disabled={busy} className="shrink-0">{busy ? 'Checking…' : 'Check status'}</Button>}
        </CardContent></Card>
    );
};

const HostEarnings = () => {
    const [d, setD] = useState(null);
    useEffect(() => { api.get('/host/earnings').then(r => setD(r.data)).catch(() => setD({ trend: [], items: [] })); }, []);
    if (!d) return <div className="p-8"><div className="h-40 bg-stone-100 rounded-xl animate-pulse" /></div>;

    return (
        <div className="p-4 sm:p-8 space-y-6" data-testid="host-earnings">
            <div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Earnings</h1>
                <p className="text-stone-500 mt-1">{Number(d.commission_percent) === 0 ? 'You keep 100% of the stay price: GoBnB charges hosts 0% commission.' : `Your payout is the stay price minus the ${d.commission_percent}% GoBnB commission.`}</p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Stat label="This month" value={formatINR(d.this_month)}
                    hint={d.change_percent != null ? `${d.change_percent >= 0 ? '+' : ''}${d.change_percent}% vs last month` : null} />
                <Stat label="Upcoming payouts" value={formatINR(d.upcoming)} hint="Sent to your bank after guest check-in" />
                <Stat label="Paid out" value={formatINR(d.paid_out)} hint="Already sent to your account" />
                <Stat label="All time" value={formatINR(d.total_earnings)} />
            </div>
            <AutoPayoutsCard />
            <Card>
                <CardHeader><CardTitle className="text-base">Payouts by month of check-in (₹)</CardTitle></CardHeader>
                <CardContent className="h-64 pl-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={d.trend} margin={{ left: 8, right: 8 }}>
                            <CartesianGrid vertical={false} stroke="#eee" />
                            <XAxis dataKey="month" tickFormatter={(m) => m.split(' ')[0]} tick={{ fontSize: 12 }} />
                            <YAxis tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} tick={{ fontSize: 12 }} width={44} />
                            <Tooltip formatter={(v) => formatINR(v)} />
                            <Bar dataKey="earnings" name="Payout" fill="#e07b39" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </CardContent>
            </Card>
            <Card>
                <CardHeader><CardTitle className="text-base">Bookings</CardTitle></CardHeader>
                <CardContent className="p-0">
                    {d.items.length === 0 ? <p className="p-6 text-center text-stone-500">No confirmed bookings yet.</p> : (
                        <div className="divide-y">
                            {d.items.map(it => (
                                <div key={it.booking_id} className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3">
                                    <div className="min-w-0">
                                        <p className="font-medium truncate">{it.property_name}</p>
                                        <p className="text-xs text-stone-500">{new Date(it.check_in).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · {it.nights} night{it.nights > 1 ? 's' : ''} · guest paid {formatINR(it.guest_paid)}</p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="font-semibold">{formatINR(it.payout)}</p>
                                        <Badge className={it.status === 'paid_out' ? 'bg-green-100 text-green-700' : it.status === 'due' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-700'}>{it.status === 'paid_out' ? 'Paid out' : it.status === 'due' ? 'Processing' : it.status === 'scheduled' ? 'Automatic' : 'Upcoming'}</Badge>
                                        {it.status === 'scheduled' && it.auto_release_at && <p className="text-[11px] text-stone-500 mt-0.5">Bank transfer from {new Date(it.auto_release_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};

export default HostEarnings;
