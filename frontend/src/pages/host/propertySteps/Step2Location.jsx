import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MapPin } from 'lucide-react';

const Step2Location = ({ formData, updateFormData }) => {
    return (
        <div className="space-y-6">
            <div>
                <Label>Full Address *</Label>
                <Input 
                    placeholder="Street address, building name, floor"
                    value={formData.address}
                    onChange={(e) => updateFormData({ address: e.target.value })}
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label>City *</Label>
                    <Input 
                        placeholder="e.g., Mumbai"
                        value={formData.city}
                        onChange={(e) => updateFormData({ city: e.target.value })}
                    />
                </div>
                <div>
                    <Label>State *</Label>
                    <Input 
                        placeholder="e.g., Maharashtra"
                        value={formData.state}
                        onChange={(e) => updateFormData({ state: e.target.value })}
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label>Pincode *</Label>
                    <Input 
                        placeholder="e.g., 400001"
                        value={formData.pincode}
                        onChange={(e) => updateFormData({ pincode: e.target.value })}
                    />
                </div>
                <div>
                    <Label>Country *</Label>
                    <Input 
                        value={formData.country}
                        onChange={(e) => updateFormData({ country: e.target.value })}
                    />
                </div>
            </div>

            <div>
                <Label>Landmark (Optional)</Label>
                <Input 
                    placeholder="e.g., Near Beach Road"
                    value={formData.landmark}
                    onChange={(e) => updateFormData({ landmark: e.target.value })}
                />
            </div>

            <div>
                <Label className="mb-2 block">Set Location on Map *</Label>
                <div className="border-2 border-dashed border-stone-300 rounded-lg p-8 text-center bg-stone-50">
                    <MapPin className="h-12 w-12 mx-auto mb-3 text-stone-400" />
                    <p className="text-sm text-stone-600 mb-2">Interactive map will appear here</p>
                    <p className="text-xs text-stone-500">Drag pin to set exact location</p>
                    <div className="mt-4 grid grid-cols-2 gap-4 max-w-md mx-auto">
                        <div>
                            <Label className="text-xs">Latitude</Label>
                            <Input 
                                type="number"
                                step="any"
                                placeholder="19.0760"
                                value={formData.latitude}
                                onChange={(e) => updateFormData({ latitude: e.target.value })}
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Longitude</Label>
                            <Input 
                                type="number"
                                step="any"
                                placeholder="72.8777"
                                value={formData.longitude}
                                onChange={(e) => updateFormData({ longitude: e.target.value })}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Step2Location;