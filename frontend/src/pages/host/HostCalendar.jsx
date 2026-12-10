import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
    Calendar as CalendarIcon, ChevronLeft, ChevronRight, 
    X, Lock, Unlock, Users, DollarSign, MapPin, Clock
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const HostCalendar = () => {
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState(null);
    const [properties, setProperties] = useState([]);
    const [selectedProperty, setSelectedProperty] = useState('all');
    const [bookings, setBookings] = useState([]);
    const [blockedDates, setBlockedDates] = useState([]);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const token = localStorage.getItem('token');
            const [propRes, bookRes] = await Promise.all([
                axios.get(`${API}/host/properties`, { headers: { Authorization: `Bearer ${token}` } }),
                axios.get(`${API}/bookings/host`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: [] }))
            ]);
            setProperties(propRes.data);
            setBookings(bookRes.data);
        } catch (error) {
            console.error('Failed to fetch data', error);
            // Mock data
            setProperties([
                { id: '1', title: 'Azure Coastal Villa' },
                { id: '2', title: 'Tranquil Zen Resort' }
            ]);
            setBookings([
                {
                    id: '1',
                    property_id: '1',
                    property_name: 'Azure Coastal Villa',
                    guest_name: 'Rahul Sharma',
                    check_in: new Date(Date.now() + 86400000 * 2).toISOString(),
                    check_out: new Date(Date.now() + 86400000 * 5).toISOString(),
                    status: 'confirmed',
                    total_price: 45000
                },
                {
                    id: '2',
                    property_id: '2',
                    property_name: 'Tranquil Zen Resort',
                    guest_name: 'Priya Patel',
                    check_in: new Date(Date.now() + 86400000 * 10).toISOString(),
                    check_out: new Date(Date.now() + 86400000 * 13).toISOString(),
                    status: 'pending',
                    total_price: 45000
                }
            ]);
            setBlockedDates([
                { date: new Date(Date.now() + 86400000 * 20).toISOString().split('T')[0], property_id: '1' }
            ]);
        } finally {
            setLoading(false);
        }
    };

    const handleAcceptBooking = async (bookingId) => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/bookings/${bookingId}/accept`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Booking accepted!');
            setDialogOpen(false);
            fetchData(); // Refresh data
        } catch (error) {
            toast.error(error.response?.data?.detail || 'Failed to accept booking');
        }
    };

    const handleRejectBooking = async (bookingId) => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/bookings/${bookingId}/reject`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Booking rejected');
            setDialogOpen(false);
            fetchData(); // Refresh data
        } catch (error) {
            toast.error(error.response?.data?.detail || 'Failed to reject booking');
        }
    };

    const getDaysInMonth = (date) => {
        const year = date.getFullYear();
        const month = date.getMonth();
        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);
        const days = [];
        
        // Add padding for days before first day of month
        for (let i = 0; i < firstDay.getDay(); i++) {
            days.push(null);
        }
        
        // Add days of month
        for (let i = 1; i <= lastDay.getDate(); i++) {
            days.push(new Date(year, month, i));
        }
        
        return days;
    };

    const getDateStatus = (date) => {
        if (!date) return null;
        const dateStr = date.toISOString().split('T')[0];
        
        // Check if blocked
        const isBlocked = blockedDates.some(b => 
            b.date === dateStr && (selectedProperty === 'all' || b.property_id === selectedProperty)
        );
        if (isBlocked) return 'blocked';
        
        // Check bookings
        for (const booking of bookings) {
            if (selectedProperty !== 'all' && booking.property_id !== selectedProperty) continue;
            
            const checkIn = new Date(booking.check_in);
            const checkOut = new Date(booking.check_out);
            checkIn.setHours(0,0,0,0);
            checkOut.setHours(0,0,0,0);
            const currentDate = new Date(date);
            currentDate.setHours(0,0,0,0);
            
            if (currentDate >= checkIn && currentDate <= checkOut) {
                return booking.status === 'pending' ? 'pending' : 'booked';
            }
        }
        
        return 'available';
    };

    const getBookingForDate = (date) => {
        if (!date) return null;
        
        for (const booking of bookings) {
            if (selectedProperty !== 'all' && booking.property_id !== selectedProperty) continue;
            
            const checkIn = new Date(booking.check_in);
            const checkOut = new Date(booking.check_out);
            const currentDate = new Date(date);
            currentDate.setHours(0,0,0,0);
            checkIn.setHours(0,0,0,0);
            checkOut.setHours(0,0,0,0);
            
            if (currentDate >= checkIn && currentDate <= checkOut) {
                return booking;
            }
        }
        return null;
    };

    const handleDateClick = (date) => {
        if (!date) return;
        setSelectedDate(date);
        
        const booking = getBookingForDate(date);
        if (booking) {
            setSelectedBooking(booking);
            setDialogOpen(true);
        } else {
            // Show block/unblock option
            const status = getDateStatus(date);
            if (status === 'blocked') {
                toggleBlockDate(date, false);
            } else if (status === 'available') {
                toggleBlockDate(date, true);
            }
        }
    };

    const toggleBlockDate = async (date, block) => {
        const dateStr = date.toISOString().split('T')[0];
        
        if (block) {
            setBlockedDates([...blockedDates, { date: dateStr, property_id: selectedProperty }]);
            toast.success(`${formatDateFull(date)} blocked`);
        } else {
            setBlockedDates(blockedDates.filter(b => b.date !== dateStr));
            toast.success(`${formatDateFull(date)} unblocked`);
        }
    };

    const formatDateFull = (date) => {
        return date.toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short'
        });
    };

    const monthYear = currentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const days = getDaysInMonth(currentDate);
    const today = new Date();
    today.setHours(0,0,0,0);

    return (
        <div className="p-4 space-y-4">
            {/* Property Selector */}
            <Select value={selectedProperty} onValueChange={setSelectedProperty}>
                <SelectTrigger className="w-full rounded-xl">
                    <SelectValue placeholder="Select property" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Properties</SelectItem>
                    {properties.map(p => (
                        <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>
                    ))}
                </SelectContent>
            </Select>

            {/* Legend */}
            <div className="flex flex-wrap gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded bg-green-500" />
                    <span>Booked</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded bg-amber-500" />
                    <span>Pending</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded bg-stone-300" />
                    <span>Blocked</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded border-2 border-stone-200" />
                    <span>Available</span>
                </div>
            </div>

            {/* Calendar */}
            <div className="bg-white rounded-2xl border border-stone-100 overflow-hidden">
                {/* Month Navigation */}
                <div className="flex items-center justify-between p-4 border-b border-stone-100">
                    <button 
                        onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1))}
                        className="p-2 hover:bg-stone-100 rounded-full"
                    >
                        <ChevronLeft className="h-5 w-5" />
                    </button>
                    <h3 className="font-bold text-lg">{monthYear}</h3>
                    <button 
                        onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1))}
                        className="p-2 hover:bg-stone-100 rounded-full"
                    >
                        <ChevronRight className="h-5 w-5" />
                    </button>
                </div>

                {/* Day Headers */}
                <div className="grid grid-cols-7 text-center text-xs font-medium text-stone-500 py-2 border-b border-stone-100">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                        <div key={day} className="py-1">{day}</div>
                    ))}
                </div>

                {/* Calendar Grid */}
                <div className="grid grid-cols-7 gap-1 p-2">
                    {days.map((date, idx) => {
                        if (!date) return <div key={idx} className="aspect-square" />;
                        
                        const status = getDateStatus(date);
                        const isToday = date.getTime() === today.getTime();
                        const isPast = date < today;
                        
                        let bgColor = '';
                        if (status === 'booked') bgColor = 'bg-green-500 text-white';
                        else if (status === 'pending') bgColor = 'bg-amber-500 text-white';
                        else if (status === 'blocked') bgColor = 'bg-stone-300 text-stone-600';
                        else if (isPast) bgColor = 'bg-stone-50 text-stone-300';
                        else bgColor = 'bg-white hover:bg-stone-50';
                        
                        return (
                            <button
                                key={idx}
                                onClick={() => !isPast && handleDateClick(date)}
                                disabled={isPast}
                                className={`aspect-square rounded-lg flex flex-col items-center justify-center text-sm transition-all ${
                                    bgColor
                                } ${isToday ? 'ring-2 ring-primary ring-offset-1' : ''}`}
                            >
                                <span className="font-medium">{date.getDate()}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Upcoming Bookings */}
            <div>
                <h3 className="text-sm font-medium text-stone-500 mb-3">Upcoming Bookings</h3>
                <div className="space-y-2">
                    {bookings.filter(b => new Date(b.check_in) > today).slice(0, 3).map(booking => (
                        <div 
                            key={booking.id}
                            onClick={() => {
                                setSelectedBooking(booking);
                                setDialogOpen(true);
                            }}
                            className="bg-white rounded-xl p-3 border border-stone-100 flex items-center gap-3"
                        >
                            <div className={`w-2 h-12 rounded-full ${
                                booking.status === 'pending' ? 'bg-amber-500' : 'bg-green-500'
                            }`} />
                            <div className="flex-1">
                                <p className="font-medium text-sm">{booking.property_name}</p>
                                <p className="text-xs text-stone-500">
                                    {formatDateFull(new Date(booking.check_in))} - {formatDateFull(new Date(booking.check_out))}
                                </p>
                            </div>
                            <Badge className={booking.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}>
                                {booking.status}
                            </Badge>
                        </div>
                    ))}
                </div>
            </div>

            {/* Booking Detail Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Booking Details</DialogTitle>
                    </DialogHeader>
                    {selectedBooking && (
                        <div className="space-y-4">
                            <div className="flex items-center gap-3">
                                <div className={`w-3 h-12 rounded-full ${
                                    selectedBooking.status === 'pending' ? 'bg-amber-500' : 'bg-green-500'
                                }`} />
                                <div>
                                    <h3 className="font-bold">{selectedBooking.property_name}</h3>
                                    <Badge className={selectedBooking.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}>
                                        {selectedBooking.status}
                                    </Badge>
                                </div>
                            </div>
                            
                            <div className="space-y-3 text-sm">
                                <div className="flex items-center gap-3">
                                    <Users className="h-4 w-4 text-stone-400" />
                                    <span>{selectedBooking.guest_name}</span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <CalendarIcon className="h-4 w-4 text-stone-400" />
                                    <span>{formatDateFull(new Date(selectedBooking.check_in))} → {formatDateFull(new Date(selectedBooking.check_out))}</span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <DollarSign className="h-4 w-4 text-stone-400" />
                                    <span>₹{selectedBooking.total_price?.toLocaleString('en-IN')}</span>
                                </div>
                            </div>
                            
                            {selectedBooking.status === 'pending' && (
                                <div className="flex gap-2 pt-2">
                                    <Button 
                                        className="flex-1 bg-green-600 hover:bg-green-700"
                                        onClick={() => handleAcceptBooking(selectedBooking.id)}
                                    >
                                        Accept
                                    </Button>
                                    <Button 
                                        variant="outline" 
                                        className="flex-1 text-red-600 border-red-200"
                                        onClick={() => handleRejectBooking(selectedBooking.id)}
                                    >
                                        Decline
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default HostCalendar;
