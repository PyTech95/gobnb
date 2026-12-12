import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import ChatWindow from '../ChatWindow';
import { useAuth } from '../../context/AuthContext';

/**
 * Chat with a host in a full-screen sheet (phone) / centred window (desktop).
 * Give `propertyId` to message the host before booking, `bookingId` for a trip,
 * or `conversationId` to reopen a conversation.
 */
export default function HostChatDialog({ open, onOpenChange, propertyId, bookingId, conversationId }) {
    const { user } = useAuth();
    return (
        <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-black/60" />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    onOpenAutoFocus={(e) => e.preventDefault()}
                    data-testid="host-chat-dialog"
                    className="fixed z-[91] inset-0 flex flex-col bg-white pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] outline-none
                        sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-lg sm:h-[620px] sm:max-h-[90vh] sm:rounded-2xl sm:overflow-hidden sm:p-0">
                    <DialogPrimitive.Title className="sr-only">Message host</DialogPrimitive.Title>
                    {open && (
                        <div className="flex-1 min-h-0 [&>div]:rounded-none [&>div]:border-0 [&>div]:shadow-none">
                            <ChatWindow
                                propertyId={bookingId ? undefined : propertyId}
                                bookingId={bookingId}
                                conversationId={conversationId}
                                currentUser={user}
                                isOpen={open}
                                onClose={() => onOpenChange(false)}
                            />
                        </div>
                    )}
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}
