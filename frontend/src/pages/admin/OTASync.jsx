import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RefreshCw } from 'lucide-react';

const OTASync = () => {
    return (
        <div className="p-6 sm:p-8 space-y-6">
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">OTA Sync / Channel Manager</h1>
                <p className="text-stone-500 mt-1">Manage external platform integrations</p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>OTA Platforms</CardTitle>
                </CardHeader>
                <CardContent className="text-center py-12">
                    <RefreshCw className="h-12 w-12 mx-auto mb-4 opacity-20" />
                    <p className="text-stone-500">OTA sync management interface coming soon</p>
                </CardContent>
            </Card>
        </div>
    );
};

export default OTASync;