import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';
import { 
    Plus, Home, DollarSign, MapPin, Users, Calendar, 
    MessageSquare, Settings, TrendingUp, Star, Eye
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../lib/config';


const HostDashboard = () => {
    const { user } = useAuth();
    const [properties, setProperties] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [activeTab, setActiveTab] = useState("overview");

    // Form State
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        location: '',
        price_per_night: '',
        max_guests: 2,
        bedrooms: 1,
        bathrooms: 1,
        images: '',
        property_type: 'Homestay'
    });

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const [propsRes, bookingsRes] = await Promise.all([
                axios.get(`${API}/properties?limit=100`),
                axios.get(`${API}/bookings/host`)
            ]);
            
            // Filter properties for current host (Mock logic as API returns all)
            const myProps = propsRes.data.filter(p => p.host_id === user.id || !p.is_approved);
            setProperties(myProps);
            setBookings(bookingsRes.data);
        } catch (error) {
            console.error("Fetch error", error);
        } finally {
            setLoading(false);
        }
    };

    const handleCreateProperty = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                ...formData,
                price_per_night: parseFloat(formData.price_per_night),
                max_guests: parseInt(formData.max_guests),
                bedrooms: parseInt(formData.bedrooms),
                bathrooms: parseInt(formData.bathrooms),
                images: formData.images.split(',').map(s => s.trim()).filter(Boolean)
            };

            await axios.post(`${API}/properties`, payload);
            toast.success("Property submitted for approval!");
            setIsDialogOpen(false);
            fetchData();
        } catch (error) {
            toast.error("Failed to create property");
        }
    };

    // Calculate Stats
    const totalEarnings = bookings.reduce((sum, b) => sum + (b.total_price || 0), 0);
    const pendingBookings = bookings.filter(b => b.status === 'pending').length;
    const totalViews = properties.length * 142; // Mock view count

    return (
        <div className="space-y-8 pb-12">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-serif font-bold text-stone-900">Owner Dashboard</h1>
                    <div className="flex items-center gap-2 mt-2">
                        <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                            Verified Host
                        </span>
                        <p className="text-stone-500">Welcome back, {user?.name}</p>
                    </div>
                </div>
                <div className="flex gap-3">
                    <Button variant="outline" className="gap-2">
                        <Settings className="h-4 w-4" /> Settings
                    </Button>
                    <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                        <DialogTrigger asChild>
                            <Button className="rounded-full bg-primary hover:bg-primary/90 gap-2 shadow-lg shadow-primary/20">
                                <Plus className="h-4 w-4" /> List New Property
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                                <DialogTitle className="text-2xl font-serif">List your property</DialogTitle>
                            </DialogHeader>
                            <form onSubmit={handleCreateProperty} className="space-y-6 mt-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Property Title</Label>
                                        <Input 
                                            required 
                                            placeholder="e.g. Sunset Villa"
                                            value={formData.title} 
                                            onChange={e => setFormData({...formData, title: e.target.value})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Property Type</Label>
                                        <select 
                                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                            value={formData.property_type}
                                            onChange={e => setFormData({...formData, property_type: e.target.value})}
                                        >
                                            <option value="Homestay">Homestay</option>
                                            <option value="Resort">Resort</option>
                                            <option value="Boutique Homestay">Boutique Homestay</option>
                                            <option value="Studio Apartment">Studio Apartment</option>
                                            <option value="Villa">Villa</option>
                                        </select>
                                    </div>
                                </div>
                                
                                <div className="space-y-2">
                                    <Label>Location</Label>
                                    <Input 
                                        required 
                                        placeholder="City, Country"
                                        value={formData.location} 
                                        onChange={e => setFormData({...formData, location: e.target.value})}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label>Description</Label>
                                    <Textarea 
                                        required 
                                        placeholder="Describe the experience..."
                                        className="h-32"
                                        value={formData.description} 
                                        onChange={e => setFormData({...formData, description: e.target.value})}
                                    />
                                </div>

                                <div className="grid grid-cols-4 gap-4">
                                    <div className="space-y-2">
                                        <Label>Price/Night (₹)</Label>
                                        <Input 
                                            type="number" 
                                            required 
                                            value={formData.price_per_night} 
                                            onChange={e => setFormData({...formData, price_per_night: e.target.value})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Guests</Label>
                                        <Input 
                                            type="number" 
                                            value={formData.max_guests} 
                                            onChange={e => setFormData({...formData, max_guests: e.target.value})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Bedrooms</Label>
                                        <Input 
                                            type="number" 
                                            value={formData.bedrooms} 
                                            onChange={e => setFormData({...formData, bedrooms: e.target.value})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Bathrooms</Label>
                                        <Input 
                                            type="number" 
                                            value={formData.bathrooms} 
                                            onChange={e => setFormData({...formData, bathrooms: e.target.value})}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label>Image URLs (comma separated)</Label>
                                    <Textarea 
                                        placeholder="https://images.unsplash.com/..." 
                                        value={formData.images} 
                                        onChange={e => setFormData({...formData, images: e.target.value})}
                                    />
                                    <p className="text-xs text-muted-foreground">Add high-quality images to attract more guests.</p>
                                </div>

                                <Button type="submit" className="w-full h-12 text-lg">Submit Listing</Button>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="bg-white border border-stone-200 p-1 rounded-xl w-full md:w-auto overflow-x-auto justify-start h-auto">
                    <TabsTrigger value="overview" className="data-[state=active]:bg-stone-100 data-[state=active]:text-stone-900 rounded-lg px-6 py-2.5 gap-2">
                        <TrendingUp className="h-4 w-4" /> Overview
                    </TabsTrigger>
                    <TabsTrigger value="listings" className="data-[state=active]:bg-stone-100 data-[state=active]:text-stone-900 rounded-lg px-6 py-2.5 gap-2">
                        <Home className="h-4 w-4" /> My Listings
                    </TabsTrigger>
                    <TabsTrigger value="bookings" className="data-[state=active]:bg-stone-100 data-[state=active]:text-stone-900 rounded-lg px-6 py-2.5 gap-2">
                        <Calendar className="h-4 w-4" /> Bookings
                    </TabsTrigger>
                    <TabsTrigger value="messages" className="data-[state=active]:bg-stone-100 data-[state=active]:text-stone-900 rounded-lg px-6 py-2.5 gap-2">
                        <MessageSquare className="h-4 w-4" /> Messages
                    </TabsTrigger>
                </TabsList>

                <div className="mt-8">
                    {/* OVERVIEW TAB */}
                    <TabsContent value="overview" className="space-y-8">
                        {/* Stats Cards */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                            <Card className="border-none shadow-md bg-gradient-to-br from-primary/10 to-primary/5">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-medium text-primary uppercase tracking-wider">Total Earnings</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-3xl font-bold text-stone-900">₹{totalEarnings.toLocaleString('en-IN')}</div>
                                    <p className="text-xs text-stone-500 mt-1">+12% from last month</p>
                                </CardContent>
                            </Card>
                            <Card className="border-stone-100 shadow-sm">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-medium text-stone-500 uppercase tracking-wider">Active Bookings</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-3xl font-bold text-stone-900">{bookings.length}</div>
                                    <div className="text-xs text-orange-600 mt-1 font-medium">{pendingBookings} pending approval</div>
                                </CardContent>
                            </Card>
                            <Card className="border-stone-100 shadow-sm">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-medium text-stone-500 uppercase tracking-wider">Total Views</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-3xl font-bold text-stone-900">{totalViews.toLocaleString('en-IN')}</div>
                                    <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                                        <TrendingUp className="h-3 w-3" /> Trending up
                                    </p>
                                </CardContent>
                            </Card>
                            <Card className="border-stone-100 shadow-sm">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-medium text-stone-500 uppercase tracking-wider">Avg Rating</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-3xl font-bold text-stone-900 flex items-center gap-2">
                                        4.9 <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                                    </div>
                                    <p className="text-xs text-stone-500 mt-1">Superhost Status</p>
                                </CardContent>
                            </Card>
                        </div>

                        {/* Recent Activity / Properties Snapshot */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <Card className="border-stone-100 shadow-sm">
                                <CardHeader>
                                    <CardTitle>Recent Bookings</CardTitle>
                                    <CardDescription>Your latest reservation requests</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    {bookings.length === 0 ? (
                                        <div className="text-center py-8 text-stone-500">No bookings yet</div>
                                    ) : (
                                        <div className="space-y-4">
                                            {bookings.slice(0, 3).map((booking, i) => (
                                                <div key={i} className="flex items-center justify-between p-4 bg-stone-50 rounded-xl">
                                                    <div className="flex items-center gap-4">
                                                        <div className="h-10 w-10 bg-primary/20 rounded-full flex items-center justify-center text-primary font-bold">
                                                            {booking.guest_name?.[0] || 'G'}
                                                        </div>
                                                        <div>
                                                            <div className="font-bold text-stone-900">Guest #{booking.guest_id.slice(-4)}</div>
                                                            <div className="text-xs text-stone-500">
                                                                {new Date(booking.check_in).toLocaleDateString()} - {new Date(booking.check_out).toLocaleDateString()}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <div className="font-bold">₹{booking.total_price?.toLocaleString('en-IN')}</div>
                                                        <div className={`text-xs font-bold uppercase ${booking.status === 'pending' ? 'text-orange-600' : 'text-green-600'}`}>
                                                            {booking.status}
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            <Card className="border-stone-100 shadow-sm">
                                <CardHeader>
                                    <CardTitle>Top Performing Listings</CardTitle>
                                    <CardDescription>Based on views and bookings</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-4">
                                        {properties.slice(0, 3).map((prop, i) => (
                                            <div key={i} className="flex items-center gap-4">
                                                <div className="h-16 w-24 rounded-lg bg-stone-200 overflow-hidden">
                                                    <img src={prop.images[0]} alt={prop.title} className="h-full w-full object-cover" />
                                                </div>
                                                <div className="flex-1">
                                                    <div className="font-bold text-stone-900 truncate">{prop.title}</div>
                                                    <div className="text-xs text-stone-500">{prop.location}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="flex items-center gap-1 text-sm font-medium">
                                                        <Eye className="h-3 w-3" /> 1.2k
                                                    </div>
                                                    <div className="text-xs text-green-600 font-bold">High Demand</div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>

                    {/* LISTINGS TAB */}
                    <TabsContent value="listings">
                         <Card className="border-stone-100 shadow-sm">
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>Your Property Portfolio</CardTitle>
                                    <CardDescription>Manage your resorts, villas, and homestays</CardDescription>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Property</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead>Price</TableHead>
                                            <TableHead>Location</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {properties.map((prop) => (
                                            <TableRow key={prop.id}>
                                                <TableCell className="font-medium">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-10 w-10 rounded-lg overflow-hidden bg-stone-100">
                                                            <img src={prop.images[0]} className="h-full w-full object-cover" alt="" />
                                                        </div>
                                                        {prop.title}
                                                    </div>
                                                </TableCell>
                                                <TableCell>{prop.property_type || 'Homestay'}</TableCell>
                                                <TableCell>
                                                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${prop.is_approved ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                                        {prop.is_approved ? 'Active' : 'Pending'}
                                                    </span>
                                                </TableCell>
                                                <TableCell>₹{prop.price_per_night?.toLocaleString('en-IN')}</TableCell>
                                                <TableCell>{prop.location}</TableCell>
                                                <TableCell className="text-right">
                                                    <Button variant="ghost" size="sm">Edit</Button>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* BOOKINGS TAB */}
                    <TabsContent value="bookings">
                        <Card>
                            <CardHeader>
                                <CardTitle>All Reservations</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-center py-12 text-stone-500">
                                    <Calendar className="h-12 w-12 mx-auto mb-4 opacity-20" />
                                    <p>Full booking management interface coming soon.</p>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* MESSAGES TAB */}
                    <TabsContent value="messages">
                        <Card>
                            <CardHeader>
                                <CardTitle>Guest Messages</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-center py-12 text-stone-500">
                                    <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-20" />
                                    <p>No new messages.</p>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
};

export default HostDashboard;
