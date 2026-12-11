import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import Stars from './Stars';

const CATS = [['cleanliness', 'Cleanliness'], ['accuracy', 'Matches the listing'], ['location', 'Location'], ['value', 'Value for money']];

export default function ReviewDialog({ open, onOpenChange, booking, onDone, initialRating = 0 }) {
  const [rating, setRating] = useState(initialRating);
  useEffect(() => { if (open && initialRating) setRating(initialRating); }, [open, initialRating]);
  const [cats, setCats] = useState({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!rating) return toast.error('Please choose a star rating');
    if (comment.trim().length < 3) return toast.error('Please write a few words about your stay');
    setBusy(true);
    try {
      await api.post('/reviews', { booking_id: booking.id, rating, comment: comment.trim(), ...cats });
      toast.success('Thanks for your review!');
      onOpenChange(false); setRating(0); setCats({}); setComment('');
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
        <Button className="w-full h-11 rounded-xl" onClick={submit} disabled={busy}>{busy ? 'Sending…' : 'Submit review'}</Button>
      </DialogContent>
    </Dialog>
  );
}
