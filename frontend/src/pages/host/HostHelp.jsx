import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { HelpCircle } from 'lucide-react';

const HostHelp = () => {
    return (
        <div className="p-6 sm:p-8 space-y-6">
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Help & Resources</h1>
                <p className="text-stone-500 mt-1">Get help and learn best practices</p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Help Center</CardTitle>
                </CardHeader>
                <CardContent className="text-center py-12">
                    <HelpCircle className="h-12 w-12 mx-auto mb-4 opacity-20" />
                    <p className="text-stone-500">Help center coming soon</p>
                    <p className="text-xs text-stone-400 mt-2">FAQs, best practices, emergency support</p>
                </CardContent>
            </Card>
        </div>
    );
};

export default HostHelp;