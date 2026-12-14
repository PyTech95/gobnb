import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { openSupport } from '../../components/SupportWidget';
import { api } from '../../lib/api';
import NotificationBell from '../../components/features/NotificationBell';
import { useAuth } from '../../context/AuthContext';
import { 
    Home, Calendar, BookOpen, DollarSign, User,
    Plus, Bell, Settings, LogOut, ChevronRight, 
    MessageSquare, Clock, CheckCircle, TrendingUp,
    Star, MapPin, Users, AlertCircle, ArrowRight, ShieldCheck
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MobileCard, FloatingActionButton } from '../../components/MobileAppLayout';

// Import sub-components
import HostProperties from '../host/HostProperties';
import HostDocuments from '../../components/host/HostDocuments';
import ZeroCommissionCard from '../../components/host/ZeroCommissionCard';
import ListingHealthCard from '../../components/host/ListingHealthCard';
import HostCalendarPricing from '../host/HostCalendarPricing';
import HostBookings from '../host/HostBookings';
import HostEarnings from '../host/HostEarnings';
import HostSettings from '../host/HostSettings';
import Inbox from '../../components/chat/Inbox';
import BookingChat from '../host/BookingChat';


const MobileHostDashboard = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const initialParams = new URLSearchParams(window.location.search);
    const [activeTab, setActiveTab] = useState(initialParams.get('list') ? 'properties' : initialParams.get('tab') || 'home');
    const [autoOpenWizard] = useState(!!initialParams.get('list'));
    // Bumped to open the "List your property" wizard from anywhere in the host app.
    const [wizardSignal, setWizardSignal] = useState(0);
    const openNewListing = () => { setActiveTab('properties'); setWizardSignal((n) => n + 1); };
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [stats, setStats] = useState({
        pendingRequests: 0,
        todayCheckins: 0,
        todayCheckouts: 0,
        activeGuests: 0,
        unreadMessages: 0,
        monthlyEarnings: 0
    });
    const [bookingRequests, setBookingRequests] = useState([]);
    const [recentActivity, setRecentActivity] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        const [statsRes, bookingsRes] = await Promise.all([
            api.get('/host/stats').catch(() => null),
            api.get('/bookings/host').catch(() => null),
        ]);
        if (bookingsRes?.data) {
            // Only paid requests need the host's answer; unpaid ones are still at checkout.
            setBookingRequests(bookingsRes.data.filter(b => b.status === 'pending' && b.payment_status === 'paid'));
        }
        if (statsRes?.data) {
            const d = statsRes.data;
            setStats({
                pendingRequests: d.pendingRequests || 0,
                todayCheckins: d.todayBookings || 0,
                todayCheckouts: d.todayCheckouts || 0,
                activeGuests: d.currentGuests || 0,
                unreadMessages: d.unreadMessages || 0,
                monthlyEarnings: d.monthlyEarnings || 0,
                changePercent: d.earningsChangePercent,
            });
            setRecentActivity((d.recentActivity || []).map(a => ({ type: 'info', ...a })));
        }
        setLoading(false);
    };

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    const formatDate = (dateStr) => {
        return new Date(dateStr).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short'
        });
    };

    const formatTimeAgo = (dateStr) => {
        const diff = Date.now() - new Date(dateStr).getTime();
        const hours = Math.floor(diff / 3600000);
        if (hours < 1) return 'Just now';
        if (hours < 24) return `${hours}h ago`;
        return `${Math.floor(hours / 24)}d ago`;
    };

    // Bottom navigation tabs - Airbnb Host style
    const bottomTabs = [
        { id: 'home', icon: Home, label: 'Today' },
        { id: 'bookings', icon: BookOpen, label: 'Bookings' },
        { id: 'calendar', icon: Calendar, label: 'Calendar' },
        { id: 'payments', icon: DollarSign, label: 'Payments' },
        { id: 'profile', icon: User, label: 'Menu' },
    ];

    // Command Center Home Page
    const renderHomeTab = () => (
        <div className="p-4 space-y-5">
            <ZeroCommissionCard onImport={openNewListing} onVerify={() => setActiveTab('verification')} />
            <ListingHealthCard compact onGo={(go) => setActiveTab({ editor: 'properties', calendar: 'calendar', 'ota-sync': 'properties', verification: 'verification', earnings: 'payments' }[go] || 'properties')} />
            {/* Hero: greeting, this month's earnings and quick actions */}
            <div className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-orange-900/20"
                style={{ background: 'linear-gradient(140deg, #9a3412 0%, #e07b39 55%, #f59e0b 100%)' }} data-testid="host-hero">
                <svg className="absolute -right-10 -top-10 h-44 w-44 opacity-15" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="white" /></svg>
                <div className="relative flex items-center justify-between">
                    <div>
                        <p className="text-white/80 text-sm">Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'},</p>
                        <h1 className="text-2xl font-bold">{user?.name?.split(' ')[0] || 'Host'} 👋</h1>
                    </div>
                    <Avatar className="h-12 w-12 border-2 border-white/80 shadow-lg">
                        <AvatarImage src={user?.avatar_url} />
                        <AvatarFallback className="bg-white/20 text-white font-bold">{user?.name?.charAt(0) || 'H'}</AvatarFallback>
                    </Avatar>
                </div>
                <button onClick={() => setActiveTab('payments')} className="relative mt-5 block text-left w-full">
                    <p className="text-sm text-white/80">This month's earnings</p>
                    <p className="text-4xl font-bold tracking-tight mt-0.5">₹{stats.monthlyEarnings.toLocaleString('en-IN')}</p>
                    {stats.changePercent != null && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-xs">
                            <TrendingUp className="h-3.5 w-3.5" />{stats.changePercent >= 0 ? '+' : ''}{stats.changePercent}% vs last month
                        </span>
                    )}
                </button>
                <div className="relative mt-5 grid grid-cols-4 gap-2">
                    {[
                        { label: 'Listings', icon: Home, tab: 'properties' },
                        { label: 'Calendar', icon: Calendar, tab: 'calendar' },
                        { label: 'Inbox', icon: MessageSquare, tab: 'messages' },
                        { label: 'Payouts', icon: DollarSign, tab: 'payments' },
                    ].map(({ label, icon: Icon, tab }) => (
                        <button key={tab} onClick={() => setActiveTab(tab)}
                            className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/15 py-3 backdrop-blur active:scale-95 transition-transform">
                            <Icon className="h-5 w-5" />
                            <span className="text-[11px] font-medium">{label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Urgent: Booking Requests */}
            {stats.pendingRequests > 0 && (
                <div>
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                            <h2 className="font-bold text-stone-900">Booking Requests</h2>
                            <Badge className="bg-red-100 text-red-700">{stats.pendingRequests}</Badge>
                        </div>
                        <button onClick={() => setActiveTab('bookings')} className="text-sm text-primary font-medium">
                            View all
                        </button>
                    </div>
                    
                    <div className="space-y-3">
                        {bookingRequests.slice(0, 2).map(booking => (
                            <button
                                key={booking.id}
                                onClick={() => {
                                    setSelectedBooking(booking);
                                    setActiveTab('chat');
                                }}
                                className="w-full bg-white rounded-2xl p-4 border border-stone-100 text-left active:scale-[0.98] transition-transform"
                            >
                                <div className="flex gap-3">
                                    <img 
                                        src={booking.property_image}
                                        alt={booking.property_name}
                                        className="w-16 h-16 rounded-xl object-cover"
                                    />
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <Avatar className="h-5 w-5">
                                                <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                                                    {booking.guest_name?.charAt(0)}
                                                </AvatarFallback>
                                            </Avatar>
                                            <span className="font-medium text-sm truncate">{booking.guest_name}</span>
                                            <span className="text-xs text-stone-400">{formatTimeAgo(booking.created_at)}</span>
                                        </div>
                                        <p className="text-xs text-stone-500 mt-1 truncate">{booking.property_name}</p>
                                        <div className="flex items-center gap-2 mt-2 text-xs text-stone-600">
                                            <span>{formatDate(booking.check_in)} - {formatDate(booking.check_out)}</span>
                                            <span>•</span>
                                            <span>{booking.guests} guests</span>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-bold text-stone-900">₹{booking.total_price?.toLocaleString('en-IN')}</p>
                                        <Badge className="bg-amber-100 text-amber-700 mt-1">Review</Badge>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Today's Overview */}
            <div>
                <h2 className="font-bold text-stone-900 mb-3">Today at a glance</h2>
                <div className="grid grid-cols-2 gap-3">
                    <MobileCard className="p-4">
                        <div className="flex items-center gap-2 mb-2">
                            <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                                <Users className="h-4 w-4 text-blue-600" />
                            </div>
                            <span className="text-xs text-stone-500">Check-ins</span>
                        </div>
                        <p className="text-2xl font-bold">{stats.todayCheckins}</p>
                    </MobileCard>
                    <MobileCard className="p-4">
                        <div className="flex items-center gap-2 mb-2">
                            <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center">
                                <Users className="h-4 w-4 text-purple-600" />
                            </div>
                            <span className="text-xs text-stone-500">Check-outs</span>
                        </div>
                        <p className="text-2xl font-bold">{stats.todayCheckouts}</p>
                    </MobileCard>
                    <MobileCard className="p-4">
                        <div className="flex items-center gap-2 mb-2">
                            <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                                <Home className="h-4 w-4 text-green-600" />
                            </div>
                            <span className="text-xs text-stone-500">Hosting</span>
                        </div>
                        <p className="text-2xl font-bold">{stats.activeGuests}</p>
                        <p className="text-xs text-stone-400">guests now</p>
                    </MobileCard>
                    <MobileCard className="p-4">
                        <div className="flex items-center gap-2 mb-2">
                            <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center">
                                <MessageSquare className="h-4 w-4 text-amber-600" />
                            </div>
                            <span className="text-xs text-stone-500">Messages</span>
                        </div>
                        <p className="text-2xl font-bold">{stats.unreadMessages}</p>
                        <p className="text-xs text-stone-400">unread</p>
                    </MobileCard>
                </div>
            </div>

            {/* Pending Actions */}
            {stats.unreadMessages > 0 && (
                <button 
                    onClick={() => setActiveTab('messages')}
                    className="w-full bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3"
                >
                    <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center">
                        <AlertCircle className="h-5 w-5 text-amber-600" />
                    </div>
                    <div className="flex-1 text-left">
                        <p className="font-medium text-amber-900">Pending messages</p>
                        <p className="text-sm text-amber-700">{stats.unreadMessages} messages need your reply</p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-amber-600" />
                </button>
            )}

            {/* Recent Activity */}
            <div>
                <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-stone-900">Recent Activity</h2>
                </div>
                <MobileCard>
                    <div className="divide-y divide-stone-100">
                        {recentActivity.length === 0 && (
                            <p className="p-4 text-sm text-stone-500">No activity yet. Bookings, payments and reviews will show up here.</p>
                        )}
                        {recentActivity.map((activity, idx) => (
                            <div key={idx} className="p-4 flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full flex items-center justify-center bg-blue-100 shrink-0">
                                    <Bell className="h-5 w-5 text-blue-600" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-medium text-sm">{activity.title}</p>
                                    <p className="text-xs text-stone-500 line-clamp-2">{activity.description}</p>
                                </div>
                                <span className="text-xs text-stone-400 shrink-0">{activity.time ? formatTimeAgo(activity.time) : ''}</span>
                            </div>
                        ))}
                    </div>
                </MobileCard>
            </div>
        </div>
    );

    // Profile/Menu Tab
    const renderProfileTab = () => (
        <div className="p-4 space-y-4">
            {/* Profile Header */}
            <MobileCard className="p-6 text-center">
                <Avatar className="h-20 w-20 mx-auto mb-3">
                    <AvatarImage src={user?.avatar_url} />
                    <AvatarFallback className="bg-primary/10 text-primary text-2xl font-bold">
                        {user?.name?.charAt(0) || 'H'}
                    </AvatarFallback>
                </Avatar>
                <h2 className="text-xl font-bold">{user?.name || 'Host'}</h2>
                <p className="text-sm text-stone-500">{user?.email}</p>
            </MobileCard>

            {/* Menu Items */}
            <MobileCard>
                <button 
                    onClick={() => setActiveTab('properties')}
                    className="w-full flex items-center gap-4 p-4 border-b border-stone-100"
                >
                    <Home className="h-5 w-5 text-stone-500" />
                    <span className="flex-1 text-left font-medium">My Properties</span>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>
                <button 
                    onClick={openNewListing}
                    className="w-full flex items-center gap-4 p-4 border-b border-stone-100"
                    data-testid="menu-add-property"
                >
                    <Plus className="h-5 w-5 text-emerald-600" />
                    <span className="flex-1 text-left font-medium text-emerald-700">List a new property</span>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>
                <button 
                    onClick={() => setActiveTab('messages')}
                    className="w-full flex items-center gap-4 p-4 border-b border-stone-100"
                >
                    <MessageSquare className="h-5 w-5 text-stone-500" />
                    <span className="flex-1 text-left font-medium">Messages</span>
                    {stats.unreadMessages > 0 && (
                        <Badge className="bg-red-100 text-red-700">{stats.unreadMessages}</Badge>
                    )}
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>
                <button 
                    onClick={() => setActiveTab('verification')}
                    className="w-full flex items-center gap-4 p-4 border-b border-stone-100"
                >
                    <ShieldCheck className="h-5 w-5 text-stone-500" />
                    <span className="flex-1 text-left font-medium">Verification (documents)</span>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>
                <button 
                    onClick={() => setActiveTab('settings')}
                    className="w-full flex items-center gap-4 p-4 border-b border-stone-100"
                >
                    <Settings className="h-5 w-5 text-stone-500" />
                    <span className="flex-1 text-left font-medium">Settings</span>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>
            </MobileCard>

            <Button
                onClick={() => openSupport({ category: 'listing' })}
                variant="outline"
                className="w-full h-12 mb-3"
                data-testid="host-menu-help"
            >
                Help &amp; support
            </Button>

            {/* One app, two modes */}
            <Button
                onClick={() => navigate('/', { replace: true })}
                variant="outline"
                className="w-full h-12 mb-3"
                data-testid="switch-to-travelling"
            >
                Switch to travelling
            </Button>

            {/* Logout */}
            <Button 
                onClick={handleLogout}
                variant="outline" 
                className="w-full h-12 text-red-600 border-red-200 hover:bg-red-50"
            >
                <LogOut className="h-5 w-5 mr-2" />
                Logout
            </Button>
        </div>
    );

    const renderContent = () => {
        switch (activeTab) {
            case 'home':
                return renderHomeTab();
            case 'bookings':
                return <HostBookings />;
            case 'calendar':
                return <HostCalendarPricing aboveTabBar />;
            case 'payments':
                return <HostEarnings />;
            case 'properties':
                return <HostProperties isMobile={true} autoOpen={autoOpenWizard} openSignal={wizardSignal} />;
            case 'verification':
                return <div className="p-4"><HostDocuments /></div>;
            case 'messages':
                return <div className="h-[calc(100dvh-8.5rem)]"><Inbox role="host" title="Inbox" /></div>;
            case 'settings':
                return <HostSettings />;
            case 'profile':
                return renderProfileTab();
            case 'chat':
                return (
                    <BookingChat 
                        booking={selectedBooking}
                        onBack={() => setActiveTab('home')}
                        onAccept={(id) => {
                            setBookingRequests(bookingRequests.filter(b => b.id !== id));
                            setStats(prev => ({ ...prev, pendingRequests: prev.pendingRequests - 1 }));
                        }}
                        onReject={(id) => {
                            setBookingRequests(bookingRequests.filter(b => b.id !== id));
                            setStats(prev => ({ ...prev, pendingRequests: prev.pendingRequests - 1 }));
                            setActiveTab('home');
                        }}
                    />
                );
            default:
                return renderHomeTab();
        }
    };

    const getHeaderTitle = () => {
        switch (activeTab) {
            case 'home': return 'Today';
            case 'bookings': return 'Bookings';
            case 'calendar': return 'Calendar';
            case 'payments': return 'Payments';
            case 'properties': return 'Properties';
            case 'verification': return 'Verification';
            case 'messages': return 'Messages';
            case 'settings': return 'Settings';
            case 'profile': return 'Menu';
            case 'chat': return null; // Chat has its own header
            default: return 'Today';
        }
    };

    // Phone Back (Android button, iOS swipe, header arrow) goes to the previous host screen
    // instead of leaving the host app: every tab change is a history entry.
    const location = useLocation();
    const firstTabSync = useRef(true);
    useEffect(() => {
        const inHistory = location.state?.hostTab;
        const here = location.pathname + location.search;
        if (firstTabSync.current) {
            firstTabSync.current = false;
            if (inHistory !== activeTab) navigate(here, { replace: true, state: { hostTab: activeTab } });
            return;
        }
        if (inHistory !== activeTab) navigate(here, { state: { hostTab: activeTab } });
        // eslint-disable-next-line
    }, [activeTab]);
    useEffect(() => {
        const t = location.state?.hostTab;
        if (t && t !== activeTab) setActiveTab(t);
        // eslint-disable-next-line
    }, [location.key]);
    const goBack = () => {
        if (window.history.state && window.history.state.idx > 0) navigate(-1);
        else setActiveTab('profile');
    };

    const showBackButton = ['properties', 'messages', 'settings', 'verification'].includes(activeTab);
    const hideHeader = activeTab === 'chat';
    const hideNav = activeTab === 'chat';

    return (
        <div className="min-h-screen bg-stone-50 pb-20">
            {/* App Header */}
            {!hideHeader && (
                <header className="fixed top-0 left-0 right-0 bg-white z-50 border-b border-stone-100 safe-area-top">
                    <div className="flex items-center h-14 px-4">
                        {showBackButton ? (
                            <button 
                                onClick={goBack}
                                className="p-2 -ml-2 hover:bg-stone-100 rounded-full"
                                aria-label="Back"
                                data-testid="host-back"
                            >
                                <ChevronRight className="h-6 w-6 rotate-180" />
                            </button>
                        ) : (
                            <div className="w-10" />
                        )}
                        <h1 className="flex-1 text-center text-lg font-bold">{getHeaderTitle()}</h1>
                        <div className="-mr-2"><NotificationBell /></div>
                    </div>
                </header>
            )}

            {/* Main Content */}
            <main className={hideHeader ? '' : 'pt-14'}>
                {renderContent()}
            </main>

            {/* Bottom Navigation */}
            {!hideNav && (
                <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 z-50 safe-area-bottom">
                    <div className="flex items-center justify-around h-16">
                        {bottomTabs.map(tab => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id || 
                                (tab.id === 'profile' && ['properties', 'messages', 'settings', 'verification'].includes(activeTab));
                            const hasBadge = tab.id === 'home' && stats.pendingRequests > 0;
                            
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex flex-col items-center justify-center gap-1 px-3 py-2 min-w-[60px] transition-colors ${
                                        isActive ? 'text-primary' : 'text-stone-400'
                                    }`}
                                >
                                    <div className="relative">
                                        <Icon className={`h-6 w-6 ${isActive ? 'stroke-[2.5px]' : ''}`} />
                                        {hasBadge && (
                                            <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                                                {stats.pendingRequests}
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-[10px] font-medium">{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </nav>
            )}
        </div>
    );
};

export default MobileHostDashboard;
