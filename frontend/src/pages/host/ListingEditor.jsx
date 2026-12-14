import { toast } from 'sonner';
import ImageUploader from '../../components/features/ImageUploader';
import StayOptionsFields from '@/components/host/StayOptionsFields';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, useNavigate } from 'react-router-dom';
import {
    Home, Image, MapPin, Users, Bed, Bath, Wifi, Car, UtensilsCrossed,
    Tv, Wind, Coffee, Waves, TreePine, Shield, Clock, AlertTriangle,
    ChevronRight, ChevronDown, Edit2, Plus, X, Check, Copy, Share2,
    Flame, ShowerHead, Info, FileText, Calendar
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { API, PUBLIC_WEB_URL } from '../../lib/config';


const ListingEditor = ({ propertyId, onBack }) => {
    const [activeTab, setActiveTab] = useState('space');
    const [property, setProperty] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [expandedSections, setExpandedSections] = useState({});
    const [shareLink, setShareLink] = useState('');
    const [linkCopied, setLinkCopied] = useState(false);

    // Form states
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        property_type: 'Homestay',
        location: '',
        price_per_night: 0,
        max_guests: 2,
        bedrooms: 1,
        bathrooms: 1,
        amenities: [],
        images: [],
        // House Rules
        check_in_time: '14:00',
        check_out_time: '11:00',
        guest_limit: 2,
        pets_allowed: false,
        smoking_allowed: false,
        parties_allowed: false,
        custom_rules: [],
        // Guest Safety
        smoke_alarm: false,
        carbon_monoxide_alarm: false,
        fire_extinguisher: false,
        first_aid_kit: false,
        // Cancellation
        cancellation_policy: 'flexible',
        instant_book: false,
        // Compliance
        is_society_flat: false,
        has_society_noc: false,
        noc_document: null,
        // Arrival Guide
        arrival_instructions: '',
        wifi_name: '',
        wifi_password: '',
        parking_instructions: '',
        house_manual: ''
    });

    useEffect(() => {
        if (propertyId) {
            fetchProperty();
        } else {
            setLoading(false);
        }
        generateShareLink();
    }, [propertyId]);

    const fetchProperty = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/properties/${propertyId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setProperty(res.data);
            setFormData(prev => ({ ...prev, ...res.data }));
        } catch (error) {
            console.error('Failed to fetch property', error);
        } finally {
            setLoading(false);
        }
    };

    const generateShareLink = () => {
        const baseUrl = PUBLIC_WEB_URL;
        const link = `${baseUrl}/properties/${propertyId || 'new'}`;
        setShareLink(link);
    };

    const copyShareLink = () => {
        navigator.clipboard.writeText(shareLink);
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 2000);
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const token = localStorage.getItem('token');
            if (propertyId) {
                await axios.put(`${API}/host/properties/${propertyId}`, formData, {
                    headers: { Authorization: `Bearer ${token}` }
                });
            } else {
                await axios.post(`${API}/host/properties`, formData, {
                    headers: { Authorization: `Bearer ${token}` }
                });
            }
            toast.success('Property saved successfully!');
        } catch (error) {
            console.error('Failed to save', error);
            toast.error('Failed to save property');
        } finally {
            setSaving(false);
        }
    };

    const toggleSection = (section) => {
        setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

    const amenityOptions = [
        { id: 'wifi', label: 'WiFi', icon: Wifi },
        { id: 'parking', label: 'Parking', icon: Car },
        { id: 'kitchen', label: 'Kitchen', icon: UtensilsCrossed },
        { id: 'tv', label: 'TV', icon: Tv },
        { id: 'ac', label: 'Air Conditioning', icon: Wind },
        { id: 'pool', label: 'Pool', icon: Waves },
        { id: 'garden', label: 'Garden', icon: TreePine },
        { id: 'hot_water', label: 'Hot Water', icon: ShowerHead },
    ];

    const toggleAmenity = (amenityId) => {
        setFormData(prev => ({
            ...prev,
            amenities: prev.amenities.includes(amenityId)
                ? prev.amenities.filter(a => a !== amenityId)
                : [...prev.amenities, amenityId]
        }));
    };

    if (loading) {
        return <div className="p-6 animate-pulse"><div className="h-96 bg-stone-100 rounded-xl" /></div>;
    }

    return (
        <div className="p-6 max-w-4xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <Button variant="ghost" onClick={onBack} className="mb-2">
                        ← Back to listings
                    </Button>
                    <h1 className="text-2xl font-bold text-stone-900">
                        {propertyId ? 'Edit Listing' : 'Create New Listing'}
                    </h1>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="outline" onClick={copyShareLink}>
                        {linkCopied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
                        {linkCopied ? 'Copied!' : 'Copy link'}
                    </Button>
                    <Button onClick={handleSave} disabled={saving}>
                        {saving ? 'Saving...' : 'Save changes'}
                    </Button>
                </div>
            </div>

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="w-full justify-start mb-6 bg-stone-100 p-1">
                    <TabsTrigger value="space" className="data-[state=active]:bg-white">Your space</TabsTrigger>
                    <TabsTrigger value="arrival" className="data-[state=active]:bg-white">Arrival guide</TabsTrigger>
                </TabsList>

                {/* YOUR SPACE TAB */}
                <TabsContent value="space" className="space-y-6">
                    <Card>
                        <CardHeader><CardTitle>Photos</CardTitle></CardHeader>
                        <CardContent>
                            <ImageUploader value={formData.images || []} max={30} onChange={(images) => setFormData(prev => ({ ...prev, images }))} />
                        </CardContent>
                    </Card>
                    {/* Basic Info */}
                    <Card>
                        <CardHeader className="cursor-pointer" onClick={() => toggleSection('basic')}>
                            <div className="flex items-center justify-between">
                                <CardTitle className="flex items-center gap-2">
                                    <Home className="h-5 w-5 text-primary" />
                                    Property details
                                </CardTitle>
                                <ChevronDown className={`h-5 w-5 transition-transform ${expandedSections.basic ? 'rotate-180' : ''}`} />
                            </div>
                        </CardHeader>
                        {expandedSections.basic !== false && (
                            <CardContent className="space-y-4">
                                <div>
                                    <Label>Title</Label>
                                    <Input
                                        value={formData.title}
                                        onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                                        placeholder="Beautiful Villa in Goa"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <Label>Property Type</Label>
                                        <Select value={formData.property_type} onValueChange={(v) => setFormData(prev => ({ ...prev, property_type: v }))}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Villa">Villa</SelectItem>
                                                <SelectItem value="Homestay">Homestay</SelectItem>
                                                <SelectItem value="Resort">Resort</SelectItem>
                                                <SelectItem value="Apartment">Apartment</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div>
                                        <Label>Location</Label>
                                        <Input
                                            value={formData.location}
                                            onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value }))}
                                            placeholder="Goa, India"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <Label>Description</Label>
                                    <Textarea
                                        value={formData.description}
                                        onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                        rows={4}
                                        placeholder="Describe your property..."
                                    />
                                </div>
                                <div className="grid grid-cols-4 gap-4">
                                    <div>
                                        <Label>Guests</Label>
                                        <Input type="number" value={formData.max_guests} onChange={(e) => setFormData(prev => ({ ...prev, max_guests: parseInt(e.target.value) }))} />
                                    </div>
                                    <div>
                                        <Label>Bedrooms</Label>
                                        <Input type="number" value={formData.bedrooms} onChange={(e) => setFormData(prev => ({ ...prev, bedrooms: parseInt(e.target.value) }))} />
                                    </div>
                                    <div>
                                        <Label>Bathrooms</Label>
                                        <Input type="number" value={formData.bathrooms} onChange={(e) => setFormData(prev => ({ ...prev, bathrooms: parseInt(e.target.value) }))} />
                                    </div>
                                    <div>
                                        <Label>Price/night (₹)</Label>
                                        <Input type="number" value={formData.price_per_night} onChange={(e) => setFormData(prev => ({ ...prev, price_per_night: parseInt(e.target.value) }))} />
                                    </div>
                                </div>
                            </CardContent>
                        )}
                    </Card>

                    {/* Amenities */}
                    <Card>
                        <CardHeader className="cursor-pointer" onClick={() => toggleSection('amenities')}>
                            <div className="flex items-center justify-between">
                                <CardTitle className="flex items-center gap-2">
                                    <Wifi className="h-5 w-5 text-primary" />
                                    Amenities
                                    <Badge variant="secondary">{formData.amenities.length}</Badge>
                                </CardTitle>
                                <ChevronDown className={`h-5 w-5 transition-transform ${expandedSections.amenities ? 'rotate-180' : ''}`} />
                            </div>
                        </CardHeader>
                        {expandedSections.amenities !== false && (
                            <CardContent>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                    {amenityOptions.map(amenity => {
                                        const Icon = amenity.icon;
                                        const isSelected = formData.amenities.includes(amenity.id);
                                        return (
                                            <button
                                                key={amenity.id}
                                                onClick={() => toggleAmenity(amenity.id)}
                                                className={`p-4 rounded-xl border-2 transition-all ${
                                                    isSelected ? 'border-primary bg-primary/5' : 'border-stone-200 hover:border-stone-300'
                                                }`}
                                            >
                                                <Icon className={`h-6 w-6 mx-auto mb-2 ${isSelected ? 'text-primary' : 'text-stone-400'}`} />
                                                <span className="text-sm">{amenity.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </CardContent>
                        )}
                    </Card>

                    {/* House Rules */}
                    <Card>
                        <CardHeader className="cursor-pointer" onClick={() => toggleSection('rules')}>
                            <div className="flex items-center justify-between">
                                <CardTitle className="flex items-center gap-2">
                                    <FileText className="h-5 w-5 text-primary" />
                                    House rules
                                </CardTitle>
                                <ChevronDown className={`h-5 w-5 transition-transform ${expandedSections.rules ? 'rotate-180' : ''}`} />
                            </div>
                        </CardHeader>
                        {expandedSections.rules !== false && (
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-3 gap-4">
                                    <div>
                                        <Label>Check-in time</Label>
                                        <Input type="time" value={formData.check_in_time} onChange={(e) => setFormData(prev => ({ ...prev, check_in_time: e.target.value }))} />
                                    </div>
                                    <div>
                                        <Label>Check-out time</Label>
                                        <Input type="time" value={formData.check_out_time} onChange={(e) => setFormData(prev => ({ ...prev, check_out_time: e.target.value }))} />
                                    </div>
                                    <div>
                                        <Label>Max guests</Label>
                                        <Input type="number" value={formData.guest_limit} onChange={(e) => setFormData(prev => ({ ...prev, guest_limit: parseInt(e.target.value) }))} />
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between p-3 bg-stone-50 rounded-lg">
                                        <span>Pets allowed</span>
                                        <Switch checked={formData.pets_allowed} onCheckedChange={(v) => setFormData(prev => ({ ...prev, pets_allowed: v }))} />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-stone-50 rounded-lg">
                                        <span>Couple friendly (unmarried couples welcome)</span>
                                        <Switch checked={!!formData.couple_friendly} onCheckedChange={(v) => setFormData(prev => ({ ...prev, couple_friendly: v }))} />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-stone-50 rounded-lg">
                                        <span>Local ID accepted</span>
                                        <Switch checked={!!formData.local_id_accepted} onCheckedChange={(v) => setFormData(prev => ({ ...prev, local_id_accepted: v }))} />
                                    </div>
                                    <StayOptionsFields value={formData} basePrice={formData.price_per_night}
                                        onChange={(patch) => setFormData(prev => ({ ...prev, ...patch }))} />
                                    <div className="flex items-center justify-between p-3 bg-stone-50 rounded-lg">
                                        <span>Smoking allowed</span>
                                        <Switch checked={formData.smoking_allowed} onCheckedChange={(v) => setFormData(prev => ({ ...prev, smoking_allowed: v }))} />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-stone-50 rounded-lg">
                                        <span>Parties/events allowed</span>
                                        <Switch checked={formData.parties_allowed} onCheckedChange={(v) => setFormData(prev => ({ ...prev, parties_allowed: v }))} />
                                    </div>
                                </div>
                            </CardContent>
                        )}
                    </Card>

                    {/* Guest Safety */}
                    <Card>
                        <CardHeader className="cursor-pointer" onClick={() => toggleSection('safety')}>
                            <div className="flex items-center justify-between">
                                <CardTitle className="flex items-center gap-2">
                                    <Shield className="h-5 w-5 text-primary" />
                                    Guest safety
                                </CardTitle>
                                <ChevronDown className={`h-5 w-5 transition-transform ${expandedSections.safety ? 'rotate-180' : ''}`} />
                            </div>
                        </CardHeader>
                        {expandedSections.safety !== false && (
                            <CardContent className="space-y-3">
                                <p className="text-sm text-stone-500 mb-4">Let guests know about safety devices at your property</p>
                                {[
                                    { key: 'smoke_alarm', label: 'Smoke alarm', required: true },
                                    { key: 'carbon_monoxide_alarm', label: 'Carbon monoxide alarm', required: true },
                                    { key: 'fire_extinguisher', label: 'Fire extinguisher', required: false },
                                    { key: 'first_aid_kit', label: 'First aid kit', required: false },
                                ].map(item => (
                                    <div key={item.key} className="flex items-center justify-between p-3 bg-stone-50 rounded-lg">
                                        <div className="flex items-center gap-2">
                                            <span>{item.label}</span>
                                            {item.required && <Badge variant="outline" className="text-xs">Required</Badge>}
                                        </div>
                                        <Switch
                                            checked={formData[item.key]}
                                            onCheckedChange={(v) => setFormData(prev => ({ ...prev, [item.key]: v }))}
                                        />
                                    </div>
                                ))}
                                {(!formData.smoke_alarm || !formData.carbon_monoxide_alarm) && (
                                    <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                                        <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                                        <p className="text-sm text-amber-800">Smoke and carbon monoxide alarms are required for guest safety.</p>
                                    </div>
                                )}
                            </CardContent>
                        )}
                    </Card>

                    {/* Cancellation Policy */}
                    <Card>
                        <CardHeader className="cursor-pointer" onClick={() => toggleSection('cancellation')}>
                            <div className="flex items-center justify-between">
                                <CardTitle className="flex items-center gap-2">
                                    <Calendar className="h-5 w-5 text-primary" />
                                    Cancellation policy
                                </CardTitle>
                                <ChevronDown className={`h-5 w-5 transition-transform ${expandedSections.cancellation ? 'rotate-180' : ''}`} />
                            </div>
                        </CardHeader>
                        {expandedSections.cancellation !== false && (
                            <CardContent>
                                <div className="space-y-3">
                                    {[
                                        { value: 'flexible', label: 'Flexible', desc: 'Full refund up to 24 hours before check-in' },
                                        { value: 'moderate', label: 'Moderate', desc: 'Full refund up to 5 days before check-in' },
                                        { value: 'strict', label: 'Strict', desc: '50% refund up to 7 days before check-in' },
                                    ].map(policy => (
                                        <button
                                            key={policy.value}
                                            onClick={() => setFormData(prev => ({ ...prev, cancellation_policy: policy.value }))}
                                            className={`w-full p-4 rounded-xl border-2 text-left transition-all ${
                                                formData.cancellation_policy === policy.value
                                                    ? 'border-primary bg-primary/5'
                                                    : 'border-stone-200 hover:border-stone-300'
                                            }`}
                                        >
                                            <div className="font-medium">{policy.label}</div>
                                            <div className="text-sm text-stone-500">{policy.desc}</div>
                                        </button>
                                    ))}
                                    <label className="flex items-start gap-3 p-4 rounded-xl border-2 border-stone-200 cursor-pointer" data-testid="instant-book-toggle">
                                        <input type="checkbox" className="h-5 w-5 mt-0.5 accent-[#e07b39]"
                                            checked={!!formData.instant_book}
                                            onChange={(e) => setFormData(prev => ({ ...prev, instant_book: e.target.checked }))} />
                                        <span>
                                            <span className="font-medium block">⚡ Instant Book</span>
                                            <span className="text-sm text-stone-500">Guests are confirmed as soon as they pay, without waiting for you. Listings with Instant Book get more bookings.</span>
                                        </span>
                                    </label>
                                </div>
                            </CardContent>
                        )}
                    </Card>

                    {/* Society Compliance */}
                    <Card>
                        <CardHeader className="cursor-pointer" onClick={() => toggleSection('compliance')}>
                            <div className="flex items-center justify-between">
                                <CardTitle className="flex items-center gap-2">
                                    <FileText className="h-5 w-5 text-primary" />
                                    Society / Apartment Compliance
                                </CardTitle>
                                <ChevronDown className={`h-5 w-5 transition-transform ${expandedSections.compliance ? 'rotate-180' : ''}`} />
                            </div>
                        </CardHeader>
                        {expandedSections.compliance !== false && (
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between p-3 bg-stone-50 rounded-lg">
                                    <span>Is this a society/apartment flat?</span>
                                    <Switch
                                        checked={formData.is_society_flat}
                                        onCheckedChange={(v) => setFormData(prev => ({ ...prev, is_society_flat: v }))}
                                    />
                                </div>
                                {formData.is_society_flat && (
                                    <>
                                        <div className="flex items-center justify-between p-3 bg-stone-50 rounded-lg">
                                            <span>Do you have NOC from society?</span>
                                            <Switch
                                                checked={formData.has_society_noc}
                                                onCheckedChange={(v) => setFormData(prev => ({ ...prev, has_society_noc: v }))}
                                            />
                                        </div>
                                        {!formData.has_society_noc && (
                                            <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                                                <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                                                <div>
                                                    <p className="text-sm text-amber-800 font-medium">Society NOC Required</p>
                                                    <p className="text-sm text-amber-700">You must provide Society NOC to host guests, depending on local compliance rules.</p>
                                                </div>
                                            </div>
                                        )}
                                        {formData.has_society_noc && (
                                            <div>
                                                <Label>Upload NOC Document (PDF/JPEG)</Label>
                                                <Input type="file" accept=".pdf,.jpg,.jpeg,.png" className="mt-2" />
                                            </div>
                                        )}
                                    </>
                                )}
                            </CardContent>
                        )}
                    </Card>
                </TabsContent>

                {/* ARRIVAL GUIDE TAB */}
                <TabsContent value="arrival" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Check-in instructions</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Textarea
                                value={formData.arrival_instructions}
                                onChange={(e) => setFormData(prev => ({ ...prev, arrival_instructions: e.target.value }))}
                                rows={4}
                                placeholder="Provide detailed check-in instructions for your guests..."
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>WiFi details</CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-2 gap-4">
                            <div>
                                <Label>Network name</Label>
                                <Input
                                    value={formData.wifi_name}
                                    onChange={(e) => setFormData(prev => ({ ...prev, wifi_name: e.target.value }))}
                                    placeholder="WiFi network name"
                                />
                            </div>
                            <div>
                                <Label>Password</Label>
                                <Input
                                    value={formData.wifi_password}
                                    onChange={(e) => setFormData(prev => ({ ...prev, wifi_password: e.target.value }))}
                                    placeholder="WiFi password"
                                />
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Parking instructions</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Textarea
                                value={formData.parking_instructions}
                                onChange={(e) => setFormData(prev => ({ ...prev, parking_instructions: e.target.value }))}
                                rows={3}
                                placeholder="Where can guests park? Any special instructions?"
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>House manual</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Textarea
                                value={formData.house_manual}
                                onChange={(e) => setFormData(prev => ({ ...prev, house_manual: e.target.value }))}
                                rows={6}
                                placeholder="Any other important information guests should know about your property..."
                            />
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
};

export default ListingEditor;
