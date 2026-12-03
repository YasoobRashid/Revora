import React, { useState, useContext, useEffect } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import axios from 'axios';
import Navigation from '../components/Navigation.js';
import { Container, Row, Col, Card, Form, Button, Alert, Badge } from 'react-bootstrap';

export default function Profile(): React.JSX.Element {
  const { user, API_URL, refreshProfile } = useContext(AuthContext);

  const [formData, setFormData] = useState({
    username: user?.username || '',
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    address: user?.address || '',
    licenseNumber: user?.licenseNumber || '',
    emergencyContact: user?.emergencyContact || '',
  });
  const [stats, setStats] = useState({ totalBookings: 0, totalOwnedBikes: 0 });
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const res = await axios.get(`${API_URL}/auth/me`);
        const u = res.data.user;
        setFormData({
          username: u.username || '',
          fullName: u.fullName || '',
          phone: u.phone || '',
          address: u.address || '',
          licenseNumber: u.licenseNumber || '',
          emergencyContact: u.emergencyContact || '',
        });
        if (res.data.stats) {
          setStats(res.data.stats);
        }
      } catch (err) {
        console.error(err);
      }
    };
    void loadProfile();
  }, [API_URL]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await axios.put(`${API_URL}/auth/profile`, {
        username: formData.username,
        fullName: formData.fullName || null,
        phone: formData.phone || null,
        address: formData.address || null,
        licenseNumber: formData.licenseNumber || null,
        emergencyContact: formData.emergencyContact || null,
      });
      await refreshProfile();
      setMsg({ type: 'success', text: 'Profile saved successfully.' });
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || 'Failed to update profile' });
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseFile) return;
    setUploading(true);
    setMsg(null);
    const data = new FormData();
    data.append('license', licenseFile);

    try {
      const res = await axios.post(`${API_URL}/auth/verify-license`, data);
      await refreshProfile();
      setMsg({
        type: res.data.isVerified ? 'success' : 'warning',
        text: res.data.message,
      });
    } catch (err: any) {
      setMsg({ type: 'danger', text: err.response?.data?.error || 'Verification failed' });
    } finally {
      setUploading(false);
    }
  };

  const status = (user?.verificationStatus || 'unverified').toLowerCase();

  return (
    <div style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
      <Navigation />
      <Container>
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
          <div>
            <h2 className="fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>
              Account Profile
            </h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.95rem' }}>
              Manage your personal details, emergency contacts, and driver verification.
            </p>
          </div>
          <div className="d-flex gap-3">
            <div
              className="px-3 py-2 rounded-3"
              style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}
            >
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                Role
              </span>
              <span className="fw-bold text-capitalize text-white">{user?.role}</span>
            </div>
            <div
              className="px-3 py-2 rounded-3"
              style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--card-border)' }}
            >
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                {user?.role === 'owner' ? 'Owned Bikes' : 'Total Bookings'}
              </span>
              <span className="fw-bold" style={{ color: 'var(--accent-emerald)' }}>
                {user?.role === 'owner' ? stats.totalOwnedBikes : stats.totalBookings}
              </span>
            </div>
          </div>
        </div>

        {msg && (
          <Alert variant={msg.type} onClose={() => setMsg(null)} dismissible className="mb-4">
            {msg.text}
          </Alert>
        )}

        <Row className="g-4">
          <Col lg={7}>
            <Card className="border-0 shadow">
              <Card.Body className="p-4">
                <h5 className="fw-semibold mb-3 text-white">Personal Information</h5>
                <Form onSubmit={handleSave}>
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Label>Username (used for OCR match)</Form.Label>
                      <Form.Control
                        value={formData.username}
                        onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                        required
                      />
                    </Col>
                    <Col md={6}>
                      <Form.Label>Full Legal Name</Form.Label>
                      <Form.Control
                        placeholder="Alex Hunter"
                        value={formData.fullName}
                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      />
                    </Col>
                    <Col md={6}>
                      <Form.Label>Phone Number</Form.Label>
                      <Form.Control
                        placeholder="+91 98765 43210"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      />
                    </Col>
                    <Col md={6}>
                      <Form.Label>Driver&apos;s License Number</Form.Label>
                      <Form.Control
                        placeholder="DL-0420260012345"
                        value={formData.licenseNumber}
                        onChange={(e) => setFormData({ ...formData, licenseNumber: e.target.value })}
                      />
                    </Col>
                    <Col md={12}>
                      <Form.Label>Address</Form.Label>
                      <Form.Control
                        placeholder="Street, City, Postal Code"
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      />
                    </Col>
                    <Col md={12}>
                      <Form.Label>Emergency Contact</Form.Label>
                      <Form.Control
                        placeholder="Name & Phone Number"
                        value={formData.emergencyContact}
                        onChange={(e) => setFormData({ ...formData, emergencyContact: e.target.value })}
                      />
                    </Col>
                  </Row>
                  <div className="mt-4">
                    <Button variant="primary" type="submit" disabled={saving}>
                      {saving ? 'Saving Changes...' : 'Save Profile'}
                    </Button>
                  </div>
                </Form>
              </Card.Body>
            </Card>
          </Col>

          <Col lg={5}>
            <Card className="border-0 shadow h-100">
              <Card.Body className="p-4 d-flex flex-column">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h5 className="fw-semibold mb-0 text-white">KYC & Verification</h5>
                  <Badge bg={user?.isVerified ? 'success' : status === 'pending' ? 'warning' : 'secondary'}>
                    {status}
                  </Badge>
                </div>

                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Email: <strong className="text-white">{user?.email}</strong>
                </p>

                {['renter', 'customer'].includes(user?.role || '') ? (
                  <>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      Upload a clear image of your driver&apos;s license matching your username or full legal name for instant OCR approval.
                    </p>
                    <Form onSubmit={handleUploadLicense} className="mt-auto">
                      <Form.Group className="mb-3">
                        <Form.Label>License Image</Form.Label>
                        <Form.Control
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const target = e.target as HTMLInputElement;
                            setLicenseFile(target.files ? target.files[0] : null);
                          }}
                          required
                        />
                      </Form.Group>
                      <Button variant="primary" type="submit" className="w-100" disabled={uploading}>
                        {uploading ? 'Scanning via OCR...' : 'Upload & Verify License'}
                      </Button>
                    </Form>
                  </>
                ) : (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }} className="mt-2">
                    Owner accounts verify each listed bike individually via ownership documents in Fleet Management.
                  </p>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    </div>
  );
}
