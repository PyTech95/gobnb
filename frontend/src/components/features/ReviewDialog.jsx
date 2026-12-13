import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import Stars from './Stars';
import { Camera, Loader2, X } from 'lucide-react';

const CATS = [['cleanliness', 'Cleanliness'], ['accuracy', 'Matches the listing'], ['location', 'Location'], ['value', 'Value for money']];

export default function ReviewDialog({ open, onOpenChange, booking, onDone, initialRating = 0 }) {
  const [rating, setRating] = useState(initialRating);
  useEffect(() => { if (open && initialRating) setRating(initialRating); }, [open, initialRating]);
  const [cats, setCats] = useState({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState([]); // {id, preview, url, uploading}

  const addPhotos = async (files) => {
    for (const f of Array.from(files || []).slice(0, 6 - photos.length)) {
      const id = `${f.name}-${Math.random()}`;
      setPhotos((p) => [...p, { id, preview: URL.createObjectURL(f), uploading: true }]);
      try {
        const fd = new FormData(); fd.append('file', f);
        const { data } = await api.post('/uploads', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        setPhotos((p) => p.map((x) => (x.id === id ? { ...x, url: data.url, uploading: false } : x)));
      } catch (e) {
        setPhotos((p) => p.filter((x) => x.id !== id));
        toast.error(errorMessage(e, 'Photo upload failed'));
      }
    }
  };

  const submit = async () => {
    if (!rating) return toast.error('Please choose a star rating');
    if (comment.trim().length < 3) return toast.error('Please write a few words about your stay');
    if (photos.some((p) => p.uploading)) return toast.message('Photos are still uploading…');
    setBusy(true);
    try {
      await api.post('/reviews', { booking_id: booking.id, rating, comment: comment.trim(), ...cats, photos: photos.map((p) => p.url).filter(Boolean) });
      toast.success('Thanks for your review!');
      onOpenChange(false); setRating(0); setCats({}); setComment(''); setPhotos([]);
      onDone && onDone();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>How was your stay?</DialogTitle>
          <DialogDescription>{booking?.property_name}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center py-2"><Stars value={rating} size={34} onChange={setRating} label="Overall rating" /></div>
        <div className="space-y-2">
          {CATS.map(([k, label]) => (
            <div key={k} className="flex items-center justify-between text-sm">
              <span className="text-stone-600">{label}</span>
              <Stars value={cats[k] || 0} size={18} onChange={(v) => setCats({ ...cats, [k]: v })} label={label} />
            </div>
          ))}
        </div>
        <Textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What did you like? What could be better?" maxLength={2000} />
        <div>
          <p className="text-sm font-medium text-stone-700 mb-2">Add photos <span className="text-stone-400 font-normal">(optional, up to 6)</span></p>
          <div className="flex gap-2 flex-wrap">
            {photos.map((p) => (
              <div key={p.id} className="relative h-16 w-16">
                <img src={p.preview} alt="" className="h-16 w-16 rounded-xl object-cover" />
                {p.uploading && <span className="absolute inset-0 rounded-xl bg-black/40 flex items-center justify-center"><Loader2 className="h-5 w-5 text-white animate-spin" /></span>}
                <button type="button" onClick={() => setPhotos((x) => x.filter((y) => y.id !== p.id))} aria-label="Remove photo" className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-stone-900 text-white flex items-center justify-center !min-h-0"><X className="h-3 w-3" /></button>
              </div>
            ))}
            {photos.length < 6 && (
              <label className="h-16 w-16 rounded-xl border-2 border-dashed border-stone-300 flex flex-col items-center justify-center text-stone-500 cursor-pointer hover:border-primary hover:text-primary" data-testid="review-add-photo">
                <Camera className="h-5 w-5" /><span className="text-[10px] mt-0.5">Add</span>
                <input type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} data-testid="review-photo-input" />
              </label>
            )}
          </div>
        </div>
        <Button className="w-full h-11 rounded-xl" onClick={submit} disabled={busy}>{busy ? 'Sending…' : 'Submit review'}</Button>
      </DialogContent>
    </Dialog>
  );
}
