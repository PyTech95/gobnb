import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { format, isToday, isTomorrow, isPast, isFuture, differenceInDays } from 'date-fns';
import { 
    MessageSquare, Phone, Eye, Clock, CheckCircle, 
    XCircle, Calendar, Users, Home, ChevronRight,
    AlertCircle, Star, Check, X
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { API } from '../../lib/config';
import DateChangeRequests from '../../components/host/DateChangeRequests';


const HostReservations = ({ onViewBooking, onMessageGuest, onCallGuest }) => {
    const [activeTab, setActiveTab] = useState('hosting');
    const tabChosen = useRef(false);
    const [reservations, setReservations] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchReservations();
    }, []);

    const fetchReservations = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/bookings/host`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setReservations(res.data);
            // Open the "Pending" tab first when there are requests waiting for a reply
            if (!tabChosen.current && res.data.some(r => r.status === 'pending')) {
                setActiveTab('pending');
            }
        } catch (error) {
            console.error('Failed to fetch reservations', error);
        } finally {
            setLoading(false);
        }
    };

    const handleAcceptBooking = async (bookingId) => {
        if (!bookingId) {
            toast.error('Invalid booking');
            return;
        }
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/bookings/${bookingId}/accept`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Booking accepted successfully!');
            // Immediately update local state to remove the accepted booking
            setReservations(prev => prev.map(r => 
                r.id === bookingId ? {...r, status: 'confirmed'} : r
            ));
        } catch (error) {
            console.error('Accept error:', error);
            toast.error(error.response?.data?.detail || 'Failed to accept booking');
        }
    };

    const handleRejectBooking = async (bookingId) => {
        if (!bookingId) {
            toast.error('Invalid booking');
            return;
        }
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/bookings/${bookingId}/reject`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Booking rejected');
            // Immediately update local state
            setReservations(prev => prev.map(r => 
                r.id === bookingId ? {...r, status: 'rejected'} : r
            ));
        } catch (error) {
            console.error('Reject error:', error);
            toast.error(error.response?.data?.detail || 'Failed to reject booking');
        }
    };

    const categorizeReservations = () => {
        const now = new Date();
        
        return {
            hosting: reservations.filter(r => {
                const checkIn = new Date(r.check_in);
                const checkOut = new Date(r.check_out);
                return checkIn <= now && checkOut >= now && r.status === 'confirmed';
            }),
            arriving: reservations.filter(r => {
                const checkIn = new Date(r.check_in);
                const daysUntil = differenceInDays(checkIn, now);
                return daysUntil >= 0 && daysUntil <= 2 && r.status === 'confirmed' && !isToday(checkIn);
            }),
            pending: reservations.filter(r => r.status === 'pending'),
            upcoming: reservations.filter(r => {
                const checkIn = new Date(r.check_in);
                const daysUntil = differenceInDays(checkIn, now);
                return daysUntil > 2 && r.status === 'confirmed';
            }),
            past: reservations.filter(r => {
                const checkOut = new Date(r.check_out);
                return checkOut < now || r.status === 'completed';
            })
        };
    };

    const categorized = categorizeReservations();

    const getStatusBadge = (reservation) => {
        const checkIn = new Date(reservation.check_in);
        const checkOut = new Date(reservation.check_out);
        const now = new Date();

        if (reservation.status === 'pending') {
            return <Badge className="bg-amber-100 text-amber-700">Request</Badge>;
        }
        if (checkIn <= now && checkOut >= now) {
            return <Badge className="bg-green-100 text-green-700">Currently hosting</Badge>;
        }
        if (isToday(checkIn)) {
            return <Badge className="bg-blue-100 text-blue-700">Arriving today</Badge>;
        }
        if (isTomorrow(checkIn)) {
            return <Badge className="bg-blue-100 text-blue-700">Arriving tomorrow</Badge>;
        }
        if (isPast(checkOut)) {
            return <Badge className="bg-stone-100 text-stone-600">Completed</Badge>;
        }
        return <Badge className="bg-primary/10 text-primary">Upcoming</Badge>;
    };

    const formatDateRange = (checkIn, checkOut) => {
        const start = new Date(checkIn);
        const end = new Date(checkOut);
        const nights = differenceInDays(end, start);
        return `${format(start, 'MMM d')} - ${format(end, 'MMM d')} (${nights} night${nights !== 1 ? 's' : ''})`;
    };

    const ReservationCard = ({ reservation }) => (
        <div className="bg-white rounded-xl border border-stone-200 overflow-hidden hover:shadow-md transition-shadow">
            <div className="p-4">
                <div className="flex gap-4">
                    {/* Property Image */}
                    <img 
                        src={reservation.property_image || 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'}
                        alt={reservation.property_name}
                        className="w-20 h-20 rounded-lg object-cover flex-shrink-0"
                        onError={(e) => e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'}
                    />
                    
                    {/* Details */}
                    <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2">
                                <Avatar className="h-8 w-8">
                                    <AvatarImage src={reservation.guest_avatar} />
                                    <AvatarFallback className="bg-primary/10 text-primary text-sm">
                                        {reservation.guest_name?.charAt(0) || 'G'}
                                    </AvatarFallback>
                                </Avatar>
                                <div>
                                    <h3 className="font-semibold text-stone-900">{reservation.guest_name || 'Guest'}</h3>
                                </div>
                            </div>
                            {getStatusBadge(reservation)}
                        </div>
                        
                        <p className="text-sm text-stone-600 truncate mb-1">{reservation.property_name || 'Property'}</p>
                        
                        <div className="flex items-center gap-3 text-sm text-stone-500">
                            <span className="flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5" />
                                {formatDateRange(reservation.check_in, reservation.check_out)}
                            </span>
                            <span className="flex items-center gap-1">
                                <Users className="h-3.5 w-3.5" />
                                {reservation.guests}
                            </span>
                        </div>
                    </div>
                    
                    {/* Price */}
                    <div className="text-right flex-shrink-0">
                        <p className="font-bold text-lg text-stone-900">₹{reservation.total_price?.toLocaleString('en-IN')}</p>
                        {reservation.host_collects_at_property > 0 && <p className="text-xs font-semibold text-amber-700">Collect ₹{Math.round(reservation.host_collects_at_property).toLocaleString('en-IN')} at check-in</p>}
                        {reservation.booking_type === 'day_use' && <p className="text-xs font-semibold text-sky-700">☀️ Day use</p>}
                    </div>
                </div>
            </div>
            
            {/* Actions */}
            <div className="border-t border-stone-100 px-4 py-3 flex items-center justify-between bg-stone-50">
                {reservation.status === 'pending' ? (
                    <div className="flex items-center gap-2 w-full justify-between">
                        <div className="flex items-center gap-2">
                            <Button 
                                size="sm"
                                className="bg-green-600 hover:bg-green-700 text-white h-9"
                                onClick={() => handleAcceptBooking(reservation.id)}
                            >
                                <Check className="h-4 w-4 mr-1" />
                                Accept
                            </Button>
                            <Button 
                                size="sm"
                                variant="destructive"
                                className="h-9"
                                onClick={() => handleRejectBooking(reservation.id)}
                            >
                                <X className="h-4 w-4 mr-1" />
                                Decline
                            </Button>
                        </div>
                        <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => onViewBooking?.(reservation)}
                            className="text-xs h-8 text-primary"
                        >
                            View details
                            <ChevronRight className="h-3.5 w-3.5 ml-1" />
                        </Button>
                    </div>
                ) : (
                    <>
                        <div className="flex items-center gap-2">
                            <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => onMessageGuest?.(reservation)}
                                className="text-xs h-8"
                            >
                                <MessageSquare className="h-3.5 w-3.5 mr-1" />
                                Message
                            </Button>
                            <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => onCallGuest?.(reservation)}
                                className="text-xs h-8"
                            >
                                <Phone className="h-3.5 w-3.5 mr-1" />
                                Call
                            </Button>
                        </div>
                        <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => onViewBooking?.(reservation)}
                            className="text-xs h-8 text-primary"
                        >
                            View booking
                            <ChevronRight className="h-3.5 w-3.5 ml-1" />
                        </Button>
                    </>
                )}
            </div>
        </div>
    );

    const EmptyState = ({ message }) => (
        <div className="text-center py-12">
            <div className="w-16 h-16 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Calendar className="h-8 w-8 text-stone-400" />
            </div>
            <p className="text-stone-500">{message}</p>
        </div>
    );

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse space-y-4">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="bg-stone-100 h-32 rounded-xl" />
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="p-6">
            <DateChangeRequests onChanged={fetchReservations} className="mb-6" />
            <Tabs value={activeTab} onValueChange={(v) => { tabChosen.current = true; setActiveTab(v); }} className="w-full">
                <TabsList className="w-full justify-start mb-6 bg-stone-100 p-1 rounded-lg h-auto flex-wrap">
                    <TabsTrigger 
                        value="hosting" 
                        className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-md px-4 py-2"
                    >
                        Currently hosting
                        {categorized.hosting.length > 0 && (
                            <Badge className="ml-2 bg-green-100 text-green-700">{categorized.hosting.length}</Badge>
                        )}
                    </TabsTrigger>
                    <TabsTrigger 
                        value="arriving"
                        className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-md px-4 py-2"
                    >
                        Arriving soon
                        {categorized.arriving.length > 0 && (
                            <Badge className="ml-2 bg-blue-100 text-blue-700">{categorized.arriving.length}</Badge>
                        )}
                    </TabsTrigger>
                    <TabsTrigger 
                        value="pending"
                        className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-md px-4 py-2"
                    >
                        Pending
                        {categorized.pending.length > 0 && (
                            <Badge className="ml-2 bg-amber-100 text-amber-700">{categorized.pending.length}</Badge>
                        )}
                    </TabsTrigger>
                    <TabsTrigger 
                        value="upcoming"
                        className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-md px-4 py-2"
                    >
                        Upcoming
                        {categorized.upcoming.length > 0 && (
                            <Badge className="ml-2 bg-primary/10 text-primary">{categorized.upcoming.length}</Badge>
                        )}
                    </TabsTrigger>
                    <TabsTrigger 
                        value="past"
                        className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-md px-4 py-2"
                    >
                        Past
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="hosting" className="space-y-4 mt-0">
                    {categorized.hosting.length > 0 ? (
                        categorized.hosting.map(r => <ReservationCard key={r.id} reservation={r} />)
                    ) : (
                        <EmptyState message="No guests currently staying" />
                    )}
                </TabsContent>

                <TabsContent value="arriving" className="space-y-4 mt-0">
                    {categorized.arriving.length > 0 ? (
                        categorized.arriving.map(r => <ReservationCard key={r.id} reservation={r} />)
                    ) : (
                        <EmptyState message="No arrivals in the next 2 days" />
                    )}
                </TabsContent>

                <TabsContent value="pending" className="space-y-4 mt-0">
                    {categorized.pending.length > 0 ? (
                        categorized.pending.map(r => <ReservationCard key={r.id} reservation={r} />)
                    ) : (
                        <EmptyState message="No pending requests" />
                    )}
                </TabsContent>

                <TabsContent value="upcoming" className="space-y-4 mt-0">
                    {categorized.upcoming.length > 0 ? (
                        categorized.upcoming.map(r => <ReservationCard key={r.id} reservation={r} />)
                    ) : (
                        <EmptyState message="No upcoming reservations" />
                    )}
                </TabsContent>

                <TabsContent value="past" className="space-y-4 mt-0">
                    {categorized.past.length > 0 ? (
                        categorized.past.map(r => <ReservationCard key={r.id} reservation={r} />)
                    ) : (
                        <EmptyState message="No past reservations" />
                    )}
                </TabsContent>
            </Tabs>
        </div>
    );
};

export default HostReservations;
