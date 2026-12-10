import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { 
    Shield, Plus, Trash2, User, Mail, Key, 
    Home, Users, Wallet, MessageSquare, BarChart3
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const PERMISSIONS = [
    { id: 'property_approval', label: 'Property Approval', icon: Home, description: 'Approve/reject property listings' },
    { id: 'host_management', label: 'Host Management', icon: Users, description: 'Manage host accounts' },
    { id: 'guest_management', label: 'Guest Management', icon: User, description: 'Manage guest accounts' },
    { id: 'payouts', label: 'Payouts', icon: Wallet, description: 'Process host payouts' },
    { id: 'disputes', label: 'Disputes', icon: MessageSquare, description: 'Handle user disputes' },
    { id: 'reports', label: 'Reports', icon: BarChart3, description: 'View analytics & reports' },
];

const SubAdminManagement = () => {
    const [subAdmins, setSubAdmins] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        permissions: []
    });

    useEffect(() => {
        fetchSubAdmins();
    }, []);

    const fetchSubAdmins = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/admin/sub-admins`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setSubAdmins(res.data);
        } catch (error) {
            console.error('Failed to fetch sub-admins', error);
        } finally {
            setLoading(false);
        }
    };

    const createSubAdmin = async (e) => {
        e.preventDefault();
        
        if (formData.permissions.length === 0) {
            toast.error('Please select at least one permission');
            return;
        }

        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/admin/sub-admins`, formData, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Sub-admin created successfully');
            setDialogOpen(false);
            setFormData({ name: '', email: '', password: '', permissions: [] });
            fetchSubAdmins();
        } catch (error) {
            toast.error(error.response?.data?.detail || 'Failed to create sub-admin');
        }
    };

    const deleteSubAdmin = async (adminId) => {
        if (!window.confirm('Are you sure you want to delete this sub-admin?')) return;

        try {
            const token = localStorage.getItem('token');
            await axios.delete(`${API}/admin/sub-admins/${adminId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Sub-admin deleted');
            fetchSubAdmins();
        } catch (error) {
            toast.error('Failed to delete sub-admin');
        }
    };

    const togglePermission = (permId) => {
        setFormData(prev => ({
            ...prev,
            permissions: prev.permissions.includes(permId)
                ? prev.permissions.filter(p => p !== permId)
                : [...prev.permissions, permId]
        }));
    };

    const isMobile = window.innerWidth < 768;

    return (
        <div className="p-4 sm:p-6 space-y-4">
            {!isMobile && (
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Sub-Admin Management</h1>
                        <p className="text-stone-500 mt-1">Create and manage admin roles</p>
                    </div>
                    <Button onClick={() => setDialogOpen(true)}>
                        <Plus className="h-4 w-4 mr-2" /> Add Sub-Admin
                    </Button>
                </div>
            )}

            {isMobile && (
                <Button onClick={() => setDialogOpen(true)} className="w-full">
                    <Plus className="h-4 w-4 mr-2" /> Add Sub-Admin
                </Button>
            )}

            {/* Sub-Admins List */}
            {loading ? (
                <div className="space-y-3">
                    {[1, 2].map(i => (
                        <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                            <div className="flex items-center gap-3">
                                <div className="h-12 w-12 bg-stone-200 rounded-full" />
                                <div className="flex-1">
                                    <div className="h-4 bg-stone-200 rounded w-1/3 mb-2" />
                                    <div className="h-3 bg-stone-200 rounded w-1/2" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : subAdmins.length === 0 ? (
                <Card className="text-center py-12">
                    <CardContent>
                        <Shield className="h-16 w-16 mx-auto mb-4 text-stone-300" />
                        <h3 className="text-lg font-bold text-stone-900 mb-2">No sub-admins yet</h3>
                        <p className="text-stone-500 mb-4">Create sub-admins with specific permissions</p>
                        <Button onClick={() => setDialogOpen(true)}>
                            <Plus className="h-4 w-4 mr-2" /> Create First Sub-Admin
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-3">
                    {subAdmins.map((admin) => (
                        <div key={admin.id} className="bg-white rounded-xl p-4 border border-stone-100">
                            <div className="flex items-start gap-3">
                                <div className="w-12 h-12 bg-stone-900 rounded-full flex items-center justify-center text-white font-bold">
                                    {admin.name?.charAt(0) || 'A'}
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-medium">{admin.name}</h3>
                                        <Button 
                                            variant="ghost" 
                                            size="icon"
                                            className="text-red-500 hover:text-red-600 hover:bg-red-50"
                                            onClick={() => deleteSubAdmin(admin.id)}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                    <p className="text-sm text-stone-500">{admin.email}</p>
                                    <div className="flex flex-wrap gap-1 mt-2">
                                        {(admin.permissions || []).map(perm => (
                                            <Badge key={perm} variant="secondary" className="text-xs">
                                                {perm.replace('_', ' ')}
                                            </Badge>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create Sub-Admin Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Create Sub-Admin</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={createSubAdmin} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">Full Name</Label>
                            <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                                <Input
                                    id="name"
                                    value={formData.name}
                                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                    placeholder="John Doe"
                                    className="pl-10"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="email">Email</Label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                                <Input
                                    id="email"
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                                    placeholder="admin@gobnb.com"
                                    className="pl-10"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="password">Password</Label>
                            <div className="relative">
                                <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                                <Input
                                    id="password"
                                    type="password"
                                    value={formData.password}
                                    onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                                    placeholder="Create password"
                                    className="pl-10"
                                    required
                                    minLength={6}
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label>Permissions</Label>
                            <div className="space-y-2 max-h-48 overflow-y-auto">
                                {PERMISSIONS.map((perm) => {
                                    const Icon = perm.icon;
                                    return (
                                        <label
                                            key={perm.id}
                                            className="flex items-center gap-3 p-3 rounded-lg border border-stone-200 cursor-pointer hover:bg-stone-50"
                                        >
                                            <Checkbox
                                                checked={formData.permissions.includes(perm.id)}
                                                onCheckedChange={() => togglePermission(perm.id)}
                                            />
                                            <Icon className="h-5 w-5 text-stone-500" />
                                            <div>
                                                <p className="font-medium text-sm">{perm.label}</p>
                                                <p className="text-xs text-stone-500">{perm.description}</p>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="flex gap-2">
                            <Button type="submit" className="flex-1">
                                Create Sub-Admin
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

export default SubAdminManagement;
