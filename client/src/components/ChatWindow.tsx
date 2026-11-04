import React, { useState, useEffect, useRef, useContext } from 'react';
import { Form, Button, Card, Spinner, Badge } from 'react-bootstrap';
import { AuthContext } from '../context/AuthContext.js';
import axios from 'axios';
import { ChatMessage } from '../types/index.js';

interface ChatWindowProps {
  bikeId: string;
}

export default function ChatWindow({ bikeId }: ChatWindowProps): React.JSX.Element {
    const { user, API_URL } = useContext(AuthContext);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(true); 
    const ws = useRef<WebSocket | null>(null);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    // --- 1. Fetch Chat History ---
    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const token = localStorage.getItem('token');
                const res = await axios.get(`${API_URL}/chat/history/${bikeId}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setMessages(res.data);
            } catch (err) {
                console.error("Failed to load chat history:", err);
            } finally {
                setLoading(false);
            }
        };

        if (bikeId && API_URL) {
            fetchHistory();
        }
    }, [bikeId, API_URL]);

    // --- 2. WebSocket Connection ---
    useEffect(() => {
        ws.current = new WebSocket('ws://localhost:4000');

        ws.current.onopen = () => {
            console.log('Connected to Chat');
            if (ws.current) {
                ws.current.send(JSON.stringify({ type: 'join_chat', bikeId }));
            }
        };

        ws.current.onmessage = (event) => {
            try {
                const message = JSON.parse(event.data);
                setMessages(prev => [...prev, message]);
            } catch (err) {
                console.error("Failed to parse message", err);
            }
        };

        ws.current.onerror = (error) => {
            console.error("WebSocket Error:", error);
        };

        return () => {
            if (ws.current) ws.current.close();
        };
    }, [bikeId]);

    // --- 3. Auto-scroll to bottom ---
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    // --- 4. Send Message ---
    const sendMessage = (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim()) return;

        const senderId = user?.id || user?.userId || user?.email;

        const msgData = {
            type: 'chat',
            bikeId,
            sender: senderId, 
            message: input,
        };

        if (ws.current && ws.current.readyState === WebSocket.OPEN) {
            ws.current.send(JSON.stringify(msgData));
            setInput('');
        } else {
            console.error("Chat disconnected.");
        }
    };

    const formatTime = (isoString?: string | number) => {
        if (!isoString) return '';
        return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const getInitials = (name?: string) => {
        return name && typeof name === 'string' ? name.charAt(0).toUpperCase() : '?';
    };

    return (
        <Card className="shadow-2xl border-0 overflow-hidden" style={{ background: '#12151c', border: '1px solid rgba(255,255,255,0.1)' }}>
            {/* HEADER */}
            <div className="p-3 d-flex justify-content-between align-items-center" style={{ background: 'rgba(20,24,33,0.95)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                <div className="d-flex align-items-center gap-2">
                    <span className="brand-dot" style={{ width: '8px', height: '8px' }}></span>
                    <span className="fw-bold text-white fs-6">Live Ride Channel</span>
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    #{bikeId?.slice(-4).toUpperCase()}
                </span>
            </div>

            {/* BODY */}
            <div className="overflow-auto d-flex flex-column p-3 gap-3" style={{ height: '360px', background: '#0e1017' }}>
                {loading ? (
                    <div className="d-flex justify-content-center align-items-center h-100">
                        <Spinner animation="border" variant="success" size="sm" />
                    </div>
                ) : (
                    <>
                        {messages.length === 0 && (
                            <div className="text-center my-auto py-4" style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                Start the conversation regarding this bike rental.
                            </div>
                        )}
                        {messages.map((msg, i) => {
                            const senderObj = typeof msg.sender === 'object' && msg.sender !== null ? msg.sender : null;
                            const senderId = senderObj?._id || senderObj?.id || msg.sender;
                            const senderName = senderObj?.username || 'User';

                            const isMe = user && (
                                (senderId === user.id) || 
                                (senderId === user.userId) || 
                                (senderId === user.email)
                            );

                            if (msg.system) {
                                return (
                                    <div key={i} className="text-center my-1">
                                        <Badge bg="secondary" style={{ fontSize: '0.7rem' }}>
                                            {msg.message}
                                        </Badge>
                                    </div>
                                );
                            }

                            return (
                                <div 
                                    key={i} 
                                    className={`d-flex gap-2 ${isMe ? 'justify-content-end' : 'justify-content-start'}`}
                                >
                                    {!isMe && (
                                        <div 
                                            className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                                            style={{ 
                                                width: '28px', 
                                                height: '28px', 
                                                minWidth: '28px',
                                                background: '#222734', 
                                                color: '#cbd5e1', 
                                                fontSize: '0.75rem' 
                                            }}
                                        >
                                            {getInitials(senderName)}
                                        </div>
                                    )}

                                    <div style={{ maxWidth: '75%' }}>
                                        {!isMe && (
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '2px' }}>
                                                {senderName}
                                            </div>
                                        )}
                                        <div 
                                            className="p-2 px-3 rounded-3"
                                            style={{
                                                background: isMe ? 'var(--accent-emerald)' : '#1e2330',
                                                color: isMe ? '#ffffff' : '#f1f5f9',
                                                fontSize: '0.875rem',
                                                wordBreak: 'break-word',
                                                boxShadow: isMe ? '0 2px 8px rgba(16,185,129,0.2)' : 'none'
                                            }}
                                        >
                                            {msg.message}
                                        </div>
                                        <div 
                                            style={{ 
                                                fontSize: '0.68rem', 
                                                color: 'var(--text-muted)', 
                                                marginTop: '2px',
                                                textAlign: isMe ? 'right' : 'left' 
                                            }}
                                        >
                                            {formatTime(msg.timestamp || msg.createdAt)}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        <div ref={messagesEndRef} />
                    </>
                )}
            </div>

            {/* FOOTER INPUT */}
            <div className="p-2" style={{ background: 'rgba(20,24,33,0.95)', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <Form onSubmit={sendMessage} className="d-flex gap-2">
                    <Form.Control 
                        type="text" 
                        placeholder="Write a message..." 
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        style={{ fontSize: '0.875rem' }}
                    />
                    <Button variant="primary" type="submit" size="sm" style={{ minWidth: '65px' }}>
                        Send
                    </Button>
                </Form>
            </div>
        </Card>
    );
}
