import { homeFor } from '../pages/AuthPage';
import { useT } from '../lib/i18n';
import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
    Home, Search, Heart, User, Grid3X3, Building2,
    ChevronLeft, Bell, Settings, LogOut, Menu, X, MessageCircle
} from 'lucide-react';
import useUnreadMessages from '../hooks/useUnreadMessages';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

// Hook to detect mobile
export const useIsMobile = () => {
    const [isMobile, setIsMobile] = useState(false);
    
    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth < 768);
        };
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);
    
    return isMobile;
};

// Mobile App Header
export const MobileAppHeader = ({ title, showBack = false, rightAction, onBack }) => {
    const navigate = useNavigate();
    
    const handleBack = () => {
        if (onBack) {
            onBack();
        } else {
            navigate(-1);
        }
    };
    
    return (
        <header className="fixed top-0 left-0 right-0 bg-white z-50 safe-area-top">
            <div className="flex items-center justify-between h-14 px-4 border-b border-stone-100">
                <div className="w-10">
                    {showBack && (
                        <button 
                            onClick={handleBack}
                            className="p-2 -ml-2 hover:bg-stone-100 rounded-full active:scale-95 transition-transform"
                        >
                            <ChevronLeft className="h-6 w-6" />
                        </button>
                    )}
                </div>
                <h1 className="text-lg font-bold text-stone-900 truncate">{title}</h1>
                <div className="w-10 flex justify-end">
                    {rightAction}
                </div>
            </div>
        </header>
    );
};

// Bottom Tab Navigation for Guests/Visitors
export const GuestBottomNav = () => {
    const location = useLocation();
    const { user } = useAuth();
    const t = useT();
    // Guests and hosts (in travelling mode) share the same trips / saved / profile screens.
    const inTravel = !!user && ['guest', 'host'].includes(user.role);
    
    const unread = useUnreadMessages(inTravel);
    const tabs = [
        { id: 'home', path: '/', icon: Home, label: 'Home' },
        // Signed in: Messages replaces Explore (search is on Home), so the host is always one tap away.
        inTravel ? { id: 'messages', path: '/dashboard?view=messages', icon: MessageCircle, label: 'Messages', badge: unread }
            : { id: 'search', path: '/explore', icon: Search, label: 'Explore' },
        ...(user?.role === 'host' ? [{ id: 'hosting', path: '/host/dashboard', icon: Building2, label: 'Hosting' }]
            : user?.role === 'super_admin' ? [] : [{ id: 'host', path: user ? '/host-your-home' : '/login?role=host&mode=register', icon: Building2, label: 'Host', highlight: true }]),
        { id: 'saved', path: inTravel ? '/dashboard?view=saved' : '/login?redirect=%2Fdashboard%3Fview%3Dsaved', icon: Heart, label: 'Saved' },
        { id: 'profile', path: user ? (inTravel ? '/dashboard?view=account' : homeFor(user.role)) : '/login', icon: User, label: user ? 'Profile' : 'Login' },
    ];
    
    return (
        <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 z-50 safe-area-bottom">
            <div className="flex items-center justify-around h-16">
                {tabs.map(tab => {
                    const Icon = tab.icon;
                    const isActive = location.pathname + location.search === tab.path;
                    return (
                        <Link 
                            key={tab.id}
                            to={tab.path}
                            className={`flex flex-col items-center justify-center gap-1 px-2 py-2 min-w-[56px] transition-colors ${
                                isActive ? 'text-primary' : 'text-stone-400'
                            }`}
                        >
                            {tab.highlight ? (
                                <span className="relative"><Icon className="h-6 w-6 text-emerald-600" /><span className="absolute -top-1.5 -right-4 text-[8px] font-bold bg-emerald-600 text-white rounded-full px-1">0%</span></span>
                            ) : (
                                <span className="relative">
                                    <Icon className={`h-6 w-6 ${isActive ? 'stroke-[2.5px]' : ''}`} />
                                    {tab.badge > 0 && <span className="absolute -top-1.5 -right-2.5 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center" data-testid="nav-unread">{tab.badge > 9 ? '9+' : tab.badge}</span>}
                                </span>
                            )}
                            <span className={`text-[10px] font-medium ${tab.highlight ? 'text-emerald-700' : ''}`}>{t(tab.label)}</span>
                        </Link>
                    );
                })}            </div>
        </nav>
    );
};

// Full screen mobile container
export const MobileContainer = ({ children, hasBottomNav = true, hasPadding = true }) => {
    return (
        <div className={`min-h-screen bg-stone-50 ${
            hasBottomNav ? 'pb-20' : ''
        } ${hasPadding ? 'pt-14' : ''}`}>
            {children}
        </div>
    );
};

// Mobile Card Component
export const MobileCard = ({ children, className = '', onClick }) => {
    return (
        <div 
            onClick={onClick}
            className={`bg-white rounded-2xl shadow-sm border border-stone-100 overflow-hidden active:scale-[0.98] transition-transform ${className}`}
        >
            {children}
        </div>
    );
};

// Floating Action Button
export const FloatingActionButton = ({ icon: Icon, onClick, label }) => {
    return (
        <button
            onClick={onClick}
            className="fixed bottom-24 right-4 bg-primary text-white rounded-full p-4 shadow-lg active:scale-95 transition-transform z-40 flex items-center gap-2"
        >
            <Icon className="h-6 w-6" />
            {label && <span className="text-sm font-medium pr-1">{label}</span>}
        </button>
    );
};

export default MobileAppLayout;

function MobileAppLayout({ children }) {
    const isMobile = useIsMobile();
    
    if (!isMobile) {
        return children;
    }
    
    return (
        <div className="mobile-app">
            {children}
        </div>
    );
}
