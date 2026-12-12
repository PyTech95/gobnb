import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { format } from 'date-fns';
import { Send, Phone, MoreVertical, ChevronLeft, Calendar, Home, User, MessageSquare, Search, Wifi, WifiOff } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import ChatSafetyMenu, { BlockedNotice } from '../../components/safety/ChatSafetyMenu';
import ReportDialog from '../../components/safety/ReportDialog';
import { API, WS_URL } from '../../lib/config';


const EnhancedChat = () => {
    const [conversations, setConversations] = useState([]);
    const [selectedConversation, setSelectedConversation] = useState(null);
    const [blockState, setBlockState] = useState(null);
    const chatBlocked = blockState?.blocked_by_me || blockState?.blocked_me;
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [sendingMessage, setSendingMessage] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [wsConnected, setWsConnected] = useState(false);
    const [isTyping, setIsTyping] = useState(false);
    const messagesEndRef = useRef(null);
    const wsRef = useRef(null);
    const reconnectTimeoutRef = useRef(null);
    const pollIntervalRef = useRef(null);

    const quickReplies = [
        'Ok, got it!',
        'Give me some time to check',
        'I will get back to you',
        'Yes, that works',
        'Sorry, not possible',
    ];

    // WebSocket connection
    const connectWebSocket = useCallback(() => {
        const token = localStorage.getItem('token');
        if (!token || !WS_URL) {
            console.log('No token or WS_URL, falling back to polling');
            return false;
        }

        try {
            const ws = new WebSocket(`${WS_URL}/ws/chat/${token}`);
            
            ws.onopen = () => {
                console.log('WebSocket connected');
                setWsConnected(true);
                // Clear any polling intervals since we have WebSocket
                if (pollIntervalRef.current) {
                    clearInterval(pollIntervalRef.current);
                    pollIntervalRef.current = null;
                }
            };
            
            ws.onmessage = (event) => {
                const data = JSON.parse(event.data);
                
                if (data.type === 'new_message') {
                    // Add new message to the list if it's for the current conversation
                    if (data.message.conversation_id === selectedConversation?.id) {
                        setMessages(prev => {
                            // Avoid duplicates
                            if (prev.some(m => m.id === data.message.id)) return prev;
                            return [...prev, data.message];
                        });
                    }
                    // Update conversation list
                    fetchConversations();
                } else if (data.type === 'error') {
                    toast.error(data.detail || 'Message not sent');
                } else if (data.type === 'typing') {
                    if (data.conversation_id === selectedConversation?.id) {
                        setIsTyping(true);
                        setTimeout(() => setIsTyping(false), 2000);
                    }
                }
            };
            
            ws.onclose = () => {
                console.log('WebSocket disconnected');
                setWsConnected(false);
                wsRef.current = null;
                // Try to reconnect after 3 seconds
                reconnectTimeoutRef.current = setTimeout(() => {
                    connectWebSocket();
                }, 3000);
            };
            
            ws.onerror = (error) => {
                console.error('WebSocket error:', error);
                ws.close();
            };
            
            wsRef.current = ws;
            return true;
        } catch (error) {
            console.error('Failed to connect WebSocket:', error);
            return false;
        }
    }, [selectedConversation?.id]);

    useEffect(() => {
        fetchConversations();
        
        // Try WebSocket first
        const wsConnected = connectWebSocket();
        
        // Fall back to polling if WebSocket fails
        if (!wsConnected) {
            pollIntervalRef.current = setInterval(fetchConversations, 10000);
        }
        
        return () => {
            if (wsRef.current) {
                wsRef.current.close();
            }
            if (reconnectTimeoutRef.current) {
                clearTimeout(reconnectTimeoutRef.current);
            }
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (selectedConversation) {
            fetchMessages(selectedConversation.id);
            
            // If not using WebSocket, fall back to polling
            if (!wsConnected && !pollIntervalRef.current) {
                pollIntervalRef.current = setInterval(() => {
                    fetchMessages(selectedConversation.id);
                }, 3000);
            }
        }
        
        return () => {
            if (!wsConnected && pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
        };
    }, [selectedConversation?.id, wsConnected]);

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const fetchConversations = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/conversations`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setConversations(res.data);
        } catch (error) {
            console.error('Failed to fetch conversations', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchMessages = async (conversationId) => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API}/messages/${conversationId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setMessages(res.data);
        } catch (error) {
            console.error('Failed to fetch messages', error);
        }
    };

    const sendMessage = async (text = newMessage) => {
        if (!text.trim()) {
            console.log('No message to send');
            return;
        }
        if (!selectedConversation) {
            console.log('No conversation selected');
            toast.error('Please select a conversation first');
            return;
        }
        
        try {
            setSendingMessage(true);
            const token = localStorage.getItem('token');
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            
            // Try WebSocket first for real-time delivery
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({
                    type: 'message',
                    conversation_id: selectedConversation.id,
                    content: text,
                    sender_role: user.role || 'host'
                }));
                setNewMessage('');
            } else {
                // Fall back to HTTP API
                console.log('Sending message via HTTP to conversation:', selectedConversation.id);
                const res = await axios.post(`${API}/messages`, 
                    { conversation_id: selectedConversation.id, content: text },
                    { headers: { Authorization: `Bearer ${token}` }}
                );
                
                console.log('Message sent:', res.data);
                setMessages(prev => [...prev, res.data]);
                setNewMessage('');
                
                // Update conversation preview
                fetchConversations();
            }
        } catch (error) {
            console.error('Failed to send message', error);
            console.error('Error response:', error.response?.data);
            toast.error('Failed to send message');
        } finally {
            setSendingMessage(false);
        }
    };

    // Send typing indicator
    const handleTyping = () => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && selectedConversation) {
            wsRef.current.send(JSON.stringify({
                type: 'typing',
                conversation_id: selectedConversation.id
            }));
        }
    };

    const handleQuickReply = (reply) => {
        sendMessage(reply);
    };

    const formatMessageTime = (dateStr) => {
        try {
            return format(new Date(dateStr), 'h:mm a');
        } catch {
            return '';
        }
    };

    const formatLastMessageTime = (dateStr) => {
        if (!dateStr) return '';
        try {
            const date = new Date(dateStr);
            const now = new Date();
            const diff = now - date;
            
            if (diff < 60000) return 'Just now';
            if (diff < 3600000) return `${Math.floor(diff/60000)}m ago`;
            if (diff < 86400000) return format(date, 'h:mm a');
            return format(date, 'MMM d');
        } catch {
            return '';
        }
    };

    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
    const currentUserId = currentUser?.id || currentUser?._id;

    const filteredConversations = conversations.filter(conv => 
        conv.guest_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        conv.property_name?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // If no conversations, show empty state
    if (loading) {
        return (
            <div className="flex items-center justify-center h-full">
                <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
            </div>
        );
    }

    return (
        <div className="flex h-full bg-white rounded-lg overflow-hidden">
            {/* Conversations List */}
            <div className={`w-full md:w-80 border-r border-stone-200 flex flex-col ${selectedConversation ? 'hidden md:flex' : 'flex'}`}>
                <div className="p-4 border-b border-stone-200">
                    <h2 className="text-xl font-bold text-stone-900 mb-3">Messages</h2>
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                        <Input 
                            placeholder="Search conversations..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9"
                        />
                    </div>
                </div>
                
                <ScrollArea className="flex-1">
                    {filteredConversations.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                            <div className="w-16 h-16 bg-stone-100 rounded-full flex items-center justify-center mb-4">
                                <MessageSquare className="h-8 w-8 text-stone-400" />
                            </div>
                            <h4 className="font-medium text-stone-900 mb-1">No messages yet</h4>
                            <p className="text-sm text-stone-500">When guests message you, they'll appear here</p>
                        </div>
                    ) : (
                        filteredConversations.map(conv => (
                            <div
                                key={conv.id}
                                onClick={() => setSelectedConversation(conv)}
                                className={`flex items-start gap-3 p-4 cursor-pointer hover:bg-stone-50 border-b border-stone-100 transition-colors ${
                                    selectedConversation?.id === conv.id ? 'bg-stone-50' : ''
                                }`}
                            >
                                <Avatar className="h-12 w-12 flex-shrink-0">
                                    <AvatarFallback className="bg-primary/10 text-primary">
                                        {conv.guest_name?.charAt(0) || 'G'}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <h4 className="font-semibold text-stone-900 truncate">{conv.guest_name}</h4>
                                        <span className="text-xs text-stone-400 flex-shrink-0">
                                            {formatLastMessageTime(conv.last_message_time)}
                                        </span>
                                    </div>
                                    <p className="text-sm text-stone-500 truncate">{conv.property_name}</p>
                                    <p className="text-sm text-stone-600 truncate mt-1">
                                        {conv.last_message || 'No messages yet'}
                                    </p>
                                </div>
                                {conv.unread_count > 0 && (
                                    <Badge className="bg-primary text-white flex-shrink-0">
                                        {conv.unread_count}
                                    </Badge>
                                )}
                            </div>
                        ))
                    )}
                </ScrollArea>
            </div>

            {/* Chat Area */}
            <div className={`flex-1 min-w-0 flex flex-col ${!selectedConversation ? 'hidden md:flex' : 'flex'}`}>
                {!selectedConversation ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                        <div className="w-20 h-20 bg-stone-100 rounded-full flex items-center justify-center mb-4">
                            <MessageSquare className="h-10 w-10 text-stone-400" />
                        </div>
                        <h3 className="text-xl font-semibold text-stone-900 mb-2">Select a conversation</h3>
                        <p className="text-stone-500">Choose a guest from the list to start chatting</p>
                    </div>
                ) : (
                    <>
                        {/* Chat Header */}
                        <div className="border-b border-stone-200 p-4">
                            <div className="flex items-center gap-4">
                                <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    className="md:hidden"
                                    onClick={() => setSelectedConversation(null)}
                                >
                                    <ChevronLeft className="h-5 w-5" />
                                </Button>
                                <Avatar className="h-12 w-12">
                                    <AvatarFallback className="bg-primary/10 text-primary">
                                        {selectedConversation.guest_name?.charAt(0)}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                    <h3 className="font-semibold text-stone-900 truncate">{selectedConversation.guest_name}</h3>
                                    <div className="flex items-center gap-2 text-sm text-stone-500">
                                        <Home className="h-3 w-3" />
                                        <span>{selectedConversation.property_name}</span>
                                        {isTyping && (
                                            <span className="text-primary animate-pulse ml-2">typing...</span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    {wsConnected ? (
                                        <Badge variant="outline" className="hidden sm:inline-flex text-green-600 border-green-200 bg-green-50">
                                            <Wifi className="h-3 w-3 mr-1" /> Live
                                        </Badge>
                                    ) : (
                                        <Badge variant="outline" className="hidden sm:inline-flex text-stone-400">
                                            <WifiOff className="h-3 w-3 mr-1" /> Polling
                                        </Badge>
                                    )}
                                    <ChatSafetyMenu key={selectedConversation.id} otherUserId={selectedConversation.guest_id} otherName={selectedConversation.guest_name || 'this guest'} onChange={setBlockState} />
                                </div>
                            </div>
                        </div>

                        {/* Messages */}
                        <ScrollArea className="flex-1 p-4">
                            {messages.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-full text-center">
                                    <p className="text-stone-500">No messages yet. Start the conversation!</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {messages.map(message => {
                                        const isOwnMessage = message.sender_role === 'host';
                                        
                                        return (
                                            <div
                                                key={message.id}
                                                className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}
                                            >
                                                <div className={`max-w-[70%] ${isOwnMessage ? 'order-2' : 'order-1'}`}>
                                                    {!isOwnMessage && (
                                                        <Avatar className="h-8 w-8 mb-1">
                                                            <AvatarFallback className="bg-stone-100 text-stone-600 text-xs">
                                                                {selectedConversation.guest_name?.charAt(0)}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                    )}
                                                    <div
                                                        className={`rounded-2xl px-4 py-2 ${
                                                            isOwnMessage
                                                                ? 'bg-primary text-white rounded-br-md'
                                                                : 'bg-stone-100 text-stone-900 rounded-bl-md'
                                                        }`}
                                                    >
                                                        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                                                    </div>
                                                    <p className={`text-xs text-stone-400 mt-1 ${
                                                        isOwnMessage ? 'text-right' : 'text-left'
                                                    }`}>
                                                        {formatMessageTime(message.created_at)}
                                                        {isOwnMessage && message.is_read && (
                                                            <span className="ml-1">✓✓</span>
                                                        )}
                                                        {!isOwnMessage && !message.removed && (
                                                            <ReportDialog targetType="message" targetId={message.id} className="ml-2" />
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    <div ref={messagesEndRef} />
                                </div>
                            )}
                        </ScrollArea>

                        {/* Quick Replies */}
                        <div className="border-t border-stone-100 px-4 py-2">
                            <div className="flex gap-2 overflow-x-auto pb-2">
                                {quickReplies.map((reply, idx) => (
                                    <Button
                                        key={idx}
                                        variant="outline"
                                        size="sm"
                                        className="whitespace-nowrap text-xs flex-shrink-0"
                                        onClick={() => handleQuickReply(reply)}
                                        disabled={sendingMessage || chatBlocked}
                                    >
                                        {reply}
                                    </Button>
                                ))}
                            </div>
                        </div>

                        <BlockedNotice status={blockState} />
                        {/* Message Input */}
                        <div className="border-t border-stone-200 p-4">
                            <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} className="flex items-center gap-2">
                                <Input
                                    value={newMessage}
                                    onChange={(e) => {
                                        setNewMessage(e.target.value);
                                        handleTyping();
                                    }}
                                    placeholder="Type a message..."
                                    className="flex-1"
                                    disabled={sendingMessage || chatBlocked}
                                />
                                <Button type="submit" disabled={!newMessage.trim() || sendingMessage || chatBlocked}>
                                    <Send className="h-4 w-4" />
                                </Button>
                            </form>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default EnhancedChat;
