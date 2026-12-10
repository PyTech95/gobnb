import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Bell } from 'lucide-react';

const NotificationTemplates = () => {
    return (
        <div className="p-6 sm:p-8 space-y-6">
            <div>
                <h1 className="text-3xl font-serif font-bold text-stone-900">Notification Templates</h1>
                <p className="text-stone-500 mt-1">Manage email, SMS, and push notification templates</p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Templates</CardTitle>
                </CardHeader>
                <CardContent className="text-center py-12">
                    <Bell className="h-12 w-12 mx-auto mb-4 opacity-20" />
                    <p className="text-stone-500">Notification template manager coming soon</p>
                </CardContent>
            </Card>
        </div>
    );
};

export default NotificationTemplates;