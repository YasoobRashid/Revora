import React, { useContext } from 'react';
import { Navbar, Container, Nav, Button } from 'react-bootstrap';
import { AuthContext } from '../context/AuthContext.js';
import { useNavigate, useLocation, Link } from 'react-router-dom';

export default function Navigation(): React.JSX.Element {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const dashboardPath = user?.role === 'owner' ? '/owner' : '/renter';

  return (
    <Navbar expand="lg" className="navbar-revora py-3 mb-4 sticky-top">
      <Container>
        <Navbar.Brand as={Link} to={user ? dashboardPath : '/'} className="brand-revora text-decoration-none">
          <span className="brand-dot"></span>
          REVORA
        </Navbar.Brand>

        {user && (
          <Nav className="ms-4 me-auto d-flex flex-row gap-2">
            <Link
              to={dashboardPath}
              className="px-3 py-1 rounded-pill text-decoration-none"
              style={{
                fontSize: '0.85rem',
                fontWeight: 600,
                background: location.pathname === dashboardPath ? 'rgba(16, 185, 129, 0.16)' : 'transparent',
                color: location.pathname === dashboardPath ? '#34d399' : 'var(--text-secondary)',
                border: location.pathname === dashboardPath ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid transparent',
              }}
            >
              Dashboard
            </Link>
            <Link
              to="/profile"
              className="px-3 py-1 rounded-pill text-decoration-none"
              style={{
                fontSize: '0.85rem',
                fontWeight: 600,
                background: location.pathname === '/profile' ? 'rgba(16, 185, 129, 0.16)' : 'transparent',
                color: location.pathname === '/profile' ? '#34d399' : 'var(--text-secondary)',
                border: location.pathname === '/profile' ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid transparent',
              }}
            >
              Profile
            </Link>
          </Nav>
        )}

        <Nav className="ms-auto">
          {user && (
            <div className="d-flex align-items-center gap-3">
              <div
                className="d-none d-md-flex align-items-center gap-2 px-3 py-1 rounded-pill"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                <span style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.85rem' }}>
                  {user.username}
                </span>
                <span className="badge bg-secondary" style={{ textTransform: 'capitalize' }}>
                  {user.role}
                </span>
                {user.isVerified && (
                  <span className="badge bg-success" style={{ fontSize: '0.65rem' }}>
                    Verified
                  </span>
                )}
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
