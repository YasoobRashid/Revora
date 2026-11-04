import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import axios from 'axios';
import ChatWindow from '../components/ChatWindow.js';
import Navigation from '../components/Navigation.js';
import { Container, Row, Col, Card, Form, Button, Badge, Alert } from 'react-bootstrap';
import { Bike } from '../types/index.js';

export default function OwnerDashboard(): React.JSX.Element {
    const { API_URL } = useContext(AuthContext);
    const [bikes, setBikes] = useState<Bike[]>([]);
    const [name, setName] = useState<string>('');
    const [price, setPrice] = useState<string>('');
    const [number, setNumber] = useState<string>('');
    const [file, setFile] = useState<File | null>(null);
    const [pendingBikeId, setPendingBikeId] = useState<string | null>(null);
    const [selectedBikeId, setSelectedBikeId] = useState<string | null>(null);
    const [msg, setMsg] = useState<{ type: string; text: string }>({ type: '', text: '' });
    const [submitting, setSubmitting] = useState<boolean>(false);

    const fetchBikes = async () => {
        try {
            const res = await axios.get(`${API_URL}/bikes`);
            setBikes(res.data.bikes || []);
        } catch (error) { 
            console.error(error); 
        }
    };

    useEffect(() => { 
        fetchBikes(); 
    }, []);

    const handleAddBike = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const res = await axios.post(`${API_URL}/bikes`, { name, pricePerHour: price, bikeNumber: number });
            setPendingBikeId(res.data.bike._id);
            setMsg({ type: 'success', text: 'Bike initial details saved! Please upload ownership document to complete verification.' });
        } catch (err: any) {
            setMsg({ type: 'danger', text: err.response?.data?.error || 'Failed to add bike' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleVerify = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file || !pendingBikeId) return;

        setSubmitting(true);
        const formData = new FormData();
        formData.append('bikeId', pendingBikeId);
        formData.append('document', file);
        try {
            const res = await axios.post(`${API_URL}/bikes/verify-ownership`, formData);
            setMsg({ type: 'success', text: res.data.message });
            setPendingBikeId(null);
            fetchBikes();
        } catch (err: any) {
            setMsg({ type: 'danger', text: 'Verification Failed: ' + (err.response?.data?.error || err.message) });
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Are you sure you want to remove this bike?")) return;
        try {
            await axios.delete(`${API_URL}/bikes/${id}`);
            fetchBikes();
        } catch (err: any) { 
            alert(err.response?.data?.error || 'Failed to delete'); 
        }
    };

    return (
        <div style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
            <Navigation />
            <Container>
                {/* Header overview */}
                <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
                    <div>
                        <h2 className="fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Fleet Management</h2>
                        <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.95rem' }}>
                            Monitor your registered bikes, ownership verification, and active renter chats.
                        </p>
                    </div>
                    <div className="d-flex gap-3">
                        <div className="px-3 py-2 rounded-3" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Total Bikes</span>
                            <span className="fw-bold fs-5" style={{ color: 'var(--text-primary)' }}>{bikes.length}</span>
                        </div>
                        <div className="px-3 py-2 rounded-3" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Active Rentals</span>
                            <span className="fw-bold fs-5" style={{ color: 'var(--accent-emerald)' }}>
                                {bikes.filter(b => b.rentedBy).length}
                            </span>
                        </div>
                    </div>
                </div>

                {msg.text && (
                    <Alert variant={msg.type} onClose={() => setMsg({ type: '', text: '' })} dismissible className="mb-4">
                        {msg.text}
                    </Alert>
                )}

                {/* --- ADD / VERIFY BIKE CARD --- */}
                <Card className="mb-5 border-0 shadow">
                    <Card.Body className="p-4">
                        <div className="d-flex align-items-center gap-2 mb-3">
                            <span className="badge bg-success">
                                {pendingBikeId ? "Step 2 / 2" : "Step 1 / 2"}
                            </span>
                            <h5 className="mb-0 fw-semibold">
                                {pendingBikeId ? "Upload Ownership Document" : "List a New Bike"}
                            </h5>
                        </div>

                        {!pendingBikeId ? (
                            <Form onSubmit={handleAddBike}>
                                <Row className="g-3">
                                    <Col md={4}>
                                        <Form.Label>Bike Name / Model</Form.Label>
                                        <Form.Control 
                                            placeholder="e.g. Specialized Sirrus X" 
                                            value={name}
                                            onChange={e => setName(e.target.value)} 
                                            required 
                                        />
                                    </Col>
                                    <Col md={3}>
                                        <Form.Label>Hourly Rate ($)</Form.Label>
                                        <Form.Control 
                                            type="number" 
                                            placeholder="15" 
                                            value={price}
                                            onChange={e => setPrice(e.target.value)} 
                                            required 
                                        />
                                    </Col>
                                    <Col md={3}>
                                        <Form.Label>License / Plate ID</Form.Label>
                                        <Form.Control 
                                            placeholder="BK-9842" 
                                            value={number}
                                            onChange={e => setNumber(e.target.value)} 
                                            required 
                                        />
                                    </Col>
                                    <Col md={2} className="d-flex align-items-end">
                                        <Button variant="primary" type="submit" className="w-100" disabled={submitting}>
                                            {submitting ? 'Saving...' : 'Continue'}
                                        </Button>
                                    </Col>
                                </Row>
                            </Form>
                        ) : (
                            <Form onSubmit={handleVerify}>
                                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                    Upload purchase receipt or ownership document (OCR verification will extract registration matches).
                                </p>
                                <div className="d-flex flex-wrap gap-3 align-items-center">
                                    <Form.Control 
                                        type="file" 
                                        onChange={e => {
                                            const target = e.target as HTMLInputElement;
                                            setFile(target.files ? target.files[0] : null);
                                        }} 
                                        required 
                                        style={{ maxWidth: '360px' }} 
                                    />
                                    <Button variant="primary" type="submit" disabled={submitting}>
                                        {submitting ? 'Verifying OCR...' : 'Verify Document'}
                                    </Button>
                                    <Button variant="secondary" onClick={() => setPendingBikeId(null)}>
                                        Cancel
                                    </Button>
                                </div>
                            </Form>
                        )}
                    </Card.Body>
                </Card>

                {/* --- BIKE LIST --- */}
                <div className="d-flex justify-content-between align-items-center mb-3">
                    <h4 className="fw-semibold mb-0" style={{ letterSpacing: '-0.01em' }}>Your Registered Fleet</h4>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Showing {bikes.length} bikes</span>
                </div>

                {bikes.length === 0 ? (
                    <Card className="text-center p-5 border-0">
                        <p style={{ color: 'var(--text-muted)' }} className="mb-0">
                            No bikes listed yet. Use the form above to add your first bike.
                        </p>
                    </Card>
                ) : (
                    <Row xs={1} md={2} lg={3} className="g-4">
                        {bikes.map(bike => (
                            <Col key={bike._id || bike.id}>
                                <Card className="h-100 shadow border-0">
                                    <Card.Body className="d-flex flex-column p-4">
                                        <div className="d-flex justify-content-between align-items-start mb-3">
                                            <div>
                                                <h5 className="fw-bold mb-1 text-white">{bike.name}</h5>
                                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                                    {bike.bikeNumber}
                                                </span>
                                            </div>
                                            <Badge bg={bike.isVerified ? 'success' : 'warning'}>
                                                {bike.verificationStatus || (bike.isVerified ? 'verified' : 'pending')}
                                            </Badge>
                                        </div>

                                        <div className="my-auto py-3" style={{ borderTop: '1px solid var(--card-border)', borderBottom: '1px solid var(--card-border)' }}>
                                            <div className="d-flex justify-content-between mb-2">
                                                <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Rate</span>
                                                <span className="fw-semibold text-white">${bike.pricePerHour} / hour</span>
                                            </div>
                                            <div className="d-flex justify-content-between">
                                                <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Current Status</span>
                                                <span style={{ 
                                                    color: bike.rentedBy ? 'var(--accent-amber)' : 'var(--accent-emerald)', 
                                                    fontWeight: 600, 
                                                    fontSize: '0.875rem' 
                                                }}>
                                                    {bike.rentedBy ? 'Currently Rented' : (bike.available ? 'Available' : 'Unavailable')}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="d-flex gap-2 pt-3">
                                            <Button variant="outline-danger" size="sm" onClick={() => handleDelete(bike._id || bike.id || '')}>
                                                Delete
                                            </Button>
                                            {bike.rentedBy && (
                                                <Button 
                                                    variant="primary" 
                                                    size="sm" 
                                                    className="flex-grow-1"
                                                    onClick={() => setSelectedBikeId(bike._id || bike.id || '')}
                                                >
                                                    Chat with Renter
                                                </Button>
                                            )}
                                        </div>
                                    </Card.Body>
                                </Card>
                            </Col>
                        ))}
                    </Row>
                )}

                {/* --- CHAT POPUP --- */}
                {selectedBikeId && (
                    <div style={{ position: 'fixed', bottom: '24px', right: '24px', width: '360px', zIndex: 1050 }}>
                        <div className="position-relative">
                            <Button 
                                variant="secondary" 
                                size="sm" 
                                className="position-absolute top-0 end-0 m-2 rounded-circle" 
                                style={{ zIndex: 1060, width: '28px', height: '28px', padding: 0, lineHeight: 1 }}
                                onClick={() => setSelectedBikeId(null)}
                            >
                                ✕
                            </Button>
                            <ChatWindow bikeId={selectedBikeId} />
                        </div>
                    </div>
                )}
            </Container>
        </div>
    );
}
