import React from 'react';
import { Button } from '@/components/ui/button';
import { CheckCircle, Home, Plus } from 'lucide-react';

const SuccessPage = ({ onClose, onAddAnother }) => {
    return (
        <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 text-center">
                <div className="mb-6">
                    <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                        <CheckCircle className="h-10 w-10 text-green-600" />
                    </div>
                    <h2 className="text-2xl font-serif font-bold text-stone-900 mb-2">
                        Property Submitted Successfully!
                    </h2>
                    <p className="text-stone-600">
                        Your property is now under review.
                    </p>
                </div>

                <div className="bg-blue-50 p-4 rounded-lg mb-6 text-left">
                    <h3 className="font-bold text-blue-900 mb-2">What happens next?</h3>
                    <ul className="text-sm text-blue-800 space-y-1">
                        <li>• Admin will review your property</li>
                        <li>• Verification takes 24-48 hours</li>
                        <li>• You'll receive an email notification</li>
                        <li>• Once approved, it will be live on the platform</li>
                    </ul>
                </div>

                <div className="space-y-3">
                    <Button onClick={onClose} className="w-full" size="lg">
                        <Home className="h-4 w-4 mr-2" />
                        Go to Dashboard
                    </Button>
                    <Button onClick={onAddAnother} variant="outline" className="w-full" size="lg">
                        <Plus className="h-4 w-4 mr-2" />
                        Add Another Property
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default SuccessPage;