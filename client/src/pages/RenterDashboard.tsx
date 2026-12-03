import React, { useState, useEffect, useContext, useCallback } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import axios from 'axios';
import ChatWindow from '../components/ChatWindow.js';
import Navigation from '../components/Navigation.js';
import { Container, Row, Col, Card, Button, Badge, Form, Alert, Modal } from 'react-bootstrap';
import { AvailabilityResult, Bike, BikeCategory, Booking, Branch } from '../types/index.js';

const CATEGORIES: Array<{ label: string; value: string }> = [
  { label: 'All Types', value: '' },
  { label: 'Commuter', value: 'COMMUTER' },
  { label: 'Electric', value: 'ELECTRIC' },
  { label: 'Scooter', value: 'SCOOTER' },
  { label: 'Sports', value: 'SPORTS' },
  { label: 'Cruiser', value: 'CRUISER' },
  { label: 'Mountain', value: 'MOUNTAIN' },
];

function getDefaultWindow() {
  const now = new Date();
  const start = new Date(now.getTime() + 60 * 60 * 1000);
  const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const toLocalInput = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return { start: toLocalInput(start), end: toLocalInput(end) };
}

export default function RenterDashboard(): React.JSX.Element {
  const { API_URL, user, refreshProfile } = useContext(AuthContext);
  const [activeTab, setActiveTab] = useState<'explore' | 'bookings'>('explore');

  // Data state
  const [availableBikes, setAvailableBikes] = useState<Bike[]>([]);
  const [myRentals, setMyRentals] = useState<Bike[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);

  // Search & filter state
  const [searchQ, setSearchQ] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('newest');
  const [filterStart, setFilterStart] = useState<string>('');
  const [filterEnd, setFilterEnd] = useState<string>('');

  // UI & Modal state
  const [chatBikeId, setChatBikeId] = useState<string | null>(null);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);

  // Booking modal state
  const [bookingBike, setBookingBike] = useState<Bike | null>(null);
  const [bookStart, setBookStart] = useState<string>(() => getDefaultWindow().start);
  const [bookEnd, setBookEnd] = useState<string>(() => getDefaultWindow().end);
  const [bookNotes, setBookNotes] = useState<string>('');
  const [availability, setAvailability] = useState<AvailabilityResult | null>(null);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [creatingBooking, setCreatingBooking] = useState(false);

  const fetchBranches = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/branches`);
      setBranches(res.data.branches || []);
    } catch (err) {
      console.error(err);
    }
  }, [API_URL]);

  const fetchBikes = useCallback(async () => {
    try {
      const params: Record<string, string> = { sortBy };
      if (searchQ.trim()) params.q = searchQ.trim();
      if (selectedCategory) params.category = selectedCategory;
      if (selectedBranchId) params.branchId = selectedBranchId;
      if (selectedCity) params.city = selectedCity;
      if (maxPrice) params.maxPrice = maxPrice;
      if (filterStart && filterEnd) {
        params.startTime = new Date(filterStart).toISOString();
        params.endTime = new Date(filterEnd).toISOString();
      }

      const res = await axios.get(`${API_URL}/bikes`, { params });
      setAvailableBikes(res.data.availableBikes || []);
      setMyRentals(res.data.rentedByMe || []);
    } catch (error) {
      console.error(error);
    }
  }, [API_URL, searchQ, selectedCategory, selectedBranchId, selectedCity, maxPrice, sortBy, filterStart, filterEnd]);

  const fetchBookings = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/bookings`);
      setBookings(res.data.bookings || []);
    } catch (err) {
      console.error(err);
    }
  }, [API_URL]);

  useEffect(() => {
    void fetchBranches();
    void fetchBookings();
  }, [fetchBranches, fetchBookings]);

  useEffect(() => {
    void fetchBikes();
  }, [fetchBikes]);

  const handleUploadLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseFile) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('license', licenseFile);

    try {
      const res = await axios.post(`${API_URL}/auth/verify-license`, formData);
      await refreshProfile();
      if (res.data.status === 'verified') {
        setMsg({ type: 'success', text: 'Driver’s license confirmed! You can now book & rent bikes immediately.' });
      } else {
        setMsg({ type: 'warning', text: 'Document submitted for manual verification review.' });
      }
    } catch (err: any) {
      setMsg({ type: 'danger', text: 'Verification Failed: ' + (err.response?.data?.error || err.message) });
    } finally {
      setUploading(false);
    }
  };

  const handleQuickRent = async (bikeId: string) => {
    try {
      await axios.post(`${API_URL}/bikes/rent`, { bikeId });
      setMsg({ type: 'success', text: 'Bike unlocked & active rental started!' });
      await Promise.all([fetchBikes(), fetchBookings()]);
    } catch (err: any) {
      if (err.response?.status === 403) {
        setMsg({ type: 'warning', text: 'Identity verification required. Please upload your driver’s license first.' });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setMsg({ type: 'danger', text: err.response?.data?.error || 'Rental request failed' });
      }
    }
  };

  const handleReturn = async (bikeId: string) => {
    try {
      await axios.post(`${API_URL}/bikes/return`, { bikeId });
      setMsg({ type: 'success', text: 'Bike returned successfully. Trip completed!' });
      await Promise.all([fetchBikes(), fetchBookings()]);
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || 'Return failed' });
    }
  };

  const openBookingModal = (bike: Bike) => {
    const win = getDefaultWindow();
    setBookingBike(bike);
    setBookStart(filterStart || win.start);
    setBookEnd(filterEnd || win.end);
    setBookNotes('');
    setAvailability(null);
  };

  const handleCheckAvailability = async () => {
    if (!bookingBike || !bookStart || !bookEnd) return;
    setCheckingAvail(true);
    try {
      const res = await axios.get(`${API_URL}/bookings/check-availability`, {
        params: {
          bikeId: bookingBike.id || bookingBike._id,
          startTime: new Date(bookStart).toISOString(),
          endTime: new Date(bookEnd).toISOString(),
        },
      });
      setAvailability(res.data);
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || 'Could not check availability' });
    } finally {
      setCheckingAvail(false);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingBike) return;
    setCreatingBooking(true);
    try {
      const res = await axios.post(`${API_URL}/bookings`, {
        bikeId: bookingBike.id || bookingBike._id,
        startTime: new Date(bookStart).toISOString(),
        endTime: new Date(bookEnd).toISOString(),
        notes: bookNotes || undefined,
      });
      setMsg({ type: 'success', text: `Booking ${res.data.booking.bookingCode} created! Track it under My Bookings.` });
      setBookingBike(null);
      setActiveTab('bookings');
      await Promise.all([fetchBookings(), fetchBikes()]);
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || 'Booking failed' });
    } finally {
      setCreatingBooking(false);
    }
  };

  const handleBookingLifecycle = async (bookingId: string, action: 'start' | 'complete' | 'cancel') => {
    try {
      await axios.post(`${API_URL}/bookings/${bookingId}/${action}`, {});
      setMsg({ type: 'success', text: `Booking updated (${action}).` });
      await Promise.all([fetchBookings(), fetchBikes()]);
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || `Failed to ${action} booking` });
    }
  };

  const uniqueCities = Array.from(new Set(branches.map((b) => b.city)));

  const statusBadgeVariant = (status: string) => {
    switch (status) {
      case 'CONFIRMED':
      case 'COMPLETED':
        return 'success';
      case 'ACTIVE':
        return 'warning';
      case 'CANCELLED':
        return 'danger';
      default:
        return 'secondary';
    }
  };

  return (
    <div style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
      <Navigation />
      <Container>
        {/* Header Title & Metrics */}
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
          <div>
            <h2 className="fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>
              Rider Hub
            </h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.95rem' }}>
              Search verified bikes across branches, reserve time slots, and manage active trips.
            </p>
          </div>
          <div className="d-flex gap-3">
            <div
              className="px-3 py-2 rounded-3"
              style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}
            >
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                Available
              </span>
              <span className="fw-bold fs-5" style={{ color: 'var(--accent-emerald)' }}>
                {availableBikes.length}
              </span>
            </div>
            <div
              className="px-3 py-2 rounded-3"
              style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}
            >
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                My Bookings
              </span>
              <span className="fw-bold fs-5" style={{ color: 'var(--text-primary)' }}>
                {bookings.length}
              </span>
            </div>
          </div>
        </div>

        {msg && (
          <Alert variant={msg.type} onClose={() => setMsg(null)} dismissible className="mb-4">
            {msg.text}
          </Alert>
        )}

        {/* --- IDENTITY VERIFICATION BANNER (shown prominently until verified) --- */}
        {!user?.isVerified && (
          <Card className="mb-4 border-0 shadow">
            <Card.Body className="p-4">
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                <div className="d-flex align-items-center gap-2">
                  <span className="brand-dot" style={{ background: 'var(--accent-amber)', boxShadow: '0 0 10px var(--accent-amber)' }}></span>
                  <h5 className="mb-0 fw-semibold text-white">Identity Verification Required</h5>
                </div>
                <Badge bg={user?.verificationStatus === 'pending' ? 'warning' : 'secondary'}>
                  {user?.verificationStatus || 'unverified'}
                </Badge>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
                Upload a driver&apos;s license matching your username (<strong>{user?.username}</strong>) to unlock instant bookings and rentals.
              </p>
              <Form onSubmit={handleUploadLicense} className="d-flex flex-wrap gap-3 align-items-center">
                <Form.Control
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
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
        )}

        {/* --- SECTION TABS --- */}
        <div className="d-flex gap-2 mb-4 p-1 rounded-3 d-inline-flex" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--card-border)' }}>
          <button
            type="button"
            className="btn"
            style={{
              background: activeTab === 'explore' ? 'var(--accent-emerald)' : 'transparent',
              color: activeTab === 'explore' ? '#fff' : 'var(--text-secondary)',
            }}
            onClick={() => setActiveTab('explore')}
          >
            Explore & Search Fleet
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
            Bookings & Trips ({bookings.length})
          </button>
        </div>

        {activeTab === 'explore' ? (
          <>
            {/* --- ACTIVE QUICK RENTALS --- */}
            {myRentals.length > 0 && (
              <div className="mb-5">
                <h5 className="fw-semibold mb-3 text-white">Currently Active Rides</h5>
                <Row xs={1} md={2} lg={3} className="g-4">
                  {myRentals.map((bike) => (
                    <Col key={bike.id || bike._id}>
                      <Card className="h-100 shadow border-0" style={{ borderLeft: '3px solid var(--accent-emerald)' }}>
                        <Card.Body className="d-flex flex-column p-4">
                          <div className="d-flex justify-content-between align-items-start mb-2">
                            <h5 className="fw-bold mb-1 text-white">{bike.name}</h5>
                            <Badge bg="success">In Use</Badge>
                          </div>
                          <div className="mb-3" style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            Plate: <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>{bike.bikeNumber}</span> • ${bike.pricePerHour}/hr
                          </div>
                          <div className="mt-auto d-flex gap-2">
                            <Button variant="danger" size="sm" className="flex-grow-1" onClick={() => handleReturn(bike.id || bike._id)}>
                              End Rental & Return
                            </Button>
                            <Button variant="outline-primary" size="sm" onClick={() => setChatBikeId(bike.id || bike._id)}>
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

            {/* --- SEARCH & MULTI-ATTRIBUTE FILTER BAR --- */}
            <Card className="mb-4 border-0 shadow">
              <Card.Body className="p-4">
                <Row className="g-3">
                  <Col md={4}>
                    <Form.Label>Search Bikes</Form.Label>
                    <Form.Control
                      placeholder="Name, brand, plate..."
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                    />
                  </Col>
                  <Col md={2}>
                    <Form.Label>City</Form.Label>
                    <Form.Select value={selectedCity} onChange={(e) => setSelectedCity(e.target.value)}>
                      <option value="">All Cities</option>
                      {uniqueCities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Form.Select>
                  </Col>
                  <Col md={3}>
                    <Form.Label>Pickup Branch</Form.Label>
                    <Form.Select value={selectedBranchId} onChange={(e) => setSelectedBranchId(e.target.value)}>
                      <option value="">All Branches</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.city})
                        </option>
                      ))}
                    </Form.Select>
                  </Col>
                  <Col md={3}>
                    <Form.Label>Sort By</Form.Label>
                    <Form.Select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                      <option value="newest">Newest Listed</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                    </Form.Select>
                  </Col>
                </Row>

                <Row className="g-3 mt-1 align-items-end">
                  <Col md={3}>
                    <Form.Label>Max Hourly Rate ($)</Form.Label>
                    <Form.Control
                      type="number"
                      placeholder="Any price"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                    />
                  </Col>
                  <Col md={3}>
                    <Form.Label>Availability Start</Form.Label>
                    <Form.Control
                      type="datetime-local"
                      value={filterStart}
                      onChange={(e) => setFilterStart(e.target.value)}
                    />
                  </Col>
                  <Col md={3}>
                    <Form.Label>Availability End</Form.Label>
                    <Form.Control
                      type="datetime-local"
                      value={filterEnd}
                      onChange={(e) => setFilterEnd(e.target.value)}
                    />
                  </Col>
                  <Col md={3}>
                    <Button
                      variant="secondary"
                      className="w-100"
                      onClick={() => {
                        setSearchQ('');
                        setSelectedCategory('');
                        setSelectedBranchId('');
                        setSelectedCity('');
                        setMaxPrice('');
                        setFilterStart('');
                        setFilterEnd('');
                        setSortBy('newest');
                      }}
                    >
                      Reset Filters
                    </Button>
                  </Col>
                </Row>

                {/* Category Filter Pills */}
                <div className="d-flex flex-wrap gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--card-border)' }}>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.label}
                      type="button"
                      className="btn btn-sm rounded-pill"
                      style={{
                        background: selectedCategory === cat.value ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255,255,255,0.03)',
                        color: selectedCategory === cat.value ? '#34d399' : 'var(--text-secondary)',
                        border: selectedCategory === cat.value ? '1px solid rgba(16,185,129,0.5)' : '1px solid var(--card-border)',
                      }}
                      onClick={() => setSelectedCategory(cat.value as BikeCategory | '')}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </Card.Body>
            </Card>

            {/* --- AVAILABLE BIKES GRID --- */}
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h4 className="fw-semibold mb-0 text-white" style={{ letterSpacing: '-0.01em' }}>
                Available Fleet
              </h4>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                {availableBikes.length} matching bike(s)
              </span>
            </div>

            {availableBikes.length === 0 ? (
              <Card className="text-center p-5 border-0">
                <p style={{ color: 'var(--text-muted)' }} className="mb-0">
                  No verified bikes match your search criteria right now. Try adjusting your filters.
                </p>
              </Card>
            ) : (
              <Row xs={1} md={2} lg={3} className="g-4">
                {availableBikes.map((bike) => (
                  <Col key={bike.id || bike._id}>
                    <Card className="h-100 shadow border-0">
                      <Card.Body className="d-flex flex-column p-4">
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <div>
                            <h5 className="fw-bold mb-1 text-white">{bike.name}</h5>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {bike.brand ? `${bike.brand} • ` : ''}
                              {bike.bikeNumber}
                            </span>
                          </div>
                          <Badge bg="success">{bike.category || 'COMMUTER'}</Badge>
                        </div>

                        {bike.description && (
                          <p style={{ color: 'var(--text-secondary)', fontSize: '0.83rem' }} className="mb-3">
                            {bike.description}
                          </p>
                        )}

                        <div
                          className="my-auto py-3"
                          style={{ borderTop: '1px solid var(--card-border)', borderBottom: '1px solid var(--card-border)' }}
                        >
                          <div className="d-flex justify-content-between align-items-center mb-1">
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Rate</span>
                            <span className="fw-bold fs-5 text-white">
                              ${bike.pricePerHour}{' '}
                              <span style={{ fontSize: '0.78rem', fontWeight: 400, color: 'var(--text-muted)' }}>/ hr</span>
                            </span>
                          </div>
                          {bike.branch && (
                            <div className="d-flex justify-content-between align-items-center">
                              <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Branch</span>
                              <span style={{ color: 'var(--accent-emerald)', fontSize: '0.82rem', fontWeight: 500 }}>
                                {bike.branch.name} ({bike.branch.city})
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="pt-3 d-flex gap-2">
                          <Button variant="primary" className="flex-grow-1" onClick={() => openBookingModal(bike)}>
                            Book Slot
                          </Button>
                          <Button variant="outline-primary" onClick={() => handleQuickRent(bike.id || bike._id)}>
                            Instant Rent
                          </Button>
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </>
        ) : (
          /* --- MY BOOKINGS & LIFECYCLE VIEW --- */
          <div>
            <h4 className="fw-semibold mb-3 text-white">My Reservations & Trip Lifecycle</h4>
            {bookings.length === 0 ? (
              <Card className="text-center p-5 border-0">
                <p style={{ color: 'var(--text-muted)' }} className="mb-0">
                  You have no bookings yet. Explore the fleet to schedule a ride!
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
                            <h5 className="fw-bold text-white mb-0">{b.bike?.name || 'Bike'}</h5>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              Code: {b.bookingCode} • {b.bike?.bikeNumber}
                            </span>
                          </div>
                          <Badge bg={statusBadgeVariant(b.status)}>{b.status}</Badge>
                        </div>

                        <div
                          className="py-3 my-2"
                          style={{ borderTop: '1px solid var(--card-border)', borderBottom: '1px solid var(--card-border)', fontSize: '0.86rem' }}
                        >
                          <div className="d-flex justify-content-between mb-1">
                            <span style={{ color: 'var(--text-secondary)' }}>Pickup:</span>
                            <span className="text-white">{new Date(b.startTime).toLocaleString()}</span>
                          </div>
                          <div className="d-flex justify-content-between mb-1">
                            <span style={{ color: 'var(--text-secondary)' }}>Return:</span>
                            <span className="text-white">{new Date(b.endTime).toLocaleString()}</span>
                          </div>
                          {b.bike?.branch && (
                            <div className="d-flex justify-content-between mb-1">
                              <span style={{ color: 'var(--text-secondary)' }}>Hub:</span>
                              <span style={{ color: 'var(--accent-emerald)' }}>{b.bike.branch.name}</span>
                            </div>
                          )}
                          <div className="d-flex justify-content-between mt-2">
                            <span style={{ color: 'var(--text-secondary)' }}>Estimated / Total Price:</span>
                            <span className="fw-bold text-white">${b.totalPrice}</span>
                          </div>
                        </div>

                        <div className="mt-auto pt-2 d-flex flex-wrap gap-2">
                          {b.status === 'CONFIRMED' && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleBookingLifecycle(b.id, 'start')}
                            >
                              Start Ride (Pickup)
                            </Button>
                          )}
                          {b.status === 'ACTIVE' && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => handleBookingLifecycle(b.id, 'complete')}
                            >
                              Complete & Return
                            </Button>
                          )}
                          {(b.status === 'PENDING' || b.status === 'CONFIRMED') && (
                            <Button
                              variant="outline-danger"
                              size="sm"
                              onClick={() => handleBookingLifecycle(b.id, 'cancel')}
                            >
                              Cancel
                            </Button>
                          )}
                          {b.bikeId && (
                            <Button variant="outline-primary" size="sm" onClick={() => setChatBikeId(b.bikeId)}>
                              Chat Owner
                            </Button>
                          )}
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </div>
        )}

        {/* --- BOOKING MODAL --- */}
        <Modal show={!!bookingBike} onHide={() => setBookingBike(null)} centered>
          <Modal.Header closeButton>
            <Modal.Title className="fs-5 fw-bold">
              Reserve {bookingBike?.name}
            </Modal.Title>
          </Modal.Header>
          <Form onSubmit={handleConfirmBooking}>
            <Modal.Body>
              <div className="mb-3 p-3 rounded-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--card-border)' }}>
                <div className="d-flex justify-content-between">
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Plate / Category</span>
                  <span className="text-white fw-semibold" style={{ fontSize: '0.85rem' }}>
                    {bookingBike?.bikeNumber} • {bookingBike?.category || 'COMMUTER'}
                  </span>
                </div>
                <div className="d-flex justify-content-between mt-1">
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Rate</span>
                  <span style={{ color: 'var(--accent-emerald)', fontWeight: 600, fontSize: '0.85rem' }}>
                    ${bookingBike?.pricePerHour}/hr (or ${bookingBike?.pricePerDay}/day)
                  </span>
                </div>
              </div>

              <Form.Group className="mb-3">
                <Form.Label>Pickup Date & Time</Form.Label>
                <Form.Control
                  type="datetime-local"
                  value={bookStart}
                  onChange={(e) => {
                    setBookStart(e.target.value);
                    setAvailability(null);
                  }}
                  required
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Return Date & Time</Form.Label>
                <Form.Control
                  type="datetime-local"
                  value={bookEnd}
                  onChange={(e) => {
                    setBookEnd(e.target.value);
                    setAvailability(null);
                  }}
                  required
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Notes for Owner (Optional)</Form.Label>
                <Form.Control
                  placeholder="Helmet size, pickup notes..."
                  value={bookNotes}
                  onChange={(e) => setBookNotes(e.target.value)}
                />
              </Form.Group>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-100 mb-3"
                onClick={handleCheckAvailability}
                disabled={checkingAvail}
              >
                {checkingAvail ? 'Checking Engine...' : 'Check Slot Availability & Calculate Fare'}
              </Button>

              {availability && (
                <Alert variant={availability.available ? 'success' : 'danger'} className="mb-0">
                  {availability.available ? (
                    <>
                      <strong>Available!</strong> {availability.hours} hr(s) • Total Fare:{' '}
                      <strong>${availability.estimatedPrice}</strong>
                    </>
                  ) : (
                    <>
                      <strong>Unavailable:</strong> {availability.reason}
                    </>
                  )}
                </Alert>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onClick={() => setBookingBike(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={creatingBooking || (availability !== null && !availability.available)}
              >
                {creatingBooking ? 'Confirming...' : 'Request Booking'}
              </Button>
            </Modal.Footer>
          </Form>
        </Modal>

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
