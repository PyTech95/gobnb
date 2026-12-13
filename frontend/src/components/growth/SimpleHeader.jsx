import React from 'react';
import { Link } from 'react-router-dom';
import { LOGO_URL } from '../../lib/brand';

// Small header for the city, compare and invoice pages.
export default function SimpleHeader({ right = null }) {
    return (
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200 print:hidden">
            <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
                <Link to="/" className="flex items-center gap-2" aria-label="GoBnB home">
                    <img src={LOGO_URL} alt="GoBnB" className="h-8 w-auto" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    <span className="font-bold text-lg text-stone-900">GoBnB</span>
                </Link>
                <div className="flex items-center gap-3 text-sm">
                    {right}
                    <Link to="/host-your-home" className="hidden sm:inline text-stone-700 hover:text-stone-900">Host your property</Link>
                </div>
            </div>
        </header>
    );
}
