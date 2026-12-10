import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { MessageSquare, Send, ArrowLeft, User, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { API } from '../../lib/config';


const HostChat = () => {
    const [conversations, setConversations] = useState([]);
    const [selectedConversation, setSelectedConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const messagesEndRef = useRef(null);

    useEffect(() => {
        fetchConversations();
    }, []);

    useEffect(() => {
        if (selectedConversation) {
            fetchMessages(selectedConversation.partner_id);
        }
    }, [selectedConversation]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const fetchConversations = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/chat/conversations`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setConversations(res.data);
        } catch (error) {
            console.error('Failed to fetch conversations', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchMessages = async (partnerId) => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/chat/messages/${partnerId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setMessages(res.data);
        } catch (error) {
            console.error('Failed to fetch messages', error);
        }
    };

    const sendMessage = async (e) => {
        e.preventDefault();
        if (!newMessage.trim() || !selectedConversation) return;

        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API}/chat/messages`, {
                content: newMessage,
                receiver_id: selectedConversation.partner_id
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setNewMessage('');
            fetchMessages(selectedConversation.partner_id);
        } catch (error) {
            toast.error('Failed to send message');
        }
    };

    const formatTime = (dateStr) => {
        const date = new Date(dateStr);
        return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    };

    // Mobile-optimized layout
    const isMobile = window.innerWidth < 768;

    if (isMobile && selectedConversation) {
        return (
            <div className="flex flex-col h-[calc(100vh-8rem)] bg-white">
                {/* Chat Header */}
                <div className="flex items-center gap-3 p-4 border-b border-stone-100">
                    <button onClick={() => setSelectedConversation(null)} className="p-2 hover:bg-stone-100 rounded-full">
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                    <Avatar className="h-10 w-10">
                        <AvatarFallback className="bg-primary/10 text-primary font-medium">
                            {selectedConversation.partner_name?.charAt(0) || 'U'}
                        </AvatarFallback>
                    </Avatar>
                    <div>
                        <h3 className="font-medium">{selectedConversation.partner_name}</h3>
                        <p className="text-xs text-stone-500 capitalize">{selectedConversation.partner_role}</p>
                    </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-stone-50">
                    {messages.length === 0 ? (
                        <div className="text-center py-8 text-stone-500">
                            <MessageSquare className="h-12 w-12 mx-auto mb-2 opacity-30" />
                            <p>No messages yet</p>
                            <p className="text-sm">Start the conversation!</p>
                        </div>
                    ) : (
                        messages.map((msg) => {
                            const isMine = msg.sender_id !== selectedConversation.partner_id;
                            return (
                                <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                                    <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${isMine ? 'bg-primary text-white rounded-br-md' : 'bg-white border border-stone-200 rounded-bl-md'}`}>
                                        <p className="text-sm">{msg.content}</p>
                                        <p className={`text-xs mt-1 ${isMine ? 'text-white/70' : 'text-stone-400'}`}>
                                            {formatTime(msg.created_at)}
                                        </p>
                                    </div>
                                </div>
                            );
                        })
                    )}
                    <div ref={messagesEndRef} />
                </div>

                {/* Message Input */}
                <form onSubmit={sendMessage} className="p-4 border-t border-stone-100 bg-white">
                    <div className="flex gap-2">
                        <Input
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value)}
                            placeholder="Type a message..."
                            className="flex-1 rounded-full"
                        />
                        <Button type="submit" size="icon" className="rounded-full shrink-0">
                            <Send className="h-4 w-4" />
                        </Button>
                    </div>
                </form>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 space-y-4">
            {!isMobile && (
                <div>
                    <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Messages</h1>
                    <p className="text-stone-500 mt-1">Chat with guests and support</p>
                </div>
            )}

            {loading ? (
                <div className="space-y-3">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                            <div className="flex items-center gap-3">
                                <div className="h-12 w-12 bg-stone-200 rounded-full" />
                                <div className="flex-1">
                                    <div className="h-4 bg-stone-200 rounded w-1/3 mb-2" />
                                    <div className="h-3 bg-stone-200 rounded w-2/3" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : conversations.length === 0 ? (
                <Card className="text-center py-12">
                    <CardContent>
                        <MessageSquare className="h-16 w-16 mx-auto mb-4 text-stone-300" />
                        <h3 className="text-lg font-bold text-stone-900 mb-2">No conversations yet</h3>
                        <p className="text-stone-500">Messages from guests will appear here</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-2">
                    {conversations.map((conv) => (
                        <button
                            key={conv.partner_id}
                            onClick={() => setSelectedConversation(conv)}
                            className="w-full bg-white rounded-xl p-4 flex items-center gap-3 hover:bg-stone-50 transition-colors border border-stone-100"
                        >
                            <Avatar className="h-12 w-12">
                                <AvatarFallback className="bg-primary/10 text-primary font-medium">
                                    {conv.partner_name?.charAt(0) || 'U'}
                                </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 text-left min-w-0">
                                <div className="flex items-center justify-between">
                                    <h3 className="font-medium truncate">{conv.partner_name}</h3>
                                    {conv.unread_count > 0 && (
                                        <Badge className="bg-primary text-white">{conv.unread_count}</Badge>
                                    )}
                                </div>
                                <p className="text-sm text-stone-500 truncate">{conv.last_message}</p>
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default HostChat;
