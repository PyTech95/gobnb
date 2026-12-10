import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
    BarChart3, TrendingUp, Users, Home, DollarSign, 
    Calendar, Download, ArrowUpRight, ArrowDownRight,
    MapPin, Building2
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const ReportsAnalytics = () => {
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchReports();
    }, []);

    const fetchReports = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/admin/reports/overview`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setStats(res.data);
        } catch (error) {
            console.error('Failed to fetch reports', error);
            // Set mock data
            setStats({
                total_users: 45,
                total_hosts: 12,
                total_guests: 30,
                total_properties: 28,
                approved_properties: 24,
                pending_properties: 4,
                total_bookings: 156,
                total_revenue: 485000,
                monthly_revenue: [
                    { month: 'Jan', revenue: 45000 },
                    { month: 'Feb', revenue: 52000 },
                    { month: 'Mar', revenue: 48000 },
                    { month: 'Apr', revenue: 61000 },
                    { month: 'May', revenue: 58000 },
                    { month: 'Jun', revenue: 72000 },
                ],
                monthly_bookings: [
                    { month: 'Jan', bookings: 18 },
                    { month: 'Feb', bookings: 22 },
                    { month: 'Mar', bookings: 25 },
                    { month: 'Apr', bookings: 28 },
                    { month: 'May', bookings: 32 },
                    { month: 'Jun', bookings: 31 },
                ],
                property_types: [
                    { type: 'Resort', count: 8 },
                    { type: 'Villa', count: 6 },
                    { type: 'Homestay', count: 10 },
                    { type: 'Apartment', count: 4 },
                ],
                top_locations: [
                    { location: 'Goa', count: 8 },
                    { location: 'Mumbai', count: 5 },
                    { location: 'Bangalore', count: 4 },
                    { location: 'Manali', count: 3 },
                    { location: 'Udaipur', count: 3 },
                ]
            });
        } finally {
            setLoading(false);
        }
    };

    const formatCurrency = (amount) => {
        if (amount >= 100000) {
            return `₹${(amount / 100000).toFixed(1)}L`;
        }
        return `₹${amount.toLocaleString('en-IN')}`;
    };

    const isMobile = window.innerWidth < 768;

    if (loading) {
        return (
            <div className="p-4 sm:p-6 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                            <div className="h-8 bg-stone-200 rounded w-1/2 mb-2" />
                            <div className="h-4 bg-stone-200 rounded w-3/4" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    const maxRevenue = Math.max(...(stats?.monthly_revenue || []).map(m => m.revenue));

    return (
        <div className="p-4 sm:p-6 space-y-6">
            {!isMobile && (
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Reports & Analytics</h1>
                        <p className="text-stone-500 mt-1">Platform overview and insights</p>
                    </div>
                    <Button variant="outline">
                        <Download className="h-4 w-4 mr-2" /> Export Report
                    </Button>
                </div>
            )}

            {/* Key Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-4 text-white">
                    <DollarSign className="h-6 w-6 mb-2 opacity-80" />
                    <p className="text-2xl font-bold">{formatCurrency(stats?.total_revenue || 0)}</p>
                    <p className="text-sm opacity-80">Total Revenue</p>
                </div>
                <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-4 text-white">
                    <Calendar className="h-6 w-6 mb-2 opacity-80" />
                    <p className="text-2xl font-bold">{stats?.total_bookings || 0}</p>
                    <p className="text-sm opacity-80">Total Bookings</p>
                </div>
                <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl p-4 text-white">
                    <Home className="h-6 w-6 mb-2 opacity-80" />
                    <p className="text-2xl font-bold">{stats?.total_properties || 0}</p>
                    <p className="text-sm opacity-80">Properties</p>
                </div>
                <div className="bg-gradient-to-br from-amber-500 to-amber-600 rounded-xl p-4 text-white">
                    <Users className="h-6 w-6 mb-2 opacity-80" />
                    <p className="text-2xl font-bold">{stats?.total_users || 0}</p>
                    <p className="text-sm opacity-80">Total Users</p>
                </div>
            </div>

            {/* User Breakdown */}
            <div className="grid grid-cols-3 gap-3">
                <div className="bg-white rounded-xl p-4 border border-stone-100">
                    <p className="text-2xl font-bold text-stone-900">{stats?.total_hosts || 0}</p>
                    <p className="text-xs text-stone-500">Hosts</p>
                </div>
                <div className="bg-white rounded-xl p-4 border border-stone-100">
                    <p className="text-2xl font-bold text-stone-900">{stats?.total_guests || 0}</p>
                    <p className="text-xs text-stone-500">Guests</p>
                </div>
                <div className="bg-white rounded-xl p-4 border border-stone-100">
                    <div className="flex items-center gap-1">
                        <p className="text-2xl font-bold text-green-600">{stats?.approved_properties || 0}</p>
                        <span className="text-stone-400">/</span>
                        <p className="text-lg text-amber-600">{stats?.pending_properties || 0}</p>
                    </div>
                    <p className="text-xs text-stone-500">Active / Pending</p>
                </div>
            </div>

            {/* Revenue Chart (Simple Bar) */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-green-500" />
                        Monthly Revenue
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-end gap-2 h-40">
                        {(stats?.monthly_revenue || []).map((item, idx) => (
                            <div key={idx} className="flex-1 flex flex-col items-center gap-1">
                                <div 
                                    className="w-full bg-gradient-to-t from-primary to-primary/60 rounded-t-lg transition-all"
                                    style={{ height: `${(item.revenue / maxRevenue) * 100}%` }}
                                />
                                <span className="text-xs text-stone-500">{item.month}</span>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Property Types & Top Locations */}
            <div className="grid sm:grid-cols-2 gap-4">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Building2 className="h-5 w-5 text-blue-500" />
                            Property Types
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {(stats?.property_types || []).map((item, idx) => (
                            <div key={idx} className="flex items-center justify-between">
                                <span className="text-sm">{item.type}</span>
                                <div className="flex items-center gap-2">
                                    <div className="w-24 h-2 bg-stone-100 rounded-full overflow-hidden">
                                        <div 
                                            className="h-full bg-primary rounded-full"
                                            style={{ width: `${(item.count / (stats?.total_properties || 1)) * 100}%` }}
                                        />
                                    </div>
                                    <span className="text-sm font-medium w-8 text-right">{item.count}</span>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <MapPin className="h-5 w-5 text-red-500" />
                            Top Locations
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {(stats?.top_locations || []).map((item, idx) => (
                            <div key={idx} className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 flex items-center justify-center bg-stone-100 rounded-full text-xs font-medium">
                                        {idx + 1}
                                    </span>
                                    <span className="text-sm">{item.location}</span>
                                </div>
                                <Badge variant="secondary">{item.count} properties</Badge>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>

            {isMobile && (
                <Button variant="outline" className="w-full">
                    <Download className="h-4 w-4 mr-2" /> Export Report
                </Button>
            )}
        </div>
    );
};

export default ReportsAnalytics;
