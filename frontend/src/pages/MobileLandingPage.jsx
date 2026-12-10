import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Filter, MapPin, Calendar } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import MobilePropertyCard from '../components/MobilePropertyCard';
import axios from 'axios';
import { BACKEND_URL } from '../lib/config';

const MobileLandingPage = () => {
    const [properties, setProperties] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const navigate = useNavigate();
    const API = BACKEND_URL;

    useEffect(() => {
        fetchProperties();
    }, []);

    const fetchProperties = async () => {
        try {
            const res = await axios.get(`${API}/api/properties`);
            // Only show approved properties
            const approved = res.data.filter(p => p.is_approved);
            setProperties(approved);
        } catch (error) {
            console.error('Failed to fetch properties:', error);
        }
    };

    const filteredProperties = properties.filter(p => 
        p.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.location?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="min-h-screen bg-stone-50 pb-20">
            {/* Hero Section */}
            <div 
                className="relative h-64 bg-cover bg-center"
                style={{
                    backgroundImage: 'url(https://images.unsplash.com/photo-1582719508461-905c673771fd?w=800)',
                    backgroundBlendMode: 'overlay',
                    backgroundColor: 'rgba(0,0,0,0.4)'
                }}
            >
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-6">
                    <h1 className="text-3xl font-bold text-center mb-2">Find Your Perfect Stay</h1>
                    <p className="text-sm text-center opacity-90">Premium properties across India</p>
                </div>
            </div>

            {/* Search Bar */}
            <div className="px-4 -mt-6">
                <div className="bg-white rounded-2xl shadow-lg p-4">
                    <div className="relative mb-3">
                        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-stone-400" />
                        <Input 
                            placeholder="Where are you going?"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-10 h-12 border-stone-200"
                        />
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" className="flex-1 h-12">
                            <Calendar className="h-4 w-4 mr-2" />
                            Add dates
                        </Button>
                        <Button 
                            variant="outline" 
                            className="h-12 px-4"
                            onClick={() => setShowFilters(!showFilters)}
                        >
                            <Filter className="h-4 w-4" />
                        </Button>
                        <Button className="h-12 px-6 bg-primary">
                            <Search className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Quick Filters */}
            <div className="px-4 mt-4">
                <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                    {['All', 'Villa', 'Apartment', 'Resort', 'Homestay'].map(filter => (
                        <button 
                            key={filter}
                            className="px-4 py-2 rounded-full bg-white border border-stone-200 text-sm whitespace-nowrap hover:border-primary"
                        >
                            {filter}
                        </button>
                    ))}
                </div>
            </div>

            {/* Properties Grid */}
            <div className="px-4 mt-6">
                <h2 className="text-lg font-bold mb-3">
                    {searchTerm ? `Results for "${searchTerm}"` : 'Featured Stays'}
                    <span className="text-sm text-stone-500 ml-2">({filteredProperties.length})</span>
                </h2>
                
                <div className="grid grid-cols-1 gap-4">
                    {filteredProperties.map(property => (
                        <MobilePropertyCard 
                            key={property.id || property._id}
                            property={property}
                            onClick={() => navigate(`/properties/${property.id || property._id}`)}
                        />
                    ))}
                </div>

                {filteredProperties.length === 0 && (
                    <div className="text-center py-12">
                        <p className="text-stone-500">No properties found</p>
                        <Button 
                            variant="outline" 
                            className="mt-4"
                            onClick={() => setSearchTerm('')}
                        >
                            Clear Search
                        </Button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default MobileLandingPage;