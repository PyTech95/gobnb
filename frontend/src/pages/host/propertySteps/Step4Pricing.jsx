import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DollarSign } from 'lucide-react';

const Step4Pricing = ({ formData, updateFormData }) => {
    return (
        <div className="space-y-6">
            <div className="bg-primary/5 p-4 rounded-lg">
                <h4 className="font-bold text-stone-900 mb-2">Base Pricing</h4>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <Label>Price per Night * (₹)</Label>
                        <Input 
                            type="number"
                            min="0"
                            placeholder="e.g., 5000"
                            value={formData.price_per_night}
                            onChange={(e) => updateFormData({ price_per_night: e.target.value })}
                        />
                    </div>
                    <div>
                        <Label>Weekend Price (Optional) (₹)</Label>
                        <Input 
                            type="number"
                            min="0"
                            placeholder="e.g., 6000"
                            value={formData.weekend_price}
                            onChange={(e) => updateFormData({ weekend_price: e.target.value })}
                        />
                    </div>
                </div>
            </div>

            <div>
                <h4 className="font-bold text-stone-900 mb-3">Additional Charges</h4>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <Label>Cleaning Fee (₹)</Label>
                        <Input 
                            type="number"
                            min="0"
                            placeholder="e.g., 500"
                            value={formData.cleaning_fee}
                            onChange={(e) => updateFormData({ cleaning_fee: e.target.value })}
                        />
                    </div>
                    <div>
                        <Label>Extra Guest Charge (₹/guest)</Label>
                        <Input 
                            type="number"
                            min="0"
                            placeholder="e.g., 300"
                            value={formData.extra_guest_charge}
                            onChange={(e) => updateFormData({ extra_guest_charge: e.target.value })}
                        />
                    </div>
                </div>
            </div>

            <div>
                <h4 className="font-bold text-stone-900 mb-3">Discounts</h4>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <Label>Weekly Stay Discount (%)</Label>
                        <Input 
                            type="number"
                            min="0"
                            max="100"
                            placeholder="e.g., 10"
                            value={formData.weekly_discount}
                            onChange={(e) => updateFormData({ weekly_discount: e.target.value })}
                        />
                    </div>
                    <div>
                        <Label>Monthly Stay Discount (%)</Label>
                        <Input 
                            type="number"
                            min="0"
                            max="100"
                            placeholder="e.g., 20"
                            value={formData.monthly_discount}
                            onChange={(e) => updateFormData({ monthly_discount: e.target.value })}
                        />
                    </div>
                </div>
            </div>

            <div className="bg-stone-50 p-4 rounded-lg">
                <h4 className="font-bold text-stone-900 mb-2">Pricing Summary</h4>
                <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                        <span>Base Price (per night):</span>
                        <span className="font-bold">₹{formData.price_per_night || 0}</span>
                    </div>
                    {formData.cleaning_fee && (
                        <div className="flex justify-between">
                            <span>Cleaning Fee:</span>
                            <span>₹{formData.cleaning_fee}</span>
                        </div>
                    )}
                    <div className="flex justify-between text-xs text-stone-500">
                        <span>GoBnB commission:</span>
                        <span className="font-semibold text-emerald-700">0% · ₹0</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t">
                        <span className="font-bold">Your Earnings (per night):</span>
                        <span className="font-bold text-green-600">₹{Number(formData.price_per_night || 0).toFixed(2)} (100%)</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Step4Pricing;