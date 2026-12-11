import React, { useState, useEffect } from 'react';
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
import Step7OTASync from './propertySteps/Step7OTASync';
import SuccessPage from './propertySteps/SuccessPage';
import { BACKEND_URL } from '../../lib/config';
import { handleSessionExpired } from '../../lib/api';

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
        address: '',
        city: '',
        state: '',
        pincode: '',
        country: 'India',
        latitude: '',
        longitude: '',
        landmark: '',
        images: editProperty.images || [],
        cover_image_index: 0,
        video_url: '',
        price_per_night: editProperty.price_per_night || '',
        weekend_price: '',
        cleaning_fee: '',
        extra_guest_charge: '',
        seasonal_pricing: [],
        weekly_discount: '',
        monthly_discount: '',
        check_in_time: '14:00',
        check_out_time: '11:00',
        smoking_allowed: false,
        pets_allowed: false,
        parties_allowed: false,
        child_friendly: true,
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

    const steps = [
        { number: 1, title: 'Basic Information', component: Step1BasicInfo },
        { number: 2, title: 'Location', component: Step2Location },
        { number: 3, title: 'Photos & Media', component: Step3Photos },
        { number: 4, title: 'Pricing & Discounts', component: Step4Pricing },
        { number: 5, title: 'Rules & Check-in', component: Step5Rules },
        { number: 6, title: 'Verification', component: Step6Verification },
        { number: 7, title: 'OTA Sync', component: Step7OTASync }
    ];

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
        switch(currentStep) {
            case 1:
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
            case 2:
                if (!formData.address || !formData.city || !formData.state || !formData.pincode) {
                    toast.error('Address, city, state, and pincode are required');
                    return false;
                }
                // Latitude/longitude are optional - will be added later
                return true;
            case 3:
                if (formData.images.length < 1) {
                    toast.error('Please upload at least 1 photo');
                    return false;
                }
                return true;
            case 4:
                if (!formData.price_per_night || formData.price_per_night <= 0) {
                    toast.error('Base price is required and must be greater than 0');
                    return false;
                }
                return true;
            case 5:
                if (!formData.check_in_time || !formData.check_out_time) {
                    toast.error('Check-in and check-out times are required');
                    return false;
                }
                return true;
            case 6:
                // Document upload is optional for now (backend file upload not implemented yet)
                if (!formData.confirmation_checked || !formData.accuracy_checked) {
                    toast.error('Please confirm the required checkboxes');
                    return false;
                }
                return true;
            case 7:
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
                price_per_night: parseFloat(formData.price_per_night),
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
                has_parking: formData.has_parking || false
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
        return <SuccessPage onClose={onClose} onAddAnother={() => { setIsSubmitted(false); setCurrentStep(1); setFormData({}); }} />;
    }

    const CurrentStepComponent = steps[currentStep - 1].component;

    return (
        <div className="fixed inset-0 bg-black/50 z-50 overflow-y-auto">
            <div className="min-h-screen py-8 px-4">
                <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-2xl">
                    {/* Header */}
                    <div className="border-b border-stone-200 p-6">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-2xl font-serif font-bold text-stone-900">
                                {isEditMode ? 'Edit Property' : 'Add New Property'}
                            </h2>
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
                    <div className="p-6">
                        <h3 className="text-xl font-bold text-stone-900 mb-4">{steps[currentStep - 1].title}</h3>
                        <CurrentStepComponent formData={formData} updateFormData={updateFormData} />
                    </div>

                    {/* Footer Navigation */}
                    <div className="border-t border-stone-200 p-6 flex justify-between">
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
        </div>
    );
};

export default AddPropertyWizard;
