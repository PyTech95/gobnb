import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
    LayoutDashboard, Home, Users, UserCheck, Calendar, 
    Wallet, RefreshCw, MessageSquare, Shield, BarChart3,
    Bell, Settings, ChevronLeft, ChevronRight, LogOut, Headphones, ShieldCheck, LineChart
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

// Sub-components
import DashboardOverview from './admin/DashboardOverview';
import PropertyApproval from './admin/PropertyApproval';
import HostManagement from './admin/HostManagement';
import GuestManagement from './admin/GuestManagement';
import BookingManagement from './admin/BookingManagement';
import PayoutManagement from './admin/PayoutManagement';
import RefundManagement from './admin/RefundManagement';
import OTASync from './admin/OTASync';
import ChatDisputes from './admin/ChatDisputes';
import SubAdminRoles from './admin/SubAdminRoles';
import ReportsAnalytics from './admin/ReportsAnalytics';
import NotificationTemplates from './admin/NotificationTemplates';
import SystemSettings from './admin/SystemSettings';
import SupportInbox from './admin/SupportInbox';
import DocumentReview from './admin/DocumentReview';
import VisitorAnalytics from './admin/VisitorAnalytics';
import { LOGO_URL } from '../lib/brand';

const SuperAdminDashboard = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [params] = useSearchParams();
    const [activeModule, setActiveModule] = useState(params.get('tab') || 'dashboard');

    if (user?.role !== 'super_admin') {
        navigate('/');
        return null;
    }

    const menuItems = [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'properties', label: 'Properties', icon: Home },
        { id: 'hosts', label: 'Hosts', icon: UserCheck },
        { id: 'guests', label: 'Guests', icon: Users },
        { id: 'bookings', label: 'Bookings', icon: Calendar },
        { id: 'payouts', label: 'Payouts & Wallet', icon: Wallet },
        { id: 'refunds', label: 'Refunds', icon: RefreshCw },
        { id: 'ota-sync', label: 'OTA Sync', icon: RefreshCw },
        { id: 'support', label: 'Support inbox', icon: Headphones },
        { id: 'verification', label: 'Host verification', icon: ShieldCheck },
        { id: 'chats', label: 'Chats & Disputes', icon: MessageSquare },
        { id: 'sub-admins', label: 'Sub-Admins', icon: Shield },
        { id: 'visitors', label: 'Visitor analytics', icon: LineChart },
        { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'settings', label: 'System Settings', icon: Settings },
    ];

    const renderContent = () => {
        switch(activeModule) {
            case 'dashboard': return <DashboardOverview />;
            case 'properties': return <PropertyApproval />;
            case 'hosts': return <HostManagement />;
            case 'guests': return <GuestManagement />;
            case 'bookings': return <BookingManagement />;
            case 'payouts': return <PayoutManagement />;
            case 'refunds': return <RefundManagement />;
            case 'ota-sync': return <OTASync />;
            case 'support': return <SupportInbox />;
            case 'verification': return <DocumentReview />;
            case 'visitors': return <VisitorAnalytics />;
            case 'chats': return <ChatDisputes />;
            case 'sub-admins': return <SubAdminRoles />;
            case 'reports': return <ReportsAnalytics />;
            case 'notifications': return <NotificationTemplates />;
            case 'settings': return <SystemSettings />;
            default: return <DashboardOverview />;
        }
    };

    return (
        <div className="flex h-screen bg-stone-50">
            {/* Sidebar */}
            <aside className={`bg-white border-r border-stone-200 transition-all duration-300 ${sidebarCollapsed ? 'w-20' : 'w-64'} flex flex-col`}>
                {/* Logo */}
                <div className="h-20 border-b border-stone-200 flex items-center justify-between px-4">
                    {!sidebarCollapsed && (
                        <div className="flex items-center gap-2">
                            <img 
                                src={LOGO_URL} 
                                alt="GoBnB Logo" 
                                className="h-14 w-auto object-contain"
                            />
                            <div>
                                <div className="font-bold text-stone-900">Super Admin</div>
                                <div className="text-xs text-stone-500">Platform Control</div>
                            </div>
                        </div>
                    )}
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                        className="shrink-0"
                    >
                        {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                    </Button>
                </div>

                {/* Menu */}
                <nav className="flex-1 overflow-y-auto py-4">
                    {menuItems.map(item => {
                        const Icon = item.icon;
                        const isActive = activeModule === item.id;
                        return (
                            <button
                                key={item.id}
                                onClick={() => setActiveModule(item.id)}
                                className={`w-full flex items-center gap-3 px-4 py-3 transition-colors ${
                                    isActive 
                                        ? 'bg-primary/10 text-primary border-r-4 border-primary' 
                                        : 'text-stone-600 hover:bg-stone-50'
                                }`}
                            >
                                <Icon className={`h-5 w-5 shrink-0 ${isActive ? 'text-primary' : 'text-stone-400'}`} />
                                {!sidebarCollapsed && (
                                    <span className={`text-sm font-medium ${isActive ? 'font-bold' : ''}`}>
                                        {item.label}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </nav>

                {/* User Profile */}
                <div className="border-t border-stone-200 p-4">
                    {!sidebarCollapsed ? (
                        <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10">
                                <AvatarImage src={user?.avatar_url} />
                                <AvatarFallback className="bg-primary/10 text-primary font-bold">
                                    {user?.name?.charAt(0) || 'A'}
                                </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                                <div className="text-sm font-bold text-stone-900 truncate">{user?.name}</div>
                                <div className="text-xs text-stone-500 truncate">{user?.email}</div>
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => { logout(); navigate('/'); }}>
                                <LogOut className="h-4 w-4" />
                            </Button>
                        </div>
                    ) : (
                        <Button variant="ghost" size="icon" onClick={() => { logout(); navigate('/'); }} className="w-full">
                            <LogOut className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto">
                {renderContent()}
            </main>
        </div>
    );
};

export default SuperAdminDashboard;
