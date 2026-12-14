import React, { useCallback, useRef } from 'react';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import HostDocuments, { REQUIRED_DOC_TYPES } from '../../../components/host/HostDocuments';

const Step6Verification = ({ formData, updateFormData }) => {
    // Tell the wizard which documents are uploaded (any status except "Please re-upload").
    const updateRef = useRef(updateFormData);
    updateRef.current = updateFormData;
    const onDocs = useCallback((data) => {
        const ok = (data?.items || []).filter((d) => d.status !== 'rejected').map((d) => d.doc_type);
        updateRef.current({ uploaded_doc_types: Array.from(new Set(ok)) });
    }, []);
    const missing = REQUIRED_DOC_TYPES.filter((t) => !(formData.uploaded_doc_types || []).includes(t)).length;
    return (
        <div className="space-y-6">
            <HostDocuments onChange={onDocs} />
            <p className={`text-xs ${missing ? 'text-amber-700' : 'text-stone-500'}`} data-testid="docs-required-note">
                {missing
                    ? `Photo ID, address proof and property ownership proof are required (${missing} still to upload). Business registration is needed only for hotels.`
                    : 'All required documents are uploaded. Your listing goes live after the GoBnB team approves it.'}
            </p>

            <div className="border-t pt-6 space-y-4">
                <div className="flex items-start space-x-3">
                    <Checkbox 
                        id="confirm-ownership"
                        checked={formData.confirmation_checked}
                        onCheckedChange={(checked) => updateFormData({ confirmation_checked: checked })}
                    />
                    <label htmlFor="confirm-ownership" className="text-sm cursor-pointer leading-relaxed">
                        I confirm this property belongs to me or I have legal authority to list it. *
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