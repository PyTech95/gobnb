import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Shield } from 'lucide-react';

const SubAdminRoles = () => {
    return (
        <div className="p-6 sm:p-8 space-y-6">
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Sub-Admin & Role Management</h1>
                <p className="text-stone-500 mt-1">Create and manage sub-administrators</p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Sub-Administrators</CardTitle>
                </CardHeader>
                <CardContent className="text-center py-12">
                    <Shield className="h-12 w-12 mx-auto mb-4 opacity-20" />
                    <p className="text-stone-500">Sub-admin management interface coming soon</p>
                </CardContent>
            </Card>
        </div>
    );
};

export default SubAdminRoles;