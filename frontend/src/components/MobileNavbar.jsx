import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, Home, Search, Heart, User, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const MobileNavbar = () => {
    const [menuOpen, setMenuOpen] = useState(false);
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate('/login');
        setMenuOpen(false);
    };

    return (
        <>
            {/* Top Navbar */}
            <nav className="md:hidden fixed top-0 left-0 right-0 bg-white border-b border-stone-200 z-50">
                <div className="flex items-center justify-between px-4 py-3">
                    <Link to="/" className="flex items-center gap-2">
                        <img src="/logo.png" alt="GoBnB" className="h-8 w-auto" onError={(e) => e.target.style.display = 'none'} />
                        <span className="text-xl font-bold text-primary">GoBnB</span>
                    </Link>
                    
                    <button 
                        onClick={() => setMenuOpen(!menuOpen)}
                        className="p-2 hover:bg-stone-100 rounded-lg"
                    >
                        {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                    </button>
                </div>

                {/* Mobile Menu Dropdown */}
                {menuOpen && (
                    <div className="absolute top-full left-0 right-0 bg-white border-b border-stone-200 shadow-lg">
                        <div className="px-4 py-3 space-y-2">
                            {user ? (
                                <>
                                    <div className="pb-2 border-b border-stone-200">
                                        <p className="text-sm text-stone-500">Signed in as</p>
                                        <p className="font-medium">{user.email}</p>
                                    </div>
                                    <Link 
                                        to={['super_admin', 'admin'].includes(user.role) ? '/super-admin' : user.role === 'host' ? '/host/dashboard' : '/dashboard'}
                                        className="block py-2 px-3 hover:bg-stone-100 rounded-lg"
                                        onClick={() => setMenuOpen(false)}
                                    >
                                        Dashboard
                                    </Link>
                                    <button 
                                        onClick={handleLogout}
                                        className="w-full text-left py-2 px-3 hover:bg-stone-100 rounded-lg text-red-600"
                                    >
                                        Logout
                                    </button>
                                </>
                            ) : (
                                <>
                                    <Link 
                                        to="/login"
                                        className="block py-2 px-3 hover:bg-stone-100 rounded-lg"
                                        onClick={() => setMenuOpen(false)}
                                    >
                                        Login
                                    </Link>
                                    <Link 
                                        to="/login?tab=register"
                                        className="block py-2 px-3 bg-primary text-white rounded-lg text-center"
                                        onClick={() => setMenuOpen(false)}
                                    >
                                        Sign Up
                                    </Link>
                                </>
                            )}
                        </div>
                    </div>
                )}
            </nav>

            {/* Bottom Navigation Bar */}
            {user && (
                <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 z-50">
                    <div className="flex items-center justify-around py-2">
                        <Link to="/" className="flex flex-col items-center gap-1 p-2 hover:text-primary">
                            <Home className="h-6 w-6" />
                            <span className="text-xs">Home</span>
                        </Link>
                        <Link to="/explore" className="flex flex-col items-center gap-1 p-2 hover:text-primary">
                            <Search className="h-6 w-6" />
                            <span className="text-xs">Explore</span>
                        </Link>
                        <Link to="/favorites" className="flex flex-col items-center gap-1 p-2 hover:text-primary">
                            <Heart className="h-6 w-6" />
                            <span className="text-xs">Saved</span>
                        </Link>
                        <Link to="/notifications" className="flex flex-col items-center gap-1 p-2 hover:text-primary">
                            <Bell className="h-6 w-6" />
                            <span className="text-xs">Alerts</span>
                        </Link>
                        <Link 
                            to={['super_admin', 'admin'].includes(user.role) ? '/super-admin' : user.role === 'host' ? '/host/dashboard' : '/dashboard'}
                            className="flex flex-col items-center gap-1 p-2 hover:text-primary"
                        >
                            <User className="h-6 w-6" />
                            <span className="text-xs">Profile</span>
                        </Link>
                    </div>
                </div>
            )}
        </>
    );
};

export default MobileNavbar;