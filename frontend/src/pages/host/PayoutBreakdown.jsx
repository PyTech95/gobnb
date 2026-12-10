import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { format } from 'date-fns';
import { ChevronDown, Download, Calendar, User, Home, CreditCard, Info, ArrowLeft, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { API } from '../../lib/config';


const PayoutBreakdown = ({ booking, bookingId, onBack }) => {
    const [expanded, setExpanded] = useState(true);
    const [loading, setLoading] = useState(false);
    const [bookingData, setBookingData] = useState(null);

    useEffect(() => {
        // If booking is passed directly, use it
        if (booking) {
            processBookingData(booking);
        } else if (bookingId) {
            // Otherwise fetch from API
            fetchBookingDetails();
        }
    }, [booking, bookingId]);

    const fetchBookingDetails = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/bookings/host`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            const foundBooking = res.data.find(b => b.id === bookingId);
            if (foundBooking) {
                processBookingData(foundBooking);
            }
        } catch (error) {
            console.error('Failed to fetch booking details', error);
        } finally {
            setLoading(false);
        }
    };

    const processBookingData = (data) => {
        // Calculate nights if not provided
        let nights = data.nights;
        if (!nights && data.check_in && data.check_out) {
            const checkIn = new Date(data.check_in);
            const checkOut = new Date(data.check_out);
            nights = Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24));
        }

        // Calculate price per night if we have total_price and nights
        let pricePerNight = data.price_per_night;
        if (!pricePerNight && data.total_price && nights) {
            pricePerNight = Math.round(data.total_price / nights);
        }

        setBookingData({
            id: data.id || 'N/A',
            property_name: data.property_name || 'Property',
            property_image: data.property_image,
            guest_name: data.guest_name || 'Guest',
            guest_avatar: data.guest_avatar,
            check_in: data.check_in ? new Date(data.check_in) : new Date(),
            check_out: data.check_out ? new Date(data.check_out) : new Date(),
            nights: nights || 1,
            guests: data.guests || 1,
            total_price: data.total_price || 0,
            price_per_night: pricePerNight || 0,
            cleaning_fee: data.cleaning_fee || 0,
            guest_service_fee_percent: data.guest_service_fee_percent || 12,
            host_service_fee_percent: data.host_service_fee_percent || 15,
            tax_percent: data.tax_percent || 18,
            status: data.status || 'pending'
        });
    };

    if (loading) {
        return (
            <div className="p-6 max-w-2xl mx-auto">
                <div className="flex items-center justify-center h-64">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            </div>
        );
    }

    if (!bookingData) {
        return (
            <div className="p-6 max-w-2xl mx-auto">
                <div className="text-center py-12">
                    <p className="text-stone-500">No booking data available</p>
                    {onBack && (
                        <Button variant="outline" onClick={onBack} className="mt-4">
                            <ArrowLeft className="h-4 w-4 mr-2" />
                            Go back
                        </Button>
                    )}
                </div>
            </div>
        );
    }

    // Ensure numeric values with safe defaults
    const pricePerNight = Number(bookingData.price_per_night) || 0;
    const nights = Number(bookingData.nights) || 1;
    const cleaningFee = Number(bookingData.cleaning_fee) || 0;
    const guestServiceFeePercent = Number(bookingData.guest_service_fee_percent) || 12;
    const hostServiceFeePercent = Number(bookingData.host_service_fee_percent) || 15;
    const taxPercent = Number(bookingData.tax_percent) || 18;

    // Calculate Guest Paid
    const roomFee = pricePerNight * nights;
    const guestSubtotal = roomFee + cleaningFee;
    const guestServiceFee = Math.round(guestSubtotal * (guestServiceFeePercent / 100));
    const guestTaxes = Math.round((guestSubtotal + guestServiceFee) * (taxPercent / 100));
    const guestTotalPaid = bookingData.total_price || (guestSubtotal + guestServiceFee + guestTaxes);

    // Calculate Host Payout
    const hostServiceFee = Math.round(guestSubtotal * (hostServiceFeePercent / 100));
    const taxWithheld = Math.round(roomFee * 0.01); // 1% TDS
    const hostPayout = guestSubtotal - hostServiceFee - taxWithheld;

    const getStatusColor = (status) => {
        switch(status) {
            case 'completed': return 'bg-green-100 text-green-700';
            case 'confirmed': return 'bg-blue-100 text-blue-700';
            case 'pending': return 'bg-amber-100 text-amber-700';
            case 'rejected':
            case 'cancelled': return 'bg-red-100 text-red-700';
            default: return 'bg-stone-100 text-stone-700';
        }
    };

    const getPayoutStatus = () => {
        if (bookingData.status === 'completed') {
            return { label: 'Paid', color: 'bg-green-100 text-green-700' };
        }
        if (bookingData.status === 'confirmed') {
            const checkIn = new Date(bookingData.check_in);
            const now = new Date();
            if (now > checkIn) {
                return { label: 'Processing', color: 'bg-blue-100 text-blue-700' };
            }
            return { label: 'Scheduled', color: 'bg-amber-100 text-amber-700' };
        }
        return { label: 'Pending', color: 'bg-stone-100 text-stone-700' };
    };

    const payoutStatus = getPayoutStatus();

    return (
        <div className="p-6 max-w-2xl mx-auto">
            {/* Back Button */}
            {onBack && (
                <Button variant="ghost" onClick={onBack} className="mb-4">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to reservations
                </Button>
            )}

            {/* Booking Header */}
            <Card className="mb-6">
                <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                        <div className="flex gap-4">
                            {bookingData.property_image && (
                                <img 
                                    src={bookingData.property_image} 
                                    alt={bookingData.property_name}
                                    className="w-20 h-20 rounded-lg object-cover"
                                />
                            )}
                            <div>
                                <Badge variant="secondary" className="mb-2">{bookingData.id.slice(0, 8).toUpperCase()}</Badge>
                                <h2 className="text-xl font-bold text-stone-900">{bookingData.property_name}</h2>
                                <div className="flex items-center gap-4 mt-2 text-sm text-stone-500">
                                    <span className="flex items-center gap-1">
                                        <User className="h-4 w-4" />
                                        {bookingData.guest_name}
                                    </span>
                                    <span className="flex items-center gap-1">
                                        <Calendar className="h-4 w-4" />
                                        {format(bookingData.check_in, 'MMM d')} - {format(bookingData.check_out, 'MMM d, yyyy')}
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                            <Badge className={getStatusColor(bookingData.status)}>
                                {bookingData.status}
                            </Badge>
                            <Badge className={payoutStatus.color}>
                                Payout: {payoutStatus.label}
                            </Badge>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Guest Paid Section */}
            <Card className="mb-4">
                <CardHeader className="cursor-pointer" onClick={() => setExpanded(!expanded)}>
                    <div className="flex items-center justify-between">
                        <CardTitle className="text-lg flex items-center gap-2">
                            <CreditCard className="h-5 w-5 text-blue-600" />
                            Guest paid
                        </CardTitle>
                        <div className="flex items-center gap-2">
                            <span className="text-xl font-bold">₹{guestTotalPaid.toLocaleString('en-IN')}</span>
                            <ChevronDown className={`h-5 w-5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                        </div>
                    </div>
                </CardHeader>
                {expanded && (
                    <CardContent className="pt-0">
                        <div className="space-y-3">
                            <div className="flex justify-between text-sm">
                                <span className="text-stone-600">
                                    ₹{pricePerNight.toLocaleString('en-IN')} × {nights} night{nights > 1 ? 's' : ''}
                                </span>
                                <span>₹{roomFee.toLocaleString('en-IN')}</span>
                            </div>
                            {cleaningFee > 0 && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-stone-600">Cleaning fee</span>
                                    <span>₹{cleaningFee.toLocaleString('en-IN')}</span>
                                </div>
                            )}
                            <div className="flex justify-between text-sm">
                                <span className="text-stone-600">Guest service fee ({guestServiceFeePercent}%)</span>
                                <span>₹{guestServiceFee.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-stone-600">Taxes (GST {taxPercent}%)</span>
                                <span>₹{guestTaxes.toLocaleString('en-IN')}</span>
                            </div>
                            <Separator />
                            <div className="flex justify-between font-semibold">
                                <span>Total paid by guest</span>
                                <span>₹{guestTotalPaid.toLocaleString('en-IN')}</span>
                            </div>
                        </div>
                    </CardContent>
                )}
            </Card>

            {/* Host Payout Section */}
            <Card className="border-2 border-green-200 bg-green-50/50">
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Home className="h-5 w-5 text-green-600" />
                            Your payout
                        </CardTitle>
                        <span className="text-2xl font-bold text-green-700">₹{hostPayout.toLocaleString('en-IN')}</span>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="space-y-3">
                        <div className="flex justify-between text-sm">
                            <span className="text-stone-600">Room fee ({nights} night{nights > 1 ? 's' : ''})</span>
                            <span>₹{roomFee.toLocaleString('en-IN')}</span>
                        </div>
                        {cleaningFee > 0 && (
                            <div className="flex justify-between text-sm">
                                <span className="text-stone-600">Cleaning fee</span>
                                <span>₹{cleaningFee.toLocaleString('en-IN')}</span>
                            </div>
                        )}
                        <Separator />
                        <div className="flex justify-between text-sm">
                            <span className="text-stone-600">Subtotal</span>
                            <span>₹{guestSubtotal.toLocaleString('en-IN')}</span>
                        </div>
                        <div className="flex justify-between text-sm text-red-600">
                            <span>Platform fee ({hostServiceFeePercent}%)</span>
                            <span>-₹{hostServiceFee.toLocaleString('en-IN')}</span>
                        </div>
                        <div className="flex justify-between text-sm text-red-600">
                            <span className="flex items-center gap-1">
                                Tax withheld (TDS 1%)
                                <Info className="h-3 w-3" />
                            </span>
                            <span>-₹{taxWithheld.toLocaleString('en-IN')}</span>
                        </div>
                        <Separator />
                        <div className="flex justify-between font-bold text-lg text-green-700">
                            <span>Your earnings</span>
                            <span>₹{hostPayout.toLocaleString('en-IN')}</span>
                        </div>
                    </div>

                    <div className="mt-4 p-3 bg-white rounded-lg border border-green-200">
                        <p className="text-sm text-stone-600">
                            <strong>Payout schedule:</strong> Payment will be released 24 hours after guest check-in.
                        </p>
                    </div>
                </CardContent>
            </Card>

            {/* Download Button */}
            <div className="mt-6 flex justify-center">
                <Button variant="outline">
                    <Download className="h-4 w-4 mr-2" />
                    Download receipt
                </Button>
            </div>
        </div>
    );
};

export default PayoutBreakdown;
