import React, { useContext, ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, AuthContext } from './context/AuthContext.js';

import Login from './pages/Login.js';
import OwnerDashboard from './pages/OwnerDashboard.js';
import RenterDashboard from './pages/RenterDashboard.js';
import Profile from './pages/Profile.js';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: string[];
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
    const { user, loading } = useContext(AuthContext);
    if (loading) return <div className="p-5 text-center text-white">Loading Revora platform...</div>;
    if (!user) return <Navigate to="/" />;
    if (allowedRoles && !allowedRoles.includes(user.role)) return <Navigate to="/" />;
    return <>{children}</>;
};

export default function App(): React.JSX.Element {
    return (
        <AuthProvider>
            <Routes>
                <Route path="/" element={<Login />} />
                
                <Route path="/owner" element={
                    <ProtectedRoute allowedRoles={['owner', 'admin', 'staff']}>
                        <OwnerDashboard />
                    </ProtectedRoute>
                } />
                
                <Route path="/renter" element={
                    <ProtectedRoute allowedRoles={['renter', 'customer', 'admin']}>
                        <RenterDashboard />
                    </ProtectedRoute>
                } />

                <Route path="/profile" element={
                    <ProtectedRoute>
                        <Profile />
                    </ProtectedRoute>
                } />
            </Routes>
        </AuthProvider>
    );
}
