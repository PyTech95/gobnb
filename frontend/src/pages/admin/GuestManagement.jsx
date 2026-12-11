import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Search, Eye, UserX, Calendar, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';
import { JourneyDrawer } from './VisitorAnalytics';


const GuestManagement = () => {
    const [guests, setGuests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [journeyFor, setJourneyFor] = useState(null);

    useEffect(() => {
        fetchGuests();
    }, []);

    const fetchGuests = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/admin/guests`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setGuests(res.data);
        } catch (error) {
            console.error('Failed to fetch guests', error);
            toast.error('Failed to load guests');
        } finally {
            setLoading(false);
        }
    };

    const toggleGuestStatus = async (guestId, currentStatus) => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/admin/guests/${guestId}/toggle-status`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success(`Guest ${currentStatus ? 'deactivated' : 'activated'} successfully`);
            fetchGuests();
        } catch (error) {
            toast.error('Failed to update guest status');
        }
    };

    const filteredGuests = guests.filter(guest => 
        guest.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        guest.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="p-6 sm:p-8 space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Guest Management</h1>
                <p className="text-stone-500 mt-1">Manage all guests and travelers</p>
            </div>

            {/* Search */}
            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <Input 
                    placeholder="Search guests..."
                    className="pl-10"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold">{guests.length}</div>
                        <div className="text-sm text-stone-500">Total Guests</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-green-600">{guests.filter(g => g.is_active).length}</div>
                        <div className="text-sm text-stone-500">Active Guests</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-primary">{guests.reduce((sum, g) => sum + (g.bookingCount || 0), 0)}</div>
                        <div className="text-sm text-stone-500">Total Bookings</div>
                    </CardContent>
                </Card>
            </div>

            {/* Guests Table */}
            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Guest</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Bookings</TableHead>
                                <TableHead>Total Spent</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-8">
                                        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
                                    </TableCell>
                                </TableRow>
                            ) : filteredGuests.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-8 text-stone-500">
                                        No guests found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredGuests.map(guest => (
                                    <TableRow key={guest.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                                                    {guest.name?.charAt(0) || 'G'}
                                                </div>
                                                <div>
                                                    <div className="font-bold text-stone-900">{guest.name}</div>
                                                    <div className="text-xs text-stone-500">ID: {guest.id?.slice(-8)}</div>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>{guest.email}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Calendar className="h-4 w-4 text-stone-400" />
                                                <span className="font-bold">{guest.bookingCount || 0}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="font-bold">₹{(guest.totalSpent || 0).toLocaleString('en-IN')}</TableCell>
                                        <TableCell>
                                            <Badge className={guest.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}>
                                                {guest.is_active ? 'Active' : 'Blocked'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button variant="ghost" size="sm" title="See journey" onClick={() => setJourneyFor(guest.id)}>
                                                    <Eye className="h-4 w-4" /> <span className="ml-1 text-xs">Journey</span>
                                                </Button>
                                                <Button 
                                                    size="sm" 
                                                    variant={guest.is_active ? 'destructive' : 'default'}
                                                    onClick={() => toggleGuestStatus(guest.id, guest.is_active)}
                                                >
                                                    {guest.is_active ? (
                                                        <><Ban className="h-4 w-4 mr-1" /> Block</>
                                                    ) : (
                                                        <><UserX className="h-4 w-4 mr-1" /> Unblock</>
                                                    )}
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
            <JourneyDrawer userId={journeyFor} onClose={() => setJourneyFor(null)} />
        </div>
    );
};

export default GuestManagement;