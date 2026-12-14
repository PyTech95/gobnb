import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { api } from '../../lib/api';

export const REPORT_REASONS = [
  ['spam', 'Spam or scam'],
  ['offensive', 'Offensive, hateful or abusive'],
  ['sexual', 'Sexual or inappropriate content'],
  ['fake', 'Fake or misleading'],
  ['harassment', 'Harassment or threats'],
  ['safety', 'Safety concern'],
  ['other', 'Something else'],
];

const NOUN = { review: 'review', message: 'message', listing: 'listing', user: 'person' };

/**
 * Report a review, chat message, listing or user to the GoBnB team.
 * Controlled (open/onOpenChange) or self-contained with the default "Report" link as trigger.
 */
export default function ReportDialog({ targetType, targetId, open, onOpenChange, label = 'Report', className = '' }) {
  const navigate = useNavigate();
  const [inner, setInner] = useState(false);
  const isOpen = open ?? inner;
  const setOpen = onOpenChange ?? setInner;
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const start = () => {
    if (!localStorage.getItem('token')) {
      toast.info('Please log in to report');
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setOpen(true);
  };

  const submit = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/reports', { target_type: targetType, target_id: String(targetId), reason, details });
      toast.success(data.message || 'Thanks, our team will review it within 24 hours.');
      setOpen(false); setReason(''); setDetails('');
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Could not send the report');
    } finally { setBusy(false); }
  };

  return (
    <>
      {open === undefined && (
        <button type="button" onClick={start} data-testid={`report-${targetType}`}
          className={`inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-800 underline-offset-2 hover:underline ${className}`}>
          <Flag className="h-3 w-3" /> {label}
        </button>
      )}
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Report this {NOUN[targetType]}</DialogTitle>
            <DialogDescription>Our team reviews every report within 24 hours. The other person won't know who reported.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2" role="radiogroup">
            {REPORT_REASONS.map(([id, text]) => (
              <label key={id} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer ${reason === id ? 'border-primary bg-primary/5' : 'border-stone-200'}`}>
                <input type="radio" name="report-reason" value={id} checked={reason === id} onChange={() => setReason(id)} className="accent-[hsl(var(--primary))]" />
                <span className="text-sm">{text}</span>
              </label>
            ))}
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={3}
              placeholder="Anything else we should know? (optional)"
              className="w-full rounded-lg border border-stone-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={!reason || busy} data-testid="report-submit">{busy ? 'Sending…' : 'Send report'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
