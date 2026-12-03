import React, { useState, useContext } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Container, Card, Form, Button, Alert } from 'react-bootstrap';

export default function Login(): React.JSX.Element {
    const [isLogin, setIsLogin] = useState<boolean>(true);
    const [formData, setFormData] = useState({ email: '', password: '', username: '', role: 'renter' });
    const [error, setError] = useState<string>('');
    const [successMsg, setSuccessMsg] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(false);
    const { login, API_URL } = useContext(AuthContext);
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');
        setLoading(true);
        try {
            const endpoint = isLogin ? '/auth/login' : '/auth/signup';
            const res = await axios.post(`${API_URL}${endpoint}`, formData);
            
            if (isLogin) {
                login(res.data.token);
                res.data.role === 'owner' ? navigate('/owner') : navigate('/renter');
            } else {
                setSuccessMsg('Account created successfully! Please sign in.');
                setIsLogin(true);
            }
        } catch (err: any) {
            const data = err.response?.data;
            if (Array.isArray(data?.details) && data.details.length > 0) {
                setError(data.details.map((d: { message: string }) => d.message).join(' • '));
            } else {
                setError(data?.error || 'An error occurred');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <Container className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh', padding: '2rem 1rem' }}>
            <div style={{ width: '100%', maxWidth: '440px' }}>
                <div className="text-center mb-4">
                    <div className="d-inline-flex align-items-center gap-2 mb-2">
                        <span className="brand-dot" style={{ width: '10px', height: '10px' }}></span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.02em', color: '#fff' }}>
                            REVORA
                        </span>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
                        {isLogin ? 'Welcome back. Sign in to your account.' : 'Create your urban mobility account.'}
                    </p>
                </div>

                <Card className="shadow-lg border-0">
                    <Card.Body className="p-4 p-sm-5">
                        <div className="d-flex mb-4 p-1 rounded-3" style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <button
                                type="button"
                                className="btn flex-grow-1"
                                style={{
                                    background: isLogin ? 'var(--accent-emerald)' : 'transparent',
                                    color: isLogin ? '#fff' : 'var(--text-muted)',
                                    padding: '0.45rem',
                                    fontSize: '0.85rem'
                                }}
                                onClick={() => { setIsLogin(true); setError(''); }}
                            >
                                Sign In
                            </button>
                            <button
                                type="button"
                                className="btn flex-grow-1"
                                style={{
                                    background: !isLogin ? 'var(--accent-emerald)' : 'transparent',
                                    color: !isLogin ? '#fff' : 'var(--text-muted)',
                                    padding: '0.45rem',
                                    fontSize: '0.85rem'
                                }}
                                onClick={() => { setIsLogin(false); setError(''); setSuccessMsg(''); }}
                            >
                                Create Account
                            </button>
                        </div>

                        {error && <Alert variant="danger">{error}</Alert>}
                        {successMsg && <Alert variant="success">{successMsg}</Alert>}
                        
                        <Form onSubmit={handleSubmit}>
                            {!isLogin && (
                                <>
                                    <Form.Group className="mb-3">
                                        <Form.Label>Full Name / Username</Form.Label>
                                        <Form.Control 
                                            type="text" 
                                            placeholder="e.g. Alex Hunter" 
                                            value={formData.username}
                                            onChange={e => setFormData({...formData, username: e.target.value})} 
                                            required 
                                        />
                                    </Form.Group>
                                    <Form.Group className="mb-3">
                                        <Form.Label>Account Type</Form.Label>
                                        <Form.Select 
                                            value={formData.role}
                                            onChange={e => setFormData({...formData, role: e.target.value})}
                                        >
                                            <option value="renter">Renter (Search & book bikes)</option>
                                            <option value="customer">Customer (Browse & rent)</option>
                                            <option value="owner">Owner (List bikes & manage branches)</option>
                                        </Form.Select>
                                    </Form.Group>
                                </>
                            )}
                            <Form.Group className="mb-3">
                                <Form.Label>Email Address</Form.Label>
                                <Form.Control 
                                    type="email" 
                                    placeholder="name@example.com" 
                                    value={formData.email}
                                    onChange={e => setFormData({...formData, email: e.target.value})} 
                                    required 
                                />
                            </Form.Group>
                            <Form.Group className="mb-4">
                                <Form.Label>Password</Form.Label>
                                <Form.Control 
                                    type="password" 
                                    placeholder={isLogin ? '••••••••' : 'At least 6 characters'} 
                                    minLength={isLogin ? 1 : 6}
                                    value={formData.password}
                                    onChange={e => setFormData({...formData, password: e.target.value})} 
                                    required 
                                />
                            </Form.Group>
                            
                            <Button variant="primary" type="submit" className="w-100 py-2" disabled={loading}>
                                {loading ? 'Processing...' : (isLogin ? 'Continue to Dashboard' : 'Create Free Account')}
                            </Button>
                        </Form>
                    </Card.Body>
                </Card>
            </div>
        </Container>
    );
}
