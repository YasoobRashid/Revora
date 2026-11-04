import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import axios from 'axios';
import ChatWindow from '../components/ChatWindow.js';
import Navigation from '../components/Navigation.js';
import { Container, Row, Col, Card, Button, Badge, Form, Alert } from 'react-bootstrap';
import { Bike } from '../types/index.js';

export default function RenterDashboard(): React.JSX.Element {
    const { API_URL } = useContext(AuthContext);
    const [availableBikes, setAvailableBikes] = useState<Bike[]>([]);
    const [myRentals, setMyRentals] = useState<Bike[]>([]);
    const [chatBikeId, setChatBikeId] = useState<string | null>(null);
    const [licenseFile, setLicenseFile] = useState<File | null>(null);
    const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);
    const [uploading, setUploading] = useState<boolean>(false);

    const fetchBikes = async () => {
        try {
            const res = await axios.get(`${API_URL}/bikes`);
            setAvailableBikes(res.data.availableBikes || []);
            setMyRentals(res.data.rentedByMe || []);
        } catch (error) { 
            console.error(error); 
        }
    };

    useEffect(() => { 
        fetchBikes(); 
    }, []);

    const handleUploadLicense = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!licenseFile) return;

        setUploading(true);
        const formData = new FormData();
        formData.append('license', licenseFile);

        try {
            const res = await axios.post(`${API_URL}/auth/verify-license`, formData);
            if (res.data.status === 'verified') {
                setMsg({ type: 'success', text: 'Driver’s license confirmed! You can now rent bikes immediately.' });
            } else {
                setMsg({ type: 'warning', text: 'Document submitted for verification review.' });
            }
        } catch (err: any) {
            setMsg({ type: 'danger', text: 'Verification Failed: ' + (err.response?.data?.error || err.message) });
        } finally {
            setUploading(false);
        }
    };

    const handleRent = async (bikeId: string) => {
        try {
            await axios.post(`${API_URL}/bikes/rent`, { bikeId });
            setMsg({ type: 'success', text: 'Bike rented successfully! Ready to ride.' });
            fetchBikes();
        } catch (err: any) { 
            if (err.response?.status === 403) {
                setMsg({ type: 'warning', text: 'Identity verification required. Please upload your driver’s license first.' });
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                alert(err.response?.data?.error || 'Rental request failed'); 
            }
        }
    };

    const handleReturn = async (bikeId: string) => {
        try {
            await axios.post(`${API_URL}/bikes/return`, { bikeId });
            setMsg({ type: 'success', text: 'Bike returned successfully. Trip completed!' });
            fetchBikes();
        } catch (err: any) { 
            alert(err.response?.data?.error || 'Return failed'); 
        }
    };

    return (
        <div style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
            <Navigation />
            <Container>
                {/* Header Title */}
                <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
                    <div>
                        <h2 className="fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Available Rides</h2>
                        <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.95rem' }}>
                            Discover, rent, and manage clean urban bikes across the city.
                        </p>
                    </div>
                    <div className="d-flex gap-3">
                        <div className="px-3 py-2 rounded-3" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Available</span>
                            <span className="fw-bold fs-5" style={{ color: 'var(--accent-emerald)' }}>{availableBikes.length}</span>
                        </div>
                        <div className="px-3 py-2 rounded-3" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Active Trips</span>
                            <span className="fw-bold fs-5" style={{ color: 'var(--text-primary)' }}>{myRentals.length}</span>
                        </div>
                    </div>
                </div>

                {msg && (
                    <Alert variant={msg.type} onClose={() => setMsg(null)} dismissible className="mb-4">
                        {msg.text}
                    </Alert>
                )}

                {/* --- IDENTITY VERIFICATION SECTION --- */}
                <Card className="mb-5 border-0 shadow">
                    <Card.Body className="p-4">
                        <div className="d-flex align-items-center gap-2 mb-2">
                            <span className="brand-dot"></span>
                            <h5 className="mb-0 fw-semibold text-white">Identity Verification</h5>
                        </div>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
                            Before unlocking a bike, upload a valid driver’s license. Our OCR verification ensures trusted rider security.
                        </p>
                        <Form onSubmit={handleUploadLicense} className="d-flex flex-wrap gap-3 align-items-center">
                            <Form.Control 
                                type="file" 
                                onChange={e => {
                                    const target = e.target as HTMLInputElement;
                                    setLicenseFile(target.files ? target.files[0] : null);
                                }} 
                                required 
                                style={{ maxWidth: '360px' }} 
                            />
                            <Button variant="primary" type="submit" disabled={uploading}>
                                {uploading ? 'Verifying OCR...' : 'Upload & Verify License'}
                            </Button>
                        </Form>
                    </Card.Body>
                </Card>

                {/* --- MY ACTIVE RENTALS --- */}
                {myRentals.length > 0 && (
                    <div className="mb-5">
                        <h4 className="fw-semibold mb-3 text-white" style={{ letterSpacing: '-0.01em' }}>My Active Rentals</h4>
                        <Row xs={1} md={2} lg={3} className="g-4">
                            {myRentals.map(bike => (
                                <Col key={bike._id || bike.id}>
                                    <Card className="h-100 shadow border-0" style={{ borderLeft: '3px solid var(--accent-emerald) !important' }}>
                                        <Card.Body className="d-flex flex-column p-4">
                                            <div className="d-flex justify-content-between align-items-start mb-2">
                                                <h5 className="fw-bold mb-1 text-white">{bike.name}</h5>
                                                <Badge bg="success">In Use</Badge>
                                            </div>
                                            <div className="mb-3" style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                                Plate: <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>{bike.bikeNumber}</span> • ${bike.pricePerHour}/hr
                                            </div>
                                            <div className="mt-auto d-flex gap-2">
                                                <Button 
                                                    variant="danger" 
                                                    size="sm" 
                                                    className="flex-grow-1"
                                                    onClick={() => handleReturn(bike._id || bike.id || '')}
                                                >
                                                    End Rental & Return
                                                </Button>
                                                <Button 
                                                    variant="outline-primary" 
                                                    size="sm"
                                                    onClick={() => setChatBikeId(bike._id || bike.id || '')}
                                                >
                                                    Chat Owner
                                                </Button>
                                            </div>
                                        </Card.Body>
                                    </Card>
                                </Col>
                            ))}
                        </Row>
                    </div>
                )}

                {/* --- AVAILABLE BIKES --- */}
                <div className="d-flex justify-content-between align-items-center mb-3">
                    <h4 className="fw-semibold mb-0 text-white" style={{ letterSpacing: '-0.01em' }}>Ready to Rent</h4>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{availableBikes.length} bikes in your area</span>
                </div>

                {availableBikes.length === 0 ? (
                    <Card className="text-center p-5 border-0">
                        <p style={{ color: 'var(--text-muted)' }} className="mb-0">
                            No bikes are currently available for rent. Please check back shortly.
                        </p>
                    </Card>
                ) : (
                    <Row xs={1} md={2} lg={3} className="g-4">
                        {availableBikes.map(bike => (
                            <Col key={bike._id || bike.id}>
                                <Card className="h-100 shadow border-0">
                                    <Card.Body className="d-flex flex-column p-4">
                                        <div className="d-flex justify-content-between align-items-start mb-2">
                                            <div>
                                                <h5 className="fw-bold mb-1 text-white">{bike.name}</h5>
                                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                                    {bike.bikeNumber}
                                                </span>
                                            </div>
                                            <Badge bg="success">Ready</Badge>
                                        </div>

                                        <div className="my-auto py-3" style={{ borderTop: '1px solid var(--card-border)', borderBottom: '1px solid var(--card-border)' }}>
                                            <div className="d-flex justify-content-between align-items-center">
                                                <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Rental Rate</span>
                                                <span className="fw-bold fs-5" style={{ color: 'var(--text-primary)' }}>
                                                    ${bike.pricePerHour} <span style={{ fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-muted)' }}>/ hour</span>
                                                </span>
                                            </div>
                                        </div>

                                        <div className="pt-3">
                                            <Button 
                                                variant="primary" 
                                                className="w-100"
                                                onClick={() => handleRent(bike._id || bike.id || '')}
                                            >
                                                Rent Now
                                            </Button>
                                        </div>
                                    </Card.Body>
                                </Card>
                            </Col>
                        ))}
                    </Row>
                )}

                {/* --- CHAT POPUP --- */}
                {chatBikeId && (
                    <div style={{ position: 'fixed', bottom: '24px', right: '24px', width: '360px', zIndex: 1050 }}>
                        <div className="position-relative">
                            <Button 
                                variant="secondary" 
                                size="sm" 
                                className="position-absolute top-0 end-0 m-2 rounded-circle" 
                                style={{ zIndex: 1060, width: '28px', height: '28px', padding: 0, lineHeight: 1 }}
                                onClick={() => setChatBikeId(null)}
                            >
                                ✕
                            </Button>
                            <ChatWindow bikeId={chatBikeId} />
                        </div>
                    </div>
                )}
            </Container>
        </div>
    );
}
