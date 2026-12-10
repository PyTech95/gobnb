import React from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Twitter, Instagram, Linkedin } from 'lucide-react';
import { LOGO_URL } from '../lib/brand';

const Footer = () => {
    return (
        <footer className="bg-stone-900 text-stone-300 pt-16 pb-8 border-t border-stone-800">
            <div className="container mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
                    {/* Brand */}
                    <div className="space-y-4">
                        <Link to="/" className="flex items-center gap-2 group">
                            <img 
                                src={LOGO_URL} 
                                alt="GoBnB Logo" 
                                className="h-14 w-auto object-contain"
                            />
                        </Link>
                        <p className="text-stone-400 text-sm leading-relaxed">
                            The #1 platform connecting resort and homestay owners with travelers seeking authentic, curated experiences around the globe.
                        </p>
                    </div>

                    {/* Links */}
                    <div>
                        <h4 className="text-white font-bold mb-6">Company</h4>
                        <ul className="space-y-3 text-sm">
                            <li><Link to="#" className="hover:text-primary transition-colors">About Us</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Careers</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Press</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Blog</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-white font-bold mb-6">Support</h4>
                        <ul className="space-y-3 text-sm">
                            <li><Link to="#" className="hover:text-primary transition-colors">Help Center</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Safety Information</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Cancellation Options</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Report Issue</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-white font-bold mb-6">Hosting</h4>
                        <ul className="space-y-3 text-sm">
                            <li><Link to="/login?role=host" className="hover:text-primary transition-colors">List your property</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Owner Resources</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Community Forum</Link></li>
                            <li><Link to="#" className="hover:text-primary transition-colors">Hosting Responsibly</Link></li>
                        </ul>
                    </div>
                </div>

                <div className="border-t border-stone-800 pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
                    <div className="text-sm text-stone-500">
                        © 2024 GoBnB, Inc. All rights reserved.
                    </div>
                    
                    <div className="flex items-center gap-6">
                        <a href="#" className="hover:text-white transition-colors"><Facebook className="h-5 w-5" /></a>
                        <a href="#" className="hover:text-white transition-colors"><Twitter className="h-5 w-5" /></a>
                        <a href="#" className="hover:text-white transition-colors"><Instagram className="h-5 w-5" /></a>
                        <a href="#" className="hover:text-white transition-colors"><Linkedin className="h-5 w-5" /></a>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
