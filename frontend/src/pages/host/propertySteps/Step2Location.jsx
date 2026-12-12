import React, { useState } from 'react';
import { useSuggestions } from '../../../components/search/SmartSearch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MapPin } from 'lucide-react';

const Step2Location = ({ formData, updateFormData }) => {
    const [cityOpen, setCityOpen] = useState(false);
    const { items } = useSuggestions(formData.city || '', cityOpen);
    const cities = items.filter((c) => c.type === 'city');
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
                <div className="relative">
                    <Label>City / destination *</Label>
                    <Input 
                        placeholder="Start typing, e.g. Shi… for Shimla"
                        value={formData.city}
                        autoComplete="off"
                        data-testid="host-city-input"
                        onFocus={() => setCityOpen(true)}
                        onBlur={() => setTimeout(() => setCityOpen(false), 150)}
                        onChange={(e) => { updateFormData({ city: e.target.value }); setCityOpen(true); }}
                    />
                    {cityOpen && cities.length > 0 && (
                        <ul className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-xl py-1" data-testid="host-city-suggest">
                            {cities.map((c) => (
                                <li key={c.label}>
                                    <button type="button" onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => { updateFormData({ city: c.label, ...(c.state && c.state !== c.label ? { state: c.state } : {}) }); setCityOpen(false); }}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-stone-50">
                                        <MapPin className="h-4 w-4 text-primary shrink-0" />
                                        <span className="font-medium">{c.label}</span>
                                        <span className="text-stone-500 truncate">{c.state && c.state !== c.label ? c.state : ''}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <p className="text-xs text-stone-500 mt-1">Pick from the list so guests searching this place find you.</p>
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
                        inputMode="numeric"
                        maxLength={6}
                        value={formData.pincode}
                        onChange={(e) => updateFormData({ pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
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