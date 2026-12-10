import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { 
    AlertTriangle, MessageSquare, CheckCircle, Clock, XCircle,
    User, Home, Calendar, DollarSign, ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const ChatDisputes = () => {
    const [disputes, setDisputes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedDispute, setSelectedDispute] = useState(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [resolution, setResolution] = useState('');
    const [newStatus, setNewStatus] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');

    useEffect(() => {
        fetchDisputes();
    }, []);

    const fetchDisputes = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/admin/disputes`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setDisputes(res.data);
        } catch (error) {
            console.error('Failed to fetch disputes', error);
            // Set mock data for demo
            setDisputes([
                {
                    id: '1',
                    title: 'Refund Request - Cancellation',
                    description: 'Guest requesting full refund due to host cancellation',
                    dispute_type: 'refund',
                    raised_by_name: 'Rahul Sharma',
                    raised_by_role: 'guest',
                    host_name: 'Sample Resort Owner',
                    property_name: 'Azure Coastal Villa',
                    status: 'open',
                    created_at: new Date().toISOString()
                },
                {
                    id: '2',
                    title: 'Property Damage Claim',
                    description: 'Host reporting damage to furniture by guest',
                    dispute_type: 'damage',
                    raised_by_name: 'Sample Resort Owner',
                    raised_by_role: 'host',
                    guest_name: 'Priya Patel',
                    property_name: 'Tranquil Zen Resort',
                    status: 'in_progress',
                    created_at: new Date(Date.now() - 86400000).toISOString()
                }
            ]);
        } finally {
            setLoading(false);
        }
    };

    const updateDispute = async () => {
        if (!selectedDispute || !newStatus) return;

        try {
            const token = localStorage.getItem('token');
            await axios.put(`${API}/admin/disputes/${selectedDispute.id}?status=${newStatus}&resolution=${encodeURIComponent(resolution)}`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success(`Dispute ${newStatus}`);
            setDialogOpen(false);
            fetchDisputes();
        } catch (error) {
            toast.error('Failed to update dispute');
        }
    };

    const getStatusBadge = (status) => {
        const styles = {
            open: 'bg-red-100 text-red-700',
            in_progress: 'bg-amber-100 text-amber-700',
            resolved: 'bg-green-100 text-green-700',
            closed: 'bg-stone-100 text-stone-700'
        };
        const labels = {
            open: 'Open',
            in_progress: 'In Progress',
            resolved: 'Resolved',
            closed: 'Closed'
        };
        return <Badge className={styles[status] || styles.open}>{labels[status] || status}</Badge>;
    };

    const getTypeIcon = (type) => {
        const icons = {
            refund: DollarSign,
            damage: AlertTriangle,
            cancellation: XCircle,
            other: MessageSquare
        };
        const Icon = icons[type] || MessageSquare;
        return <Icon className="h-5 w-5" />;
    };

    const filteredDisputes = disputes.filter(d => 
        filterStatus === 'all' || d.status === filterStatus
    );

    const isMobile = window.innerWidth < 768;

    return (
        <div className="p-4 sm:p-6 space-y-4">
            {!isMobile && (
                <div>
                    <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Disputes</h1>
                    <p className="text-stone-500 mt-1">Manage and resolve user disputes</p>
                </div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-red-50 rounded-xl p-4">
                    <p className="text-2xl font-bold text-red-600">{disputes.filter(d => d.status === 'open').length}</p>
                    <p className="text-xs text-red-600">Open</p>
                </div>
                <div className="bg-amber-50 rounded-xl p-4">
                    <p className="text-2xl font-bold text-amber-600">{disputes.filter(d => d.status === 'in_progress').length}</p>
                    <p className="text-xs text-amber-600">In Progress</p>
                </div>
                <div className="bg-green-50 rounded-xl p-4">
                    <p className="text-2xl font-bold text-green-600">{disputes.filter(d => d.status === 'resolved').length}</p>
                    <p className="text-xs text-green-600">Resolved</p>
                </div>
                <div className="bg-stone-100 rounded-xl p-4">
                    <p className="text-2xl font-bold text-stone-600">{disputes.length}</p>
                    <p className="text-xs text-stone-600">Total</p>
                </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex bg-stone-100 rounded-full p-1 overflow-x-auto">
                {['all', 'open', 'in_progress', 'resolved'].map(status => (
                    <button
                        key={status}
                        onClick={() => setFilterStatus(status)}
                        className={`flex-1 py-2 px-4 text-sm font-medium rounded-full whitespace-nowrap transition-all ${
                            filterStatus === status ? 'bg-white shadow-sm' : ''
                        }`}
                    >
                        {status === 'all' ? 'All' : status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </button>
                ))}
            </div>

            {/* Disputes List */}
            {loading ? (
                <div className="space-y-3">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                            <div className="h-5 bg-stone-200 rounded w-2/3 mb-2" />
                            <div className="h-4 bg-stone-200 rounded w-full mb-2" />
                            <div className="h-4 bg-stone-200 rounded w-1/3" />
                        </div>
                    ))}
                </div>
            ) : filteredDisputes.length === 0 ? (
                <Card className="text-center py-12">
                    <CardContent>
                        <CheckCircle className="h-16 w-16 mx-auto mb-4 text-green-300" />
                        <h3 className="text-lg font-bold text-stone-900 mb-2">No disputes</h3>
                        <p className="text-stone-500">All caught up!</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-3">
                    {filteredDisputes.map((dispute) => (
                        <button
                            key={dispute.id}
                            onClick={() => {
                                setSelectedDispute(dispute);
                                setNewStatus(dispute.status);
                                setResolution(dispute.resolution || '');
                                setDialogOpen(true);
                            }}
                            className="w-full bg-white rounded-xl p-4 text-left hover:bg-stone-50 transition-colors border border-stone-100"
                        >
                            <div className="flex items-start gap-3">
                                <div className={`p-2 rounded-lg ${
                                    dispute.dispute_type === 'refund' ? 'bg-blue-100 text-blue-600' :
                                    dispute.dispute_type === 'damage' ? 'bg-red-100 text-red-600' :
                                    'bg-stone-100 text-stone-600'
                                }`}>
                                    {getTypeIcon(dispute.dispute_type)}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="font-medium truncate">{dispute.title}</h3>
                                        {getStatusBadge(dispute.status)}
                                    </div>
                                    <p className="text-sm text-stone-500 line-clamp-2 mt-1">{dispute.description}</p>
                                    <div className="flex items-center gap-4 mt-2 text-xs text-stone-400">
                                        <span className="flex items-center gap-1">
                                            <User className="h-3 w-3" />
                                            {dispute.raised_by_name}
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <Home className="h-3 w-3" />
                                            {dispute.property_name}
                                        </span>
                                    </div>
                                </div>
                                <ChevronRight className="h-5 w-5 text-stone-400 shrink-0" />
                            </div>
                        </button>
                    ))}
                </div>
            )}

            {/* Dispute Detail Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Dispute Details</DialogTitle>
                    </DialogHeader>
                    {selectedDispute && (
                        <div className="space-y-4">
                            <div>
                                <h3 className="font-bold text-lg">{selectedDispute.title}</h3>
                                <p className="text-stone-500 mt-1">{selectedDispute.description}</p>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4 text-sm">
                                <div>
                                    <p className="text-stone-500">Raised by</p>
                                    <p className="font-medium">{selectedDispute.raised_by_name}</p>
                                </div>
                                <div>
                                    <p className="text-stone-500">Role</p>
                                    <p className="font-medium capitalize">{selectedDispute.raised_by_role}</p>
                                </div>
                                <div>
                                    <p className="text-stone-500">Property</p>
                                    <p className="font-medium">{selectedDispute.property_name}</p>
                                </div>
                                <div>
                                    <p className="text-stone-500">Type</p>
                                    <p className="font-medium capitalize">{selectedDispute.dispute_type}</p>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>Update Status</Label>
                                <Select value={newStatus} onValueChange={setNewStatus}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select status" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="open">Open</SelectItem>
                                        <SelectItem value="in_progress">In Progress</SelectItem>
                                        <SelectItem value="resolved">Resolved</SelectItem>
                                        <SelectItem value="closed">Closed</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <Label>Resolution Notes</Label>
                                <Textarea
                                    value={resolution}
                                    onChange={(e) => setResolution(e.target.value)}
                                    placeholder="Add resolution notes..."
                                    rows={3}
                                />
                            </div>

                            <div className="flex gap-2">
                                <Button onClick={updateDispute} className="flex-1">
                                    Update Dispute
                                </Button>
                                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default ChatDisputes;
