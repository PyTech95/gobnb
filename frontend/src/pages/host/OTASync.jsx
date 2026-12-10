import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
    Link2, Plus, RefreshCw, Trash2, Check, Clock,
    ExternalLink, Calendar, AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const PLATFORMS = [
    { id: 'airbnb', name: 'Airbnb', color: 'bg-red-500', logo: '🏠' },
    { id: 'goibibo', name: 'Goibibo', color: 'bg-orange-500', logo: '🛫' },
    { id: 'makemytrip', name: 'MakeMyTrip', color: 'bg-blue-500', logo: '✈️' },
    { id: 'booking', name: 'Booking.com', color: 'bg-blue-700', logo: '🏨' },
    { id: 'agoda', name: 'Agoda', color: 'bg-purple-500', logo: '🌏' },
];

const OTASync = () => {
    const [connections, setConnections] = useState([]);
    const [properties, setProperties] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [syncing, setSyncing] = useState(null);
    const [formData, setFormData] = useState({
        platform: '',
        property_id: '',
        connection_type: 'ical',
        ical_url: ''
    });

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const token = localStorage.getItem('token');
            const [connRes, propRes] = await Promise.all([
                axios.get(`${API}/host/ota-connections`, { headers: { Authorization: `Bearer ${token}` } }),
                axios.get(`${API}/host/properties`, { headers: { Authorization: `Bearer ${token}` } })
            ]);
            setConnections(connRes.data);
            setProperties(propRes.data);
        } catch (error) {
            console.error('Failed to fetch data', error);
        } finally {
            setLoading(false);
        }
    };

    const createConnection = async (e) => {
        e.preventDefault();
        
        if (!formData.platform || !formData.property_id) {
            toast.error('Please fill all required fields');
            return;
        }

        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/host/ota-connections`, formData, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('OTA connection created');
            setDialogOpen(false);
            setFormData({ platform: '', property_id: '', connection_type: 'ical', ical_url: '' });
            fetchData();
        } catch (error) {
            toast.error('Failed to create connection');
        }
    };

    const syncConnection = async (connectionId) => {
        setSyncing(connectionId);
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/host/ota-connections/${connectionId}/sync`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Sync completed');
            fetchData();
        } catch (error) {
            toast.error('Sync failed');
        } finally {
            setSyncing(null);
        }
    };

    const deleteConnection = async (connectionId) => {
        if (!window.confirm('Delete this connection?')) return;

        try {
            const token = localStorage.getItem('token');
            await axios.delete(`${API}/host/ota-connections/${connectionId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Connection deleted');
            fetchData();
        } catch (error) {
            toast.error('Failed to delete');
        }
    };

    const getPlatformInfo = (platformId) => {
        return PLATFORMS.find(p => p.id === platformId) || { name: platformId, color: 'bg-stone-500', logo: '🔗' };
    };

    const getPropertyName = (propertyId) => {
        const prop = properties.find(p => p.id === propertyId);
        return prop?.title || 'Unknown Property';
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return 'Never';
        return new Date(dateStr).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const isMobile = window.innerWidth < 768;

    return (
        <div className="p-4 sm:p-6 space-y-4">
            {!isMobile && (
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Channel Manager</h1>
                        <p className="text-stone-500 mt-1">Sync calendars with OTA platforms</p>
                    </div>
                    <Button onClick={() => setDialogOpen(true)}>
                        <Plus className="h-4 w-4 mr-2" /> Add Connection
                    </Button>
                </div>
            )}

            {isMobile && (
                <Button onClick={() => setDialogOpen(true)} className="w-full">
                    <Plus className="h-4 w-4 mr-2" /> Add OTA Connection
                </Button>
            )}

            {/* Info Card */}
            <Card className="bg-blue-50 border-blue-200">
                <CardContent className="p-4">
                    <div className="flex gap-3">
                        <AlertCircle className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-medium text-blue-900">About Channel Manager</p>
                            <p className="text-sm text-blue-700 mt-1">
                                Connect your properties to OTA platforms like Airbnb, Goibibo, etc. 
                                Use iCal URLs to sync your calendar and prevent double bookings.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Platform Badges */}
            <div className="flex flex-wrap gap-2">
                {PLATFORMS.map(platform => (
                    <div key={platform.id} className={`${platform.color} text-white px-3 py-1 rounded-full text-sm flex items-center gap-1`}>
                        <span>{platform.logo}</span>
                        <span>{platform.name}</span>
                    </div>
                ))}
            </div>

            {/* Connections List */}
            {loading ? (
                <div className="space-y-3">
                    {[1, 2].map(i => (
                        <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                            <div className="h-5 bg-stone-200 rounded w-1/3 mb-2" />
                            <div className="h-4 bg-stone-200 rounded w-2/3" />
                        </div>
                    ))}
                </div>
            ) : connections.length === 0 ? (
                <Card className="text-center py-12">
                    <CardContent>
                        <Link2 className="h-16 w-16 mx-auto mb-4 text-stone-300" />
                        <h3 className="text-lg font-bold text-stone-900 mb-2">No OTA connections</h3>
                        <p className="text-stone-500 mb-4">Connect your properties to OTA platforms</p>
                        <Button onClick={() => setDialogOpen(true)}>
                            <Plus className="h-4 w-4 mr-2" /> Add First Connection
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-3">
                    {connections.map((conn) => {
                        const platform = getPlatformInfo(conn.platform);
                        return (
                            <div key={conn.id} className="bg-white rounded-xl p-4 border border-stone-100">
                                <div className="flex items-start gap-3">
                                    <div className={`w-12 h-12 ${platform.color} rounded-xl flex items-center justify-center text-2xl`}>
                                        {platform.logo}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-medium">{platform.name}</h3>
                                            <Badge variant={conn.status === 'active' ? 'default' : 'secondary'}>
                                                {conn.status}
                                            </Badge>
                                        </div>
                                        <p className="text-sm text-stone-500 truncate">{getPropertyName(conn.property_id)}</p>
                                        <div className="flex items-center gap-2 mt-2 text-xs text-stone-400">
                                            <Clock className="h-3 w-3" />
                                            <span>Last sync: {formatDate(conn.last_sync)}</span>
                                        </div>
                                    </div>
                                    <div className="flex gap-1">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => syncConnection(conn.id)}
                                            disabled={syncing === conn.id}
                                        >
                                            <RefreshCw className={`h-4 w-4 ${syncing === conn.id ? 'animate-spin' : ''}`} />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="text-red-500 hover:text-red-600 hover:bg-red-50"
                                            onClick={() => deleteConnection(conn.id)}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Add Connection Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Add OTA Connection</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={createConnection} className="space-y-4">
                        <div className="space-y-2">
                            <Label>Platform</Label>
                            <Select value={formData.platform} onValueChange={(v) => setFormData(prev => ({ ...prev, platform: v }))}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select platform" />
                                </SelectTrigger>
                                <SelectContent>
                                    {PLATFORMS.map(p => (
                                        <SelectItem key={p.id} value={p.id}>
                                            <span className="flex items-center gap-2">
                                                <span>{p.logo}</span>
                                                <span>{p.name}</span>
                                            </span>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label>Property</Label>
                            <Select value={formData.property_id} onValueChange={(v) => setFormData(prev => ({ ...prev, property_id: v }))}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select property" />
                                </SelectTrigger>
                                <SelectContent>
                                    {properties.map(p => (
                                        <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label>iCal URL (Optional)</Label>
                            <Input
                                value={formData.ical_url}
                                onChange={(e) => setFormData(prev => ({ ...prev, ical_url: e.target.value }))}
                                placeholder="https://platform.com/calendar/export.ics"
                            />
                            <p className="text-xs text-stone-500">
                                Find this URL in your OTA platform's calendar export settings
                            </p>
                        </div>

                        <div className="flex gap-2">
                            <Button type="submit" className="flex-1">
                                <Link2 className="h-4 w-4 mr-2" /> Connect
                            </Button>
                            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                                Cancel
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default OTASync;
