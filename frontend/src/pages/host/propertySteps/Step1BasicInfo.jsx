import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';

const Step1BasicInfo = ({ formData, updateFormData }) => {
    const amenitiesList = [
        'WiFi', 'Parking', 'Kitchen', 'AC', 'Heater', 'Washing Machine',
        'Swimming Pool', 'CCTV', 'Power Backup', 'Pet Friendly',
        'Breakfast Included', 'Iron', 'Hair Dryer', 'TV', 'Workspace'
    ];

    const bedTypes = ['Single', 'Double', 'Queen', 'King', 'Sofa Bed', 'Bunk Bed'];

    const handleAmenityChange = (amenity, checked) => {
        const updated = checked 
            ? [...formData.amenities, amenity]
            : formData.amenities.filter(a => a !== amenity);
        updateFormData({ amenities: updated });
    };

    return (
        <div className="space-y-6">
            <div>
                <Label>Property Title *</Label>
                <Input 
                    placeholder="e.g., Cozy Beachfront Villa in Goa"
                    value={formData.title}
                    onChange={(e) => updateFormData({ title: e.target.value })}
                    className={formData.title.length > 0 && formData.title.length < 3 ? 'border-red-400' : ''}
                />
                {formData.title.length > 0 && formData.title.length < 3 && (
                    <p className="text-xs text-red-500 mt-1">Title must be at least 3 characters</p>
                )}
            </div>

            <div>
                <Label>Category *</Label>
                <select 
                    value={formData.property_type}
                    onChange={(e) => updateFormData({ property_type: e.target.value })}
                    className="w-full h-10 px-3 rounded-md border border-stone-200"
                >
                    <option value="Villa">Villa</option>
                    <option value="Homestay">Homestay</option>
                    <option value="Apartment">Apartment</option>
                    <option value="Studio">Studio</option>
                    <option value="Dorm">Dorm</option>
                    <option value="Private Room">Private Room</option>
                    <option value="Shared Room">Shared Room</option>
                </select>
            </div>

            <div>
                <Label>Description * (Min 20 characters)</Label>
                <Textarea 
                    placeholder="Describe your property in detail..."
                    value={formData.description}
                    onChange={(e) => updateFormData({ description: e.target.value })}
                    rows={4}
                    className={formData.description.length > 0 && formData.description.length < 20 ? 'border-red-400' : ''}
                />
                <p className={`text-xs mt-1 ${formData.description.length > 0 && formData.description.length < 20 ? 'text-red-500' : 'text-stone-500'}`}>
                    {formData.description.length} / 20 minimum {formData.description.length >= 20 && '✓'}
                </p>
            </div>

            <div className="grid grid-cols-3 gap-4">
                <div>
                    <Label>Max Guests *</Label>
                    <Input 
                        type="number"
                        min="1"
                        value={formData.max_guests}
                        onChange={(e) => updateFormData({ max_guests: parseInt(e.target.value) || 0 })}
                    />
                </div>
                <div>
                    <Label>Bedrooms *</Label>
                    <Input 
                        type="number"
                        min="0"
                        value={formData.bedrooms}
                        onChange={(e) => updateFormData({ bedrooms: parseInt(e.target.value) || 0 })}
                    />
                </div>
                <div>
                    <Label>Bathrooms *</Label>
                    <Input 
                        type="number"
                        min="1"
                        value={formData.bathrooms}
                        onChange={(e) => updateFormData({ bathrooms: e.target.value })}
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                    <Label>Balconies</Label>
                    <Input 
                        type="number"
                        min="0"
                        placeholder="Number of balconies"
                        value={formData.balconies || ''}
                        onChange={(e) => updateFormData({ balconies: e.target.value })}
                    />
                </div>
                <div>
                    <Label>Floor Number *</Label>
                    <Input 
                        type="number"
                        min="0"
                        placeholder="e.g., 3"
                        value={formData.floor_number || ''}
                        onChange={(e) => updateFormData({ floor_number: e.target.value })}
                    />
                </div>
                <div>
                    <Label>Lift Available *</Label>
                    <select 
                        value={formData.lift_available || 'no'}
                        onChange={(e) => updateFormData({ lift_available: e.target.value })}
                        className="w-full h-10 px-3 rounded-md border border-stone-200"
                    >
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                        <option value="na">N/A (Ground Floor)</option>
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label>Kitchen *</Label>
                    <select 
                        value={formData.kitchen_type || 'shared'}
                        onChange={(e) => updateFormData({ kitchen_type: e.target.value })}
                        className="w-full h-10 px-3 rounded-md border border-stone-200"
                    >
                        <option value="private">Private Kitchen</option>
                        <option value="shared">Shared Kitchen</option>
                        <option value="none">No Kitchen Access</option>
                    </select>
                </div>
                <div className="flex items-center space-x-6 pt-6">
                    <div className="flex items-center space-x-2">
                        <Checkbox 
                            id="terrace"
                            checked={formData.has_terrace || false}
                            onCheckedChange={(checked) => updateFormData({ has_terrace: checked })}
                        />
                        <label htmlFor="terrace" className="text-sm cursor-pointer">Has Terrace</label>
                    </div>
                    <div className="flex items-center space-x-2">
                        <Checkbox 
                            id="parking"
                            checked={formData.has_parking || false}
                            onCheckedChange={(checked) => updateFormData({ has_parking: checked })}
                        />
                        <label htmlFor="parking" className="text-sm cursor-pointer">Parking Available</label>
                    </div>
                </div>
            </div>

            <div>
                <div className="flex items-center justify-between mb-3">
                    <Label>Amenities * (Select at least 1)</Label>
                    <button
                        type="button"
                        onClick={() => {
                            const essentials = ['WiFi', 'Kitchen', 'AC', 'Parking'];
                            const newAmenities = [...new Set([...formData.amenities, ...essentials])];
                            updateFormData({ amenities: newAmenities });
                        }}
                        className="text-xs text-primary hover:underline"
                    >
                        + Quick Select Essentials
                    </button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {amenitiesList.map(amenity => (
                        <div key={amenity} className="flex items-center space-x-2">
                            <Checkbox 
                                id={amenity}
                                checked={formData.amenities.includes(amenity)}
                                onCheckedChange={(checked) => handleAmenityChange(amenity, checked)}
                            />
                            <label htmlFor={amenity} className="text-sm cursor-pointer">{amenity}</label>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default Step1BasicInfo;