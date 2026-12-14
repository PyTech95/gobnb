import React, { useState, useEffect } from 'react';
import { api, formatINR } from '../../lib/api';
import NotificationBell from '../../components/features/NotificationBell';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { 
    LayoutDashboard, Home, Users, UserCheck, Calendar,
    Wallet, MessageSquare, Shield, BarChart3,
    Settings, LogOut, ChevronRight, User, TrendingUp,
    Clock, UserPlus, Headphones, ShieldCheck, LineChart
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { MobileCard } from '../../components/MobileAppLayout';
import { canSee } from '../../lib/adminAccess';

// Import sub-components
import PropertyApproval from '../admin/PropertyApproval';
import HostManagement from '../admin/HostManagement';
import GuestManagement from '../admin/GuestManagement';
import BookingManagement from '../admin/BookingManagement';
import PayoutManagement from '../admin/PayoutManagement';
import ChatDisputes from '../admin/ChatDisputes';
import ReportsAnalytics from '../admin/ReportsAnalytics';
import SystemSettings from '../admin/SystemSettings';
import SubAdminManagement from '../admin/SubAdminManagement';
import SupportInbox from '../admin/SupportInbox';
import DocumentReview from '../admin/DocumentReview';
import VisitorAnalytics from '../admin/VisitorAnalytics';

const MobileAdminDashboard = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('home');
    const [st, setSt] = useState(null);
    const isSuper = user?.role === 'super_admin';
    const seesStats = canSee(user, 'home');

    useEffect(() => {
        if (activeTab === 'home' && seesStats) api.get('/admin/stats').then((r) => setSt(r.data)).catch(() => {});
    }, [activeTab, seesStats]);

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    // Bottom navigation tabs
    const bottomTabs = [
        { id: 'home', icon: LayoutDashboard, label: 'Home' },
        { id: 'properties', icon: Home, label: 'Properties' },
        { id: 'users', icon: Users, label: 'Users' },
        { id: 'reports', icon: BarChart3, label: 'Reports' },
        { id: 'profile', icon: User, label: 'Profile' },
    ].filter((t) => t.id === 'home' || t.id === 'profile' || (t.id === 'users' ? canSee(user, 'hosts') || canSee(user, 'guests') || isSuper : canSee(user, t.id)));

    // Admin stats (live)
    const n = (v) => (st ? v : '–');
    const stats = [
        { label: 'Platform earnings', value: st ? formatINR(st.platformRevenue) : '–', icon: Wallet, trend: '', color: 'bg-green-500' },
        { label: 'Active hosts', value: n(st?.verifiedHosts), icon: UserCheck, trend: '', color: 'bg-blue-500' },
        { label: 'Pending approvals', value: n(st?.pendingProperties), icon: Clock, trend: '', color: 'bg-amber-500' },
        { label: 'Total bookings', value: n(st?.totalBookings), icon: Calendar, trend: st?.thisWeekBookings ? `+${st.thisWeekBookings} this week` : '', color: 'bg-purple-500' },
    ];

    // Quick menu items
    const badge = (v) => (v ? String(v) : '');
    const quickMenu = [
        { id: 'properties', icon: Home, label: 'Properties', badge: badge(st?.pendingProperties), badgeColor: 'bg-amber-500' },
        { id: 'hosts', icon: UserCheck, label: 'Hosts', badge: '' },
        { id: 'guests', icon: Users, label: 'Guests', badge: '' },
        { id: 'bookings', icon: Calendar, label: 'Bookings', badge: badge(st?.pendingBookings), badgeColor: 'bg-blue-500' },
        { id: 'payouts', icon: Wallet, label: 'Payouts', badge: badge(st?.pendingPayoutCount), badgeColor: 'bg-green-500' },
        { id: 'support', icon: Headphones, label: 'Support inbox', badge: '' },
        { id: 'verification', icon: ShieldCheck, label: 'Host verification', badge: '' },
        { id: 'visitors', icon: LineChart, label: 'Visitor analytics', badge: '' },
        { id: 'disputes', icon: MessageSquare, label: 'Disputes', badge: '' },
        { id: 'settings', icon: Settings, label: 'Payments & settings', badge: '' },
    ].filter((m) => canSee(user, m.id));

    const renderHomeTab = () => (
        <div className="p-4 space-y-6">
            {/* Admin Welcome Card */}
            <MobileCard className="p-4 bg-gradient-to-br from-stone-900 to-stone-700">
                <div className="flex items-center gap-3">
                    <Avatar className="h-14 w-14 border-2 border-white/30">
                        <AvatarImage src={user?.avatar_url} />
                        <AvatarFallback className="bg-white/20 text-white text-lg font-bold">
                            {user?.name?.charAt(0) || 'A'}
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 text-white">
                        <p className="text-sm opacity-80">{isSuper ? 'Super Admin' : 'Admin'}</p>
                        <h2 className="text-xl font-bold">{user?.name || 'Admin'}</h2>
                    </div>

                </div>
            </MobileCard>

            {/* Stats Grid */}
            {seesStats && <div className="grid grid-cols-2 gap-3">
                {stats.map((stat, idx) => {
                    const Icon = stat.icon;
                    return (
                        <MobileCard key={idx} className="p-4">
                            <div className="flex items-start justify-between">
                                <div className={`p-2 ${stat.color} rounded-lg`}>
                                    <Icon className="h-5 w-5 text-white" />
                                </div>
                                {stat.trend && (
                                    <span className="text-xs text-green-600 font-medium flex items-center">
                                        <TrendingUp className="h-3 w-3 mr-0.5" />
                                        {stat.trend}
                                    </span>
                                )}
                            </div>
                            <p className="text-2xl font-bold mt-3">{stat.value}</p>
                            <p className="text-xs text-stone-500 mt-1">{stat.label}</p>
                        </MobileCard>
                    );
                })}
            </div>}

            {/* Quick Menu */}
            <div>
                <h3 className="text-sm font-medium text-stone-500 mb-3">Management</h3>
                <MobileCard>
                    <div className="divide-y divide-stone-100">
                        {quickMenu.map(item => {
                            const Icon = item.icon;
                            return (
                                <button
                                    key={item.id}
                                    onClick={() => setActiveTab(item.id)}
                                    className="w-full flex items-center gap-4 p-4 hover:bg-stone-50 active:bg-stone-100 transition-colors"
                                >
                                    <div className="w-10 h-10 bg-stone-100 rounded-lg flex items-center justify-center">
                                        <Icon className="h-5 w-5 text-stone-600" />
                                    </div>
                                    <span className="flex-1 text-left font-medium">{item.label}</span>
                                    {item.badge && (
                                        <span className={`${item.badgeColor || 'bg-stone-500'} text-white text-xs px-2 py-1 rounded-full`}>
                                            {item.badge}
                                        </span>
                                    )}
                                    <ChevronRight className="h-5 w-5 text-stone-400" />
                                </button>
                            );
                        })}
                    </div>
                </MobileCard>
            </div>

            {/* Money summary */}
            {seesStats && <div>
                <h3 className="text-sm font-medium text-stone-500 mb-3">Money</h3>
                <MobileCard>
                    <div className="divide-y divide-stone-100 text-sm">
                        {[
                            ['Paid to hosts (net)', st ? formatINR(st.hostEarnings) : '–'],
                            ['Payouts due now', st ? `${formatINR(st.pendingPayouts)} · ${st.pendingPayoutCount}` : '–'],
                            ['Refunded to guests', st ? `${formatINR(st.refundsProcessed)} · ${st.refundCount}` : '–'],
                            ['Host commission', st ? `${st.commissionRate}%` : '–'],
                        ].map(([k, v]) => (
                            <div key={k} className="p-4 flex items-center justify-between">
                                <span className="text-stone-600">{k}</span>
                                <span className="font-semibold">{v}</span>
                            </div>
                        ))}
                    </div>
                </MobileCard>
            </div>}
        </div>
    );

    const renderUsersTab = () => (
        <div className="p-4 space-y-4">
            <MobileCard>
                {canSee(user, 'hosts') && <button
                    onClick={() => setActiveTab('hosts')}
                    className="w-full flex items-center gap-4 p-4 border-b border-stone-100"
                >
                    <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                        <UserCheck className="h-6 w-6 text-blue-600" />
                    </div>
                    <div className="flex-1 text-left">
                        <p className="font-bold">Manage Hosts</p>
                        <p className="text-sm text-stone-500">View and block hosts</p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>}
                {canSee(user, 'guests') && <button
                    onClick={() => setActiveTab('guests')}
                    className="w-full flex items-center gap-4 p-4 border-b border-stone-100"
                >
                    <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
                        <Users className="h-6 w-6 text-purple-600" />
                    </div>
                    <div className="flex-1 text-left">
                        <p className="font-bold">Manage Guests</p>
                        <p className="text-sm text-stone-500">View and block guests</p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>}
                {isSuper && <button
                    onClick={() => setActiveTab('subadmins')}
                    className="w-full flex items-center gap-4 p-4"
                >
                    <div className="w-12 h-12 bg-stone-100 rounded-xl flex items-center justify-center">
                        <UserPlus className="h-6 w-6 text-stone-600" />
                    </div>
                    <div className="flex-1 text-left">
                        <p className="font-bold">Sub-Admins</p>
                        <p className="text-sm text-stone-500">Manage admin roles</p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>}
            </MobileCard>
        </div>
    );

    const renderProfileTab = () => (
        <div className="p-4 space-y-4">
            {/* Profile Header */}
            <MobileCard className="p-6 text-center">
                <Avatar className="h-20 w-20 mx-auto mb-3">
                    <AvatarImage src={user?.avatar_url} />
                    <AvatarFallback className="bg-stone-900 text-white text-2xl font-bold">
                        {user?.name?.charAt(0) || 'A'}
                    </AvatarFallback>
                </Avatar>
                <h2 className="text-xl font-bold">{user?.name || 'Admin'}</h2>
                <p className="text-sm text-stone-500">{user?.email}</p>
                <div className="inline-flex items-center gap-1 mt-2 px-3 py-1 bg-stone-900 text-white rounded-full text-xs">
                    <Shield className="h-3 w-3" />
                    {isSuper ? 'Super Admin' : 'Admin'}
                </div>
            </MobileCard>

            {/* Menu Items */}
            {isSuper && <MobileCard>
                <button 
                    onClick={() => setActiveTab('settings')}
                    className="w-full flex items-center gap-4 p-4 border-b border-stone-100"
                >
                    <Settings className="h-5 w-5 text-stone-500" />
                    <span className="flex-1 text-left font-medium">System Settings</span>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>
                <button onClick={() => setActiveTab('subadmins')} className="w-full flex items-center gap-4 p-4">
                    <Shield className="h-5 w-5 text-stone-500" />
                    <span className="flex-1 text-left font-medium">Sub-Admin Roles</span>
                    <ChevronRight className="h-5 w-5 text-stone-400" />
                </button>
            </MobileCard>}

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
        if (!canSee(user, activeTab)) return renderHomeTab();
        switch (activeTab) {
            case 'home':
                return renderHomeTab();
            case 'properties':
                return <PropertyApproval isMobile={true} />;
            case 'hosts':
                return <HostManagement />;
            case 'guests':
                return <GuestManagement />;
            case 'bookings':
                return <BookingManagement />;
            case 'payouts':
                return <PayoutManagement />;
            case 'support':
                return <SupportInbox />;
            case 'verification':
                return <DocumentReview />;
            case 'visitors':
                return <VisitorAnalytics />;
            case 'disputes':
                return <ChatDisputes />;
            case 'reports':
                return <ReportsAnalytics />;
            case 'settings':
                return <SystemSettings />;
            case 'subadmins':
                return <SubAdminManagement />;
            case 'users':
                return renderUsersTab();
            case 'profile':
                return renderProfileTab();
            default:
                return renderHomeTab();
        }
    };

    const getHeaderTitle = () => {
        switch (activeTab) {
            case 'home': return 'Admin Panel';
            case 'properties': return 'Property Approvals';
            case 'hosts': return 'Host Management';
            case 'guests': return 'Guest Management';
            case 'bookings': return 'Bookings';
            case 'payouts': return 'Payouts';
            case 'support': return 'Support inbox';
            case 'verification': return 'Host verification';
            case 'visitors': return 'Visitor analytics';
            case 'disputes': return 'Disputes';
            case 'reports': return 'Reports';
            case 'settings': return 'Settings';
            case 'users': return 'User Management';
            case 'subadmins': return 'Sub-Admins';
            case 'profile': return 'Profile';
            default: return 'Admin Panel';
        }
    };

    const showBackButton = ['hosts', 'guests', 'bookings', 'payouts', 'disputes', 'settings', 'subadmins'].includes(activeTab);

    return (
        <div className="min-h-screen bg-stone-50 pb-20">
            {/* App Header */}
            <header className="fixed top-0 left-0 right-0 bg-white z-50 border-b border-stone-100 safe-area-top">
                <div className="flex items-center h-14 px-4">
                    {showBackButton ? (
                        <button 
                            onClick={() => setActiveTab('home')}
                            className="p-2 -ml-2 hover:bg-stone-100 rounded-full"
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

            {/* Main Content */}
            <main className="pt-14">
                {renderContent()}
            </main>

            {/* Bottom Navigation */}
            <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 z-50 safe-area-bottom">
                <div className="flex items-center justify-around h-16">
                    {bottomTabs.map(tab => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id || 
                            (tab.id === 'users' && ['hosts', 'guests'].includes(activeTab)) ||
                            (tab.id === 'properties' && activeTab === 'properties');
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex flex-col items-center justify-center gap-1 px-3 py-2 min-w-[60px] transition-colors ${
                                    isActive ? 'text-primary' : 'text-stone-400'
                                }`}
                            >
                                <Icon className={`h-6 w-6 ${isActive ? 'stroke-[2.5px]' : ''}`} />
                                <span className="text-[10px] font-medium">{tab.label}</span>
                            </button>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
};

export default MobileAdminDashboard;
