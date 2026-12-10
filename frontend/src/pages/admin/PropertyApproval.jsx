import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Check, X, Eye, MapPin, Users, Bed, Bath, Edit, ChevronRight, Star } from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const PropertyApproval = ({ isMobile = false }) => {
    const [properties, setProperties] = useState([]);
    const [allProperties, setAllProperties] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedProperty, setSelectedProperty] = useState(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [filterStatus, setFilterStatus] = useState('pending');
    const [editMode, setEditMode] = useState(false);
    const [editData, setEditData] = useState(null);

    useEffect(() => {
        fetchAllProperties();
    }, []);

    useEffect(() => {
        filterProperties();
    }, [filterStatus, allProperties]);

    const fetchAllProperties = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/admin/properties?status=all`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setAllProperties(res.data);
        } catch (error) {
            console.error('Failed to fetch properties', error);
            toast.error('Failed to load properties');
        } finally {
            setLoading(false);
        }
    };

    const filterProperties = () => {
        if (filterStatus === 'all') {
            setProperties(allProperties);
        } else if (filterStatus === 'pending') {
            setProperties(allProperties.filter(p => !p.is_approved));
        } else if (filterStatus === 'approved') {
            setProperties(allProperties.filter(p => p.is_approved));
        }
    };

    const fetchProperties = async () => {
        await fetchAllProperties();
    };

    const handleApprove = async (propertyId) => {
        console.log('handleApprove called with propertyId:', propertyId);
        console.log('propertyId type:', typeof propertyId);
        
        if (!propertyId) {
            toast.error('Invalid property ID');
            console.error('Property ID is undefined or null');
            return;
        }
        
        try {
            const token = localStorage.getItem('token');
            console.log('Approving property:', `${API}/admin/properties/${propertyId}/approve`);
            await axios.post(`${API}/admin/properties/${propertyId}/approve`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Property approved successfully!');
            fetchProperties();
            setDialogOpen(false);
        } catch (error) {
            const errorMsg = error.response?.data?.detail || 'Failed to approve property';
            toast.error(errorMsg);
            console.error('Approve error:', error);
            console.error('Error response:', error.response);
        }
    };

    const handleReject = async (propertyId) => {
        console.log('handleReject called with propertyId:', propertyId);
        
        if (!propertyId) {
            toast.error('Invalid property ID');
            console.error('Property ID is undefined or null');
            return;
        }
        
        try {
            const token = localStorage.getItem('token');
            console.log('Rejecting property:', `${API}/admin/properties/${propertyId}/reject`);
            await axios.post(`${API}/admin/properties/${propertyId}/reject`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Property rejected and removed');
            fetchProperties();
            setDialogOpen(false);
        } catch (error) {
            const errorMsg = error.response?.data?.detail || 'Failed to reject property';
            toast.error(errorMsg);
            console.error('Reject error:', error);
            console.error('Error response:', error.response);
        }
    };

    const handleEdit = (property) => {
        setEditData({
            id: property.id,
            title: property.title,
            description: property.description,
            location: property.location,
            property_type: property.property_type,
            price_per_night: property.price_per_night,
            max_guests: property.max_guests,
            bedrooms: property.bedrooms,
            bathrooms: property.bathrooms,
            images: property.images,
            amenities: property.amenities || [],
            balconies: property.balconies || 0,
            floor_number: property.floor_number || 0,
            lift_available: property.lift_available || 'no',
            kitchen_type: property.kitchen_type || 'shared',
            has_terrace: property.has_terrace || false,
            has_parking: property.has_parking || false
        });
        setEditMode(true);
        setSelectedProperty(property);
        setDialogOpen(true);
    };

    const handleSaveEdit = async () => {
        try {
            const token = localStorage.getItem('token');
            await axios.put(`${API}/host/properties/${editData.id}`, editData, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Property updated successfully');
            fetchProperties();
            setDialogOpen(false);
            setEditMode(false);
            setEditData(null);
        } catch (error) {
            const errorMsg = error.response?.data?.detail || 'Failed to update property';
            toast.error(errorMsg);
            console.error('Edit error:', error);
        }
    };

    const viewDetails = (property) => {
        setSelectedProperty(property);
        setDialogOpen(true);
    };

    // Mobile Card Component for Properties
    const MobilePropertyCard = ({ property }) => (
        <div className="bg-white rounded-2xl shadow-sm border border-stone-100 overflow-hidden mb-4 active:scale-[0.98] transition-transform">
            <div className="relative">
                <img 
                    src={property.images?.[0] || 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'} 
                    alt={property.title}
                    className="w-full h-48 object-cover"
                    onError={(e) => e.target.src = 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'}
                />
                <Badge 
                    className={`absolute top-3 right-3 ${property.is_approved ? 'bg-green-500' : 'bg-amber-500'} text-white`}
                >
                    {property.is_approved ? 'Approved' : 'Pending'}
                </Badge>
                <div className="absolute top-3 left-3 bg-white/90 px-2 py-1 rounded-lg">
                    <span className="text-xs font-medium">{property.property_type}</span>
                </div>
            </div>
            <div className="p-4">
                <div className="flex items-start justify-between mb-2">
                    <h3 className="font-bold text-stone-900 line-clamp-1">{property.title}</h3>
                    <div className="flex items-center gap-1 text-amber-500">
                        <Star className="h-4 w-4 fill-amber-400" />
                        <span className="text-sm font-medium">4.9</span>
                    </div>
                </div>
                <div className="flex items-center gap-1 text-stone-500 text-sm mb-2">
                    <MapPin className="h-4 w-4" />
                    <span className="line-clamp-1">{property.location}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-stone-500 mb-3">
                    <span className="flex items-center gap-1"><Bed className="h-3 w-3" /> {property.bedrooms}</span>
                    <span className="flex items-center gap-1"><Bath className="h-3 w-3" /> {property.bathrooms}</span>
                    <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {property.max_guests}</span>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                    <div>
                        <span className="text-lg font-bold text-stone-900">₹{property.price_per_night?.toLocaleString('en-IN')}</span>
                        <span className="text-stone-500 text-sm"> /night</span>
                    </div>
                    {!property.is_approved ? (
                        <div className="flex gap-2">
                            <Button 
                                size="sm" 
                                className="bg-green-600 hover:bg-green-700 text-white h-9 px-3"
                                onClick={() => handleApprove(property.id)}
                            >
                                <Check className="h-4 w-4 mr-1" /> Approve
                            </Button>
                            <Button 
                                size="sm" 
                                variant="destructive"
                                className="h-9 px-3"
                                onClick={() => handleReject(property.id)}
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    ) : (
                        <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => viewDetails(property)}
                        >
                            View <ChevronRight className="h-4 w-4 ml-1" />
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );

    // Mobile View
    if (isMobile) {
        return (
            <div className="p-4 space-y-4">
                {/* Tabs */}
                <div className="flex bg-stone-100 rounded-full p-1">
                    <button
                        onClick={() => setFilterStatus('pending')}
                        className={`flex-1 py-2 text-sm font-medium rounded-full transition-all ${
                            filterStatus === 'pending' ? 'bg-white shadow-sm' : ''
                        }`}
                    >
                        Pending
                    </button>
                    <button
                        onClick={() => setFilterStatus('approved')}
                        className={`flex-1 py-2 text-sm font-medium rounded-full transition-all ${
                            filterStatus === 'approved' ? 'bg-white shadow-sm' : ''
                        }`}
                    >
                        Approved
                    </button>
                    <button
                        onClick={() => setFilterStatus('all')}
                        className={`flex-1 py-2 text-sm font-medium rounded-full transition-all ${
                            filterStatus === 'all' ? 'bg-white shadow-sm' : ''
                        }`}
                    >
                        All
                    </button>
                </div>

                {/* Property Cards */}
                {loading ? (
                    <div className="space-y-4">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="bg-white rounded-2xl overflow-hidden">
                                <div className="h-48 bg-stone-200 animate-pulse" />
                                <div className="p-4 space-y-2">
                                    <div className="h-5 bg-stone-200 rounded animate-pulse w-3/4" />
                                    <div className="h-4 bg-stone-200 rounded animate-pulse w-1/2" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : properties.length === 0 ? (
                    <div className="text-center py-16">
                        <div className="w-20 h-20 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Eye className="h-10 w-10 text-stone-400" />
                        </div>
                        <h3 className="text-lg font-bold text-stone-900 mb-2">No properties found</h3>
                        <p className="text-stone-500">No {filterStatus} properties to show</p>
                    </div>
                ) : (
                    properties.map(property => (
                        <MobilePropertyCard key={property.id} property={property} />
                    ))
                )}
            </div>
        );
    }

    return (
        <div className="p-6 sm:p-8 space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-serif font-bold text-stone-900">Property Management</h1>
                    <p className="text-stone-500 mt-1">Review and approve property listings</p>
                </div>
            </div>

            {/* Tabs */}
            <Tabs value={filterStatus} onValueChange={setFilterStatus}>
                <TabsList>
                    <TabsTrigger value="pending">Pending ({allProperties.filter(p => !p.is_approved).length})</TabsTrigger>
                    <TabsTrigger value="approved">Approved ({allProperties.filter(p => p.is_approved).length})</TabsTrigger>
                    <TabsTrigger value="all">All Properties ({allProperties.length})</TabsTrigger>
                </TabsList>
            </Tabs>

            {/* Properties Table */}
            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Property</TableHead>
                                <TableHead>Host</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Location</TableHead>
                                <TableHead>Price/Night</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center py-8">
                                        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
                                    </TableCell>
                                </TableRow>
                            ) : properties.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center py-8 text-stone-500">
                                        No properties found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                properties.map(property => (
                                    <TableRow key={property.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <img 
                                                    src={property.images?.[0] || 'https://via.placeholder.com/60'} 
                                                    alt={property.title}
                                                    className="w-12 h-12 rounded-lg object-cover"
                                                />
                                                <div>
                                                    <div className="font-bold text-stone-900">{property.title}</div>
                                                    <div className="text-xs text-stone-500">{property.bedrooms} bed • {property.bathrooms} bath</div>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm">Host #{property.host_id?.slice(-4)}</div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline">{property.property_type}</Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-1 text-sm">
                                                <MapPin className="h-3 w-3" />
                                                {property.location}
                                            </div>
                                        </TableCell>
                                        <TableCell className="font-bold">₹{property.price_per_night?.toLocaleString('en-IN')}</TableCell>
                                        <TableCell>
                                            <Badge className={property.is_approved ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}>
                                                {property.is_approved ? 'Approved' : 'Pending'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button variant="ghost" size="sm" onClick={() => viewDetails(property)} title="View Details">
                                                    <Eye className="h-4 w-4" />
                                                </Button>
                                                {!property.is_approved && (
                                                    <>
                                                        <Button 
                                                            size="sm" 
                                                            className="bg-green-600 hover:bg-green-700 text-white"
                                                            onClick={() => handleApprove(property.id)}
                                                        >
                                                            Approve
                                                        </Button>
                                                        <Button 
                                                            size="sm" 
                                                            className="bg-red-600 hover:bg-red-700 text-white"
                                                            onClick={() => handleReject(property.id)}
                                                        >
                                                            Reject
                                                        </Button>
                                                    </>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Property Details/Edit Dialog */}
            <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) { setEditMode(false); setEditData(null); } }}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editMode ? 'Edit Property' : 'Property Details'}</DialogTitle>
                    </DialogHeader>
                    {editMode && editData ? (
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium mb-1">Property Title *</label>
                                    <input
                                        type="text"
                                        value={editData.title}
                                        onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                                        className="w-full px-3 py-2 border rounded-md"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Property Type *</label>
                                    <select
                                        value={editData.property_type}
                                        onChange={(e) => setEditData({ ...editData, property_type: e.target.value })}
                                        className="w-full px-3 py-2 border rounded-md"
                                    >
                                        <option value="Apartment">Apartment</option>
                                        <option value="Villa">Villa</option>
                                        <option value="Homestay">Homestay</option>
                                        <option value="Resort">Resort</option>
                                        <option value="Studio">Studio</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Description *</label>
                                <textarea
                                    value={editData.description}
                                    onChange={(e) => setEditData({ ...editData, description: e.target.value })}
                                    className="w-full px-3 py-2 border rounded-md"
                                    rows="3"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Location *</label>
                                <input
                                    type="text"
                                    value={editData.location}
                                    onChange={(e) => setEditData({ ...editData, location: e.target.value })}
                                    className="w-full px-3 py-2 border rounded-md"
                                />
                            </div>
                            <div className="grid grid-cols-4 gap-4">
                                <div>
                                    <label className="block text-sm font-medium mb-1">Price/Night *</label>
                                    <input
                                        type="number"
                                        value={editData.price_per_night}
                                        onChange={(e) => setEditData({ ...editData, price_per_night: parseFloat(e.target.value) })}
                                        className="w-full px-3 py-2 border rounded-md"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Max Guests *</label>
                                    <input
                                        type="number"
                                        value={editData.max_guests}
                                        onChange={(e) => setEditData({ ...editData, max_guests: parseInt(e.target.value) })}
                                        className="w-full px-3 py-2 border rounded-md"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Bedrooms *</label>
                                    <input
                                        type="number"
                                        value={editData.bedrooms}
                                        onChange={(e) => setEditData({ ...editData, bedrooms: parseInt(e.target.value) })}
                                        className="w-full px-3 py-2 border rounded-md"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Bathrooms *</label>
                                    <input
                                        type="number"
                                        value={editData.bathrooms}
                                        onChange={(e) => setEditData({ ...editData, bathrooms: parseInt(e.target.value) })}
                                        className="w-full px-3 py-2 border rounded-md"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t">
                                <Button variant="outline" onClick={() => { setDialogOpen(false); setEditMode(false); setEditData(null); }}>
                                    Cancel
                                </Button>
                                <Button onClick={handleSaveEdit} className="bg-green-600 hover:bg-green-700">
                                    Save Changes & Approve
                                </Button>
                            </div>
                        </div>
                    ) : selectedProperty && (
                        <div className="space-y-6">
                            {/* Images */}
                            <div className="grid grid-cols-3 gap-4">
                                {selectedProperty.images?.map((img, idx) => (
                                    <img key={idx} src={img} alt={`Property ${idx + 1}`} className="w-full h-32 object-cover rounded-lg" />
                                ))}
                            </div>

                            {/* Details */}
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <h3 className="font-bold text-lg mb-2">{selectedProperty.title}</h3>
                                    <p className="text-stone-600 mb-4">{selectedProperty.description}</p>
                                    
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2">
                                            <MapPin className="h-4 w-4 text-stone-400" />
                                            <span className="text-sm">{selectedProperty.location}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Users className="h-4 w-4 text-stone-400" />
                                            <span className="text-sm">{selectedProperty.max_guests} guests</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Bed className="h-4 w-4 text-stone-400" />
                                            <span className="text-sm">{selectedProperty.bedrooms} bedrooms</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Bath className="h-4 w-4 text-stone-400" />
                                            <span className="text-sm">{selectedProperty.bathrooms} bathrooms</span>
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <div className="bg-stone-50 p-4 rounded-lg">
                                        <div className="text-sm text-stone-500 mb-1">Price per night</div>
                                        <div className="text-3xl font-bold text-stone-900">₹{selectedProperty.price_per_night?.toLocaleString('en-IN')}</div>
                                    </div>

                                    <div className="mt-4">
                                        <div className="text-sm font-bold mb-2">Amenities</div>
                                        <div className="flex flex-wrap gap-2">
                                            {selectedProperty.amenities?.map((amenity, idx) => (
                                                <Badge key={idx} variant="secondary">{amenity}</Badge>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Actions */}
                            {!selectedProperty.is_approved && (
                                <div className="flex gap-3 pt-4 border-t">
                                    <Button className="flex-1" onClick={() => handleApprove(selectedProperty.id)}>
                                        <Check className="h-4 w-4 mr-2" /> Approve Property
                                    </Button>
                                    <Button variant="destructive" className="flex-1" onClick={() => handleReject(selectedProperty.id)}>
                                        <X className="h-4 w-4 mr-2" /> Reject Property
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default PropertyApproval;