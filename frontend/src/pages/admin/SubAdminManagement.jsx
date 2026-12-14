import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Shield, Plus, Trash2, User, Mail, Key, Pencil,
    Home, Users, Wallet, MessageSquare, BarChart3, Calendar, Headphones, ShieldCheck, UserCheck
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';

// Must match ADMIN_PERMISSIONS in backend/server.py (the server is the real check).
const PERMISSIONS = [
    { id: 'property_approval', label: 'Property approval', icon: Home, description: 'Approve or reject listings' },
    { id: 'host_management', label: 'Hosts', icon: UserCheck, description: 'View hosts, block / unblock' },
    { id: 'guest_management', label: 'Guests', icon: Users, description: 'View guests, block / unblock' },
    { id: 'bookings', label: 'Bookings', icon: Calendar, description: 'All bookings and their invoices' },
    { id: 'payouts', label: 'Payouts & refunds', icon: Wallet, description: 'Host payouts, wallet, refunds' },
    { id: 'disputes', label: 'Chats & disputes', icon: MessageSquare, description: 'Handle disputes' },
    { id: 'support', label: 'Support inbox', icon: Headphones, description: 'Reply to help chats' },
    { id: 'host_verification', label: 'Host verification', icon: ShieldCheck, description: 'Approve host documents' },
    { id: 'reports', label: 'Dashboard & reports', icon: BarChart3, description: 'Stats, reports, visitor analytics' },
];
const LABEL = Object.fromEntries(PERMISSIONS.map((p) => [p.id, p.label]));
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const EMPTY = { name: '', email: '', password: '', permissions: [], is_active: true };

const SubAdminManagement = () => {
    const [subAdmins, setSubAdmins] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState(null); // sub-admin being edited, or null when creating
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState(EMPTY);

    const fetchSubAdmins = useCallback(async () => {
        try {
            const res = await axios.get(`${API}/admin/sub-admins`, auth());
            setSubAdmins(res.data);
        } catch (error) {
            toast.error(error.response?.data?.detail || 'Could not load sub-admins');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchSubAdmins(); }, [fetchSubAdmins]);

    const openCreate = () => { setEditing(null); setFormData(EMPTY); setDialogOpen(true); };
    const openEdit = (a) => {
        setEditing(a);
        setFormData({ name: a.name || '', email: a.email || '', password: '', permissions: a.permissions || [], is_active: a.is_active !== false });
        setDialogOpen(true);
    };

    const save = async (e) => {
        e.preventDefault();
        if (formData.permissions.length === 0) {
            toast.error('Please pick at least one permission');
            return;
        }
        setSaving(true);
        try {
            if (editing) {
                const body = { name: formData.name, permissions: formData.permissions, is_active: formData.is_active };
                if (formData.password) body.password = formData.password;
                await axios.put(`${API}/admin/sub-admins/${editing.id}`, body, auth());
                toast.success('Sub-admin updated');
            } else {
                await axios.post(`${API}/admin/sub-admins`, {
                    name: formData.name, email: formData.email, password: formData.password, permissions: formData.permissions,
                }, auth());
                toast.success('Sub-admin created. They can sign in at the normal login page.');
            }
            setDialogOpen(false);
            fetchSubAdmins();
        } catch (error) {
            const d = error.response?.data?.detail;
            toast.error(Array.isArray(d) ? (d[0]?.msg || 'Please check the form') : (d || 'Could not save'));
        } finally {
            setSaving(false);
        }
    };

    const deleteSubAdmin = async (admin) => {
        if (!window.confirm(`Delete sub-admin ${admin.name}? They will not be able to sign in any more.`)) return;
        try {
            await axios.delete(`${API}/admin/sub-admins/${admin.id}`, auth());
            toast.success('Sub-admin deleted');
            fetchSubAdmins();
        } catch (error) {
            toast.error(error.response?.data?.detail || 'Failed to delete sub-admin');
        }
    };

    const togglePermission = (permId) => {
        setFormData((prev) => ({
            ...prev,
            permissions: prev.permissions.includes(permId)
                ? prev.permissions.filter((p) => p !== permId)
                : [...prev.permissions, permId],
        }));
    };

    return (
        <div className="p-4 sm:p-6 space-y-4" data-testid="sub-admin-management">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Sub-admins</h1>
                    <p className="text-stone-500 mt-1 text-sm">Give team members access only to the sections they need. Settings, keys and sub-admins stay with you.</p>
                </div>
                <Button onClick={openCreate} data-testid="add-sub-admin">
                    <Plus className="h-4 w-4 mr-2" /> Add sub-admin
                </Button>
            </div>

            {loading ? (
                <div className="space-y-3">
                    {[1, 2].map((i) => <div key={i} className="bg-white rounded-xl h-20 animate-pulse" />)}
                </div>
            ) : subAdmins.length === 0 ? (
                <Card className="text-center py-12">
                    <CardContent>
                        <Shield className="h-16 w-16 mx-auto mb-4 text-stone-300" />
                        <h3 className="text-lg font-bold text-stone-900 mb-2">No sub-admins yet</h3>
                        <p className="text-stone-500 mb-4">Create a sub-admin and tick what they can manage.</p>
                        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" /> Create first sub-admin</Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-3">
                    {subAdmins.map((admin) => (
                        <div key={admin.id} className="bg-white rounded-xl p-4 border border-stone-100" data-testid="sub-admin-row">
                            <div className="flex items-start gap-3">
                                <div className="w-12 h-12 bg-stone-900 rounded-full flex items-center justify-center text-white font-bold shrink-0">
                                    {admin.name?.charAt(0) || 'A'}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="font-medium truncate">
                                            {admin.name}
                                            {admin.is_active === false && <Badge variant="outline" className="ml-2 text-xs text-red-600 border-red-200">Blocked</Badge>}
                                        </h3>
                                        <div className="flex shrink-0">
                                            <Button variant="ghost" size="icon" onClick={() => openEdit(admin)} aria-label="Edit">
                                                <Pencil className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-600 hover:bg-red-50"
                                                onClick={() => deleteSubAdmin(admin)} aria-label="Delete">
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                    <p className="text-sm text-stone-500 truncate">{admin.email}</p>
                                    <div className="flex flex-wrap gap-1 mt-2">
                                        {(admin.permissions || []).length === 0
                                            ? <span className="text-xs text-stone-400">No access yet</span>
                                            : admin.permissions.map((perm) => (
                                                <Badge key={perm} variant="secondary" className="text-xs">{LABEL[perm] || perm}</Badge>
                                            ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-w-md max-h-[92vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editing ? 'Edit sub-admin' : 'Create sub-admin'}</DialogTitle>
                        <DialogDescription>{editing ? editing.email : 'They sign in at the normal login page with this email and password.'}</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={save} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="sa-name">Full name</Label>
                            <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                                <Input id="sa-name" value={formData.name} required minLength={2} className="pl-10"
                                    onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))} placeholder="Full name" />
                            </div>
                        </div>
                        {!editing && (
                            <div className="space-y-2">
                                <Label htmlFor="sa-email">Email</Label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                                    <Input id="sa-email" type="email" value={formData.email} required className="pl-10"
                                        onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))} placeholder="name@gobnb.co.in" />
                                </div>
                            </div>
                        )}
                        <div className="space-y-2">
                            <Label htmlFor="sa-password">{editing ? 'New password (leave empty to keep)' : 'Password'}</Label>
                            <div className="relative">
                                <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                                <Input id="sa-password" type="password" value={formData.password} required={!editing} minLength={8}
                                    autoComplete="new-password" className="pl-10"
                                    onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))} placeholder="At least 8 characters" />
                            </div>
                        </div>
                        {editing && (
                            <div className="flex items-center justify-between rounded-lg border border-stone-200 p-3">
                                <div>
                                    <p className="font-medium text-sm">Can sign in</p>
                                    <p className="text-xs text-stone-500">Turn off to block this sub-admin</p>
                                </div>
                                <Switch checked={formData.is_active} onCheckedChange={(v) => setFormData((p) => ({ ...p, is_active: v }))} />
                            </div>
                        )}
                        <div className="space-y-2">
                            <Label>What can they manage?</Label>
                            <div className="space-y-2">
                                {PERMISSIONS.map((perm) => {
                                    const Icon = perm.icon;
                                    return (
                                        <label key={perm.id} className="flex items-center gap-3 p-3 rounded-lg border border-stone-200 cursor-pointer hover:bg-stone-50">
                                            <Checkbox checked={formData.permissions.includes(perm.id)} onCheckedChange={() => togglePermission(perm.id)}
                                                data-testid={`perm-${perm.id}`} />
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
                            <Button type="submit" className="flex-1" disabled={saving}>
                                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create sub-admin'}
                            </Button>
                            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default SubAdminManagement;
