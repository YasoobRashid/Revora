import React from 'react';
import { Navbar, Container, Nav, Button } from 'react-bootstrap';
import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import { useNavigate } from 'react-router-dom';

export default function Navigation(): React.JSX.Element {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    return (
        <Navbar expand="lg" className="navbar-revora py-3 mb-4 sticky-top">
            <Container>
                <Navbar.Brand href="#" className="brand-revora">
                    <span className="brand-dot"></span>
                    REVORA
                </Navbar.Brand>
                <Nav className="ms-auto">
                    {user && (
                        <div className="d-flex align-items-center gap-3">
                            <div className="d-none d-sm-flex align-items-center gap-2 px-3 py-1 rounded-pill" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Connected as</span>
                                <span style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.875rem' }}>{user.username}</span>
                                <span className="badge bg-secondary" style={{ textTransform: 'capitalize' }}>{user.role}</span>
                            </div>
                            <Button variant="outline-danger" size="sm" onClick={handleLogout}>
                                Sign Out
                            </Button>
                        </div>
                    )}
                </Nav>
            </Container>
        </Navbar>
    );
}
