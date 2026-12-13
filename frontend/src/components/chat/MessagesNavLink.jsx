import React from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useUnreadMessages from '../../hooks/useUnreadMessages';

/** Header "Messages" link with an unread badge (guests -> trip inbox, hosts -> host inbox). */
export default function MessagesNavLink({ className = '' }) {
    const { user } = useAuth();
    const allowed = !!user && ['guest', 'host'].includes(user.role);
    const unread = useUnreadMessages(allowed);
    if (!allowed) return null;
    return (
        <Link to={user.role === 'host' ? '/host/dashboard?tab=messages' : '/dashboard?view=messages'} aria-label="Messages" data-testid="nav-messages"
            className={`relative inline-flex items-center gap-1.5 text-sm font-semibold text-stone-700 hover:bg-stone-100 px-3 py-2 rounded-full transition-colors ${className}`}>
            <MessageCircle className="h-5 w-5" /><span className="hidden lg:inline">Messages</span>
            {unread > 0 && <span className="absolute top-0.5 left-6 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}
        </Link>
    );
}
