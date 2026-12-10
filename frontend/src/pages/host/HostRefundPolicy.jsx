import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RefreshCw } from 'lucide-react';

const HostRefundPolicy = () => {
    return (
        <div className="p-6 sm:p-8 space-y-6">
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Refund Policy</h1>
                <p className="text-stone-500 mt-1">Configure your 3-level refund policy</p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Refund Policy Editor</CardTitle>
                </CardHeader>
                <CardContent className="text-center py-12">
                    <RefreshCw className="h-12 w-12 mx-auto mb-4 opacity-20" />
                    <p className="text-stone-500">Refund policy editor coming soon</p>
                    <p className="text-xs text-stone-400 mt-2">Set flexible/moderate/strict cancellation policies</p>
                </CardContent>
            </Card>
        </div>
    );
};

export default HostRefundPolicy;