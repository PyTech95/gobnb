import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Search, Eye, UserCheck, UserX, Home, DollarSign } from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const HostManagement = () => {
    const [hosts, setHosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        fetchHosts();
    }, []);

    const fetchHosts = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/admin/hosts`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setHosts(res.data);
        } catch (error) {
            console.error('Failed to fetch hosts', error);
            toast.error('Failed to load hosts');
        } finally {
            setLoading(false);
        }
    };

    const toggleHostStatus = async (hostId, currentStatus) => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/admin/hosts/${hostId}/toggle-status`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success(`Host ${currentStatus ? 'deactivated' : 'activated'} successfully`);
            fetchHosts();
        } catch (error) {
            toast.error('Failed to update host status');
        }
    };

    const filteredHosts = hosts.filter(host => 
        host.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        host.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="p-6 sm:p-8 space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-serif font-bold text-stone-900">Host Management</h1>
                    <p className="text-stone-500 mt-1">Manage all property owners on the platform</p>
                </div>
            </div>

            {/* Search */}
            <div className="flex items-center gap-4">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                    <Input 
                        placeholder="Search hosts by name or email..."
                        className="pl-10"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold">{hosts.length}</div>
                        <div className="text-sm text-stone-500">Total Hosts</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-green-600">{hosts.filter(h => h.is_active).length}</div>
                        <div className="text-sm text-stone-500">Active Hosts</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-stone-600">{hosts.filter(h => !h.is_active).length}</div>
                        <div className="text-sm text-stone-500">Inactive Hosts</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-primary">{hosts.reduce((sum, h) => sum + (h.propertyCount || 0), 0)}</div>
                        <div className="text-sm text-stone-500">Total Properties</div>
                    </CardContent>
                </Card>
            </div>

            {/* Hosts Table */}
            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Host</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Properties</TableHead>
                                <TableHead>Total Earnings</TableHead>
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
                            ) : filteredHosts.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-8 text-stone-500">
                                        No hosts found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredHosts.map(host => (
                                    <TableRow key={host.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                                                    {host.name?.charAt(0) || 'H'}
                                                </div>
                                                <div>
                                                    <div className="font-bold text-stone-900">{host.name}</div>
                                                    <div className="text-xs text-stone-500">ID: {host.id?.slice(-8)}</div>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>{host.email}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Home className="h-4 w-4 text-stone-400" />
                                                <span className="font-bold">{host.propertyCount || 0}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <DollarSign className="h-4 w-4 text-stone-400" />
                                                <span className="font-bold">₹{(host.totalEarnings || 0).toLocaleString('en-IN')}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={host.is_active ? 'bg-green-100 text-green-700' : 'bg-stone-100 text-stone-700'}>
                                                {host.is_active ? 'Active' : 'Inactive'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button variant="ghost" size="sm">
                                                    <Eye className="h-4 w-4" />
                                                </Button>
                                                <Button 
                                                    size="sm" 
                                                    variant={host.is_active ? 'destructive' : 'default'}
                                                    onClick={() => toggleHostStatus(host.id, host.is_active)}
                                                >
                                                    {host.is_active ? (
                                                        <><UserX className="h-4 w-4 mr-1" /> Deactivate</>
                                                    ) : (
                                                        <><UserCheck className="h-4 w-4 mr-1" /> Activate</>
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
        </div>
    );
};

export default HostManagement;