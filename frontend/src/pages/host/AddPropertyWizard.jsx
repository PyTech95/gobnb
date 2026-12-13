import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { toast } from 'sonner';

// Import step components
import Step1BasicInfo from './propertySteps/Step1BasicInfo';
import Step2Location from './propertySteps/Step2Location';
import Step3Photos from './propertySteps/Step3Photos';
import Step4Pricing from './propertySteps/Step4Pricing';
import Step5Rules from './propertySteps/Step5Rules';
import Step6Verification from './propertySteps/Step6Verification';
import { REQUIRED_DOC_TYPES } from '../../components/host/HostDocuments';

const DOC_NAMES = { id_proof: 'Government photo ID', address_proof: 'Address proof', ownership_proof: 'Property ownership proof' };
import Step7OTASync from './propertySteps/Step7OTASync';
import Step0Import from './propertySteps/Step0Import';
import { api } from '../../lib/api';
import { track } from '../../lib/analytics';
import SuccessPage from './propertySteps/SuccessPage';
import { BACKEND_URL } from '../../lib/config';
import { handleSessionExpired } from '../../lib/api';

// Both coordinates, valid, or nothing (the map pin is optional).
const geoPoint = (lat, lng) => {
    const a = parseFloat(lat), b = parseFloat(lng);
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return null;
    return { latitude: a, longitude: b };
};

const AddPropertyWizard = ({ onClose, onSuccess, editProperty = null }) => {
    const [currentStep, setCurrentStep] = useState(1);
    const isEditMode = !!editProperty;
    
    const [formData, setFormData] = useState(editProperty ? {
        // Pre-fill with existing property data
        title: editProperty.title || '',
        property_type: editProperty.property_type || 'Homestay',
        description: editProperty.description || '',
        max_guests: editProperty.max_guests || '',
        bedrooms: editProperty.bedrooms || '',
        bathrooms: editProperty.bathrooms || '',
        balconies: editProperty.balconies || '',
        floor_number: editProperty.floor_number || '',
        lift_available: editProperty.lift_available || 'no',
        kitchen_type: editProperty.kitchen_type || 'shared',
        has_terrace: editProperty.has_terrace || false,
        has_parking: editProperty.has_parking || false,
        bed_types: editProperty.bed_types || [],
        amenities: editProperty.amenities || [],
        address: editProperty.address || '',
        city: editProperty.city || '',
        state: editProperty.state || '',
        pincode: editProperty.pincode || '',
        country: 'India',
        latitude: editProperty.latitude ?? '',
        longitude: editProperty.longitude ?? '',
        landmark: editProperty.landmark || '',
        images: editProperty.images || [],
        cover_image_index: 0,
        video_url: '',
        price_per_night: editProperty.price_per_night || '',
        weekend_price: editProperty.weekend_price || '',
        cleaning_fee: '',
        extra_guest_charge: '',
        seasonal_pricing: [],
        weekly_discount: editProperty.weekly_discount ?? '',
        monthly_discount: editProperty.monthly_discount ?? '',
        ai_pricing: !!editProperty.ai_pricing,
        ai_min_price: editProperty.ai_min_price ?? '',
        ai_max_price: editProperty.ai_max_price ?? '',
        _edit_id: editProperty.id || editProperty._id || '',
        _edit_location: editProperty.location || '',
        // Keep the saved house rules when editing (they used to reset to defaults)
        check_in_time: editProperty.check_in_time || '14:00',
        check_out_time: editProperty.check_out_time || '11:00',
        smoking_allowed: !!editProperty.smoking_allowed,
        pets_allowed: !!editProperty.pets_allowed,
        parties_allowed: !!editProperty.parties_allowed,
        child_friendly: editProperty.child_friendly !== false,
        couple_friendly: !!editProperty.couple_friendly,
        local_id_accepted: !!editProperty.local_id_accepted,
        part_payment: !!editProperty.part_payment,
        day_use: !!editProperty.day_use,
        day_use_price: editProperty.day_use_price || null,
        day_use_hours: editProperty.day_use_hours || '11:00-17:00',
        additional_rules: '',
        safety_features: [],
        owner_id_proof: null,
        address_proof: null,
        ownership_proof: null,
        confirmation_checked: false,
        accuracy_checked: false
    } : {
        // Step 1
        title: '',
        property_type: 'Homestay',
        description: '',
        max_guests: '',
        bedrooms: '',
        bathrooms: '',
        balconies: '',
        floor_number: '',
        lift_available: 'no',
        kitchen_type: 'shared',
        has_terrace: false,
        has_parking: false,
        bed_types: [],
        amenities: [],
        
        // Step 2
        address: '',
        city: '',
        state: '',
        pincode: '',
        country: 'India',
        latitude: '',
        longitude: '',
        landmark: '',
        
        // Step 3
        images: [],
        cover_image_index: 0,
        video_url: '',
        
        // Step 4
        price_per_night: '',
        weekend_price: '',
        cleaning_fee: '',
        extra_guest_charge: '',
        seasonal_pricing: [],
        weekly_discount: '',
        monthly_discount: '',
        ai_pricing: false,
        ai_min_price: '',
        ai_max_price: '',
        
        // Step 5
        check_in_time: '14:00',
        check_out_time: '11:00',
        smoking_allowed: false,
        pets_allowed: false,
        parties_allowed: false,
        child_friendly: true,
        additional_rules: '',
        safety_features: [],
        
        // Step 6
        owner_id_proof: null,
        address_proof: null,
        ownership_proof: null,
        confirmation_checked: false,
        accuracy_checked: false,
        
        // Step 7 - OTA Sync
        ota_enabled: false,
        ota_connections: []
    });
    
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const blankForm = useRef(null);
    if (!blankForm.current) blankForm.current = formData;

    const steps = [
        !isEditMode && { key: 'import', title: 'Import listing', component: Step0Import },
        { key: 'basic', title: 'Basic Information', component: Step1BasicInfo },
        { key: 'location', title: 'Location', component: Step2Location },
        { key: 'photos', title: 'Photos & Media', component: Step3Photos },
        { key: 'pricing', title: 'Pricing & Discounts', component: Step4Pricing },
        { key: 'rules', title: 'Rules & Check-in', component: Step5Rules },
        { key: 'verification', title: 'Verification', component: Step6Verification },
        { key: 'sync', title: 'Calendar Sync', component: Step7OTASync }
    ].filter(Boolean).map((st, i) => ({ ...st, number: i + 1 }));
    const stepKey = steps[currentStep - 1]?.key;
    useEffect(() => { if (!isEditMode) track('host_listing_start'); }, [isEditMode]);

    // Bring back an unfinished listing (e.g. after the session expired and the host signed in again)
    useEffect(() => {
        if (isEditMode) return;
        try {
            const draft = JSON.parse(localStorage.getItem('propertyDraft') || 'null');
            if (draft && (draft.title || (draft.images || []).length)) {
                setFormData((prev) => ({ ...prev, ...draft }));
                toast.info('Your saved listing draft was restored');
            }
        } catch { /* ignore a broken draft */ }
        // eslint-disable-next-line
    }, []);

    // Auto-save draft every 30 seconds
    useEffect(() => {
        const timer = setInterval(() => {
            saveDraft();
        }, 30000);
        return () => clearInterval(timer);
    }, [formData]);

    const saveDraft = () => {
        localStorage.setItem('propertyDraft', JSON.stringify(formData));
        toast.info('Draft saved', { duration: 1000 });
    };

    const handleNext = () => {
        if (validateCurrentStep()) {
            setCurrentStep(prev => Math.min(prev + 1, steps.length));
            saveDraft();
        }
    };

    const handleBack = () => {
        setCurrentStep(prev => Math.max(prev - 1, 1));
    };

    const validateCurrentStep = () => {
        switch(stepKey) {
            case 'import':
                return true;
            case 'basic':
                if (!formData.title || formData.title.length < 3) {
                    toast.error('Property title is required');
                    return false;
                }
                if (!formData.description || formData.description.length < 20) {
                    toast.error('Description must be at least 20 characters');
                    return false;
                }
                if (!formData.max_guests || formData.max_guests < 1) {
                    toast.error('Number of guests is required');
                    return false;
                }
                if (formData.amenities.length === 0) {
                    toast.error('Please select at least one amenity');
                    return false;
                }
                return true;
            case 'location':
                if (!formData.address || !formData.city || !formData.state || !formData.pincode) {
                    toast.error('Address, city, state, and pincode are required');
                    return false;
                }
                if (!/^\d{6}$/.test(String(formData.pincode).trim())) {
                    toast.error('Pincode must be 6 digits');
                    return false;
                }
                // Map pin is optional; if typed by hand it must be a real point
                if ((formData.latitude !== '' || formData.longitude !== '') && !geoPoint(formData.latitude, formData.longitude)) {
                    toast.error('Please set the pin on the map (latitude/longitude look wrong)');
                    return false;
                }
                return true;
            case 'photos':
                if (formData.images.length < 1) {
                    toast.error('Please upload at least 1 photo');
                    return false;
                }
                return true;
            case 'pricing':
                if (!formData.price_per_night || formData.price_per_night <= 0) {
                    toast.error('Base price is required and must be greater than 0');
                    return false;
                }
                if (formData.ai_pricing) {
                    const base = Number(formData.price_per_night);
                    const lo = Number(formData.ai_min_price) || 0;
                    const hi = Number(formData.ai_max_price) || 0;
                    if ((lo && (lo < 100 || lo > base)) || (hi && hi < base)) {
                        toast.error('AI Pricing: minimum must be ₹100 or more and not above your price; maximum must not be below your price');
                        return false;
                    }
                }
                return true;
            case 'rules':
                if (!formData.check_in_time || !formData.check_out_time) {
                    toast.error('Check-in and check-out times are required');
                    return false;
                }
                return true;
            case 'verification':
                {
                    const have = formData.uploaded_doc_types || [];
                    const missing = REQUIRED_DOC_TYPES.filter((t) => !have.includes(t)).map((t) => DOC_NAMES[t]);
                    if (missing.length) {
                        toast.error(`Please upload: ${missing.join(', ')}`);
                        return false;
                    }
                }
                if (!formData.confirmation_checked || !formData.accuracy_checked) {
                    toast.error('Please confirm the required checkboxes');
                    return false;
                }
                return true;
            case 'sync':
                // OTA sync is optional
                return true;
            default:
                return true;
        }
    };

    const handleSubmit = async () => {
        if (!validateCurrentStep()) {
            return;
        }

        setIsSubmitting(true);
        
        try {
            const token = localStorage.getItem('token');
                        
            // Prepare property data matching backend Property model
            const propertyData = {
                title: formData.title,
                description: formData.description,
                location: `${formData.address}, ${formData.city}, ${formData.state}, ${formData.country} - ${formData.pincode}`,
                property_type: formData.property_type,
                address: formData.address || null,
                city: formData.city || null,
                state: formData.state || null,
                pincode: formData.pincode || null,
                landmark: formData.landmark || null,
                ...(geoPoint(formData.latitude, formData.longitude) || {}),
                price_per_night: parseFloat(formData.price_per_night),
                weekend_price: parseFloat(formData.weekend_price) || null,
                weekly_discount: Math.min(90, Math.max(0, parseFloat(formData.weekly_discount) || 0)),
                monthly_discount: Math.min(90, Math.max(0, parseFloat(formData.monthly_discount) || 0)),
                ai_pricing: !!formData.ai_pricing,
                ai_min_price: formData.ai_pricing ? (parseFloat(formData.ai_min_price) || null) : null,
                ai_max_price: formData.ai_pricing ? (parseFloat(formData.ai_max_price) || null) : null,
                images: formData.images,
                amenities: formData.amenities,
                max_guests: parseInt(formData.max_guests),
                bedrooms: parseInt(formData.bedrooms),
                bathrooms: parseInt(formData.bathrooms),
                balconies: parseInt(formData.balconies) || 0,
                floor_number: parseInt(formData.floor_number) || 0,
                lift_available: formData.lift_available || 'no',
                kitchen_type: formData.kitchen_type || 'shared',
                has_terrace: formData.has_terrace || false,
                has_parking: formData.has_parking || false,
                check_in_time: formData.check_in_time || '14:00',
                check_out_time: formData.check_out_time || '11:00',
                pets_allowed: !!formData.pets_allowed,
                couple_friendly: !!formData.couple_friendly,
                local_id_accepted: !!formData.local_id_accepted,
                part_payment: !!formData.part_payment,
                day_use: !!formData.day_use && !!formData.day_use_price,
                day_use_price: formData.day_use ? (Number(formData.day_use_price) || null) : null,
                day_use_hours: formData.day_use_hours || '11:00-17:00',
                child_friendly: formData.child_friendly !== false,
                smoking_allowed: !!formData.smoking_allowed,
                parties_allowed: !!formData.parties_allowed,
                ...(formData.additional_rules ? { custom_rules: String(formData.additional_rules).split('\n').map((r) => r.trim()).filter(Boolean) } : {}),
            };

            const url = isEditMode 
                ? `${BACKEND_URL}/api/host/properties/${editProperty.id || editProperty._id}`
                : `${BACKEND_URL}/api/host/properties`;
            
            const response = await fetch(url, {
                method: isEditMode ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(propertyData)
            });

            if (response.status === 401) {
                // Draft is kept in localStorage, so nothing is lost after signing in again.
                localStorage.setItem('propertyDraft', JSON.stringify(formData));
                toast.error('Your session has expired. Please log in again; your listing draft is saved.');
                setTimeout(handleSessionExpired, 1500);
                return;
            }
            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.detail || `Failed to ${isEditMode ? 'update' : 'submit'} property`);
            }

            const result = await response.json();
            // Calendar sync connections chosen in the last step
            const newId = isEditMode ? (editProperty.id || editProperty._id) : result.id;
            for (const c of (formData.ota_connections || [])) {
                if (!c.ical_url || !newId) continue;
                try {
                    const { data: conn } = await api.post('/host/ota-connections', { platform: c.platform, connection_type: 'ical', ical_url: c.ical_url, property_id: newId });
                    api.post(`/host/ota-connections/${conn.id}/sync`).catch(() => {});
                } catch { /* can be added later in Channel Manager */ }
            }
            if (!isEditMode) track('host_listing_submit', { source: formData.import_source || 'manual' });
            setIsSubmitted(true);
            localStorage.removeItem('propertyDraft');
            toast.success(isEditMode ? 'Property updated successfully!' : 'Property submitted for approval!');
            
            // Call onSuccess callback if provided
            if (onSuccess) {
                setTimeout(() => onSuccess(), 2000);
            }
        } catch (error) {
            console.error('Error submitting property:', error);
            toast.error(error.message || 'Failed to submit property. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const updateFormData = (updates) => {
        setFormData(prev => ({ ...prev, ...updates }));
    };

    const progress = (currentStep / steps.length) * 100;

    if (isSubmitted) {
        return createPortal(<SuccessPage onClose={onClose} onAddAnother={() => { setIsSubmitted(false); setCurrentStep(1); localStorage.removeItem('propertyDraft'); setFormData(blankForm.current); }} />, document.body);
    }

    const CurrentStepComponent = steps[currentStep - 1].component;

    // Rendered on <body> above everything (the phone app's fixed header and bottom
    // tab bar used to cover the wizard's Next / Submit buttons).
    return createPortal(
        <div className="fixed inset-0 bg-black/50 z-[70] overflow-y-auto" data-testid="add-property-wizard">
            <div className="min-h-screen sm:py-8 sm:px-4">
                <div className="max-w-4xl mx-auto bg-white min-h-screen sm:min-h-0 sm:rounded-2xl shadow-2xl safe-area-top safe-area-bottom">
                    {/* Header */}
                    <div className="border-b border-stone-200 p-4 sm:p-6">
                        <div className="flex justify-between items-center mb-4">
                            <div>
                                <h2 className="text-2xl font-bold text-stone-900">
                                    {isEditMode ? 'Edit Property' : 'List your property'}
                                </h2>
                                {!isEditMode && <span className="inline-flex mt-1 items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-0.5">0% commission · Free to list</span>}
                            </div>
                            <Button variant="ghost" onClick={onClose}>✕</Button>
                        </div>
                        
                        {/* Progress Bar */}
                        <div className="space-y-2">
                            <div className="flex justify-between text-sm">
                                <span className="text-stone-600">Step {currentStep} of {steps.length}</span>
                                <span className="text-stone-600">{Math.round(progress)}% Complete</span>
                            </div>
                            <Progress value={progress} className="h-2" />
                        </div>
                        
                        {/* Steps Indicator */}
                        <div className="flex justify-between mt-4">
                            {steps.map((step, idx) => (
                                <div key={step.number} className="flex flex-col items-center flex-1">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                                        currentStep > step.number ? 'bg-green-500 text-white' :
                                        currentStep === step.number ? 'bg-primary text-white' :
                                        'bg-stone-200 text-stone-500'
                                    }`}>
                                        {currentStep > step.number ? <Check className="h-4 w-4" /> : step.number}
                                    </div>
                                    <span className="text-xs mt-1 text-center hidden sm:block">{step.title}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Step Content */}
                    <div className="p-4 sm:p-6">
                        <h3 className="text-xl font-bold text-stone-900 mb-4">{steps[currentStep - 1].title}</h3>
                        <CurrentStepComponent formData={formData} updateFormData={updateFormData} onSkip={() => setCurrentStep(2)} />
                    </div>

                    {/* Footer Navigation */}
                    <div className="sticky bottom-0 bg-white border-t border-stone-200 p-4 sm:p-6 flex justify-between sm:rounded-b-2xl">
                        <Button
                            variant="outline"
                            onClick={handleBack}
                            disabled={currentStep === 1}
                        >
                            <ChevronLeft className="h-4 w-4 mr-2" />
                            Back
                        </Button>
                        
                        {currentStep < steps.length ? (
                            <Button onClick={handleNext}>
                                Next
                                <ChevronRight className="h-4 w-4 ml-2" />
                            </Button>
                        ) : (
                            <Button 
                                onClick={handleSubmit} 
                                className="bg-green-600 hover:bg-green-700"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? 'Submitting...' : 'Submit for Approval'}
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default AddPropertyWizard;
