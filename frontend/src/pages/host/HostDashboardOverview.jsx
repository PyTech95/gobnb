import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Home, Calendar, Users, DollarSign, TrendingUp, Plus, Edit, Eye } from 'lucide-react';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { API } from '../../lib/config';


const HostDashboardOverview = () => {
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchHostStats();
    }, []);

    const fetchHostStats = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/host/stats`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setStats(res.data);
        } catch (error) {
            console.error('Failed to fetch stats', error);
            // Set mock data if API fails
            setStats({
                hostName: 'Host',
                totalProperties: 0,
                activeProperties: 0,
                todayBookings: 0,
                upcomingCheckins: 0,
                currentGuests: 0,
                monthlyEarnings: 0,
                pendingPayouts: 0,
                earningsTrend: [],
                bookingsPerProperty: [],
                bookingSources: [],
                recentActivity: []
            });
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

    const COLORS = ['#e07b39', '#2563eb', '#10b981', '#f59e0b'];

    return (
        <div className="p-6 sm:p-8 space-y-6">
            {/* Welcome Section */}
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Welcome back, {stats?.hostName}!</h1>
                <p className="text-stone-500 mt-1">Here's what's happening with your properties today</p>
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
                            {stats?.activeProperties || 0} active listings
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-stone-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500 flex items-center justify-between">
                            Today's Bookings
                            <Calendar className="h-4 w-4 text-primary" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-stone-900">{stats?.todayBookings || 0}</div>
                        <p className="text-xs text-stone-500 mt-1">
                            {stats?.upcomingCheckins || 0} upcoming check-ins
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-stone-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500 flex items-center justify-between">
                            Current Guests
                            <Users className="h-4 w-4 text-primary" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-stone-900">{stats?.currentGuests || 0}</div>
                        <p className="text-xs text-stone-500 mt-1">
                            Guests staying now
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-stone-200 bg-gradient-to-br from-primary/5 to-primary/10">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-stone-500 flex items-center justify-between">
                            Monthly Earnings
                            <DollarSign className="h-4 w-4 text-primary" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-stone-900">₹{(stats?.monthlyEarnings || 0).toLocaleString('en-IN')}</div>
                        <p className="text-xs text-stone-500 mt-1">
                            ₹{(stats?.pendingPayouts || 0).toLocaleString('en-IN')} pending
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Button className="h-20 flex flex-col gap-2">
                    <Plus className="h-6 w-6" />
                    <span>Add New Property</span>
                </Button>
                <Button variant="outline" className="h-20 flex flex-col gap-2">
                    <Edit className="h-6 w-6" />
                    <span>Edit Calendar</span>
                </Button>
                <Button variant="outline" className="h-20 flex flex-col gap-2">
                    <Eye className="h-6 w-6" />
                    <span>View All Bookings</span>
                </Button>
                <Button variant="outline" className="h-20 flex flex-col gap-2">
                    <Users className="h-6 w-6" />
                    <span>Contact Support</span>
                </Button>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Monthly Earnings Trend */}
                <Card className="border-stone-200">
                    <CardHeader>
                        <CardTitle>Monthly Earnings Trend</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                            <LineChart data={stats?.earningsTrend || []}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                                <XAxis dataKey="month" stroke="#6b7280" />
                                <YAxis stroke="#6b7280" />
                                <Tooltip />
                                <Legend />
                                <Line type="monotone" dataKey="earnings" stroke="#e07b39" strokeWidth={2} />
                            </LineChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Bookings Per Property */}
                <Card className="border-stone-200">
                    <CardHeader>
                        <CardTitle>Bookings Per Property</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                            <BarChart data={stats?.bookingsPerProperty || []}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                                <XAxis dataKey="property" stroke="#6b7280" />
                                <YAxis stroke="#6b7280" />
                                <Tooltip />
                                <Legend />
                                <Bar dataKey="bookings" fill="#e07b39" />
                            </BarChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Booking Sources */}
                <Card className="border-stone-200">
                    <CardHeader>
                        <CardTitle>Booking Sources</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                            <PieChart>
                                <Pie
                                    data={stats?.bookingSources || []}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    label={(entry) => `${entry.name}: ${entry.value}`}
                                    outerRadius={80}
                                    fill="#8884d8"
                                    dataKey="value"
                                >
                                    {(stats?.bookingSources || []).map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip />
                            </PieChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Recent Activity */}
                <Card className="border-stone-200">
                    <CardHeader>
                        <CardTitle>Recent Activity</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {(stats?.recentActivity || []).map((activity, idx) => (
                                <div key={idx} className="flex items-start gap-3 p-3 bg-stone-50 rounded-lg">
                                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                        <Calendar className="h-4 w-4 text-primary" />
                                    </div>
                                    <div className="flex-1">
                                        <div className="text-sm font-bold text-stone-900">{activity.title}</div>
                                        <div className="text-xs text-stone-500">{activity.description}</div>
                                        <div className="text-xs text-stone-400 mt-1">{activity.time}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
};

export default HostDashboardOverview;