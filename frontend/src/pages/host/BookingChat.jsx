import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { 
    Send, ArrowLeft, Phone, MoreVertical, Calendar,
    Users, DollarSign, MapPin, CheckCircle, XCircle,
    Clock, MessageSquare, Info
} from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import ChatWindow from '../../components/ChatWindow';


const BookingChat = ({ booking, onBack, onAccept, onReject }) => {
    const [status, setStatus] = useState(booking?.status);
    const [showDetails, setShowDetails] = useState(false);
    const [busy, setBusy] = useState('');

    useEffect(() => { setStatus(booking?.status); }, [booking]);

    const act = async (kind) => {
        setBusy(kind);
        try {
            await api.post(`/bookings/${booking.id}/${kind}`, {});
            if (kind === 'accept') {
                setStatus('confirmed');
                toast.success('Booking accepted. The guest has been told.');
                if (onAccept) onAccept(booking.id);
            } else {
                setStatus('rejected');
                toast.info('Booking declined. The guest gets a full refund.');
                if (onReject) onReject(booking.id);
            }
        } catch (e) {
            toast.error(errorMessage(e));
        } finally { setBusy(''); }
    };
    const handleAccept = () => act('accept');
    const handleReject = () => act('reject');

    const formatDate = (dateStr) => {
        return new Date(dateStr).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short'
        });
    };

    const formatTime = (dateStr) => {
        return new Date(dateStr).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const renderMessage = (msg) => {
        if (msg.is_system) {
            if (msg.type === 'booking_request') {
                return (
                    <div key={msg.id} className="px-4 py-3">
                        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-2xl overflow-hidden border border-primary/20">
                            {/* Booking Card Header */}
                            <div className="bg-primary/10 px-4 py-3 flex items-center gap-2">
                                <Calendar className="h-5 w-5 text-primary" />
                                <span className="font-bold text-primary">New Booking Request</span>
                            </div>
                            
                            {/* Property Info */}
                            <div className="p-4">
                                <div className="flex gap-3">
                                    <img 
                                        src={msg.booking.property_image || 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'}
                                        alt={msg.booking.property_name}
                                        className="w-20 h-20 rounded-xl object-cover"
                                    />
                                    <div className="flex-1">
                                        <h4 className="font-bold">{msg.booking.property_name}</h4>
                                        <div className="flex flex-wrap gap-3 mt-2 text-sm text-stone-600">
                                            <span className="flex items-center gap-1">
                                                <Calendar className="h-4 w-4" />
                                                {formatDate(msg.booking.check_in)} - {formatDate(msg.booking.check_out)}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Users className="h-4 w-4" />
                                                {msg.booking.guests} guests
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                
                                {/* Price */}
                                <div className="mt-4 pt-3 border-t border-primary/10 flex items-center justify-between">
                                    <div>
                                        <span className="text-2xl font-bold">₹{msg.booking.total_price?.toLocaleString('en-IN')}</span>
                                        <span className="text-stone-500"> for {msg.booking.nights} nights</span>
                                    </div>
                                </div>
                                
                                {/* Accept/Reject Buttons */}
                                {msg.booking.status === 'pending' && (
                                    <div className="flex gap-2 mt-4">
                                        <Button 
                                            onClick={handleAccept}
                                            disabled={!!busy}
                                            className="flex-1 bg-green-600 hover:bg-green-700 h-12"
                                        >
                                            <CheckCircle className="h-5 w-5 mr-2" />
                                            Accept
                                        </Button>
                                        <Button 
                                            onClick={handleReject}
                                            disabled={!!busy}
                                            variant="outline" 
                                            className="flex-1 h-12 text-red-600 border-red-200 hover:bg-red-50"
                                        >
                                            <XCircle className="h-5 w-5 mr-2" />
                                            Decline
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                );
            }
            
            if (msg.type === 'booking_confirmed') {
                return (
                    <div key={msg.id} className="px-4 py-2">
                        <div className="bg-green-50 border border-green-200 rounded-xl p-3 flex items-center gap-3">
                            <CheckCircle className="h-5 w-5 text-green-600" />
                            <div>
                                <p className="font-medium text-green-800">Booking Confirmed</p>
                                <p className="text-sm text-green-600">{formatDate(msg.created_at)} at {formatTime(msg.created_at)}</p>
                            </div>
                        </div>
                    </div>
                );
            }
        }
        
        // Regular chat message
        const isHost = msg.sender_id === 'host';
        
        return (
            <div key={msg.id} className={`px-4 py-1 flex ${isHost ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${
                    isHost 
                        ? 'bg-primary text-white rounded-br-md' 
                        : 'bg-white border border-stone-200 rounded-bl-md'
                }`}>
                    <p className="text-sm">{msg.content}</p>
                    <p className={`text-xs mt-1 ${isHost ? 'text-white/70' : 'text-stone-400'}`}>
                        {formatTime(msg.created_at)}
                    </p>
                </div>
            </div>
        );
    };

    if (!booking) return null;

    return (
        <div className="flex flex-col h-full bg-stone-50">
            {/* Chat Header */}
            <div className="bg-white border-b border-stone-100 px-4 py-3 flex items-center gap-3">
                <button onClick={onBack} className="p-2 hover:bg-stone-100 rounded-full -ml-2">
                    <ArrowLeft className="h-5 w-5" />
                </button>
                <Avatar className="h-10 w-10">
                    <AvatarFallback className="bg-primary/10 text-primary font-medium">
                        {booking.guest_name?.charAt(0)}
                    </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                    <h3 className="font-medium">{booking.guest_name}</h3>
                    <div className="flex items-center gap-1">
                        <Badge className={status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}>
                            {status}
                        </Badge>
                        <span className="text-xs text-stone-500">• {booking.property_name}</span>
                    </div>
                </div>
                <button 
                    onClick={() => setShowDetails(true)}
                    className="p-2 hover:bg-stone-100 rounded-full"
                >
                    <Info className="h-5 w-5 text-stone-500" />
                </button>
            </div>

            {/* Booking request card */}
            {renderMessage({ id: 'booking-request', type: 'booking_request', is_system: true, booking: { ...booking, status } })}
            {status === 'confirmed' && renderMessage({ id: 'booking-confirmed', type: 'booking_confirmed', is_system: true, created_at: booking.updated_at || booking.created_at })}

            {/* Real conversation with the guest */}
            <div className="flex-1 min-h-[320px] px-3 pb-3">
                <ChatWindow bookingId={booking.id} />
            </div>

            {/* Booking Details Dialog */}
            <Dialog open={showDetails} onOpenChange={setShowDetails}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Booking Details</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="flex gap-3">
                            <img 
                                src={booking.property_image || 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'}
                                alt={booking.property_name}
                                className="w-20 h-20 rounded-xl object-cover"
                            />
                            <div>
                                <h4 className="font-bold">{booking.property_name}</h4>
                                <Badge className={booking.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}>
                                    {booking.status}
                                </Badge>
                            </div>
                        </div>
                        
                        <div className="space-y-3 text-sm">
                            <div className="flex items-center gap-3">
                                <Users className="h-4 w-4 text-stone-400" />
                                <span>{booking.guest_name} • {booking.guests} guests</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <Calendar className="h-4 w-4 text-stone-400" />
                                <span>{formatDate(booking.check_in)} → {formatDate(booking.check_out)}</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <Clock className="h-4 w-4 text-stone-400" />
                                <span>{booking.nights} nights</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <DollarSign className="h-4 w-4 text-stone-400" />
                                <span className="font-bold">₹{booking.total_price?.toLocaleString('en-IN')}</span>
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default BookingChat;
