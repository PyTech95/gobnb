import ListingHealthCard from '../../components/host/ListingHealthCard';
import ZeroCommissionCard from '../../components/host/ZeroCommissionCard';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import { format, differenceInHours } from 'date-fns';
import { 
    MessageSquare, AlertCircle, Clock, CheckCircle,
    TrendingUp, ChevronRight, Star, Calendar, Users,
    Bell, Home, DollarSign
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { API } from '../../lib/config';


const HostHome = ({ onNavigate }) => {
    const { user } = useAuth();
    const [stats, setStats] = useState({
        pendingRequests: 0,
        currentGuests: 0,
        upcomingCheckins: 0,
        monthlyEarnings: 0,
        unreadMessages: 0
    });
    const [guestUpdates, setGuestUpdates] = useState([]);
    const [recentActivity, setRecentActivity] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        try {
            const token = localStorage.getItem('token');
            
            // Fetch all data in parallel
            const [statsRes, bookingsRes, conversationsRes] = await Promise.all([
                axios.get(`${API}/host/stats`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
                axios.get(`${API}/bookings/host`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
                axios.get(`${API}/conversations`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
            ]);

            const bookings = bookingsRes?.data || [];
            const conversations = conversationsRes?.data || [];
            const today = new Date();
            const weekFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
            
            // Calculate pending requests
            const pendingRequests = bookings.filter(b => b.status === 'pending').length;
            
            // Calculate current guests (check_in <= today <= check_out with status confirmed)
            const currentGuests = bookings.filter(b => {
                if (b.status !== 'confirmed') return false;
                const checkIn = new Date(b.check_in);
                const checkOut = new Date(b.check_out);
                return checkIn <= today && today <= checkOut;
            }).length;
            
            // Calculate upcoming check-ins (within next 7 days)
            const upcomingCheckins = bookings.filter(b => {
                if (b.status !== 'confirmed' && b.status !== 'pending') return false;
                const checkIn = new Date(b.check_in);
                return checkIn >= today && checkIn <= weekFromNow;
            }).length;
            
            // Calculate unread messages
            const unreadMessages = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);
            
            // Get monthly earnings from stats or calculate from bookings
            const monthlyEarnings = statsRes?.data?.monthlyEarnings ?? 0;

            setStats({
                earningsChange: statsRes?.data?.earningsChangePercent ?? null,
                pendingRequests,
                currentGuests,
                upcomingCheckins,
                monthlyEarnings,
                unreadMessages
            });

            // Build guest updates from recent messages and upcoming arrivals
            const guestUpdatesList = [];
            
            // Add conversations with unread messages
            conversations.filter(c => c.unread_count > 0).slice(0, 2).forEach(conv => {
                guestUpdatesList.push({
                    id: conv.id,
                    type: 'question',
                    guest_name: conv.guest_name || 'Guest',
                    property_name: conv.property_name || 'Property',
                    message: conv.last_message || 'New message',
                    time_ago: conv.last_message_time ? formatTimeAgo(conv.last_message_time) : 'Just now',
                    hours_to_respond: 24,
                    urgent: true
                });
            });
            
            // Add guests arriving today
            bookings.filter(b => {
                if (b.status !== 'confirmed') return false;
                const checkIn = new Date(b.check_in);
                return checkIn.toDateString() === today.toDateString();
            }).slice(0, 2).forEach(booking => {
                guestUpdatesList.push({
                    id: booking.id,
                    type: 'arriving',
                    guest_name: booking.guest_name || 'Guest',
                    property_name: booking.property_name || 'Property',
                    message: `Arriving today`,
                    time_ago: 'Today',
                    urgent: false
                });
            });

            setGuestUpdates(guestUpdatesList);

            // Build recent activity from actual bookings
            const activityList = bookings
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                .slice(0, 3)
                .map(b => ({
                    type: 'booking',
                    title: b.status === 'confirmed' ? 'Booking confirmed' : 
                           b.status === 'pending' ? 'New booking request' : 
                           `Booking ${b.status}`,
                    description: `${b.guest_name || 'Guest'} - ${b.property_name || 'Property'}`,
                    time: formatTimeAgo(b.created_at)
                }));

            setRecentActivity(activityList.length > 0 ? activityList : [
                { type: 'info', title: 'No recent activity', description: 'Your activity will appear here', time: '' }
            ]);

        } catch (error) {
            console.error('Error fetching dashboard data', error);
            // Set default empty state on error
            setStats({
                pendingRequests: 0,
                currentGuests: 0,
                upcomingCheckins: 0,
                monthlyEarnings: 0,
                unreadMessages: 0
            });
            setGuestUpdates([]);
            setRecentActivity([]);
        }

        setLoading(false);
    };
    
    const formatTimeAgo = (dateString) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);
        
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;
        return format(date, 'MMM d');
    };

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good morning';
        if (hour < 18) return 'Good afternoon';
        return 'Good evening';
    };

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse space-y-6">
                    <div className="h-20 bg-stone-100 rounded-xl" />
                    <div className="grid grid-cols-4 gap-4">
                        {[1, 2, 3, 4].map(i => <div key={i} className="h-24 bg-stone-100 rounded-xl" />)}
                    </div>
                    <div className="h-48 bg-stone-100 rounded-xl" />
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6">
            {/* Welcome Header */}
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-stone-500">{getGreeting()},</p>
                    <h1 className="text-2xl font-bold text-stone-900">
                        Welcome back, {user?.name?.split(' ')[0] || 'Host'}!
                    </h1>
                </div>
                <Avatar className="h-12 w-12 border-2 border-white shadow-lg">
                    <AvatarImage src={user?.avatar_url} />
                    <AvatarFallback className="bg-primary text-white font-bold">
                        {user?.name?.charAt(0) || 'H'}
                    </AvatarFallback>
                </Avatar>
            </div>

            <ZeroCommissionCard onImport={() => onNavigate && onNavigate('properties')} onVerify={() => onNavigate && onNavigate('verification')} />

            <ListingHealthCard onGo={(go) => onNavigate?.({ editor: 'properties', calendar: 'calendar', 'ota-sync': 'ota-sync', verification: 'verification', earnings: 'earnings' }[go] || 'properties')} />

            {/* Guest Updates / Questions */}
            {guestUpdates.length > 0 && (
                <Card className="border-amber-200 bg-amber-50">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <AlertCircle className="h-5 w-5 text-amber-600" />
                                <CardTitle className="text-lg text-amber-900">Important guest updates</CardTitle>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => onNavigate?.('chat')} className="text-amber-700">
                                View all
                                <ChevronRight className="h-4 w-4 ml-1" />
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {guestUpdates.map(update => (
                            <div 
                                key={update.id}
                                className="bg-white rounded-lg p-4 border border-amber-100 cursor-pointer hover:shadow-sm transition-shadow"
                                onClick={() => onNavigate?.('chat', update)}
                            >
                                <div className="flex items-start gap-3">
                                    <Avatar className="h-10 w-10">
                                        <AvatarFallback className="bg-amber-100 text-amber-700">
                                            {update.guest_name?.charAt(0)}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="font-medium text-stone-900">{update.guest_name}</span>
                                            {update.urgent && (
                                                <Badge className="bg-red-100 text-red-700 text-xs">
                                                    {update.hours_to_respond}h to respond
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="text-sm text-stone-600 mb-1">{update.message}</p>
                                        <p className="text-xs text-stone-400">{update.property_name} · {update.time_ago}</p>
                                    </div>
                                    <ChevronRight className="h-5 w-5 text-stone-400" />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            )}

            {/* Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => onNavigate?.('reservations')}>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                                <Clock className="h-5 w-5 text-amber-600" />
                            </div>
                            <span className="text-sm text-stone-500">Pending</span>
                        </div>
                        <p className="text-2xl font-bold">{stats.pendingRequests}</p>
                        <p className="text-xs text-stone-400">requests</p>
                    </CardContent>
                </Card>

                <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => onNavigate?.('reservations')}>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                                <Home className="h-5 w-5 text-green-600" />
                            </div>
                            <span className="text-sm text-stone-500">Hosting</span>
                        </div>
                        <p className="text-2xl font-bold">{stats.currentGuests}</p>
                        <p className="text-xs text-stone-400">guests now</p>
                    </CardContent>
                </Card>

                <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => onNavigate?.('calendar')}>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                                <Calendar className="h-5 w-5 text-blue-600" />
                            </div>
                            <span className="text-sm text-stone-500">Check-ins</span>
                        </div>
                        <p className="text-2xl font-bold">{stats.upcomingCheckins}</p>
                        <p className="text-xs text-stone-400">this week</p>
                    </CardContent>
                </Card>

                <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => onNavigate?.('chat')}>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                                <MessageSquare className="h-5 w-5 text-purple-600" />
                            </div>
                            <span className="text-sm text-stone-500">Messages</span>
                        </div>
                        <p className="text-2xl font-bold">{stats.unreadMessages}</p>
                        <p className="text-xs text-stone-400">unread</p>
                    </CardContent>
                </Card>
            </div>

            {/* Earnings Card */}
            <Card className="bg-gradient-to-br from-green-500 to-green-600 text-white">
                <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-green-100 text-sm">This month's earnings</p>
                            <p className="text-3xl font-bold mt-1">₹{Math.round(stats.monthlyEarnings || 0).toLocaleString('en-IN')}</p>
                            {stats.earningsChange != null && (
                                <div className="flex items-center gap-2 mt-2 text-green-100">
                                    <TrendingUp className="h-4 w-4" />
                                    <span className="text-sm">{stats.earningsChange >= 0 ? '+' : ''}{stats.earningsChange}% from last month</span>
                                </div>
                            )}
                        </div>
                        <Button 
                            variant="secondary" 
                            className="bg-white/20 hover:bg-white/30 text-white"
                            onClick={() => onNavigate?.('earnings')}
                        >
                            View details
                            <ChevronRight className="h-4 w-4 ml-1" />
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Recent Activity */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">Recent Activity</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {recentActivity.map((activity, idx) => (
                            <div key={idx} className="flex items-center gap-4">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                                    activity.type === 'booking' ? 'bg-blue-100' :
                                    activity.type === 'payment' ? 'bg-green-100' : 'bg-amber-100'
                                }`}>
                                    {activity.type === 'booking' && <Calendar className="h-5 w-5 text-blue-600" />}
                                    {activity.type === 'payment' && <DollarSign className="h-5 w-5 text-green-600" />}
                                    {activity.type === 'review' && <Star className="h-5 w-5 text-amber-600" />}
                                </div>
                                <div className="flex-1">
                                    <p className="font-medium text-sm text-stone-900">{activity.title}</p>
                                    <p className="text-xs text-stone-500">{activity.description}</p>
                                </div>
                                <span className="text-xs text-stone-400">{activity.time}</span>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default HostHome;
