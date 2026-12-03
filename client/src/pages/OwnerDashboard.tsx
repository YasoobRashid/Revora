import React, { useState, useEffect, useContext, useCallback } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import axios from 'axios';
import ChatWindow from '../components/ChatWindow.js';
import Navigation from '../components/Navigation.js';
import { Container, Row, Col, Card, Form, Button, Badge, Alert } from 'react-bootstrap';
import { Bike, BikeCategory, BikeStatus, Booking, Branch } from '../types/index.js';

export default function OwnerDashboard(): React.JSX.Element {
  const { API_URL } = useContext(AuthContext);
  const [activeTab, setActiveTab] = useState<'fleet' | 'branches' | 'bookings'>('fleet');

  // Data
  const [bikes, setBikes] = useState<Bike[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);

  // Add bike form
  const [name, setName] = useState<string>('');
  const [brand, setBrand] = useState<string>('');
  const [category, setCategory] = useState<BikeCategory>('COMMUTER');
  const [price, setPrice] = useState<string>('');
  const [pricePerDay, setPricePerDay] = useState<string>('');
  const [number, setNumber] = useState<string>('');
  const [branchId, setBranchId] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [pendingBikeId, setPendingBikeId] = useState<string | null>(null);

  // Add branch form
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchHours, setBranchHours] = useState('07:00 - 22:00');

  const [selectedBikeId, setSelectedBikeId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: string; text: string }>({ type: '', text: '' });
  const [submitting, setSubmitting] = useState<boolean>(false);

  const fetchBikes = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/bikes`);
      setBikes(res.data.bikes || []);
    } catch (error) {
      console.error(error);
    }
  }, [API_URL]);

  const fetchBranches = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/branches`, { params: { activeOnly: 'false' } });
      setBranches(res.data.branches || []);
    } catch (error) {
      console.error(error);
    }
  }, [API_URL]);

  const fetchBookings = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/bookings`);
      setBookings(res.data.bookings || []);
    } catch (error) {
      console.error(error);
    }
  }, [API_URL]);

  useEffect(() => {
    void fetchBikes();
    void fetchBranches();
    void fetchBookings();
  }, [fetchBikes, fetchBranches, fetchBookings]);

  const handleAddBike = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await axios.post(`${API_URL}/bikes`, {
        name,
        brand: brand || undefined,
        category,
        pricePerHour: price,
        pricePerDay: pricePerDay || undefined,
        bikeNumber: number,
        branchId: branchId || null,
        description: description || undefined,
      });
      setPendingBikeId(res.data.bike.id || res.data.bike._id);
      setMsg({
        type: 'success',
        text: 'Bike initial details saved! Please upload ownership document to complete verification.',
      });
      setName('');
      setBrand('');
      setPrice('');
      setPricePerDay('');
      setNumber('');
      setDescription('');
      await fetchBikes();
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
      setMsg({ type: res.data.status === 'verified' ? 'success' : 'warning', text: res.data.message });
      setPendingBikeId(null);
      setFile(null);
      await fetchBikes();
    } catch (err: any) {
      setMsg({ type: 'danger', text: 'Verification Failed: ' + (err.response?.data?.error || err.message) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (bikeId: string, nextStatus: BikeStatus) => {
    try {
      await axios.patch(`${API_URL}/bikes/${bikeId}`, { status: nextStatus });
      setMsg({ type: 'success', text: `Bike status updated to ${nextStatus}` });
      await fetchBikes();
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || 'Failed to update status' });
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to remove this bike?')) return;
    try {
      await axios.delete(`${API_URL}/bikes/${id}`);
      await fetchBikes();
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || 'Failed to delete' });
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await axios.post(`${API_URL}/branches`, {
        name: branchName,
        city: branchCity,
        address: branchAddress,
        phone: branchPhone || undefined,
        openingHours: branchHours || undefined,
      });
      setMsg({ type: 'success', text: `Branch "${branchName}" created!` });
      setBranchName('');
      setBranchCity('');
      setBranchAddress('');
      setBranchPhone('');
      await fetchBranches();
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || 'Failed to create branch' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookingAction = async (bookingId: string, action: 'confirm' | 'start' | 'complete' | 'cancel') => {
    try {
      await axios.post(`${API_URL}/bookings/${bookingId}/${action}`, {});
      setMsg({ type: 'success', text: `Booking ${action}ed successfully.` });
      await Promise.all([fetchBookings(), fetchBikes()]);
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || `Failed to ${action} booking` });
    }
  };

  const pendingBookingsCount = bookings.filter((b) => b.status === 'PENDING').length;

  return (
    <div style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
      <Navigation />
      <Container>
        {/* Header overview */}
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
          <div>
            <h2 className="fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>
              Owner Operations
            </h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.95rem' }}>
              Manage fleet inventory, branch hubs, ownership verification, and booking requests.
            </p>
          </div>
          <div className="d-flex gap-3">
            <div className="px-3 py-2 rounded-3" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                Total Bikes
              </span>
              <span className="fw-bold fs-5" style={{ color: 'var(--text-primary)' }}>
                {bikes.length}
              </span>
            </div>
            <div className="px-3 py-2 rounded-3" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                Branches
              </span>
              <span className="fw-bold fs-5" style={{ color: 'var(--text-primary)' }}>
                {branches.length}
              </span>
            </div>
            <div className="px-3 py-2 rounded-3" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                Pending Requests
              </span>
              <span className="fw-bold fs-5" style={{ color: 'var(--accent-emerald)' }}>
                {pendingBookingsCount}
              </span>
            </div>
          </div>
        </div>

        {msg.text && (
          <Alert variant={msg.type} onClose={() => setMsg({ type: '', text: '' })} dismissible className="mb-4">
            {msg.text}
          </Alert>
        )}

        {/* Tab Switcher */}
        <div className="d-flex flex-wrap gap-2 mb-4 p-1 rounded-3 d-inline-flex" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--card-border)' }}>
          <button
            type="button"
            className="btn"
            style={{
              background: activeTab === 'fleet' ? 'var(--accent-emerald)' : 'transparent',
              color: activeTab === 'fleet' ? '#fff' : 'var(--text-secondary)',
            }}
            onClick={() => setActiveTab('fleet')}
          >
            Fleet Inventory ({bikes.length})
          </button>
          <button
            type="button"
            className="btn"
            style={{
              background: activeTab === 'bookings' ? 'var(--accent-emerald)' : 'transparent',
              color: activeTab === 'bookings' ? '#fff' : 'var(--text-secondary)',
            }}
            onClick={() => setActiveTab('bookings')}
          >
            Booking Requests ({bookings.length})
          </button>
          <button
            type="button"
            className="btn"
            style={{
              background: activeTab === 'branches' ? 'var(--accent-emerald)' : 'transparent',
              color: activeTab === 'branches' ? '#fff' : 'var(--text-secondary)',
            }}
            onClick={() => setActiveTab('branches')}
          >
            Branches ({branches.length})
          </button>
        </div>

        {activeTab === 'fleet' && (
          <>
            {/* --- ADD / VERIFY BIKE CARD --- */}
            <Card className="mb-5 border-0 shadow">
              <Card.Body className="p-4">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <span className="badge bg-success">{pendingBikeId ? 'Step 2 / 2' : 'Step 1 / 2'}</span>
                  <h5 className="mb-0 fw-semibold">
                    {pendingBikeId ? 'Upload Ownership Document' : 'List a New Bike'}
                  </h5>
                </div>

                {!pendingBikeId ? (
                  <Form onSubmit={handleAddBike}>
                    <Row className="g-3">
                      <Col md={4}>
                        <Form.Label>Bike Name / Model</Form.Label>
                        <Form.Control
                          placeholder="e.g. Ather 450X"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                        />
                      </Col>
                      <Col md={2}>
                        <Form.Label>Brand</Form.Label>
                        <Form.Control placeholder="Ather" value={brand} onChange={(e) => setBrand(e.target.value)} />
                      </Col>
                      <Col md={3}>
                        <Form.Label>Category</Form.Label>
                        <Form.Select value={category} onChange={(e) => setCategory(e.target.value as BikeCategory)}>
                          <option value="COMMUTER">Commuter</option>
                          <option value="ELECTRIC">Electric</option>
                          <option value="SCOOTER">Scooter</option>
                          <option value="SPORTS">Sports</option>
                          <option value="CRUISER">Cruiser</option>
                          <option value="MOUNTAIN">Mountain</option>
                        </Form.Select>
                      </Col>
                      <Col md={3}>
                        <Form.Label>Plate / Reg ID</Form.Label>
                        <Form.Control
                          placeholder="KA-01-EV-9842"
                          value={number}
                          onChange={(e) => setNumber(e.target.value)}
                          required
                        />
                      </Col>

                      <Col md={2}>
                        <Form.Label>Hourly Rate ($)</Form.Label>
                        <Form.Control
                          type="number"
                          placeholder="15"
                          value={price}
                          onChange={(e) => setPrice(e.target.value)}
                          required
                        />
                      </Col>
                      <Col md={2}>
                        <Form.Label>Daily Rate ($)</Form.Label>
                        <Form.Control
                          type="number"
                          placeholder="90"
                          value={pricePerDay}
                          onChange={(e) => setPricePerDay(e.target.value)}
                        />
                      </Col>
                      <Col md={3}>
                        <Form.Label>Assign Branch Hub</Form.Label>
                        <Form.Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                          <option value="">No Branch Assigned</option>
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.city})
                            </option>
                          ))}
                        </Form.Select>
                      </Col>
                      <Col md={3}>
                        <Form.Label>Notes / Specs</Form.Label>
                        <Form.Control
                          placeholder="110km range, fast charge..."
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                        />
                      </Col>
                      <Col md={2} className="d-flex align-items-end">
                        <Button variant="primary" type="submit" className="w-100" disabled={submitting}>
                          {submitting ? 'Saving...' : 'Save & Next'}
                        </Button>
                      </Col>
                    </Row>
                  </Form>
                ) : (
                  <Form onSubmit={handleVerify}>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                      Upload purchase receipt or RC document (OCR checks owner username or plate ID).
                    </p>
                    <div className="d-flex flex-wrap gap-3 align-items-center">
                      <Form.Control
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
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
                        Skip for Now
                      </Button>
                    </div>
                  </Form>
                )}
              </Card.Body>
            </Card>

            {/* --- BIKE LIST --- */}
            {bikes.length === 0 ? (
              <Card className="text-center p-5 border-0">
                <p style={{ color: 'var(--text-muted)' }} className="mb-0">
                  No bikes listed yet. Use the form above to add your first bike.
                </p>
              </Card>
            ) : (
              <Row xs={1} md={2} lg={3} className="g-4">
                {bikes.map((bike) => (
                  <Col key={bike.id || bike._id}>
                    <Card className="h-100 shadow border-0">
                      <Card.Body className="d-flex flex-column p-4">
                        <div className="d-flex justify-content-between align-items-start mb-3">
                          <div>
                            <h5 className="fw-bold mb-1 text-white">{bike.name}</h5>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {bike.category || 'COMMUTER'} • {bike.bikeNumber}
                            </span>
                          </div>
                          <Badge bg={bike.isVerified ? 'success' : 'warning'}>
                            {bike.verificationStatus || (bike.isVerified ? 'verified' : 'unverified')}
                          </Badge>
                        </div>

                        <div
                          className="my-auto py-3"
                          style={{ borderTop: '1px solid var(--card-border)', borderBottom: '1px solid var(--card-border)' }}
                        >
                          <div className="d-flex justify-content-between mb-2">
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Rate</span>
                            <span className="fw-semibold text-white">
                              ${bike.pricePerHour}/hr • ${bike.pricePerDay || bike.pricePerHour * 8}/day
                            </span>
                          </div>
                          <div className="d-flex justify-content-between mb-2">
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Branch</span>
                            <span style={{ color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                              {bike.branch ? `${bike.branch.name}` : 'Unassigned'}
                            </span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center">
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Operational Status</span>
                            <Form.Select
                              size="sm"
                              style={{ width: '140px', padding: '0.25rem 0.5rem' }}
                              value={bike.status}
                              disabled={bike.status === 'RENTED'}
                              onChange={(e) => handleStatusChange(bike.id || bike._id, e.target.value as BikeStatus)}
                            >
                              <option value="AVAILABLE">AVAILABLE</option>
                              <option value="MAINTENANCE">MAINTENANCE</option>
                              <option value="RESERVED">RESERVED</option>
                              {bike.status === 'RENTED' && <option value="RENTED">RENTED</option>}
                            </Form.Select>
                          </div>
                        </div>

                        <div className="d-flex flex-wrap gap-2 pt-3">
                          {!bike.isVerified && (
                            <Button
                              variant="outline-primary"
                              size="sm"
                              onClick={() => {
                                setPendingBikeId(bike.id || bike._id);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                            >
                              Verify Doc
                            </Button>
                          )}
                          <Button variant="outline-danger" size="sm" onClick={() => handleDelete(bike.id || bike._id)}>
                            Delete
                          </Button>
                          {(bike.rentedBy || bike.status === 'RENTED') && (
                            <Button
                              variant="primary"
                              size="sm"
                              className="flex-grow-1"
                              onClick={() => setSelectedBikeId(bike.id || bike._id)}
                            >
                              Chat Renter
                            </Button>
                          )}
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </>
        )}

        {activeTab === 'bookings' && (
          <div>
            <h4 className="fw-semibold mb-3 text-white">Incoming Booking Requests</h4>
            {bookings.length === 0 ? (
              <Card className="text-center p-5 border-0">
                <p style={{ color: 'var(--text-muted)' }} className="mb-0">
                  No booking requests received yet.
                </p>
              </Card>
            ) : (
              <Row xs={1} md={2} className="g-4">
                {bookings.map((b) => (
                  <Col key={b.id}>
                    <Card className="h-100 shadow border-0">
                      <Card.Body className="p-4 d-flex flex-column">
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <div>
                            <h5 className="fw-bold text-white mb-0">{b.bike?.name}</h5>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {b.bookingCode} • Renter: {b.user?.username} ({b.user?.email})
                            </span>
                          </div>
                          <Badge bg={b.status === 'CONFIRMED' || b.status === 'COMPLETED' ? 'success' : b.status === 'ACTIVE' ? 'warning' : b.status === 'CANCELLED' ? 'danger' : 'secondary'}>
                            {b.status}
                          </Badge>
                        </div>

                        <div
                          className="py-3 my-2"
                          style={{ borderTop: '1px solid var(--card-border)', borderBottom: '1px solid var(--card-border)', fontSize: '0.85rem' }}
                        >
                          <div className="d-flex justify-content-between mb-1">
                            <span style={{ color: 'var(--text-secondary)' }}>Window:</span>
                            <span className="text-white">
                              {new Date(b.startTime).toLocaleString()} → {new Date(b.endTime).toLocaleString()}
                            </span>
                          </div>
                          <div className="d-flex justify-content-between">
                            <span style={{ color: 'var(--text-secondary)' }}>Total Fare:</span>
                            <span className="fw-bold" style={{ color: 'var(--accent-emerald)' }}>
                              ${b.totalPrice}
                            </span>
                          </div>
                        </div>

                        <div className="mt-auto pt-2 d-flex flex-wrap gap-2">
                          {b.status === 'PENDING' && (
                            <Button variant="primary" size="sm" onClick={() => handleBookingAction(b.id, 'confirm')}>
                              Confirm Booking
                            </Button>
                          )}
                          {b.status === 'CONFIRMED' && (
                            <Button variant="primary" size="sm" onClick={() => handleBookingAction(b.id, 'start')}>
                              Handover (Start Ride)
                            </Button>
                          )}
                          {b.status === 'ACTIVE' && (
                            <Button variant="success" size="sm" onClick={() => handleBookingAction(b.id, 'complete')}>
                              Complete Return
                            </Button>
                          )}
                          {(b.status === 'PENDING' || b.status === 'CONFIRMED') && (
                            <Button variant="outline-danger" size="sm" onClick={() => handleBookingAction(b.id, 'cancel')}>
                              Decline / Cancel
                            </Button>
                          )}
                          <Button variant="outline-primary" size="sm" onClick={() => setSelectedBikeId(b.bikeId)}>
                            Chat
                          </Button>
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </div>
        )}

        {activeTab === 'branches' && (
          <div>
            <Card className="mb-4 border-0 shadow">
              <Card.Body className="p-4">
                <h5 className="fw-semibold mb-3 text-white">Create Branch Hub</h5>
                <Form onSubmit={handleCreateBranch}>
                  <Row className="g-3">
                    <Col md={3}>
                      <Form.Label>Branch Name</Form.Label>
                      <Form.Control
                        placeholder="Revora Koramangala Hub"
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                        required
                      />
                    </Col>
                    <Col md={2}>
                      <Form.Label>City</Form.Label>
                      <Form.Control
                        placeholder="Bengaluru"
                        value={branchCity}
                        onChange={(e) => setBranchCity(e.target.value)}
                        required
                      />
                    </Col>
                    <Col md={3}>
                      <Form.Label>Address</Form.Label>
                      <Form.Control
                        placeholder="80 Feet Road, 4th Block"
                        value={branchAddress}
                        onChange={(e) => setBranchAddress(e.target.value)}
                        required
                      />
                    </Col>
                    <Col md={2}>
                      <Form.Label>Hours</Form.Label>
                      <Form.Control
                        placeholder="07:00 - 22:00"
                        value={branchHours}
                        onChange={(e) => setBranchHours(e.target.value)}
                      />
                    </Col>
                    <Col md={2} className="d-flex align-items-end">
                      <Button variant="primary" type="submit" className="w-100" disabled={submitting}>
                        Add Branch
                      </Button>
                    </Col>
                  </Row>
                </Form>
              </Card.Body>
            </Card>

            <Row xs={1} md={2} lg={3} className="g-4">
              {branches.map((branch) => (
                <Col key={branch.id}>
                  <Card className="h-100 shadow border-0">
                    <Card.Body className="p-4">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <h5 className="fw-bold text-white mb-0">{branch.name}</h5>
                        <Badge bg={branch.isActive ? 'success' : 'secondary'}>
                          {branch.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                      <p style={{ color: 'var(--accent-emerald)', fontSize: '0.85rem' }} className="mb-1">
                        {branch.city}
                      </p>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }} className="mb-3">
                        {branch.address}
                      </p>
                      <div className="d-flex justify-content-between pt-2" style={{ borderTop: '1px solid var(--card-border)', fontSize: '0.82rem' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Hours: {branch.openingHours || '07:00 - 22:00'}</span>
                        <span className="text-white fw-semibold">{branch._count?.bikes ?? 0} bikes</span>
                      </div>
                    </Card.Body>
                  </Card>
                </Col>
              ))}
            </Row>
          </div>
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
