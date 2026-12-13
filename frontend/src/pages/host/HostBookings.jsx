import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
    BookOpen, Calendar, Clock, CheckCircle, XCircle, 
    MapPin, Users, DollarSign, MessageSquare, ChevronRight,
    Filter, Search
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { API } from '../../lib/config';
import DateChangeRequests from '../../components/host/DateChangeRequests';


const HostBookings = () => {
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeFilter, setActiveFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        fetchBookings();
    }, []);

    const fetchBookings = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/bookings/host`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setBookings(res.data);
        } catch (error) {
            console.error('Failed to fetch bookings', error);
            // Mock data for demo
            setBookings([
                {
                    id: '1',
                    property_name: 'Azure Coastal Villa',
                    property_image: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=400',
                    guest_name: 'Rahul Sharma',
                    guest_avatar: null,
                    check_in: new Date(Date.now() + 86400000 * 2).toISOString(),
                    check_out: new Date(Date.now() + 86400000 * 5).toISOString(),
                    guests: 4,
                    nights: 3,
                    total_price: 45000,
                    status: 'pending',
                    created_at: new Date().toISOString()
                },
                {
                    id: '2',
                    property_name: 'Tranquil Zen Resort',
                    property_image: 'https://images.unsplash.com/photo-1571896349842-6e5a513e610a?w=400',
                    guest_name: 'Priya Patel',
                    guest_avatar: null,
                    check_in: new Date(Date.now() + 86400000 * 7).toISOString(),
                    check_out: new Date(Date.now() + 86400000 * 10).toISOString(),
                    guests: 2,
                    nights: 3,
                    total_price: 45000,
                    status: 'confirmed',
                    created_at: new Date(Date.now() - 86400000).toISOString()
                },
                {
                    id: '3',
                    property_name: 'Urban Chic Studio',
                    property_image: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=400',
                    guest_name: 'Amit Kumar',
                    guest_avatar: null,
                    check_in: new Date(Date.now() - 86400000 * 10).toISOString(),
                    check_out: new Date(Date.now() - 86400000 * 7).toISOString(),
                    guests: 2,
                    nights: 3,
                    total_price: 19500,
                    status: 'completed',
                    created_at: new Date(Date.now() - 86400000 * 15).toISOString()
                },
                {
                    id: '4',
                    property_name: 'Snowy Peaks Chalet',
                    property_image: 'https://images.unsplash.com/photo-1510798831971-661eb04b3739?w=400',
                    guest_name: 'Sneha Reddy',
                    guest_avatar: null,
                    check_in: new Date(Date.now() + 86400000 * 14).toISOString(),
                    check_out: new Date(Date.now() + 86400000 * 18).toISOString(),
                    guests: 6,
                    nights: 4,
                    total_price: 100000,
                    status: 'cancelled',
                    created_at: new Date(Date.now() - 86400000 * 2).toISOString()
                }
            ]);
        } finally {
            setLoading(false);
        }
    };

    const formatDate = (dateStr) => {
        return new Date(dateStr).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short'
        });
    };

    const getStatusBadge = (status) => {
        const styles = {
            pending: 'bg-amber-100 text-amber-700',
            confirmed: 'bg-green-100 text-green-700',
            completed: 'bg-blue-100 text-blue-700',
            cancelled: 'bg-red-100 text-red-700'
        };
        return <Badge className={styles[status] || styles.pending}>{status}</Badge>;
    };

    const filteredBookings = bookings.filter(b => {
        if (activeFilter !== 'all' && b.status !== activeFilter) return false;
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            return b.property_name?.toLowerCase().includes(query) || 
                   b.guest_name?.toLowerCase().includes(query);
        }
        return true;
    });

    const stats = {
        all: bookings.length,
        pending: bookings.filter(b => b.status === 'pending').length,
        confirmed: bookings.filter(b => b.status === 'confirmed').length,
        completed: bookings.filter(b => b.status === 'completed').length,
        cancelled: bookings.filter(b => b.status === 'cancelled').length
    };

    const isMobile = window.innerWidth < 768;

    return (
        <div className="p-4 space-y-4">
            <DateChangeRequests onChanged={fetchBookings} />
            {/* Stats Row */}
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                {[
                    { id: 'all', label: 'All', count: stats.all, color: 'bg-stone-100' },
                    { id: 'pending', label: 'Pending', count: stats.pending, color: 'bg-amber-100' },
                    { id: 'confirmed', label: 'Confirmed', count: stats.confirmed, color: 'bg-green-100' },
                    { id: 'completed', label: 'Completed', count: stats.completed, color: 'bg-blue-100' },
                ].map(stat => (
                    <button
                        key={stat.id}
                        onClick={() => setActiveFilter(stat.id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-full whitespace-nowrap transition-all ${
                            activeFilter === stat.id 
                                ? 'bg-stone-900 text-white' 
                                : `${stat.color} text-stone-700`
                        }`}
                    >
                        <span className="text-sm font-medium">{stat.label}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                            activeFilter === stat.id ? 'bg-white/20' : 'bg-white/80'
                        }`}>
                            {stat.count}
                        </span>
                    </button>
                ))}
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search bookings..."
                    className="pl-10 rounded-full bg-white"
                />
            </div>

            {/* Bookings List */}
            {loading ? (
                <div className="space-y-3">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="bg-white rounded-2xl p-4 animate-pulse">
                            <div className="flex gap-3">
                                <div className="w-20 h-20 bg-stone-200 rounded-xl" />
                                <div className="flex-1 space-y-2">
                                    <div className="h-4 bg-stone-200 rounded w-3/4" />
                                    <div className="h-3 bg-stone-200 rounded w-1/2" />
                                    <div className="h-3 bg-stone-200 rounded w-1/3" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : filteredBookings.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-2xl">
                    <BookOpen className="h-16 w-16 mx-auto mb-4 text-stone-300" />
                    <h3 className="text-lg font-bold text-stone-900 mb-2">No bookings found</h3>
                    <p className="text-stone-500">Bookings will appear here</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredBookings.map((booking) => (
                        <div 
                            key={booking.id} 
                            className="bg-white rounded-2xl overflow-hidden border border-stone-100 active:scale-[0.98] transition-transform"
                        >
                            <div className="p-4">
                                <div className="flex gap-3">
                                    {/* Property Image */}
                                    <img 
                                        src={booking.property_image} 
                                        alt={booking.property_name}
                                        className="w-20 h-20 rounded-xl object-cover"
                                        onError={(e) => e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'}
                                    />
                                    
                                    {/* Booking Details */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-start justify-between gap-2">
                                            <h3 className="font-bold text-stone-900 truncate">{booking.property_name}</h3>
                                            {getStatusBadge(booking.status)}
                                        </div>
                                        
                                        <div className="flex items-center gap-1 mt-1 text-stone-500 text-sm">
                                            <Avatar className="h-5 w-5">
                                                <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                                                    {booking.guest_name?.charAt(0)}
                                                </AvatarFallback>
                                            </Avatar>
                                            <span className="truncate">{booking.guest_name}</span>
                                        </div>
                                        
                                        <div className="flex items-center gap-3 mt-2 text-xs text-stone-500">
                                            <span className="flex items-center gap-1">
                                                <Calendar className="h-3 w-3" />
                                                {formatDate(booking.check_in)} - {formatDate(booking.check_out)}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Users className="h-3 w-3" />
                                                {booking.guests}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                
                                {/* Footer */}
                                <div className="flex items-center justify-between mt-4 pt-3 border-t border-stone-100">
                                    <div>
                                        <span className="text-lg font-bold text-stone-900">₹{booking.total_price?.toLocaleString('en-IN')}</span>
                                        <span className="text-stone-500 text-sm"> • {booking.nights} nights</span>
                                    </div>
                                    
                                    {booking.status === 'pending' && (
                                        <div className="flex gap-2">
                                            <Button size="sm" className="bg-green-600 hover:bg-green-700 h-8">
                                                <CheckCircle className="h-4 w-4 mr-1" /> Accept
                                            </Button>
                                            <Button size="sm" variant="outline" className="h-8 text-red-600 border-red-200">
                                                <XCircle className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}
                                    
                                    {booking.status === 'confirmed' && (
                                        <Button size="sm" variant="outline" className="h-8">
                                            <MessageSquare className="h-4 w-4 mr-1" /> Chat
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default HostBookings;
