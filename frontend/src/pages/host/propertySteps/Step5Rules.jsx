import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import StayOptionsFields from '@/components/host/StayOptionsFields';

const Step5Rules = ({ formData, updateFormData }) => {
    const safetyFeatures = [
        'Fire Extinguisher', 'First Aid Box', 'Emergency Exit',
        'CCTV', 'Security Guard', 'Smoke Detector'
    ];

    const handleSafetyFeature = (feature, checked) => {
        const updated = checked 
            ? [...formData.safety_features, feature]
            : formData.safety_features.filter(f => f !== feature);
        updateFormData({ safety_features: updated });
    };

    return (
        <div className="space-y-6">
            <div>
                <h4 className="font-bold text-stone-900 mb-3">Check-in / Check-out</h4>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <Label>Check-in Time *</Label>
                        <Input 
                            type="time"
                            value={formData.check_in_time}
                            onChange={(e) => updateFormData({ check_in_time: e.target.value })}
                        />
                    </div>
                    <div>
                        <Label>Check-out Time *</Label>
                        <Input 
                            type="time"
                            value={formData.check_out_time}
                            onChange={(e) => updateFormData({ check_out_time: e.target.value })}
                        />
                    </div>
                </div>
            </div>

            <div>
                <h4 className="font-bold text-stone-900 mb-3">House Rules</h4>
                <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center space-x-2">
                        <Checkbox 
                            id="smoking"
                            checked={formData.smoking_allowed}
                            onCheckedChange={(checked) => updateFormData({ smoking_allowed: checked })}
                        />
                        <label htmlFor="smoking" className="text-sm cursor-pointer">Smoking Allowed</label>
                    </div>
                    <div className="flex items-center space-x-2">
                        <Checkbox 
                            id="pets"
                            checked={formData.pets_allowed}
                            onCheckedChange={(checked) => updateFormData({ pets_allowed: checked })}
                        />
                        <label htmlFor="pets" className="text-sm cursor-pointer">Pets Allowed</label>
                    </div>
                    <div className="flex items-center space-x-2">
                        <Checkbox 
                            id="parties"
                            checked={formData.parties_allowed}
                            onCheckedChange={(checked) => updateFormData({ parties_allowed: checked })}
                        />
                        <label htmlFor="parties" className="text-sm cursor-pointer">Parties Allowed</label>
                    </div>
                    <div className="flex items-center space-x-2">
                        <Checkbox 
                            id="children"
                            checked={formData.child_friendly}
                            onCheckedChange={(checked) => updateFormData({ child_friendly: checked })}
                        />
                        <label htmlFor="children" className="text-sm cursor-pointer">Child Friendly</label>
                    </div>
                    <div className="flex items-center space-x-2">
                        <Checkbox
                            id="couple"
                            checked={!!formData.couple_friendly}
                            onCheckedChange={(checked) => updateFormData({ couple_friendly: checked })}
                            data-testid="rule-couple-friendly"
                        />
                        <label htmlFor="couple" className="text-sm cursor-pointer">Couple Friendly (unmarried couples welcome)</label>
                    </div>
                    <div className="flex items-center space-x-2">
                        <Checkbox
                            id="localid"
                            checked={!!formData.local_id_accepted}
                            onCheckedChange={(checked) => updateFormData({ local_id_accepted: checked })}
                            data-testid="rule-local-id"
                        />
                        <label htmlFor="localid" className="text-sm cursor-pointer">Local ID Accepted (guests from the same city)</label>
                    </div>
                </div>
            </div>

            <div>
                <Label className="text-base font-semibold">Payment & day use</Label>
                <div className="mt-3">
                    <StayOptionsFields value={formData} onChange={updateFormData} basePrice={formData.price_per_night || formData.base_price} />
                </div>
            </div>

            <div>
                <Label>Additional Rules (Optional)</Label>
                <Textarea 
                    placeholder="e.g., No loud music after 10 PM, Shoes off inside..."
                    value={formData.additional_rules}
                    onChange={(e) => updateFormData({ additional_rules: e.target.value })}
                    rows={3}
                />
            </div>

            <div>
                <h4 className="font-bold text-stone-900 mb-3">Safety Features</h4>
                <div className="grid grid-cols-2 gap-3">
                    {safetyFeatures.map(feature => (
                        <div key={feature} className="flex items-center space-x-2">
                            <Checkbox 
                                id={feature}
                                checked={formData.safety_features.includes(feature)}
                                onCheckedChange={(checked) => handleSafetyFeature(feature, checked)}
                            />
                            <label htmlFor={feature} className="text-sm cursor-pointer">{feature}</label>
                        </div>
                    ))}
                </div>
            </div>

            <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                <h4 className="font-bold text-blue-900 mb-2">Cancellation Policy</h4>
                <p className="text-sm text-blue-800">
                    Your refund policy can be configured after property approval in the Host Dashboard.
                </p>
            </div>
        </div>
    );
};

export default Step5Rules;