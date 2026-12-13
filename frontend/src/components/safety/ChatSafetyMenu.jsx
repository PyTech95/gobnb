import React, { useEffect, useState } from 'react';
import { MoreVertical, Flag, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import ReportDialog from './ReportDialog';
import { api } from '../../lib/api';

/** "⋮" menu in a chat header: report the other person, block / unblock them. */
export default function ChatSafetyMenu({ otherUserId, otherName = 'this person', onChange }) {
  const [status, setStatus] = useState({ blocked_by_me: false, blocked_me: false });
  const [reportOpen, setReportOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const load = () => {
    if (!otherUserId) return;
    api.get(`/blocks/status/${otherUserId}`).then((r) => { setStatus(r.data); onChange && onChange(r.data); }).catch(() => {});
  };
  useEffect(load, [otherUserId]);

  const toggleBlock = async () => {
    try {
      const { data } = status.blocked_by_me
        ? await api.delete(`/blocks/${otherUserId}`)
        : await api.post(`/blocks/${otherUserId}`);
      toast.success(data.message);
      load();
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Something went wrong');
    }
  };

  if (!otherUserId) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More options" data-testid="chat-safety-menu"><MoreVertical className="h-5 w-5" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setReportOpen(true)} data-testid="chat-report-user"><Flag className="h-4 w-4 mr-2" /> Report {otherName}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => (status.blocked_by_me ? toggleBlock() : setConfirm(true))} className="text-red-600" data-testid="chat-block-user">
            <Ban className="h-4 w-4 mr-2" /> {status.blocked_by_me ? `Unblock ${otherName}` : `Block ${otherName}`}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ReportDialog targetType="user" targetId={otherUserId} open={reportOpen} onOpenChange={setReportOpen} />
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Block {otherName}?</AlertDialogTitle>
            <AlertDialogDescription>
              You won't get messages from them, and they can't message you. Their reviews will be hidden for you. You can unblock any time from Profile.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={toggleBlock} className="bg-red-600 hover:bg-red-700" data-testid="chat-block-confirm">Block</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Small banner shown above the chat input when messaging is blocked. */
export function BlockedNotice({ status }) {
  if (!status?.blocked_by_me && !status?.blocked_me) return null;
  return (
    <div className="px-4 py-2 text-xs text-center bg-stone-100 text-stone-600 border-t border-stone-200" data-testid="chat-blocked-notice">
      {status.blocked_by_me ? 'You blocked this person. Unblock them from the ⋮ menu to send messages.' : "You can't reply to this conversation."}
    </div>
  );
}
