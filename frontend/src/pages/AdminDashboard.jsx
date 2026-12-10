import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { API } from '../lib/config';


const AdminDashboard = () => {
    const [pendingProperties, setPendingProperties] = useState([]);

    useEffect(() => {
        fetchPending();
    }, []);

    const fetchPending = async () => {
        try {
            const res = await axios.get(`${API}/admin/properties/pending`);
            setPendingProperties(res.data);
        } catch (error) {
            console.error(error);
        }
    };

    const handleApprove = async (id) => {
        try {
            await axios.post(`${API}/admin/properties/${id}/approve`);
            toast.success("Property Approved");
            fetchPending();
        } catch (error) {
            toast.error("Failed to approve");
        }
    };

    return (
        <div className="space-y-8">
            <h1 className="text-3xl font-serif font-bold text-red-800">Super Admin Dashboard</h1>
            
            <Card>
                <CardHeader>
                    <CardTitle>Pending Property Approvals</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Property</TableHead>
                                <TableHead>Host ID</TableHead>
                                <TableHead>Location</TableHead>
                                <TableHead>Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {pendingProperties.map((prop) => (
                                <TableRow key={prop.id}>
                                    <TableCell className="font-medium">{prop.title}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground">{prop.host_id}</TableCell>
                                    <TableCell>{prop.location}</TableCell>
                                    <TableCell>
                                        <Button size="sm" onClick={() => handleApprove(prop.id)} className="bg-green-600 hover:bg-green-700">
                                            Approve
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                            {pendingProperties.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                                        No pending approvals.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
};

export default AdminDashboard;
