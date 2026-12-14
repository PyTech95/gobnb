import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Calendar, Search, Eye, MapPin, User, Home, DollarSign, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { API } from '../../lib/config';


const BookingManagement = () => {
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [dialogOpen, setDialogOpen] = useState(false);

    useEffect(() => {
        fetchBookings();
    }, []);

    const fetchBookings = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/admin/bookings`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setBookings(res.data);
        } catch (error) {
            console.error('Failed to fetch bookings', error);
            toast.error('Failed to load bookings');
        } finally {
            setLoading(false);
        }
    };

    const viewBookingDetails = (booking) => {
        setSelectedBooking(booking);
        setDialogOpen(true);
    };

    const handleAcceptBooking = async (bookingId) => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/bookings/${bookingId}/accept`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Booking accepted successfully!');
            fetchBookings();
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
            fetchBookings();
        } catch (error) {
            toast.error(error.response?.data?.detail || 'Failed to reject booking');
        }
    };

    const filteredBookings = bookings.filter(booking => {
        const matchesSearch = 
            booking.property_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            booking.guest_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            booking.id?.toLowerCase().includes(searchTerm.toLowerCase());
        
        const matchesStatus = filterStatus === 'all' || booking.status === filterStatus;
        
        return matchesSearch && matchesStatus;
    });

    const getStatusColor = (status) => {
        switch(status) {
            case 'confirmed': return 'bg-green-100 text-green-700';
            case 'pending': return 'bg-yellow-100 text-yellow-700';
            case 'cancelled': return 'bg-red-100 text-red-700';
            case 'completed': return 'bg-blue-100 text-blue-700';
            default: return 'bg-stone-100 text-stone-700';
        }
    };

    return (
        <div className="p-6 sm:p-8 space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Booking Management</h1>
                <p className="text-stone-500 mt-1">View and manage all platform bookings</p>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold">{bookings.length}</div>
                        <div className="text-sm text-stone-500">Total Bookings</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-yellow-600">
                            {bookings.filter(b => b.status === 'pending').length}
                        </div>
                        <div className="text-sm text-stone-500">Pending</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-green-600">
                            {bookings.filter(b => b.status === 'confirmed').length}
                        </div>
                        <div className="text-sm text-stone-500">Confirmed</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-primary">
                            ₹{bookings.reduce((sum, b) => sum + (b.total_price || 0), 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-sm text-stone-500">Total Revenue</div>
                    </CardContent>
                </Card>
            </div>

            {/* Filters */}
            <div className="flex gap-4 items-center">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                    <Input 
                        placeholder="Search bookings..."
                        className="pl-10"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                <Tabs value={filterStatus} onValueChange={setFilterStatus}>
                    <TabsList>
                        <TabsTrigger value="all">All</TabsTrigger>
                        <TabsTrigger value="pending">Pending</TabsTrigger>
                        <TabsTrigger value="confirmed">Confirmed</TabsTrigger>
                        <TabsTrigger value="completed">Completed</TabsTrigger>
                        <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
                    </TabsList>
                </Tabs>
            </div>

            {/* Bookings Table */}
            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Booking ID</TableHead>
                                <TableHead>Property</TableHead>
                                <TableHead>Guest</TableHead>
                                <TableHead>Check-in</TableHead>
                                <TableHead>Check-out</TableHead>
                                <TableHead>Amount</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="text-center py-8">
                                        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
                                    </TableCell>
                                </TableRow>
                            ) : filteredBookings.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="text-center py-8 text-stone-500">
                                        No bookings found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredBookings.map(booking => (
                                    <TableRow key={booking.id}>
                                        <TableCell className="font-mono text-xs">
                                            #{booking.id?.slice(-8)}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <img 
                                                    src={booking.property_image || 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=100'}
                                                    alt={booking.property_name}
                                                    className="w-12 h-12 rounded-lg object-cover"
                                                    onError={(e) => e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=100'}
                                                />
                                                <div>
                                                    <div className="font-bold text-stone-900">{booking.property_name}</div>
                                                    <div className="text-xs text-stone-500">{booking.location}</div>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div>{booking.guest_name}</div>
                                            <div className="text-xs text-stone-500">{booking.guest_email}</div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm">
                                                {booking.check_in ? format(new Date(booking.check_in), 'MMM dd, yyyy') : '-'}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm">
                                                {booking.check_out ? format(new Date(booking.check_out), 'MMM dd, yyyy') : '-'}
                                            </div>
                                        </TableCell>
                                        <TableCell className="font-bold">
                                            ₹{booking.total_price?.toLocaleString('en-IN')}
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={getStatusColor(booking.status)}>
                                                {booking.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-1">
                                                <Button variant="ghost" size="sm" onClick={() => viewBookingDetails(booking)}>
                                                    <Eye className="h-4 w-4" />
                                                </Button>
                                                {booking.status === 'pending' && (
                                                    <>
                                                        <Button 
                                                            size="sm" 
                                                            className="bg-green-600 hover:bg-green-700 text-white h-8 px-2"
                                                            onClick={() => handleAcceptBooking(booking.id)}
                                                        >
                                                            <Check className="h-4 w-4" />
                                                        </Button>
                                                        <Button 
                                                            size="sm" 
                                                            variant="destructive"
                                                            className="h-8 px-2"
                                                            onClick={() => handleRejectBooking(booking.id)}
                                                        >
                                                            <X className="h-4 w-4" />
                                                        </Button>
                                                    </>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Booking Details Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Booking Details</DialogTitle>
                    </DialogHeader>
                    {selectedBooking && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <div className="text-sm text-stone-500 mb-1">Booking ID</div>
                                    <div className="font-mono">#{selectedBooking.id?.slice(-8)}</div>
                                </div>
                                <div>
                                    <div className="text-sm text-stone-500 mb-1">Status</div>
                                    <Badge className={getStatusColor(selectedBooking.status)}>
                                        {selectedBooking.status}
                                    </Badge>
                                </div>
                            </div>

                            <div className="border-t pt-4">
                                <h3 className="font-bold mb-3">Property Details</h3>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <Home className="h-4 w-4 text-stone-400" />
                                        <span>{selectedBooking.property_name}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <MapPin className="h-4 w-4 text-stone-400" />
                                        <span>{selectedBooking.location}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="border-t pt-4">
                                <h3 className="font-bold mb-3">Guest Information</h3>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <User className="h-4 w-4 text-stone-400" />
                                        <span>{selectedBooking.guest_name}</span>
                                    </div>
                                    <div className="text-sm text-stone-500">{selectedBooking.guest_email}</div>
                                </div>
                            </div>

                            <div className="border-t pt-4">
                                <h3 className="font-bold mb-3">Booking Dates</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <div className="text-sm text-stone-500 mb-1">Check-in</div>
                                        <div>{selectedBooking.check_in ? format(new Date(selectedBooking.check_in), 'MMMM dd, yyyy') : '-'}</div>
                                    </div>
                                    <div>
                                        <div className="text-sm text-stone-500 mb-1">Check-out</div>
                                        <div>{selectedBooking.check_out ? format(new Date(selectedBooking.check_out), 'MMMM dd, yyyy') : '-'}</div>
                                    </div>
                                </div>
                            </div>

                            <div className="border-t pt-4">
                                <h3 className="font-bold mb-3">Payment Details</h3>
                                <div className="bg-stone-50 p-4 rounded-lg">
                                    <div className="flex justify-between items-center">
                                        <span className="text-stone-600">Total Amount</span>
                                        <span className="text-2xl font-bold text-stone-900">
                                            ₹{selectedBooking.total_price?.toLocaleString('en-IN')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center mt-2 text-sm">
                                        <span className="text-stone-500">Host commission</span>
                                        <span className="text-stone-600">
                                            ₹{Number(selectedBooking.host_commission || 0).toLocaleString('en-IN')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center mt-1 text-sm">
                                        <span className="text-stone-500">Host earnings</span>
                                        <span className="text-green-600 font-bold">
                                            ₹{Number(selectedBooking.host_payout ?? selectedBooking.subtotal ?? 0).toLocaleString('en-IN')}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default BookingManagement;