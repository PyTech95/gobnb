import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '@/components/ui/button';
import { 
    Home, Clock, MessageCircle, Wifi, Tv, UtensilsCrossed, 
    Car, Shield, Phone, ChevronDown, ChevronUp, Calendar,
    MessageSquare, Edit3, CheckCircle2, Globe, MapPin,
    Users, IndianRupee, Sparkles
} from 'lucide-react';
import { LOGO_URL } from '../lib/brand';

const HostLandingPage = () => {
    const { user, becomeHost } = useAuth();
    const navigate = useNavigate();
    const [expandedFaq, setExpandedFaq] = useState(null);
    const [location, setLocation] = useState('New Delhi');

    const handleGetStarted = () => {
        if (user && user.role === 'host') {
            navigate('/host/dashboard');
        } else if (user && user.role === 'guest') {
            // Same account, same app: switch this guest to hosting.
            becomeHost().then(() => navigate('/host/dashboard')).catch(() => navigate('/login?role=host'));
        } else {
            navigate('/login?role=host');
        }
    };

    const faqData = {
        'Top questions': [
            { q: 'How much can I earn hosting on GoBnB?', a: 'Your earnings depend on your location, property type, and how often you host. Our calculator above can help estimate your potential earnings based on similar listings in your area.' },
            { q: 'Is my place suitable for hosting?', a: 'GoBnB welcomes all types of homes - from apartments and villas to unique stays like treehouses and houseboats. As long as you have a safe, clean space, you can host!' },
            { q: 'How do I get paid?', a: 'Payments are deposited directly to your bank account within 24 hours after guest check-in. You can track all your earnings in the GoBnB app.' },
        ],
        'Hosting basics': [
            { q: 'What are the requirements to become a host?', a: 'You need to be at least 18 years old, have a valid ID, and a property you own or have permission to list. Our verification process ensures safety for both hosts and guests.' },
            { q: 'Can I host if I rent my home?', a: 'Yes, but you\'ll need permission from your landlord and should check your lease agreement. Many landlords are open to short-term hosting arrangements.' },
            { q: 'How do I set my prices?', a: 'You have full control over your pricing. Our Smart Pricing tool can help you optimize rates based on demand, seasonality, and local events.' },
        ],
        'Policy & regulations': [
            { q: 'What taxes do I need to pay?', a: 'Tax requirements vary by location. GoBnB provides earnings reports to help with tax filing. We recommend consulting a tax professional for your specific situation.' },
            { q: 'What are the cancellation policies?', a: 'You can choose from flexible, moderate, or strict cancellation policies. Each offers different levels of protection for both you and your guests.' },
            { q: 'How does GoBnB handle disputes?', a: 'Our Resolution Center helps mediate any issues between hosts and guests. Our 24/7 support team is always available to help resolve disputes fairly.' },
        ],
    };

    const toggleFaq = (category) => {
        setExpandedFaq(expandedFaq === category ? null : category);
    };

    return (
        <div className="min-h-screen bg-white">
            {/* Header */}
            <header className="fixed top-0 left-0 right-0 z-50 bg-white border-b border-stone-200">
                <div className="max-w-7xl mx-auto px-6 lg:px-10">
                    <div className="flex items-center justify-between h-20">
                        <Link to="/" className="flex items-center">
                            <img 
                                src={LOGO_URL} 
                                alt="GoBnB" 
                                className="h-14"
                            />
                        </Link>
                        <Button 
                            onClick={handleGetStarted}
                            className="bg-gradient-to-r from-primary to-orange-500 hover:from-primary/90 hover:to-orange-500/90 text-white px-6 py-2 rounded-lg font-semibold"
                        >
                            Get started
                        </Button>
                    </div>
                </div>
            </header>

            {/* Hero Section */}
            <section className="pt-20 min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white relative overflow-hidden">
                <div className="absolute inset-0 opacity-20">
                    <div className="absolute top-20 left-10 w-72 h-72 bg-primary/30 rounded-full blur-3xl"></div>
                    <div className="absolute bottom-20 right-10 w-96 h-96 bg-orange-500/20 rounded-full blur-3xl"></div>
                </div>
                
                <div className="max-w-7xl mx-auto px-6 lg:px-10 py-20 relative z-10">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center min-h-[70vh]">
                        {/* Left Content */}
                        <div className="space-y-8">
                            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold leading-tight">
                                Your home could make <span className="text-primary">₹33,489</span> on GoBnB
                            </h1>
                            <p className="text-xl text-stone-300">
                                7 nights · <span className="text-white font-semibold">₹4,784/night</span>
                            </p>
                            <a href="#" className="text-stone-400 underline hover:text-white transition-colors inline-block">
                                Learn how we estimate earnings
                            </a>
                            
                            {/* Search Bar */}
                            <div className="bg-white rounded-full p-2 flex items-center gap-3 max-w-md shadow-xl">
                                <div className="bg-primary/10 p-3 rounded-full">
                                    <MapPin className="h-5 w-5 text-primary" />
                                </div>
                                <input 
                                    type="text"
                                    value={location}
                                    onChange={(e) => setLocation(e.target.value)}
                                    placeholder="Enter your location"
                                    className="flex-1 bg-transparent text-stone-900 placeholder:text-stone-400 outline-none text-sm"
                                />
                                <span className="text-stone-400 text-sm px-3 border-l">Entire place · 2 bedrooms</span>
                            </div>
                        </div>

                        {/* Right Content - Map Visualization */}
                        <div className="relative">
                            <div className="bg-stone-700/50 backdrop-blur-sm rounded-2xl p-6 border border-stone-600">
                                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                                    <Sparkles className="h-5 w-5 text-primary" />
                                    Explore rates near you
                                </h3>
                                <div className="relative aspect-square bg-stone-800 rounded-xl overflow-hidden">
                                    {/* Simulated Map with Price Markers */}
                                    <div className="absolute inset-0 bg-gradient-to-br from-stone-700 to-stone-800">
                                        <img 
                                            src="https://images.unsplash.com/photo-1524661135-423995f22d0b?w=800&q=80" 
                                            alt="Map"
                                            className="w-full h-full object-cover opacity-30"
                                        />
                                    </div>
                                    {/* Price Markers */}
                                    <div className="absolute top-[20%] left-[30%] bg-white text-stone-900 px-3 py-1 rounded-full text-sm font-semibold shadow-lg">
                                        ₹4,180
                                    </div>
                                    <div className="absolute top-[40%] left-[50%] bg-primary text-white px-3 py-1 rounded-full text-sm font-semibold shadow-lg">
                                        ₹4,784
                                    </div>
                                    <div className="absolute top-[60%] left-[25%] bg-white text-stone-900 px-3 py-1 rounded-full text-sm font-semibold shadow-lg">
                                        ₹2,969
                                    </div>
                                    <div className="absolute top-[35%] right-[20%] bg-white text-stone-900 px-3 py-1 rounded-full text-sm font-semibold shadow-lg">
                                        ₹5,500
                                    </div>
                                    <div className="absolute bottom-[25%] right-[30%] bg-white text-stone-900 px-3 py-1 rounded-full text-sm font-semibold shadow-lg">
                                        ₹3,800
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Easy to List Section */}
            <section className="py-24 bg-white">
                <div className="max-w-7xl mx-auto px-6 lg:px-10">
                    <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-center text-stone-900 mb-16">
                        It's easy to list your home on GoBnB
                    </h2>

                    {/* App Mockup */}
                    <div className="flex justify-center mb-16">
                        <div className="relative">
                            {/* Phone Frame */}
                            <div className="bg-stone-900 rounded-[3rem] p-3 shadow-2xl">
                                <div className="bg-white rounded-[2.5rem] overflow-hidden w-72">
                                    {/* App Screen */}
                                    <div className="bg-stone-50 p-6">
                                        <p className="text-sm text-stone-500 mb-2">Step 1</p>
                                        <h3 className="text-lg font-bold text-stone-900 mb-6">Tell us about your place</h3>
                                        
                                        <p className="text-sm text-stone-600 mb-4">What amenities do you offer?</p>
                                        <div className="grid grid-cols-2 gap-3">
                                            {[
                                                { icon: Wifi, label: 'WiFi' },
                                                { icon: Tv, label: 'TV' },
                                                { icon: UtensilsCrossed, label: 'Kitchen' },
                                                { icon: Car, label: 'Parking' },
                                            ].map((item, idx) => (
                                                <div 
                                                    key={idx}
                                                    className="flex items-center gap-2 p-3 bg-white rounded-lg border border-stone-200"
                                                >
                                                    <item.icon className="h-5 w-5 text-stone-600" />
                                                    <span className="text-sm text-stone-700">{item.label}</span>
                                                </div>
                                            ))}
                                        </div>
                                        
                                        <Button className="w-full mt-6 bg-primary hover:bg-primary/90">
                                            Continue
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Three Features */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {[
                            { 
                                icon: Home, 
                                title: 'Create a listing for your place in just a few steps',
                                color: 'bg-primary/10 text-primary'
                            },
                            { 
                                icon: Clock, 
                                title: 'Go at your own pace, and make changes whenever',
                                color: 'bg-orange-100 text-orange-600'
                            },
                            { 
                                icon: MessageCircle, 
                                title: 'Get 1:1 support from experienced hosts at any time',
                                color: 'bg-green-100 text-green-600'
                            },
                        ].map((feature, idx) => (
                            <div key={idx} className="text-center">
                                <div className={`w-16 h-16 ${feature.color} rounded-2xl flex items-center justify-center mx-auto mb-4`}>
                                    <feature.icon className="h-8 w-8" />
                                </div>
                                <p className="text-lg text-stone-700">{feature.title}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* GoBnB Cover Section */}
            <section className="py-24 bg-stone-50">
                <div className="max-w-7xl mx-auto px-6 lg:px-10">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                        {/* Left Content */}
                        <div>
                            <div className="mb-6">
                                <span className="text-primary font-bold text-2xl">gobnb</span>
                                <span className="text-stone-400 text-lg ml-1">cover</span>
                                <p className="text-sm text-stone-500">for Hosts</p>
                            </div>
                            
                            <h2 className="text-3xl md:text-4xl font-bold text-stone-900 mb-6">
                                However you host, you're protected
                            </h2>
                            <p className="text-lg text-stone-600 mb-8">
                                Top-to-bottom protection, included every time you host your home on GoBnB.
                            </p>

                            <div className="space-y-4 mb-8">
                                {[
                                    'Up to ₹2.5 Crore damage protection',
                                    'Up to ₹80 Lakh liability insurance',
                                    '24-hour safety line',
                                ].map((item, idx) => (
                                    <div key={idx} className="flex items-center gap-3">
                                        <CheckCircle2 className="h-6 w-6 text-green-500 flex-shrink-0" />
                                        <span className="text-stone-700">{item}</span>
                                    </div>
                                ))}
                            </div>

                            <Button 
                                variant="outline" 
                                className="border-2 border-stone-900 text-stone-900 hover:bg-stone-900 hover:text-white px-8 py-3 rounded-lg font-semibold"
                            >
                                Learn about GoBnB Cover
                            </Button>

                            <p className="text-xs text-stone-400 mt-6">
                                Host Damage Protection and Liability Insurance are subject to terms, conditions, and exclusions. 
                                Learn more about what's covered.
                            </p>
                        </div>

                        {/* Right Content - Shield Visual */}
                        <div className="flex justify-center">
                            <div className="relative">
                                <div className="w-80 h-80 bg-gradient-to-br from-primary/20 to-orange-100 rounded-full flex items-center justify-center">
                                    <div className="w-60 h-60 bg-white rounded-full flex items-center justify-center shadow-xl">
                                        <Shield className="h-32 w-32 text-primary" />
                                    </div>
                                </div>
                                {/* Floating Elements */}
                                <div className="absolute top-0 right-0 bg-white p-3 rounded-xl shadow-lg">
                                    <Phone className="h-6 w-6 text-green-500" />
                                </div>
                                <div className="absolute bottom-10 left-0 bg-white p-3 rounded-xl shadow-lg">
                                    <IndianRupee className="h-6 w-6 text-primary" />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Tools Section */}
            <section className="py-24 bg-white">
                <div className="max-w-7xl mx-auto px-6 lg:px-10">
                    <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-center text-stone-900 mb-16">
                        All the tools you need to host, all in one app
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {[
                            {
                                icon: Edit3,
                                title: 'Listing editor',
                                description: 'Showcase every detail of your home',
                                preview: {
                                    title: 'Desert Dream Oasis',
                                    details: '2 bedrooms · 3 beds · 1 bath'
                                }
                            },
                            {
                                icon: Calendar,
                                title: 'Calendar',
                                description: 'Manage your availability and pricing',
                                preview: {
                                    title: 'May 2025',
                                    details: '₹4,500/night · ₹6,000 weekends'
                                }
                            },
                            {
                                icon: MessageSquare,
                                title: 'Messages',
                                description: 'Quickly message guests and support',
                                preview: {
                                    title: '3 conversations',
                                    details: 'Reply within 1 hour'
                                }
                            },
                        ].map((tool, idx) => (
                            <div key={idx} className="group">
                                {/* Phone Mockup */}
                                <div className="bg-stone-100 rounded-3xl p-6 mb-4 group-hover:bg-stone-200 transition-colors">
                                    <div className="bg-white rounded-2xl p-4 shadow-sm">
                                        <div className="flex items-center gap-3 mb-4 pb-4 border-b">
                                            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                                                <tool.icon className="h-5 w-5 text-primary" />
                                            </div>
                                            <span className="font-semibold text-stone-900">{tool.title}</span>
                                        </div>
                                        <p className="text-sm font-medium text-stone-900">{tool.preview.title}</p>
                                        <p className="text-xs text-stone-500">{tool.preview.details}</p>
                                    </div>
                                </div>
                                <p className="text-center text-stone-600">{tool.description}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* FAQ Section */}
            <section className="py-24 bg-stone-50">
                <div className="max-w-3xl mx-auto px-6 lg:px-10">
                    <h2 className="text-3xl md:text-4xl font-bold text-center text-stone-900 mb-12">
                        Your questions, answered
                    </h2>

                    <div className="space-y-4">
                        {Object.entries(faqData).map(([category, questions]) => (
                            <div key={category} className="bg-white rounded-xl overflow-hidden shadow-sm">
                                <button
                                    onClick={() => toggleFaq(category)}
                                    className="w-full flex items-center justify-between p-6 text-left hover:bg-stone-50 transition-colors"
                                >
                                    <span className="text-lg font-semibold text-stone-900">{category}</span>
                                    {expandedFaq === category ? (
                                        <ChevronUp className="h-5 w-5 text-stone-500" />
                                    ) : (
                                        <ChevronDown className="h-5 w-5 text-stone-500" />
                                    )}
                                </button>
                                
                                {expandedFaq === category && (
                                    <div className="px-6 pb-6 space-y-4">
                                        {questions.map((item, idx) => (
                                            <div key={idx} className="border-t border-stone-100 pt-4">
                                                <h4 className="font-medium text-stone-900 mb-2">{item.q}</h4>
                                                <p className="text-stone-600 text-sm">{item.a}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Still Have Questions Section */}
            <section className="py-24 bg-white">
                <div className="max-w-2xl mx-auto px-6 lg:px-10 text-center">
                    <h2 className="text-2xl md:text-3xl font-bold text-stone-900 mb-4">
                        Still have questions?
                    </h2>
                    <p className="text-lg text-stone-600 mb-8">
                        Get answers from an experienced local host.
                    </p>
                    <Button 
                        variant="outline"
                        className="border-2 border-stone-900 text-stone-900 hover:bg-stone-900 hover:text-white px-8 py-3 rounded-lg font-semibold"
                    >
                        <Users className="h-5 w-5 mr-2" />
                        Ask a host
                    </Button>
                    <p className="text-xs text-stone-400 mt-6">
                        Hosts on the GoBnB Host Network are experienced hosts who may provide hosting-related advice. 
                        They are not employed by GoBnB and are not acting on GoBnB's behalf.
                    </p>
                </div>
            </section>

            {/* CTA Section */}
            <section className="py-24 bg-gradient-to-r from-primary to-orange-500 text-white">
                <div className="max-w-4xl mx-auto px-6 lg:px-10 text-center">
                    <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6">
                        Ready to become a host?
                    </h2>
                    <p className="text-xl opacity-90 mb-8">
                        Join thousands of hosts earning on GoBnB
                    </p>
                    <Button 
                        onClick={handleGetStarted}
                        className="bg-white text-primary hover:bg-stone-100 px-10 py-4 rounded-lg font-semibold text-lg"
                    >
                        Get started today
                    </Button>
                </div>
            </section>

            {/* Footer */}
            <footer className="bg-stone-100 border-t border-stone-200">
                <div className="max-w-7xl mx-auto px-6 lg:px-10 py-12">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
                        <div>
                            <h4 className="font-semibold mb-4">Support</h4>
                            <ul className="space-y-3 text-sm text-stone-600">
                                <li><a href="#" className="hover:underline">Help Centre</a></li>
                                <li><a href="#" className="hover:underline">Get help with a safety issue</a></li>
                                <li><a href="#" className="hover:underline">GoBnB Cover</a></li>
                                <li><a href="#" className="hover:underline">Cancellation options</a></li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold mb-4">Hosting</h4>
                            <ul className="space-y-3 text-sm text-stone-600">
                                <li><Link to="/host-your-home" className="hover:underline">GoBnB your home</Link></li>
                                <li><a href="#" className="hover:underline">GoBnB Cover for Hosts</a></li>
                                <li><a href="#" className="hover:underline">Hosting resources</a></li>
                                <li><a href="#" className="hover:underline">Community forum</a></li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold mb-4">GoBnB</h4>
                            <ul className="space-y-3 text-sm text-stone-600">
                                <li><a href="#" className="hover:underline">Newsroom</a></li>
                                <li><a href="#" className="hover:underline">Careers</a></li>
                                <li><a href="#" className="hover:underline">Investors</a></li>
                            </ul>
                        </div>
                    </div>
                    
                    <div className="border-t border-stone-300 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-4 text-sm text-stone-600">
                            <span>© 2024 GoBnB, Inc.</span>
                            <span>·</span>
                            <a href="#" className="hover:underline">Privacy</a>
                            <span>·</span>
                            <a href="#" className="hover:underline">Terms</a>
                        </div>
                        <div className="flex items-center gap-4">
                            <button className="flex items-center gap-2 text-sm font-medium">
                                <Globe className="h-4 w-4" />
                                English (IN)
                            </button>
                            <span className="font-medium">₹ INR</span>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
};

export default HostLandingPage;
