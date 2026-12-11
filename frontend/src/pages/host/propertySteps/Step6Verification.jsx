import React from 'react';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import HostDocuments from '../../../components/host/HostDocuments';

const Step6Verification = ({ formData, updateFormData }) => {
    return (
        <div className="space-y-6">
            <HostDocuments />
            <p className="text-xs text-stone-500">You can also upload documents later from Host dashboard → Verification. Listings go live after the GoBnB team approves them.</p>

            <div className="border-t pt-6 space-y-4">
                <div className="flex items-start space-x-3">
                    <Checkbox 
                        id="confirm-ownership"
                        checked={formData.confirmation_checked}
                        onCheckedChange={(checked) => updateFormData({ confirmation_checked: checked })}
                    />
                    <label htmlFor="confirm-ownership" className="text-sm cursor-pointer leading-relaxed">
                        I confirm this property belongs to me or I have legal authority to list it.
                    </label>
                </div>
                <div className="flex items-start space-x-3">
                    <Checkbox 
                        id="confirm-accuracy"
                        checked={formData.accuracy_checked}
                        onCheckedChange={(checked) => updateFormData({ accuracy_checked: checked })}
                    />
                    <label htmlFor="confirm-accuracy" className="text-sm cursor-pointer leading-relaxed">
                        All information provided is accurate and complete. *
                    </label>
                </div>
            </div>
        </div>
    );
};

export default Step6Verification;