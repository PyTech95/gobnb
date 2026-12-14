import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Home, Users, Calendar, DollarSign, TrendingUp, TrendingDown, Clock } from 'lucide-react';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { API } from '../../lib/config';


const DashboardOverview = () => {
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchStats();
    }, []);

    const fetchStats = async () => {
        try {
            const res = await axios.get(`${API}/admin/stats`);
            setStats(res.data);
        } catch (error) {
            console.error('Failed to fetch stats', error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full">
                <div className="animate-spin h-12 w-12 border-4 border-primary border-t-transparent rounded-full"></div>
            </div>
        );
    }

    const COLORS = ['#e07b39', '#2563eb', '#10b981', '#f59e0b', '#8b5cf6'];

    return (
        <div className="p-6 sm:p-8 space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Super Admin Dashboard</h1>
                <p className="text-stone-500 mt-1">Complete platform overview and analytics</p>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card className="border-stone-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500 flex items-center justify-between">
                            Total Properties
                            <Home className="h-4 w-4 text-primary" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-stone-900">{stats?.totalProperties || 0}</div>
                        <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                            <TrendingUp className="h-3 w-3" />
                            {stats?.pendingProperties || 0} pending approval
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-stone-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500 flex items-center justify-between">
                            Active Hosts
                            <Users className="h-4 w-4 text-primary" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-stone-900">{stats?.totalHosts || 0}</div>
                        <p className="text-xs text-stone-500 mt-1">
                            {stats?.verifiedHosts || 0} verified
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-stone-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500 flex items-center justify-between">
                            Total Bookings
                            <Calendar className="h-4 w-4 text-primary" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-stone-900">{stats?.totalBookings || 0}</div>
                        <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                            <TrendingUp className="h-3 w-3" />
                            {stats?.thisWeekBookings || 0} this week
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-stone-200 bg-gradient-to-br from-primary/5 to-primary/10">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500 flex items-center justify-between">
                            Platform Revenue
                            <DollarSign className="h-4 w-4 text-primary" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-stone-900">₹{(stats?.platformRevenue || 0).toLocaleString('en-IN')}</div>
                        <p className="text-xs text-stone-500 mt-1">
                            {stats?.commissionRate ?? 0}% host commission
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Secondary KPIs */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="border-stone-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500 flex items-center justify-between">
                            Pending Payouts
                            <Clock className="h-4 w-4 text-orange-500" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-stone-900">₹{(stats?.pendingPayouts || 0).toLocaleString('en-IN')}</div>
                        <p className="text-xs text-stone-500 mt-1">{stats?.pendingPayoutCount || 0} requests</p>
                    </CardContent>
                </Card>

                <Card className="border-stone-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500">Refunds Processed</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-stone-900">₹{(stats?.refundsProcessed || 0).toLocaleString('en-IN')}</div>
                        <p className="text-xs text-stone-500 mt-1">{stats?.refundCount || 0} total</p>
                    </CardContent>
                </Card>

                <Card className="border-stone-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500">OTA Sync Status</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2">
                            <div className="h-3 w-3 bg-green-500 rounded-full animate-pulse"></div>
                            <span className="text-sm font-bold text-green-600">All Systems Operational</span>
                        </div>
                        <p className="text-xs text-stone-500 mt-1">Last sync: 2 mins ago</p>
                    </CardContent>
                </Card>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Bookings Over Time */}
                <Card className="border-stone-200">
                    <CardHeader>
                        <CardTitle>Bookings Over Time</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                            <LineChart data={stats?.bookingsOverTime || []}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                                <XAxis dataKey="date" stroke="#6b7280" />
                                <YAxis stroke="#6b7280" />
                                <Tooltip />
                                <Legend />
                                <Line type="monotone" dataKey="bookings" stroke="#e07b39" strokeWidth={2} />
                            </LineChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Revenue by City */}
                <Card className="border-stone-200">
                    <CardHeader>
                        <CardTitle>Revenue by City</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                            <BarChart data={stats?.revenueByCity || []}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                                <XAxis dataKey="city" stroke="#6b7280" />
                                <YAxis stroke="#6b7280" />
                                <Tooltip />
                                <Legend />
                                <Bar dataKey="revenue" fill="#e07b39" />
                            </BarChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Property Type Distribution */}
                <Card className="border-stone-200">
                    <CardHeader>
                        <CardTitle>Property Type Distribution</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                            <PieChart>
                                <Pie
                                    data={stats?.propertyTypeDistribution || []}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    label={(entry) => `${entry.name}: ${entry.value}`}
                                    outerRadius={80}
                                    fill="#8884d8"
                                    dataKey="value"
                                >
                                    {(stats?.propertyTypeDistribution || []).map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip />
                            </PieChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Commission Distribution */}
                <Card className="border-stone-200">
                    <CardHeader>
                        <CardTitle>Commission vs Host Earnings</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                            <PieChart>
                                <Pie
                                    data={[
                                        { name: 'Platform Commission', value: stats?.platformRevenue || 0 },
                                        { name: 'Host Earnings', value: stats?.hostEarnings || 0 }
                                    ]}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    label={(entry) => `${entry.name}: ₹${entry.value.toLocaleString('en-IN')}`}
                                    outerRadius={80}
                                    fill="#8884d8"
                                    dataKey="value"
                                >
                                    <Cell fill="#e07b39" />
                                    <Cell fill="#10b981" />
                                </Pie>
                                <Tooltip />
                            </PieChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
};

export default DashboardOverview;