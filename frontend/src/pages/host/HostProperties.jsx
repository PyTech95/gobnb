import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Home, Plus, Edit, Eye, MapPin, Users, Bed, Bath, DollarSign, Building2, MoveVertical, ChefHat, Square, Star, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import AddPropertyWizard from './AddPropertyWizard';
import { API } from '../../lib/config';


const HostProperties = ({ isMobile = false, autoOpen = false, openSignal = 0 }) => {
    const [properties, setProperties] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showWizard, setShowWizard] = useState(autoOpen);
    const [editingProperty, setEditingProperty] = useState(null);
    
    useEffect(() => {
        fetchProperties();
    }, []);

    // Parent screens (phone app host home, "Import listing") can ask to open the wizard.
    useEffect(() => {
        if (openSignal) { setEditingProperty(null); setShowWizard(true); }
    }, [openSignal]);

    const startNewListing = () => { setEditingProperty(null); setShowWizard(true); };

    const fetchProperties = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/host/properties`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setProperties(res.data);
        } catch (error) {
            console.error('Failed to fetch properties', error);
            toast.error('Failed to load properties');
        } finally {
            setLoading(false);
        }
    };

    const handlePropertyAdded = () => {
        setShowWizard(false);
        setEditingProperty(null);
        fetchProperties();
    };

    const handleEditProperty = (property) => {
        setEditingProperty(property);
        setShowWizard(true);
    };

    // Mobile Card Component
    const MobilePropertyCard = ({ property }) => (
        <div className="bg-white rounded-2xl shadow-sm border border-stone-100 overflow-hidden mb-4">
            <div className="relative">
                <img 
                    src={property.images?.[0] || 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'} 
                    alt={property.title}
                    className="w-full h-44 object-cover"
                    onError={(e) => e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'}
                />
                <Badge 
                    className={`absolute top-3 right-3 ${property.is_approved ? 'bg-green-500' : 'bg-amber-500'} text-white`}
                >
                    {property.is_approved ? 'Active' : 'Pending'}
                </Badge>
            </div>
            <div className="p-4">
                <div className="flex items-start justify-between mb-2">
                    <h3 className="font-bold text-stone-900 line-clamp-1">{property.title}</h3>
                </div>
                <div className="flex items-center gap-1 text-stone-500 text-sm mb-2">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span className="line-clamp-1">{property.location}</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-stone-500 mb-3">
                    <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {property.max_guests}</span>
                    <span className="flex items-center gap-1"><Bed className="h-3 w-3" /> {property.bedrooms}</span>
                    <span className="flex items-center gap-1"><Bath className="h-3 w-3" /> {property.bathrooms}</span>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                    <div>
                        <span className="text-lg font-bold text-stone-900">₹{property.price_per_night?.toLocaleString('en-IN')}</span>{property.ai_pricing && <span className="ml-1.5 text-[11px] font-semibold rounded-full bg-primary/10 text-primary px-2 py-0.5" data-testid="ai-pricing-badge">✨ AI Pricing</span>}
                        <span className="text-stone-500 text-sm"> /night</span>
                    </div>
                    <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => handleEditProperty(property)}
                        className="h-9"
                    >
                        <Edit className="h-4 w-4 mr-1" /> Edit
                    </Button>
                </div>
            </div>
        </div>
    );

    // Mobile View
    if (isMobile) {
        return (
            <div className="p-4 pb-28 space-y-4">
                {/* List a new property: the phone app had no way to start the wizard */}
                <button onClick={startNewListing} data-testid="mobile-add-property"
                    className="w-full flex items-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-700 to-emerald-500 text-white p-4 text-left shadow-sm active:scale-[0.98] transition-transform">
                    <span className="rounded-xl bg-white/20 p-2"><Plus className="h-5 w-5" /></span>
                    <span className="flex-1">
                        <span className="block font-bold">List a new property</span>
                        <span className="block text-xs text-white/85">Free · 0% commission · import from Airbnb/MMT</span>
                    </span>
                    <ChevronRight className="h-5 w-5" />
                </button>

                {/* Stats Row */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white rounded-xl p-4 border border-stone-100">
                        <p className="text-2xl font-bold text-stone-900">{properties.length}</p>
                        <p className="text-xs text-stone-500">Total Properties</p>
                    </div>
                    <div className="bg-white rounded-xl p-4 border border-stone-100">
                        <p className="text-2xl font-bold text-green-600">{properties.filter(p => p.is_approved).length}</p>
                        <p className="text-xs text-stone-500">Active Listings</p>
                    </div>
                </div>

                {/* Properties List */}
                {loading ? (
                    <div className="space-y-4">
                        {[1, 2].map(i => (
                            <div key={i} className="bg-white rounded-2xl overflow-hidden">
                                <div className="h-44 bg-stone-200 animate-pulse" />
                                <div className="p-4 space-y-2">
                                    <div className="h-5 bg-stone-200 rounded animate-pulse w-3/4" />
                                    <div className="h-4 bg-stone-200 rounded animate-pulse w-1/2" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : properties.length === 0 ? (
                    <div className="text-center py-12 bg-white rounded-2xl border border-stone-100">
                        <Home className="h-16 w-16 mx-auto mb-4 text-stone-300" />
                        <h3 className="text-lg font-bold text-stone-900 mb-2">No properties yet</h3>
                        <p className="text-stone-500 mb-4 text-sm">Add your first property</p>
                        <Button onClick={startNewListing}><Plus className="h-4 w-4 mr-2" />Add your first property</Button>
                    </div>
                ) : (
                    properties.map(property => (
                        <MobilePropertyCard key={property.id} property={property} />
                    ))
                )}

                {/* Wizard Modal */}
                {showWizard && (
                    <AddPropertyWizard 
                        onClose={() => {
                            setShowWizard(false);
                            setEditingProperty(null);
                        }}
                        onSuccess={handlePropertyAdded}
                        editProperty={editingProperty}
                    />
                )}
            </div>
        );
    }

    return (
        <div className="p-6 sm:p-8 space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-serif font-bold text-stone-900">My Properties</h1>
                    <p className="text-stone-500 mt-1">Manage all your property listings</p>
                </div>
                <Button onClick={() => { setEditingProperty(null); setShowWizard(true); }} size="lg">
                    <Plus className="h-5 w-5 mr-2" />
                    Add New Property
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card><CardContent className="pt-6"><div className="text-2xl font-bold">{properties.length}</div><div className="text-sm text-stone-500">Total Properties</div></CardContent></Card>
                <Card><CardContent className="pt-6"><div className="text-2xl font-bold text-green-600">{properties.filter(p => p.is_approved).length}</div><div className="text-sm text-stone-500">Active Listings</div></CardContent></Card>
                <Card><CardContent className="pt-6"><div className="text-2xl font-bold text-yellow-600">{properties.filter(p => !p.is_approved).length}</div><div className="text-sm text-stone-500">Pending Approval</div></CardContent></Card>
                <Card><CardContent className="pt-6"><div className="text-2xl font-bold text-primary">₹{properties.reduce((sum, p) => sum + (p.price_per_night || 0), 0).toLocaleString('en-IN')}</div><div className="text-sm text-stone-500">Total Value/Night</div></CardContent></Card>
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-12"><div className="animate-spin h-12 w-12 border-4 border-primary border-t-transparent rounded-full"></div></div>
            ) : properties.length === 0 ? (
                <Card><CardContent className="text-center py-12"><Home className="h-16 w-16 mx-auto mb-4 text-stone-300" /><h3 className="text-xl font-bold text-stone-900 mb-2">No properties yet</h3><p className="text-stone-500 mb-6">Start by adding your first property listing</p><Button onClick={() => { setEditingProperty(null); setShowWizard(true); }}><Plus className="h-4 w-4 mr-2" />Add Your First Property</Button></CardContent></Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {properties.map(property => (
                        <Card key={property.id} className="overflow-hidden hover:shadow-lg transition-shadow">
                            <div className="aspect-video relative">
                                <img src={property.images?.[0]} alt={property.title} className="w-full h-full object-cover" />
                                <Badge className={`absolute top-3 right-3 ${property.is_approved ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{property.is_approved ? 'Active' : 'Pending'}</Badge>
                            </div>
                            <CardContent className="p-4">
                                <h3 className="text-lg font-bold mb-2">{property.title}</h3>
                                <div className="flex items-center gap-2 text-sm text-stone-500 mb-2"><MapPin className="h-4 w-4" />{property.location}</div>
                                <div className="flex items-center gap-4 text-sm text-stone-500 mb-2">
                                    <div className="flex items-center gap-1"><Users className="h-4 w-4" />{property.max_guests}</div>
                                    <div className="flex items-center gap-1"><Bed className="h-4 w-4" />{property.bedrooms}</div>
                                    <div className="flex items-center gap-1"><Bath className="h-4 w-4" />{property.bathrooms}</div>
                                </div>
                                <div className="flex flex-wrap gap-2 text-xs text-stone-600 mb-3">
                                    {property.floor_number > 0 && (
                                        <span className="flex items-center gap-1 bg-stone-100 px-2 py-1 rounded">
                                            <Building2 className="h-3 w-3" />Floor {property.floor_number}
                                        </span>
                                    )}
                                    {property.lift_available === 'yes' && (
                                        <span className="flex items-center gap-1 bg-stone-100 px-2 py-1 rounded">
                                            <MoveVertical className="h-3 w-3" />Lift
                                        </span>
                                    )}
                                    {property.has_parking && (
                                        <span className="bg-stone-100 px-2 py-1 rounded">Parking</span>
                                    )}
                                    {property.has_terrace && (
                                        <span className="flex items-center gap-1 bg-stone-100 px-2 py-1 rounded">
                                            <Square className="h-3 w-3" />Terrace
                                        </span>
                                    )}
                                    {property.kitchen_type && property.kitchen_type !== 'none' && (
                                        <span className="flex items-center gap-1 bg-stone-100 px-2 py-1 rounded">
                                            <ChefHat className="h-3 w-3" />{property.kitchen_type === 'private' ? 'Pvt' : 'Shared'} Kitchen
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center justify-between pt-3 border-t">
                                    <div className="flex items-center gap-1"><span className="text-xl font-bold">₹{property.price_per_night?.toLocaleString('en-IN')}</span><span className="text-sm text-stone-500">/night</span>{property.ai_pricing && <span className="ml-1.5 text-[11px] font-semibold rounded-full bg-primary/10 text-primary px-2 py-0.5" data-testid="ai-pricing-badge">✨ AI Pricing</span>}</div>
                                    <div className="flex gap-2">
                                        <Button variant="ghost" size="sm" onClick={() => handleEditProperty(property)} title="Edit Property">
                                            <Edit className="h-4 w-4" />
                                        </Button>
                                        <Button variant="ghost" size="sm" title="View Details">
                                            <Eye className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {showWizard && (
                <AddPropertyWizard 
                    onClose={() => {
                        setShowWizard(false);
                        setEditingProperty(null);
                    }}
                    onSuccess={handlePropertyAdded}
                    editProperty={editingProperty}
                />
            )}
        </div>
    );
};

export default HostProperties;
