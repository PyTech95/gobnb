import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { 
    Link2, Check, ExternalLink, AlertCircle, 
    Plus, Trash2, RefreshCw, Calendar
} from 'lucide-react';

const PLATFORMS = [
    { 
        id: 'airbnb', 
        name: 'Airbnb', 
        color: 'bg-red-500', 
        logo: '🏠',
        description: 'Sync with your Airbnb listing',
        icalHelp: 'Go to Airbnb Calendar → Availability Settings → Export Calendar'
    },
    { 
        id: 'goibibo', 
        name: 'Goibibo', 
        color: 'bg-orange-500', 
        logo: '✈️',
        description: 'Connect to Goibibo Extranet',
        icalHelp: 'Go to Extranet → Calendar → Export iCal URL'
    },
    { 
        id: 'booking', 
        name: 'Booking.com', 
        color: 'bg-blue-700', 
        logo: '🏨',
        description: 'Sync with Booking.com',
        icalHelp: 'Go to Extranet → Rates & Availability → Export Calendar'
    },
    { 
        id: 'makemytrip', 
        name: 'MakeMyTrip', 
        color: 'bg-blue-500', 
        logo: '🛫',
        description: 'Connect to MMT Partner Portal',
        icalHelp: 'Go to Partner Portal → Calendar → Export'
    },
];

const Step7OTASync = ({ formData, updateFormData }) => {
    const [enableSync, setEnableSync] = useState(formData.ota_enabled || false);
    const [connections, setConnections] = useState(formData.ota_connections || []);
    const [selectedPlatform, setSelectedPlatform] = useState(null);
    const [icalUrl, setIcalUrl] = useState('');
    const [showAddForm, setShowAddForm] = useState(false);

    const handleEnableChange = (enabled) => {
        setEnableSync(enabled);
        updateFormData({ ota_enabled: enabled });
    };

    const addConnection = () => {
        if (!selectedPlatform || !icalUrl) return;
        
        const newConnection = {
            platform: selectedPlatform,
            ical_url: icalUrl,
            status: 'pending'
        };
        
        const updatedConnections = [...connections, newConnection];
        setConnections(updatedConnections);
        updateFormData({ ota_connections: updatedConnections });
        
        // Reset form
        setSelectedPlatform(null);
        setIcalUrl('');
        setShowAddForm(false);
    };

    const removeConnection = (index) => {
        const updatedConnections = connections.filter((_, i) => i !== index);
        setConnections(updatedConnections);
        updateFormData({ ota_connections: updatedConnections });
    };

    const getPlatformInfo = (platformId) => {
        return PLATFORMS.find(p => p.id === platformId) || {};
    };

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-xl font-bold text-stone-900">Channel Manager</h2>
                <p className="text-stone-500 mt-1">Connect to OTA platforms to sync availability and prevent double bookings</p>
            </div>

            {/* Enable/Disable Toggle */}
            <Card className="overflow-hidden">
                <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                                <Link2 className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <p className="font-medium">Enable OTA Sync</p>
                                <p className="text-sm text-stone-500">Sync calendars with external platforms</p>
                            </div>
                        </div>
                        <Switch 
                            checked={enableSync} 
                            onCheckedChange={handleEnableChange}
                        />
                    </div>
                </CardContent>
            </Card>

            {enableSync && (
                <>
                    {/* Info Box */}
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                        <div className="flex gap-3">
                            <AlertCircle className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                            <div className="text-sm text-blue-800">
                                <p className="font-medium">How it works</p>
                                <p className="mt-1">
                                    Connect your existing OTA listings using iCal URLs. We'll automatically sync 
                                    bookings and block dates to prevent double bookings across all platforms.
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Connected Platforms */}
                    {connections.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="font-medium text-stone-900">Connected Platforms</h3>
                            {connections.map((conn, idx) => {
                                const platform = getPlatformInfo(conn.platform);
                                return (
                                    <Card key={idx} className="overflow-hidden">
                                        <CardContent className="p-4">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-12 h-12 ${platform.color} rounded-xl flex items-center justify-center text-2xl`}>
                                                    {platform.logo}
                                                </div>
                                                <div className="flex-1">
                                                    <p className="font-medium">{platform.name}</p>
                                                    <p className="text-xs text-stone-500 truncate max-w-[200px]">
                                                        {conn.ical_url}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <Badge className="bg-green-100 text-green-700">
                                                        <Check className="h-3 w-3 mr-1" />
                                                        Ready
                                                    </Badge>
                                                    <Button 
                                                        variant="ghost" 
                                                        size="icon"
                                                        className="text-red-500 hover:text-red-600 hover:bg-red-50"
                                                        onClick={() => removeConnection(idx)}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>
                    )}

                    {/* Add Platform Form */}
                    {showAddForm ? (
                        <Card className="overflow-hidden border-primary/30">
                            <CardContent className="p-4 space-y-4">
                                <h3 className="font-medium">Add OTA Connection</h3>
                                
                                {/* Platform Selection */}
                                <div className="space-y-2">
                                    <Label>Select Platform</Label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {PLATFORMS.map(platform => (
                                            <button
                                                key={platform.id}
                                                type="button"
                                                onClick={() => setSelectedPlatform(platform.id)}
                                                className={`p-3 rounded-xl border-2 text-left transition-all ${
                                                    selectedPlatform === platform.id 
                                                        ? 'border-primary bg-primary/5' 
                                                        : 'border-stone-200 hover:border-stone-300'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xl">{platform.logo}</span>
                                                    <span className="font-medium text-sm">{platform.name}</span>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* iCal URL Input */}
                                {selectedPlatform && (
                                    <div className="space-y-2">
                                        <Label>iCal Calendar URL</Label>
                                        <Input
                                            value={icalUrl}
                                            onChange={(e) => setIcalUrl(e.target.value)}
                                            placeholder="https://platform.com/calendar/export.ics"
                                        />
                                        <p className="text-xs text-stone-500">
                                            {getPlatformInfo(selectedPlatform).icalHelp}
                                        </p>
                                    </div>
                                )}

                                {/* Actions */}
                                <div className="flex gap-2">
                                    <Button 
                                        type="button"
                                        onClick={addConnection}
                                        disabled={!selectedPlatform || !icalUrl}
                                        className="flex-1"
                                    >
                                        <Link2 className="h-4 w-4 mr-2" />
                                        Connect
                                    </Button>
                                    <Button 
                                        type="button"
                                        variant="outline" 
                                        onClick={() => {
                                            setShowAddForm(false);
                                            setSelectedPlatform(null);
                                            setIcalUrl('');
                                        }}
                                    >
                                        Cancel
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        <Button 
                            type="button"
                            variant="outline" 
                            className="w-full h-12 border-dashed"
                            onClick={() => setShowAddForm(true)}
                        >
                            <Plus className="h-5 w-5 mr-2" />
                            Add OTA Platform
                        </Button>
                    )}

                    {/* Skip Info */}
                    <p className="text-center text-sm text-stone-500">
                        You can also set this up later from your property settings
                    </p>
                </>
            )}
        </div>
    );
};

export default Step7OTASync;
