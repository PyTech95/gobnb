import React from 'react';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Upload, FileText, AlertCircle } from 'lucide-react';

const Step6Verification = ({ formData, updateFormData }) => {
    const handleFileUpload = (field, e) => {
        const file = e.target.files[0];
        if (file) {
            updateFormData({ [field]: file.name });
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-blue-50 p-4 rounded-lg border border-blue-200 flex gap-3">
                <AlertCircle className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                <div className="text-sm text-blue-800">
                    <p className="font-bold mb-1">Document Verification (Optional)</p>
                    <p>Document upload feature coming soon. For now, please confirm the checkboxes below to proceed.</p>
                </div>
            </div>

            <div>
                <Label className="mb-2 block">Owner ID Proof (Coming Soon)</Label>
                <div className="border-2 border-dashed border-stone-300 rounded-lg p-6 text-center hover:border-primary transition-colors">
                    <input 
                        type="file" 
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => handleFileUpload('owner_id_proof', e)}
                        className="hidden"
                        id="id-proof"
                    />
                    <label htmlFor="id-proof" className="cursor-pointer">
                        <FileText className="h-10 w-10 mx-auto mb-2 text-stone-400" />
                        <p className="text-sm font-medium text-stone-700">
                            {formData.owner_id_proof || 'Click to upload ID proof'}
                        </p>
                        <p className="text-xs text-stone-500 mt-1">PDF, JPG, PNG up to 5MB</p>
                    </label>
                </div>
            </div>

            <div>
                <Label className="mb-2 block">Address Proof (Optional)</Label>
                <div className="border-2 border-dashed border-stone-300 rounded-lg p-6 text-center hover:border-primary transition-colors">
                    <input 
                        type="file" 
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => handleFileUpload('address_proof', e)}
                        className="hidden"
                        id="address-proof"
                    />
                    <label htmlFor="address-proof" className="cursor-pointer">
                        <FileText className="h-10 w-10 mx-auto mb-2 text-stone-400" />
                        <p className="text-sm font-medium text-stone-700">
                            {formData.address_proof || 'Click to upload address proof'}
                        </p>
                        <p className="text-xs text-stone-500 mt-1">Utility bill, bank statement</p>
                    </label>
                </div>
            </div>

            <div>
                <Label className="mb-2 block">Property Ownership Proof (Coming Soon)</Label>
                <div className="border-2 border-dashed border-stone-300 rounded-lg p-6 text-center hover:border-primary transition-colors">
                    <input 
                        type="file" 
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => handleFileUpload('ownership_proof', e)}
                        className="hidden"
                        id="ownership-proof"
                    />
                    <label htmlFor="ownership-proof" className="cursor-pointer">
                        <FileText className="h-10 w-10 mx-auto mb-2 text-stone-400" />
                        <p className="text-sm font-medium text-stone-700">
                            {formData.ownership_proof || 'Click to upload ownership proof'}
                        </p>
                        <p className="text-xs text-stone-500 mt-1">PDF, JPG, PNG up to 5MB</p>
                    </label>
                </div>
            </div>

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