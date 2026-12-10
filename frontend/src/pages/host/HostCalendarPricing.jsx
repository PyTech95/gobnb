import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday, addMonths, subMonths, isSameDay } from 'date-fns';
import { ChevronLeft, ChevronRight, Edit2, X, Lock, Unlock, DollarSign, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const HostCalendarPricing = () => {
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [selectedProperty, setSelectedProperty] = useState('all');
    const [selectedDate, setSelectedDate] = useState(null);
    const [showPriceDialog, setShowPriceDialog] = useState(false);
    const [showBookingDialog, setShowBookingDialog] = useState(false);
    const [priceOverrides, setPriceOverrides] = useState({});
    const [blockedDates, setBlockedDates] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [properties, setProperties] = useState([]);
    const [basePrice, setBasePrice] = useState(4500);
    const [newPrice, setNewPrice] = useState(basePrice);
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const token = localStorage.getItem('token');
            const [propRes, bookRes] = await Promise.all([
                axios.get(`${API}/host/properties`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: [] })),
                axios.get(`${API}/bookings/host`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: [] }))
            ]);
            
            setProperties(propRes.data.map(p => ({
                id: p.id,
                name: p.title,
                basePrice: p.price_per_night || 4500
            })));
            
            // Convert bookings to calendar format
            setBookings(bookRes.data.map(b => ({
                id: b.id,
                propertyId: b.property_id,
                propertyName: b.property_name,
                guestName: b.guest_name || 'Guest',
                startDate: new Date(b.check_in),
                endDate: new Date(b.check_out),
                status: b.status,
                totalPrice: b.total_price
            })));
        } catch (error) {
            console.error('Failed to fetch data', error);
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
            setShowBookingDialog(false);
            fetchData(); // Refresh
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
            setShowBookingDialog(false);
            fetchData(); // Refresh
        } catch (error) {
            toast.error(error.response?.data?.detail || 'Failed to reject booking');
        }
    };

    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

    const getDateKey = (date) => format(date, 'yyyy-MM-dd');

    const isBlocked = (date) => {
        return blockedDates.some(bd => 
            isSameDay(bd.date, date) && 
            (selectedProperty === 'all' || bd.propertyId === selectedProperty)
        );
    };

    const getBookingForDate = (date) => {
        return bookings.find(b => 
            date >= b.startDate && date <= b.endDate &&
            (selectedProperty === 'all' || b.propertyId === selectedProperty)
        );
    };

    const getPriceForDate = (date) => {
        const dateKey = getDateKey(date);
        return priceOverrides[dateKey] || basePrice;
    };

    const handleDateClick = (date) => {
        setSelectedDate(date);
        const booking = getBookingForDate(date);
        
        if (booking) {
            setSelectedBooking(booking);
            setShowBookingDialog(true);
        } else {
            setNewPrice(getPriceForDate(date));
            setShowPriceDialog(true);
        }
    };

    const handleSavePrice = () => {
        if (selectedDate) {
            const dateKey = getDateKey(selectedDate);
            setPriceOverrides(prev => ({ ...prev, [dateKey]: newPrice }));
        }
        setShowPriceDialog(false);
    };

    const handleToggleBlock = () => {
        if (selectedDate) {
            if (isBlocked(selectedDate)) {
                setBlockedDates(prev => prev.filter(bd => !isSameDay(bd.date, selectedDate)));
            } else {
                setBlockedDates(prev => [...prev, { date: selectedDate, propertyId: selectedProperty || 'prop1' }]);
            }
        }
        setShowPriceDialog(false);
    };

    return (
        <div className="p-6">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold">Calendar & Pricing</h1>
                <Select value={selectedProperty} onValueChange={setSelectedProperty}>
                    <SelectTrigger className="w-[200px]">
                        <SelectValue placeholder="All properties" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All properties</SelectItem>
                        {properties.map(p => (
                            <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {/* Property Occupancy Cards - Show only first 3 */}
            {properties.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    {properties.slice(0, 3).map(property => (
                        <Card key={property.id} className={`cursor-pointer transition-all ${
                            selectedProperty === property.id ? 'ring-2 ring-primary' : ''
                        }`} onClick={() => setSelectedProperty(property.id)}>
                            <CardContent className="p-4">
                                <h3 className="font-medium truncate">{property.name}</h3>
                            <div className="flex items-center justify-between mt-2">
                                <span className="text-sm text-stone-500">Base: ₹{property.basePrice}/night</span>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
            )}

            {/* Calendar */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>
                            <ChevronLeft className="h-5 w-5" />
                        </Button>
                        <CardTitle>{format(currentMonth, 'MMMM yyyy')}</CardTitle>
                        <Button variant="ghost" size="icon" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>
                            <ChevronRight className="h-5 w-5" />
                        </Button>
                    </div>
                    <div className="flex items-center gap-4 text-sm flex-wrap">
                        <div className="flex items-center gap-2">
                            <div className="w-4 h-4 bg-amber-100 border border-amber-300 rounded" />
                            <span>Pending</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-4 h-4 bg-green-100 border border-green-300 rounded" />
                            <span>Confirmed</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-4 h-4 bg-stone-300 rounded" />
                            <span>Blocked</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-4 h-4 border-2 border-primary rounded" />
                            <span>Custom price</span>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {/* Weekday headers */}
                    <div className="grid grid-cols-7 gap-1 mb-2">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                            <div key={day} className="text-center text-sm font-medium text-stone-500 py-2">
                                {day}
                            </div>
                        ))}
                    </div>

                    {/* Calendar grid */}
                    <div className="grid grid-cols-7 gap-1">
                        {/* Empty cells for days before month start */}
                        {Array.from({ length: monthStart.getDay() }).map((_, i) => (
                            <div key={`empty-${i}`} className="h-24" />
                        ))}

                        {/* Days */}
                        {daysInMonth.map(date => {
                            const booking = getBookingForDate(date);
                            const blocked = isBlocked(date);
                            const dateKey = getDateKey(date);
                            const hasCustomPrice = priceOverrides[dateKey];
                            const price = getPriceForDate(date);

                            return (
                                <button
                                    key={dateKey}
                                    onClick={() => handleDateClick(date)}
                                    className={`h-24 p-2 rounded-lg border text-left transition-all ${
                                        blocked ? 'bg-stone-200 border-stone-300' :
                                        booking?.status === 'pending' ? 'bg-amber-50 border-amber-300' :
                                        booking?.status === 'confirmed' ? 'bg-green-50 border-green-300' :
                                        booking ? 'bg-blue-50 border-blue-200' :
                                        hasCustomPrice ? 'border-2 border-primary bg-primary/5' :
                                        'border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                                    } ${isToday(date) ? 'ring-2 ring-primary ring-offset-2' : ''}`}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className={`text-sm font-medium ${
                                            isToday(date) ? 'text-primary' : 'text-stone-700'
                                        }`}>
                                            {format(date, 'd')}
                                        </span>
                                        {blocked && <Lock className="h-3 w-3 text-stone-500" />}
                                    </div>

                                    {booking ? (
                                        <div className="mt-1">
                                            <p className="text-xs font-medium text-blue-700 truncate">
                                                {booking.guestName}
                                            </p>
                                        </div>
                                    ) : !blocked && (
                                        <div className="mt-2">
                                            <span className={`text-sm font-semibold ${
                                                hasCustomPrice ? 'text-primary' : 'text-stone-600'
                                            }`}>
                                                ₹{price.toLocaleString('en-IN')}
                                            </span>
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </CardContent>
            </Card>

            {/* Price/Block Dialog */}
            <Dialog open={showPriceDialog} onOpenChange={setShowPriceDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {selectedDate && format(selectedDate, 'EEEE, MMMM d, yyyy')}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div>
                            <label className="text-sm font-medium">Price per night</label>
                            <div className="flex items-center gap-2 mt-2">
                                <span className="text-lg">₹</span>
                                <Input
                                    type="number"
                                    value={newPrice}
                                    onChange={(e) => setNewPrice(parseInt(e.target.value))}
                                    className="text-lg"
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="flex gap-2">
                        <Button
                            variant="outline"
                            onClick={handleToggleBlock}
                            className={isBlocked(selectedDate) ? 'text-green-600' : 'text-red-600'}
                        >
                            {isBlocked(selectedDate) ? (
                                <><Unlock className="h-4 w-4 mr-2" /> Open night</>
                            ) : (
                                <><Lock className="h-4 w-4 mr-2" /> Block night</>
                            )}
                        </Button>
                        <Button onClick={handleSavePrice}>
                            <DollarSign className="h-4 w-4 mr-2" /> Save price
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Booking Details Dialog */}
            <Dialog open={showBookingDialog} onOpenChange={setShowBookingDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Booking Details</DialogTitle>
                    </DialogHeader>
                    {selectedBooking && (
                        <div className="space-y-4 py-4">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">Guest</span>
                                <span className="font-medium">{selectedBooking.guestName}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">Property</span>
                                <span className="font-medium">{selectedBooking.propertyName}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">Check-in</span>
                                <span className="font-medium">{format(selectedBooking.startDate, 'MMM d, yyyy')}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">Check-out</span>
                                <span className="font-medium">{format(selectedBooking.endDate, 'MMM d, yyyy')}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">Total</span>
                                <span className="font-bold text-lg">₹{selectedBooking.totalPrice?.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">Status</span>
                                <Badge className={
                                    selectedBooking.status === 'confirmed' ? 'bg-green-100 text-green-700' :
                                    selectedBooking.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                                    'bg-stone-100 text-stone-700'
                                }>
                                    {selectedBooking.status}
                                </Badge>
                            </div>
                            
                            {selectedBooking.status === 'pending' && (
                                <div className="flex gap-2 pt-4 border-t">
                                    <Button 
                                        className="flex-1 bg-green-600 hover:bg-green-700"
                                        onClick={() => handleAcceptBooking(selectedBooking.id)}
                                    >
                                        <Check className="h-4 w-4 mr-2" /> Accept
                                    </Button>
                                    <Button 
                                        variant="outline" 
                                        className="flex-1 text-red-600 border-red-200 hover:bg-red-50"
                                        onClick={() => handleRejectBooking(selectedBooking.id)}
                                    >
                                        <X className="h-4 w-4 mr-2" /> Decline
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

export default HostCalendarPricing;
