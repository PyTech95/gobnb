import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { 
    LayoutDashboard, Home, Calendar, BookOpen, DollarSign, 
    RefreshCw, MessageSquare, Star, Settings, HelpCircle,
    Bell, Mail, User, ChevronDown, LogOut, Shield, CreditCard,
    Menu, X, Edit, FileText
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';

// Sub-components
import HostHome from './host/HostHome';
import HostReservations from './host/HostReservations';
import HostProperties from './host/HostProperties';
import HostCalendarPricing from './host/HostCalendarPricing';
import HostEarnings from './host/HostEarnings';
import HostRefundPolicy from './host/HostRefundPolicy';
import Inbox from '../components/chat/Inbox';
import HostReviews from './host/HostReviews';
import HostSettings from './host/HostSettings';
import HostHelp from './host/HostHelp';
import ListingEditor from './host/ListingEditor';
import PayoutBreakdown from './host/PayoutBreakdown';
import OTASync from './host/OTASync';
import HostDocuments from '../components/host/HostDocuments';
import { API } from '../lib/config';
import { LOGO_URL } from '../lib/brand';
import { api, formatINR } from '../lib/api';
import NotificationBell from '../components/features/NotificationBell';

const NewHostDashboard = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const initialParams = new URLSearchParams(window.location.search);
    const [activeModule, setActiveModule] = useState(initialParams.get('list') ? 'properties' : ({ messages: 'chat', bookings: 'reservations' }[initialParams.get('tab')] || initialParams.get('tab') || 'home'));
    const [autoOpenWizard] = useState(!!initialParams.get('list'));
    const [unreadMessages, setUnreadMessages] = useState(0);
    const [pendingReservations, setPendingReservations] = useState(0);
    const [notifications, setNotifications] = useState(0);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [selectedProperty, setSelectedProperty] = useState(null);
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [monthEarnings, setMonthEarnings] = useState(null);

    useEffect(() => {
        api.get('/host/earnings').then(r => setMonthEarnings(r.data)).catch(() => {});
    }, [activeModule]);

    // Fetch real counts on mount
    useEffect(() => {
        const fetchCounts = async () => {
            try {
                const token = localStorage.getItem('token');
                                
                // Fetch conversations to count unread
                const convRes = await axios.get(`${API}/conversations`, {
                    headers: { Authorization: `Bearer ${token}` }
                }).catch(() => ({ data: [] }));
                
                const totalUnread = convRes.data.reduce((sum, c) => sum + (c.unread_count || 0), 0);
                setUnreadMessages(totalUnread);
                
                // Fetch bookings to count pending
                const bookRes = await axios.get(`${API}/bookings/host`, {
                    headers: { Authorization: `Bearer ${token}` }
                }).catch(() => ({ data: [] }));
                
                const pendingCount = bookRes.data.filter(b => b.status === 'pending').length;
                setPendingReservations(pendingCount);
            } catch (error) {
                console.error('Failed to fetch counts', error);
            }
        };
        
        fetchCounts();
        // Refresh counts every 30 seconds
        const interval = setInterval(fetchCounts, 30000);
        return () => clearInterval(interval);
    }, []);

    if (user?.role !== 'host' && user?.role !== 'super_admin') {
        navigate('/');
        return null;
    }

    const menuItems = [
        { id: 'home', label: 'Today', icon: LayoutDashboard, badge: null },
        { id: 'reservations', label: 'Reservations', icon: BookOpen, badge: pendingReservations > 0 ? pendingReservations : null },
        { id: 'properties', label: 'Listings', icon: Home, badge: null },
        { id: 'calendar', label: 'Calendar', icon: Calendar, badge: null },
        { id: 'ota-sync', label: 'Channel Manager', icon: RefreshCw, badge: null },
        { id: 'earnings', label: 'Earnings', icon: DollarSign, badge: null },
        { id: 'chat', label: 'Messages', icon: MessageSquare, badge: unreadMessages > 0 ? unreadMessages : null },
        { id: 'reviews', label: 'Reviews', icon: Star, badge: null },
        { id: 'verification', label: 'Verification', icon: Shield, badge: null },
        { id: 'refund-policy', label: 'Policies', icon: FileText, badge: null },
        { id: 'settings', label: 'Settings', icon: Settings, badge: null },
        { id: 'help', label: 'Help', icon: HelpCircle, badge: null },
    ];

    const handleNavigation = (moduleId, data = null) => {
        setActiveModule(moduleId);
        if (moduleId === 'listing-editor' && data) {
            setSelectedProperty(data);
        }
        if (moduleId === 'payout-breakdown' && data) {
            setSelectedBooking(data);
        }
    };

    const handleEditListing = (propertyId) => {
        setSelectedProperty(propertyId);
        setActiveModule('listing-editor');
    };

    const handleViewPayout = (booking) => {
        setSelectedBooking(booking);
        setActiveModule('payout-breakdown');
    };

    const renderContent = () => {
        switch(activeModule) {
            case 'home': return <HostHome onNavigate={handleNavigation} />;
            case 'reservations': return (
                <HostReservations 
                    onNavigate={handleNavigation}
                    onViewBooking={handleViewPayout}
                    onMessageGuest={(booking) => handleNavigation('chat', booking)}
                />
            );
            case 'properties': return (
                <HostProperties 
                    onEditListing={handleEditListing}
                    autoOpen={autoOpenWizard}
                />
            );
            case 'calendar': return <HostCalendarPricing />;
            case 'ota-sync': return <OTASync />;
            case 'earnings': return <HostEarnings onViewPayout={handleViewPayout} />;
            case 'refund-policy': return <HostRefundPolicy />;
            case 'chat': return <div className="p-4 md:p-6 h-[calc(100vh-4rem)]"><Inbox role="host" title="Inbox" openBookingId={selectedBooking?.id || selectedBooking?._id || null} /></div>;
            case 'reviews': return <HostReviews />;
            case 'settings': return <HostSettings />;
            case 'help': return <HostHelp />;
            case 'verification': return (
                <div className="p-6 max-w-3xl">
                    <h1 className="text-2xl font-bold text-stone-900 mb-1">Verification</h1>
                    <p className="text-stone-500 mb-5">Verified hosts get a badge and more bookings.</p>
                    <HostDocuments />
                </div>
            );
            case 'listing-editor': return (
                <ListingEditor 
                    propertyId={selectedProperty}
                    onBack={() => setActiveModule('properties')}
                />
            );
            case 'payout-breakdown': return (
                <PayoutBreakdown 
                    booking={selectedBooking}
                    onBack={() => setActiveModule('reservations')}
                />
            );
            default: return <HostHome onNavigate={handleNavigation} />;
        }
    };

    const getModuleTitle = () => {
        const item = menuItems.find(m => m.id === activeModule);
        if (activeModule === 'listing-editor') return 'Edit Listing';
        if (activeModule === 'payout-breakdown') return 'Payout Details';
        return item?.label || 'Dashboard';
    };

    return (
        <div className="flex flex-col h-screen bg-stone-50">
            {/* Top Navigation Bar */}
            <header className="bg-white border-b border-stone-200 h-16 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-50">
                {/* Left: Logo & Menu Toggle */}
                <div className="flex items-center gap-3">
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        className="lg:hidden"
                        onClick={() => setSidebarOpen(!sidebarOpen)}
                    >
                        {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                    </Button>
                    <div className="flex items-center gap-2">
                        <img 
                            src={LOGO_URL} 
                            alt="GoBnB Logo" 
                            className="h-10 lg:h-12 w-auto object-contain"
                        />
                        <div className="hidden sm:block">
                            <div className="text-sm font-bold text-stone-900">Host Dashboard</div>
                        </div>
                    </div>
                </div>

                {/* Center: Module Title (Mobile) */}
                <h1 className="lg:hidden font-semibold text-stone-900">{getModuleTitle()}</h1>

                {/* Right: Actions */}
                <div className="flex items-center gap-2 lg:gap-4">
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        className="relative"
                        onClick={() => setActiveModule('chat')}
                    >
                        <Mail className="h-5 w-5" />
                        {unreadMessages > 0 && (
                            <span className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center bg-primary text-white text-xs font-bold rounded-full">
                                {unreadMessages}
                            </span>
                        )}
                    </Button>

                    <NotificationBell />

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="flex items-center gap-2 px-2">
                                <Avatar className="h-8 w-8">
                                    <AvatarImage src={user?.avatar_url} />
                                    <AvatarFallback className="bg-primary/10 text-primary font-bold">
                                        {user?.name?.charAt(0) || 'H'}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="hidden lg:block text-left">
                                    <div className="text-sm font-bold text-stone-900">{user?.name}</div>
                                    <div className="text-xs text-stone-500">Host</div>
                                </div>
                                <ChevronDown className="h-4 w-4 text-stone-400 hidden lg:block" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-56" align="end">
                            <DropdownMenuLabel>My Account</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setActiveModule('settings')}>
                                <User className="mr-2 h-4 w-4" />
                                <span>Profile</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setActiveModule('settings')}>
                                <Shield className="mr-2 h-4 w-4" />
                                <span>KYC Verification</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setActiveModule('settings')}>
                                <CreditCard className="mr-2 h-4 w-4" />
                                <span>Bank Details</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => navigate('/')} data-testid="switch-to-travelling">
                                <User className="mr-2 h-4 w-4" />
                                <span>Switch to travelling</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => { logout(); navigate('/'); }} className="text-red-600">
                                <LogOut className="mr-2 h-4 w-4" />
                                <span>Logout</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </header>

            <div className="flex flex-1 overflow-hidden">
                {/* Left Sidebar */}
                <aside className={`
                    ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
                    lg:translate-x-0
                    fixed lg:relative
                    top-16 lg:top-0
                    left-0
                    h-[calc(100vh-4rem)] lg:h-auto
                    w-64
                    bg-white border-r border-stone-200 
                    overflow-y-auto
                    z-40
                    transition-transform duration-300
                `}>
                    <nav className="p-4 space-y-1">
                        {menuItems.map(item => {
                            const Icon = item.icon;
                            const isActive = activeModule === item.id;
                            return (
                                <button
                                    key={item.id}
                                    onClick={() => {
                                        setActiveModule(item.id);
                                        if (window.innerWidth < 1024) setSidebarOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors ${
                                        isActive 
                                            ? 'bg-primary text-white' 
                                            : 'text-stone-600 hover:bg-stone-50'
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <Icon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-stone-400'}`} />
                                        <span className={`text-sm font-medium ${isActive ? 'font-bold' : ''}`}>
                                            {item.label}
                                        </span>
                                    </div>
                                    {item.badge && (
                                        <Badge className={`${
                                            isActive 
                                                ? 'bg-white/20 text-white' 
                                                : 'bg-primary/10 text-primary'
                                        }`}>
                                            {item.badge}
                                        </Badge>
                                    )}
                                </button>
                            );
                        })}
                    </nav>

                    <div className="p-4 mt-4 border-t border-stone-100">
                        <div className="bg-gradient-to-br from-primary/10 to-orange-100 rounded-xl p-4">
                            <p className="text-xs text-stone-500 mb-1">This month</p>
                            <p className="text-xl font-bold text-stone-900">{formatINR(monthEarnings?.this_month)}</p>
                            {monthEarnings?.change_percent != null && (
                                <p className={`text-xs mt-1 ${monthEarnings.change_percent >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    {monthEarnings.change_percent >= 0 ? '+' : ''}{monthEarnings.change_percent}% from last month
                                </p>
                            )}
                        </div>
                    </div>
                </aside>

                {sidebarOpen && (
                    <div 
                        className="fixed inset-0 bg-black/50 z-30 lg:hidden"
                        onClick={() => setSidebarOpen(false)}
                    />
                )}

                {/* Main Content */}
                <main className="flex-1 overflow-y-auto">
                    {renderContent()}
                </main>
            </div>
        </div>
    );
};

export default NewHostDashboard;
