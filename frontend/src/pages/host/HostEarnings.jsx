import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api, formatINR } from '../../lib/api';

const Stat = ({ label, value, hint }) => (
    <Card><CardContent className="p-4 sm:p-5">
        <p className="text-sm text-stone-500">{label}</p>
        <p className="text-2xl font-bold text-stone-900 mt-1">{value}</p>
        {hint && <p className="text-xs text-stone-500 mt-1">{hint}</p>}
    </CardContent></Card>
);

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
                                        <Badge className={it.status === 'paid_out' ? 'bg-green-100 text-green-700' : it.status === 'due' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-700'}>{it.status === 'paid_out' ? 'Paid out' : it.status === 'due' ? 'Processing' : 'Upcoming'}</Badge>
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
