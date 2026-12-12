import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { format } from 'date-fns';
import { Send, X, MessageSquare, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { API } from '../lib/config';
import ChatSafetyMenu, { BlockedNotice } from './safety/ChatSafetyMenu';
import ReportDialog from './safety/ReportDialog';


const ChatWindow = ({ 
    bookingId, 
    propertyId,
    conversationId: initialConversationId,
    starter,
    onClose,
    currentUser,
    isOpen = true
}) => {
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState(starter || '');
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [conversation, setConversation] = useState(null);
    const [conversationId, setConversationId] = useState(initialConversationId);
    const [blockState, setBlockState] = useState(null);
    const messagesEndRef = useRef(null);
    const pollIntervalRef = useRef(null);

    useEffect(() => {
        if (isOpen && (bookingId || propertyId || initialConversationId)) {
            initializeChat();
        }
        return () => {
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
            }
        };
    }, [isOpen, bookingId, propertyId, initialConversationId]); // eslint-disable-line

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const initializeChat = async () => {
        try {
            setLoading(true);
            const token = localStorage.getItem('token');
            
            
            const auth = { headers: { Authorization: `Bearer ${token}` } };
            // Booking chat, chat with the host before booking (listing), or an existing conversation
            const convRes = bookingId
                ? await axios.post(`${API}/conversations`, { booking_id: bookingId }, auth)
                : propertyId
                    ? await axios.post(`${API}/conversations/inquiry`, { property_id: propertyId }, auth)
                    : await axios.get(`${API}/conversations/${initialConversationId}`, auth);
            
            setConversation(convRes.data);
            setConversationId(convRes.data.id);
            
            // Fetch messages
            await fetchMessages(convRes.data.id);
            
            // Start polling for new messages
            pollIntervalRef.current = setInterval(() => {
                fetchMessages(convRes.data.id);
            }, 5000);
            
        } catch (error) {
            console.error('Failed to initialize chat', error);
            console.error('Error response:', error.response?.data);
            toast.error(error.response?.data?.detail || 'Failed to load chat');
        } finally {
            setLoading(false);
        }
    };

    const fetchMessages = async (convId) => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/messages/${convId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setMessages(res.data);
        } catch (error) {
            console.error('Failed to fetch messages', error);
        }
    };

    const sendMessage = async (e) => {
        e.preventDefault();
        if (!newMessage.trim()) {
            return;
        }
        if (!conversationId) {
            toast.error('Chat not initialized. Please try again.');
            return;
        }
        
        try {
            setSending(true);
            const token = localStorage.getItem('token');
            
            const res = await axios.post(`${API}/messages`, 
                { conversation_id: conversationId, content: newMessage },
                { headers: { Authorization: `Bearer ${token}` }}
            );
            
            // Clear input immediately
            setNewMessage('');
            
            // Add message to local state
            setMessages(prev => [...prev, res.data]);
            
        } catch (error) {
            console.error('Failed to send message', error);
            toast.error(error.response?.data?.detail || 'Failed to send message');
        } finally {
            setSending(false);
        }
    };

    const formatTime = (dateStr) => {
        try {
            return format(new Date(dateStr), 'h:mm a');
        } catch {
            return '';
        }
    };

    const formatDate = (dateStr) => {
        try {
            const date = new Date(dateStr);
            const today = new Date();
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            
            if (date.toDateString() === today.toDateString()) return 'Today';
            if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
            return format(date, 'MMM d, yyyy');
        } catch {
            return '';
        }
    };

    // Group messages by date
    const groupedMessages = messages.reduce((groups, msg) => {
        const date = formatDate(msg.created_at);
        if (!groups[date]) groups[date] = [];
        groups[date].push(msg);
        return groups;
    }, {});

    if (!isOpen) return null;

    // Get user from localStorage if not passed as prop
    const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    const effectiveUser = currentUser || storedUser;
    
    // Get user ID - check all possible fields
    const currentUserId = effectiveUser?.id || effectiveUser?._id || storedUser?._id || storedUser?.id;
    
    const iAmHost = conversation ? String(conversation.host_id) === String(currentUserId) : effectiveUser?.role === 'host';
    const otherPartyName = iAmHost ? conversation?.guest_name : conversation?.host_name;
    const otherPartyId = conversation ? (iAmHost ? conversation.guest_id : conversation.host_id) : null;
    const chatBlocked = blockState?.blocked_by_me || blockState?.blocked_me;

    return (
        <div className="flex flex-col h-full bg-white rounded-lg shadow-lg border border-stone-200 overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-stone-200">
                <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10">
                        <AvatarFallback className="bg-primary/10 text-primary">
                            {otherPartyName?.charAt(0) || 'U'}
                        </AvatarFallback>
                    </Avatar>
                    <div>
                        <h3 className="font-semibold text-stone-900">{otherPartyName || 'Chat'}</h3>
                        <p className="text-xs text-stone-500">{conversation?.property_name}</p>
                    </div>
                </div>
                <div className="flex items-center">
                    <ChatSafetyMenu otherUserId={otherPartyId} otherName={otherPartyName || 'this person'} onChange={setBlockState} />
                    {onClose && (
                        <Button variant="ghost" size="icon" onClick={onClose}>
                            <X className="h-5 w-5" />
                        </Button>
                    )}
                </div>
            </div>

            {/* Messages */}
            <ScrollArea className="flex-1 p-4">
                {loading ? (
                    <div className="flex items-center justify-center h-full">
                        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center py-8">
                        <div className="w-16 h-16 bg-stone-100 rounded-full flex items-center justify-center mb-4">
                            <MessageSquare className="h-8 w-8 text-stone-400" />
                        </div>
                        <h4 className="font-medium text-stone-900 mb-1">{conversation?.kind === 'inquiry' && !iAmHost ? `Ask ${otherPartyName || 'the host'} anything` : 'No messages yet'}</h4>
                        <p className="text-sm text-stone-500 px-6">{conversation?.kind === 'inquiry' && !iAmHost ? 'Dates, parking, early check-in, food… Hosts usually reply within a few hours.' : 'Start the conversation!'}</p>
                        {conversation?.kind === 'inquiry' && !iAmHost && (
                            <div className="mt-4 flex flex-wrap justify-center gap-2 px-4" data-testid="chat-suggestions">
                                {['Is it available on my dates?', 'Is parking available?', 'Can I check in early?', 'Are meals available?'].map((q) => (
                                    <button key={q} type="button" onClick={() => setNewMessage(q)}
                                        className="rounded-full border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-stone-500 !min-h-0">{q}</button>
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-4">
                        {Object.entries(groupedMessages).map(([date, msgs]) => (
                            <div key={date}>
                                {/* Date separator */}
                                <div className="flex items-center justify-center my-4">
                                    <span className="text-xs text-stone-500 bg-stone-100 px-3 py-1 rounded-full">
                                        {date}
                                    </span>
                                </div>
                                
                                {/* Messages for this date */}
                                {msgs.map((msg) => {
                                    const isOwnMessage = msg.sender_id === currentUserId;
                                    
                                    return (
                                        <div 
                                            key={msg.id} 
                                            className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}
                                        >
                                            <div className={`max-w-[75%] ${isOwnMessage ? 'order-2' : 'order-1'}`}>
                                                <div 
                                                    className={`px-4 py-2 rounded-2xl ${
                                                        isOwnMessage 
                                                            ? 'bg-primary text-white rounded-br-md' 
                                                            : 'bg-stone-100 text-stone-900 rounded-bl-md'
                                                    }`}
                                                >
                                                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                                                </div>
                                                <p className={`text-xs text-stone-400 mt-1 ${isOwnMessage ? 'text-right' : 'text-left'}`}>
                                                    {formatTime(msg.created_at)}
                                                    {isOwnMessage && msg.is_read && (
                                                        <span className="ml-1">✓✓</span>
                                                    )}
                                                    {!isOwnMessage && !msg.removed && (
                                                        <ReportDialog targetType="message" targetId={msg.id} className="ml-2" />
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ))}
                        <div ref={messagesEndRef} />
                    </div>
                )}
            </ScrollArea>

            <BlockedNotice status={blockState} />
            {/* Input */}
            <form onSubmit={sendMessage} className="p-4 border-t border-stone-200 bg-white">
                <div className="flex gap-2">
                    <Input
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder="Type a message..."
                        className="flex-1"
                        disabled={sending || loading || chatBlocked}
                    />
                    <Button 
                        type="submit" 
                        disabled={!newMessage.trim() || sending || loading || chatBlocked}
                        className="px-4"
                    >
                        <Send className="h-4 w-4" />
                    </Button>
                </div>
            </form>
        </div>
    );
};

export default ChatWindow;
