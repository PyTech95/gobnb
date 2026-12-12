import React, { useState, useEffect } from 'react';
import { Crown } from 'lucide-react';
import RewardsPanel from '../components/perks/RewardsPanel';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { 
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { 
    Calendar, MapPin, Users, Home, Clock, MessageSquare,
    Star, ChevronRight, Plane, Settings, LogOut, Heart,
    Globe, User, Menu, X, Phone, Mail
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import ChatWindow from '../components/ChatWindow';
import { API } from '../lib/config';
import { api, errorMessage, formatINR } from '../lib/api';
import { LOGO_URL } from '../lib/brand';
import PaymentDialog from '../components/features/PaymentDialog';
import CancelBookingDialog from '../components/features/CancelBookingDialog';
import ReviewDialog from '../components/features/ReviewDialog';
import NotificationBell from '../components/features/NotificationBell';
import AccountSettings from '../components/features/AccountSettings';
import PropertyGridCard from '../components/features/PropertyGridCard';
import ArrivalGuide from '../components/features/ArrivalGuide';
import { GuestBottomNav } from '../components/MobileAppLayout';
import HostChatDialog from '../components/features/HostChatDialog';
import { isNativeApp } from '../lib/native';
import { ChevronLeft, Headphones } from 'lucide-react';
import { openSupport } from '../components/SupportWidget';


const GuestDashboard = () => {
    const { user, logout, becomeHost } = useAuth();
    const switchToHosting = async () => {
        try {
            if (user?.role !== 'host') await becomeHost();
            navigate('/host/dashboard');
        } catch (e) {
            toast.error(errorMessage(e, 'Could not switch to hosting. Please try again.'));
        }
    };
    const navigate = useNavigate();
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('upcoming');
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [chatOpen, setChatOpen] = useState(false);
    const [chatBookingId, setChatBookingId] = useState(null);
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get('view') || 'trips';
    const setView = (v) => setSearchParams(v === 'trips' ? {} : { view: v });
    const [payBooking, setPayBooking] = useState(null);
    const [cancelBooking, setCancelBooking] = useState(null);
    const [reviewBooking, setReviewBooking] = useState(null);
    const [saved, setSaved] = useState(null);
    const [convs, setConvs] = useState(null);
    const [openConv, setOpenConv] = useState(null);
    const [isPhone, setIsPhone] = useState(() => isNativeApp || window.innerWidth < 768);
    useEffect(() => {
        const r = () => setIsPhone(isNativeApp || window.innerWidth < 768);
        window.addEventListener('resize', r);
        return () => window.removeEventListener('resize', r);
    }, []);
    const goBack = () => {
        if (window.history.state && window.history.state.idx > 0) navigate(-1);
        else navigate('/', { replace: true });
    };

    useEffect(() => {
        if (view === 'saved') api.get('/wishlist').then(r => setSaved(r.data)).catch(() => setSaved([]));
        if (view === 'messages') api.get('/conversations').then(r => setConvs((r.data || []).filter(c => String(c.guest_id) === String(user?.id || user?._id)))).catch(() => setConvs([]));
    }, [view]);

    useEffect(() => {
        fetchBookings();
    }, []);

    const fetchBookings = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/bookings/my-trips`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setBookings(res.data);
        } catch (error) {
            console.error('Failed to fetch bookings', error);
        } finally {
            setLoading(false);
        }
    };

    const handleMessageHost = (booking) => {
        setChatBookingId(booking.id);
        setChatOpen(true);
    };

    const handleViewDetails = (booking) => {
        setSelectedBooking(booking);
        setDetailsOpen(true);
    };

    const categorizeBookings = () => {
        const now = new Date();
        const active = ['pending', 'confirmed'];
        return {
            upcoming: bookings.filter(b => new Date(b.check_in) > now && active.includes(b.status)),
            current: bookings.filter(b => {
                const checkIn = new Date(b.check_in);
                const checkOut = new Date(b.check_out);
                return checkIn <= now && checkOut >= now && b.status === 'confirmed';
            }),
            past: bookings.filter(b => b.status === 'completed' || (b.status === 'confirmed' && new Date(b.check_out) < now)),
            cancelled: bookings.filter(b => b.status === 'cancelled' || b.status === 'rejected')
        };
    };

    const categorized = categorizeBookings();

    const statusLabel = (b) => {
        if (b.status === 'pending' && b.payment_status === 'unpaid') return 'Payment pending';
        if (b.status === 'pending') return 'Waiting for host';
        if (b.status === 'rejected') return 'Declined';
        return b.status.charAt(0).toUpperCase() + b.status.slice(1);
    };
    const canReview = (b) => !b.has_review && (b.status === 'completed' || (b.status === 'confirmed' && new Date(b.check_in) < new Date()));
    const canCancel = (b) => ['pending', 'confirmed'].includes(b.status) && new Date(b.check_out) > new Date();

    const getStatusBadge = (booking) => {
        const status = booking.status;
        const colors = {
            pending: 'bg-amber-100 text-amber-700',
            confirmed: 'bg-green-100 text-green-700',
            completed: 'bg-blue-100 text-blue-700',
            cancelled: 'bg-red-100 text-red-700',
            rejected: 'bg-red-100 text-red-700'
        };
        return <Badge className={`${colors[status] || 'bg-stone-100'} rounded-full shadow-sm border-0`}>{statusLabel(booking)}</Badge>;
    };

    const daysUntil = (d) => Math.ceil((new Date(d) - new Date()) / 86400000);
    const tripHint = (b) => {
        if (['cancelled', 'rejected', 'completed'].includes(b.status)) return null;
        const d = daysUntil(b.check_in);
        if (d > 1) return `Check-in in ${d} days`;
        if (d === 1) return 'Check-in tomorrow';
        if (new Date(b.check_out) > new Date()) return 'Happening now';
        return null;
    };

    const BookingCard = ({ booking }) => (
        <Card className="overflow-hidden rounded-2xl border-stone-200 hover:shadow-lg transition-shadow" data-testid="trip-card">
            <div className="flex flex-col sm:flex-row">
                <div className="relative sm:w-56 h-40 sm:h-auto shrink-0 bg-stone-100">
                    <img
                        src={booking.property_image || '/icons/icon-512.png'}
                        alt={booking.property_name || 'Property'}
                        className="w-full h-full object-cover"
                        onError={(e) => { if (!e.target.src.endsWith('/icons/icon-512.png')) e.target.src = '/icons/icon-512.png'; }}
                    />
                    <div className="absolute top-3 left-3">{getStatusBadge(booking)}</div>
                    {tripHint(booking) && (
                        <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-stone-900 shadow">{tripHint(booking)}</span>
                    )}
                </div>

                <CardContent className="flex-1 p-4 md:p-5">
                    <h3 className="font-semibold text-lg text-stone-900 leading-snug">{booking.property_name || 'Property Booking'}</h3>
                    <p className="text-sm text-stone-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3.5 w-3.5" />{booking.property_location || 'Location'}
                    </p>

                    <div className="grid grid-cols-3 gap-2 mt-4 text-sm">
                        <div className="rounded-xl bg-stone-50 px-3 py-2">
                            <p className="text-[11px] uppercase tracking-wide text-stone-500">Check-in</p>
                            <p className="font-semibold">{format(new Date(booking.check_in), 'd MMM')}</p>
                        </div>
                        <div className="rounded-xl bg-stone-50 px-3 py-2">
                            <p className="text-[11px] uppercase tracking-wide text-stone-500">Checkout</p>
                            <p className="font-semibold">{format(new Date(booking.check_out), 'd MMM')}</p>
                        </div>
                        <div className="rounded-xl bg-stone-50 px-3 py-2">
                            <p className="text-[11px] uppercase tracking-wide text-stone-500">Guests</p>
                            <p className="font-semibold">{booking.guests || 1}</p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-stone-100">
                        <span className="font-bold text-lg">{formatINR(booking.total_price)}</span>
                        <div className="flex flex-wrap gap-2">
                            {booking.status === 'pending' && booking.payment_status === 'unpaid' && (
                                <Button size="sm" className="rounded-full" onClick={() => setPayBooking(booking)} data-testid="pay-now">Pay now</Button>
                            )}
                            {canReview(booking) && (
                                <Button size="sm" className="rounded-full" onClick={() => setReviewBooking(booking)}>
                                    <Star className="h-4 w-4 mr-1" />Write review
                                </Button>
                            )}
                            <Button variant="outline" size="sm" className="rounded-full" onClick={() => handleMessageHost(booking)}>
                                <MessageSquare className="h-4 w-4 mr-1" />Message host
                            </Button>
                            {canCancel(booking) && (
                                <Button variant="ghost" size="sm" className="rounded-full text-red-600" onClick={() => setCancelBooking(booking)}>Cancel</Button>
                            )}
                            <Button variant="ghost" size="sm" className="rounded-full" onClick={() => handleViewDetails(booking)}>
                                Details<ChevronRight className="h-4 w-4 ml-1" />
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </div>
        </Card>
    );

    const EmptyState = ({ message, icon: Icon }) => (
        <Card className="bg-stone-50 border-dashed border-2">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center space-y-4">
                <div className="rounded-full bg-stone-100 p-4">
                    <Icon className="h-8 w-8 text-stone-400" />
                </div>
                <h3 className="text-xl font-bold text-stone-900">{message}</h3>
                <p className="text-stone-500 max-w-sm">Start planning your next adventure.</p>
                <Button asChild className="rounded-full mt-4">
                    <Link to="/">Explore Properties</Link>
                </Button>
            </CardContent>
        </Card>
    );

    return (
        <div className="min-h-screen bg-stone-50">
            {/* Header */}
            <header className="bg-white border-b border-stone-200 sticky top-0 z-50 safe-area-top">
                <div className="max-w-7xl mx-auto px-4 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-1 min-w-0">
                            {isPhone && (
                                <button onClick={goBack} className="p-2 -ml-2 rounded-full hover:bg-stone-100 active:scale-95" aria-label="Back" data-testid="dashboard-back">
                                    <ChevronLeft className="h-6 w-6" />
                                </button>
                            )}
                            <Link to="/" className="flex items-center gap-2">
                                <img src={LOGO_URL} alt="GoBnB" className={isPhone ? 'h-8' : 'h-10'} />
                            </Link>
                        </div>
                        
                        <div className="flex items-center gap-2 md:gap-4">
                            <NotificationBell />
                            <Button variant="ghost" size="icon" onClick={() => setView('saved')} aria-label="Saved places">
                                <Heart className="h-5 w-5" />
                            </Button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button 
                                        variant="ghost" 
                                        className="flex items-center gap-2"
                                    >
                                        <Avatar className="h-8 w-8">
                                            <AvatarFallback className="bg-primary/10 text-primary">
                                                {user?.name?.charAt(0) || 'G'}
                                            </AvatarFallback>
                                        </Avatar>
                                        <span className="hidden md:inline text-sm font-medium">{user?.name}</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    <DropdownMenuItem asChild>
                                        <button onClick={() => setView('trips')} className="flex w-full items-center gap-2">
                                            <Plane className="h-4 w-4" />
                                            My Trips
                                        </button>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <Link to="/" className="flex items-center gap-2">
                                            <Home className="h-4 w-4" />
                                            Explore
                                        </Link>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setView('saved')} className="flex items-center gap-2">
                                        <Heart className="h-4 w-4" />
                                        Saved
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setView('rewards')} className="flex items-center gap-2">
                                        <Crown className="h-4 w-4 text-amber-500" />
                                        GoBnB Rewards
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={switchToHosting} className="flex items-center gap-2 font-medium" data-testid="switch-to-hosting">
                                        <Home className="h-4 w-4" />
                                        {user?.role === 'host' ? 'Switch to hosting' : 'Become a host'}
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => setView('account')} className="flex items-center gap-2">
                                        <Settings className="h-4 w-4" />
                                        Account Settings
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem 
                                        onClick={() => { logout(); navigate('/'); }}
                                        className="flex items-center gap-2 text-red-600"
                                    >
                                        <LogOut className="h-4 w-4" />
                                        Log out
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 lg:px-8 py-6 md:py-8 pb-24 md:pb-8">
                <div className="flex gap-2 mb-6 overflow-x-auto">
                    {[['trips', 'Trips'], ['messages', 'Messages'], ['saved', 'Saved'], ['rewards', 'Rewards'], ['account', 'Account']].map(([k, label]) => (
                        <button key={k} onClick={() => setView(k)}
                            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap ${view === k ? 'bg-stone-900 text-white' : 'bg-white border border-stone-200 text-stone-700'}`}>
                            {label}
                        </button>
                    ))}
                </div>
                {view === 'messages' && (
                    <div data-testid="guest-messages">
                        <h1 className="text-2xl md:text-3xl font-bold text-stone-900 mb-6">Messages</h1>
                        {convs === null ? <div className="bg-stone-100 h-40 rounded-xl animate-pulse" /> :
                         convs.length === 0 ? <EmptyState message="No messages yet" icon={MessageSquare} /> : (
                            <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 overflow-hidden">
                                {convs.map(c => (
                                    <button key={c.id} onClick={() => setOpenConv(c)} className="w-full flex items-center gap-3 p-4 text-left hover:bg-stone-50" data-testid="guest-conversation">
                                        {c.property_image ? <img src={c.property_image} alt="" className="h-12 w-12 rounded-xl object-cover bg-stone-100 shrink-0" onError={(e) => { e.target.style.visibility = 'hidden'; }} />
                                            : <span className="h-12 w-12 rounded-xl bg-primary/10 text-primary font-bold flex items-center justify-center shrink-0">{(c.host_name || 'H').charAt(0)}</span>}
                                        <span className="flex-1 min-w-0">
                                            <span className="flex items-center justify-between gap-2">
                                                <span className="font-semibold text-stone-900 truncate">{c.host_name || 'Host'}</span>
                                                {c.last_message_time && <span className="text-[11px] text-stone-400 shrink-0">{format(new Date(c.last_message_time), 'd MMM')}</span>}
                                            </span>
                                            <span className="block text-xs text-stone-500 truncate">{c.property_name}{c.kind === 'inquiry' ? ' · Enquiry' : ''}</span>
                                            <span className={`block text-sm truncate ${c.unread_count ? 'font-semibold text-stone-900' : 'text-stone-600'}`}>{c.last_message || 'No messages yet'}</span>
                                        </span>
                                        {c.unread_count > 0 && <span className="h-5 min-w-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-bold flex items-center justify-center">{c.unread_count}</span>}
                                    </button>
                                ))}
                            </div>
                        )}
                        <HostChatDialog open={!!openConv} onOpenChange={(v) => { if (!v) { setOpenConv(null); setSearchParams({ view: 'messages' }, { replace: true }); api.get('/conversations').then(r => setConvs((r.data || []).filter(c => String(c.guest_id) === String(user?.id || user?._id)))).catch(() => {}); } }} conversationId={openConv?.id} />
                    </div>
                )}
                {view === 'saved' && (
                    <div>
                        <div className="flex items-center justify-between gap-3 mb-6">
                            <h1 className="text-2xl md:text-3xl font-bold text-stone-900">Saved places</h1>
                            {saved?.length > 1 && <Link to="/compare" className="px-4 py-2 rounded-full border border-stone-300 text-sm font-medium hover:border-stone-500" data-testid="compare-saved">Compare</Link>}
                        </div>
                        {saved === null ? <div className="bg-stone-100 h-40 rounded-xl animate-pulse" /> :
                         saved.length === 0 ? <EmptyState message="Nothing saved yet" icon={Heart} /> : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                                {saved.map(p => <PropertyGridCard key={p.id} property={p} onUnsave={() => setSaved(saved.filter(x => x.id !== p.id))} />)}
                            </div>
                        )}
                    </div>
                )}
                {view === 'rewards' && (
                    <div data-testid="rewards-view">
                        <h1 className="text-2xl md:text-3xl font-bold text-stone-900 mb-6">GoBnB Rewards</h1>
                        <RewardsPanel />
                        <Link to="/offers" className="mt-4 inline-block text-sm font-semibold underline">See all offers &amp; coupon codes</Link>
                    </div>
                )}
                {view === 'account' && (
                    <div>
                        <h1 className="text-2xl md:text-3xl font-bold text-stone-900 mb-6">Account</h1>
                        <AccountSettings />
                        {isPhone && (
                            <div className="mt-6 space-y-3">
                                <Button onClick={() => openSupport()} variant="outline" className="w-full h-12" data-testid="account-help">
                                    <Headphones className="h-4 w-4 mr-2" />Help &amp; support
                                </Button>
                                <Button onClick={switchToHosting} variant="outline" className="w-full h-12" data-testid="switch-to-hosting-account">
                                    <Home className="h-4 w-4 mr-2" />{user?.role === 'host' ? 'Switch to hosting' : 'Become a host'}
                                </Button>
                                <Button onClick={() => { logout(); navigate('/'); }} variant="outline" className="w-full h-12 text-red-600 border-red-200">
                                    <LogOut className="h-4 w-4 mr-2" />Log out
                                </Button>
                            </div>
                        )}
                    </div>
                )}
                {view === 'trips' && (<>
                <div className="flex items-center justify-between mb-8">
                    <h1 className="text-2xl md:text-3xl font-bold text-stone-900">My Trips</h1>
                    <Button asChild>
                        <Link to="/">
                            <Plane className="h-4 w-4 mr-2" />
                            Book New Trip
                        </Link>
                    </Button>
                </div>

                <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <TabsList className="mb-6 w-full justify-start overflow-x-auto">
                        <TabsTrigger value="upcoming">
                            Upcoming
                            {categorized.upcoming.length > 0 && (
                                <Badge className="ml-2 bg-primary/10 text-primary">{categorized.upcoming.length}</Badge>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="current">
                            Current
                            {categorized.current.length > 0 && (
                                <Badge className="ml-2 bg-green-100 text-green-700">{categorized.current.length}</Badge>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="past">
                            Past
                            {categorized.past.some(canReview) && <span className="ml-2 h-2 w-2 rounded-full bg-primary inline-block" />}
                        </TabsTrigger>
                        <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
                    </TabsList>

                    {loading ? (
                        <div className="space-y-4">
                            {[1, 2].map(i => (
                                <div key={i} className="bg-stone-100 h-32 rounded-xl animate-pulse" />
                            ))}
                        </div>
                    ) : (
                        <>
                            <TabsContent value="upcoming" className="space-y-4">
                                {categorized.upcoming.length > 0 ? (
                                    categorized.upcoming.map(booking => (
                                        <BookingCard key={booking.id} booking={booking} />
                                    ))
                                ) : (
                                    <EmptyState message="No upcoming trips" icon={Plane} />
                                )}
                            </TabsContent>

                            <TabsContent value="current" className="space-y-4">
                                {categorized.current.length > 0 ? (
                                    categorized.current.map(booking => (
                                        <BookingCard key={booking.id} booking={booking} />
                                    ))
                                ) : (
                                    <EmptyState message="No current trips" icon={Home} />
                                )}
                            </TabsContent>

                            <TabsContent value="past" className="space-y-4">
                                {categorized.past.length > 0 ? (
                                    categorized.past.map(booking => (
                                        <BookingCard key={booking.id} booking={booking} />
                                    ))
                                ) : (
                                    <EmptyState message="No past trips yet" icon={Clock} />
                                )}
                            </TabsContent>

                            <TabsContent value="cancelled" className="space-y-4">
                                {categorized.cancelled.length > 0 ? (
                                    categorized.cancelled.map(booking => (
                                        <BookingCard key={booking.id} booking={booking} />
                                    ))
                                ) : (
                                    <div className="text-center py-12 text-stone-500">
                                        No cancelled bookings
                                    </div>
                                )}
                            </TabsContent>
                        </>
                    )}
                </Tabs>
                </>)}
            </main>

            {/* Booking Details Dialog */}
            <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Booking Details</DialogTitle>
                    </DialogHeader>
                    {selectedBooking && (
                        <div className="space-y-4">
                            {/* Property Image */}
                            <img 
                                src={selectedBooking.property_image || 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'}
                                alt={selectedBooking.property_name}
                                className="w-full h-48 object-cover rounded-lg"
                            />
                            
                            {/* Property Info */}
                            <div>
                                <h3 className="font-bold text-lg">{selectedBooking.property_name || 'Property'}</h3>
                                <p className="text-stone-500 flex items-center gap-1">
                                    <MapPin className="h-4 w-4" />
                                    {selectedBooking.property_location || 'Location'}
                                </p>
                            </div>

                            {/* Booking Dates */}
                            <div className="grid grid-cols-2 gap-4 p-4 bg-stone-50 rounded-lg">
                                <div>
                                    <p className="text-xs text-stone-500 uppercase">Check-in</p>
                                    <p className="font-semibold">{format(new Date(selectedBooking.check_in), 'MMM d, yyyy')}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-stone-500 uppercase">Check-out</p>
                                    <p className="font-semibold">{format(new Date(selectedBooking.check_out), 'MMM d, yyyy')}</p>
                                </div>
                            </div>

                            {/* Guests & Status */}
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-stone-600">
                                    <Users className="h-4 w-4" />
                                    <span>{selectedBooking.guests} guests</span>
                                </div>
                                {getStatusBadge(selectedBooking)}
                            </div>

                            {/* Total Price */}
                            <div className="border-t pt-4">
                                {selectedBooking.subtotal != null && (
                                    <div className="space-y-1 text-sm text-stone-600 mb-2">
                                        <div className="flex justify-between"><span>Stay</span><span>{formatINR(selectedBooking.subtotal)}</span></div>
                                        <div className="flex justify-between"><span>Service fee</span><span>{formatINR(selectedBooking.service_fee)}</span></div>
                                    </div>
                                )}
                                <div className="flex justify-between items-center">
                                    <span className="text-stone-600">Total Amount</span>
                                    <span className="text-2xl font-bold">{formatINR(selectedBooking.total_price)}</span>
                                </div>
                                {selectedBooking.payment_status && (
                                    <p className="text-sm text-stone-500 mt-1">Payment: {selectedBooking.payment_status.replace('_', ' ')}{selectedBooking.refund_amount ? ` · refund ${formatINR(selectedBooking.refund_amount)}` : ''}</p>
                                )}
                                {selectedBooking.payment_status && selectedBooking.payment_status !== 'unpaid' && (
                                    <Link to={`/invoice/${selectedBooking.id}`} className="inline-block text-sm font-medium underline mt-2" data-testid="download-invoice">Download invoice</Link>
                                )}
                            </div>

                            {['confirmed', 'completed'].includes(selectedBooking.status) && <ArrivalGuide bookingId={selectedBooking.id} />}

                            {/* Actions */}
                            <div className="flex gap-2 pt-2">
                                <Button 
                                    variant="outline" 
                                    className="flex-1"
                                    onClick={() => {
                                        setDetailsOpen(false);
                                        handleMessageHost(selectedBooking);
                                    }}
                                >
                                    <MessageSquare className="h-4 w-4 mr-2" />
                                    Message Host
                                </Button>
                                <Button 
                                    variant="outline" 
                                    className="flex-1"
                                    onClick={() => setDetailsOpen(false)}
                                >
                                    Close
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            <PaymentDialog open={!!payBooking} onOpenChange={(v) => !v && setPayBooking(null)} booking={payBooking}
                propertyTitle={payBooking?.property_name} onPaid={fetchBookings} />
            <CancelBookingDialog open={!!cancelBooking} onOpenChange={(v) => !v && setCancelBooking(null)} booking={cancelBooking} onDone={fetchBookings} />
            <ReviewDialog open={!!reviewBooking} onOpenChange={(v) => !v && setReviewBooking(null)} booking={reviewBooking} onDone={fetchBookings} />

            {/* Chat Dialog */}
            <Dialog open={chatOpen} onOpenChange={setChatOpen}>
                <DialogContent className="max-w-lg h-[600px] p-0 overflow-hidden">
                    <ChatWindow 
                        bookingId={chatBookingId}
                        currentUser={user}
                        isOpen={chatOpen}
                        onClose={() => setChatOpen(false)}
                    />
                </DialogContent>
            </Dialog>
            {isPhone && <GuestBottomNav />}
        </div>
    );
};

export default GuestDashboard;
