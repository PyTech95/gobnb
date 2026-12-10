import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RefreshCw, Check, X, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { API } from '../../lib/config';


const RefundManagement = () => {
    const [refunds, setRefunds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState('pending');

    useEffect(() => {
        fetchRefunds();
    }, []);

    const fetchRefunds = async () => {
        try {
            const res = await axios.get(`${API}/admin/refunds`);
            setRefunds(res.data);
        } catch (error) {
            console.error('Failed to fetch refunds', error);
            toast.error('Failed to load refunds');
        } finally {
            setLoading(false);
        }
    };

    const handleApproveRefund = async (refundId) => {
        try {
            await axios.post(`${API}/admin/refunds/${refundId}/approve`);
            toast.success('Refund approved');
            fetchRefunds();
        } catch (error) {
            toast.error('Failed to approve refund');
        }
    };

    const handleRejectRefund = async (refundId) => {
        try {
            await axios.post(`${API}/admin/refunds/${refundId}/reject`);
            toast.success('Refund rejected');
            fetchRefunds();
        } catch (error) {
            toast.error('Failed to reject refund');
        }
    };

    const filteredRefunds = refunds.filter(r => {
        if (filterStatus === 'all') return true;
        return r.status === filterStatus;
    });

    const getStatusColor = (status) => {
        switch(status) {
            case 'approved': return 'bg-green-100 text-green-700';
            case 'pending': return 'bg-yellow-100 text-yellow-700';
            case 'rejected': return 'bg-red-100 text-red-700';
            case 'processed': return 'bg-blue-100 text-blue-700';
            default: return 'bg-stone-100 text-stone-700';
        }
    };

    const getPolicyColor = (policy) => {
        if (policy >= 100) return 'text-green-600';
        if (policy >= 50) return 'text-yellow-600';
        return 'text-red-600';
    };

    return (
        <div className="p-6 sm:p-8 space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Refund Management</h1>
                <p className="text-stone-500 mt-1">Process and manage refund requests</p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold">{refunds.length}</div>
                        <div className="text-sm text-stone-500">Total Refund Requests</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-yellow-600">
                            {refunds.filter(r => r.status === 'pending').length}
                        </div>
                        <div className="text-sm text-stone-500">Pending Review</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-green-600">
                            {refunds.filter(r => r.status === 'approved' || r.status === 'processed').length}
                        </div>
                        <div className="text-sm text-stone-500">Approved</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-primary">
                            ₹{refunds.filter(r => r.status === 'processed').reduce((sum, r) => sum + (r.refund_amount || 0), 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-sm text-stone-500">Total Refunded</div>
                    </CardContent>
                </Card>
            </div>

            {/* Tabs */}
            <Tabs value={filterStatus} onValueChange={setFilterStatus}>
                <TabsList>
                    <TabsTrigger value="pending">
                        Pending ({refunds.filter(r => r.status === 'pending').length})
                    </TabsTrigger>
                    <TabsTrigger value="approved">
                        Approved ({refunds.filter(r => r.status === 'approved').length})
                    </TabsTrigger>
                    <TabsTrigger value="processed">
                        Processed ({refunds.filter(r => r.status === 'processed').length})
                    </TabsTrigger>
                    <TabsTrigger value="all">All</TabsTrigger>
                </TabsList>
            </Tabs>

            {/* Refund Table */}
            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Refund ID</TableHead>
                                <TableHead>Booking</TableHead>
                                <TableHead>Guest</TableHead>
                                <TableHead>Booking Amount</TableHead>
                                <TableHead>Refund Policy</TableHead>
                                <TableHead>Refund Amount</TableHead>
                                <TableHead>Reason</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={9} className="text-center py-8">
                                        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
                                    </TableCell>
                                </TableRow>
                            ) : filteredRefunds.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={9} className="text-center py-8 text-stone-500">
                                        No refund requests found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredRefunds.map(refund => (
                                    <TableRow key={refund.id}>
                                        <TableCell className="font-mono text-xs">
                                            #{refund.id?.slice(-8)}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs">
                                            #{refund.booking_id?.slice(-8)}
                                        </TableCell>
                                        <TableCell>
                                            <div className="font-bold text-stone-900">{refund.guest_name}</div>
                                            <div className="text-xs text-stone-500">{refund.guest_email}</div>
                                        </TableCell>
                                        <TableCell className="font-bold">
                                            ₹{refund.booking_amount?.toLocaleString('en-IN')}
                                        </TableCell>
                                        <TableCell>
                                            <div className={`font-bold ${getPolicyColor(refund.refund_percentage)}`}>
                                                {refund.refund_percentage}% Refund
                                            </div>
                                            <div className="text-xs text-stone-500">{refund.policy_type}</div>
                                        </TableCell>
                                        <TableCell className="font-bold text-green-600">
                                            ₹{refund.refund_amount?.toLocaleString('en-IN')}
                                        </TableCell>
                                        <TableCell>
                                            <div className="max-w-xs truncate text-sm">{refund.reason}</div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={getStatusColor(refund.status)}>
                                                {refund.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {refund.status === 'pending' && (
                                                <div className="flex justify-end gap-2">
                                                    <Button 
                                                        size="sm" 
                                                        variant="default"
                                                        onClick={() => handleApproveRefund(refund.id)}
                                                    >
                                                        <Check className="h-4 w-4 mr-1" /> Approve
                                                    </Button>
                                                    <Button 
                                                        size="sm" 
                                                        variant="destructive"
                                                        onClick={() => handleRejectRefund(refund.id)}
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Info Box */}
            <Card className="bg-blue-50 border-blue-200">
                <CardContent className="pt-6">
                    <div className="flex gap-3">
                        <AlertCircle className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                        <div className="text-sm text-blue-900">
                            <div className="font-bold mb-1">Refund Policy Guide</div>
                            <ul className="list-disc list-inside space-y-1 text-blue-800">
                                <li>100% Refund: Cancellation 7+ days before check-in</li>
                                <li>50% Refund: Cancellation 3-7 days before check-in</li>
                                <li>0% Refund: Cancellation less than 3 days before check-in</li>
                            </ul>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default RefundManagement;