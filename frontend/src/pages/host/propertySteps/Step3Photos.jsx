import React, { useState } from 'react';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import ImageUploader from '../../../components/features/ImageUploader';

const MIN_PHOTOS = 5;

const Step3Photos = ({ formData, updateFormData }) => {
    const [imageUrl, setImageUrl] = useState('');
    const [showUrl, setShowUrl] = useState(false);
    const images = formData.images || [];

    const addUrl = () => {
        if (!/^https?:\/\/\S+$/i.test(imageUrl.trim())) return toast.error('Please enter a valid image link');
        updateFormData({ images: [...images, imageUrl.trim()], cover_image_index: 0 });
        setImageUrl('');
    };

    return (
        <div className="space-y-4">
            <div>
                <Label className="mb-1 block">Property photos *</Label>
                <p className="text-sm text-stone-500">Add at least {MIN_PHOTOS} bright photos: living room, bedrooms, bathroom, kitchen and the view. The first photo is the cover.</p>
            </div>
            <ImageUploader value={images} max={30} onChange={(list) => updateFormData({ images: list, cover_image_index: 0 })} />
            <p className={`text-sm ${images.length >= MIN_PHOTOS ? 'text-green-700' : 'text-stone-500'}`}>
                {images.length} of minimum {MIN_PHOTOS} photos added
            </p>
            <button type="button" className="text-sm underline text-stone-600" onClick={() => setShowUrl(!showUrl)}>
                {showUrl ? 'Hide' : 'Or add a photo from a web link'}
            </button>
            {showUrl && (
                <div className="flex gap-2">
                    <Input type="url" placeholder="https://…" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addUrl())} />
                    <Button type="button" variant="outline" onClick={addUrl}>Add</Button>
                </div>
            )}
        </div>
    );
};

export default Step3Photos;
