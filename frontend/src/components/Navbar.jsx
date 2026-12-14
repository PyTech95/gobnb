import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CompactSearch } from './search/SmartSearch';
import { useAuth } from '../context/AuthContext';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { User, LogOut, LayoutDashboard } from 'lucide-react';
import MessagesNavLink from './chat/MessagesNavLink';
import { LOGO_URL } from '../lib/brand';

const Navbar = () => {
    const { user, logout } = useAuth();
    const { pathname } = useLocation();

    return (
        <nav className="bg-white border-b border-stone-200 sticky top-0 z-50 shadow-sm">
            <div className="container mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between items-center h-20">
                    {/* Logo */}
                    <Link to="/" className="flex items-center gap-2 group">
                        <img 
                            src={LOGO_URL} 
                            alt="GoBnB Logo" 
                            className="h-14 w-auto object-contain"
                        />
                    </Link>

                    {/* Search from any page (opens the home page with results) */}
                    {!/^\/(login|register|reset-password|invoice)/.test(pathname) && (
                        <div className="hidden lg:flex"><CompactSearch /></div>
                    )}

                    {/* Right Side Actions */}
                    <div className="flex items-center gap-6">
                        {user ? (
                            <>
                                {['super_admin', 'admin'].includes(user.role) && (
                                    <Link to="/super-admin" className="text-sm font-medium text-stone-600 hover:text-primary transition-colors hidden sm:block">{user.role === 'admin' ? 'Admin' : 'Super Admin'}</Link>
                                )}

                                <MessagesNavLink />
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" className="flex items-center gap-2">
                                            <Avatar className="h-8 w-8">
                                                <AvatarImage src={user?.avatar_url} />
                                                <AvatarFallback className="bg-primary/10 text-primary font-bold">
                                                    {user?.name?.charAt(0) || 'U'}
                                                </AvatarFallback>
                                            </Avatar>
                                            <span className="text-sm font-medium hidden sm:inline">{user.name}</span>
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent className="w-56" align="end">
                                        <DropdownMenuLabel>My Account</DropdownMenuLabel>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem asChild>
                                            <Link to={user.role === 'host' ? '/host/dashboard' : '/dashboard'} className="cursor-pointer">
                                                <LayoutDashboard className="mr-2 h-4 w-4" />
                                                <span>Dashboard</span>
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem asChild>
                                            <Link to={user.role === 'host' ? '/host/dashboard?tab=settings' : '/dashboard'} className="cursor-pointer">
                                                <User className="mr-2 h-4 w-4" />
                                                <span>Profile</span>
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onClick={logout} className="text-red-600 cursor-pointer">
                                            <LogOut className="mr-2 h-4 w-4" />
                                            <span>Logout</span>
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </>
                        ) : (
                            <>
                                <Link to="/login">
                                    <Button variant="ghost" className="font-medium">Login</Button>
                                </Link>
                                <Link to="/login?role=host">
                                    <Button className="rounded-full font-medium">List your property</Button>
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
