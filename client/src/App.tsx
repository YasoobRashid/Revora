import React, { useContext, ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, AuthContext } from './context/AuthContext.js';

import Login from './pages/Login.js';
import OwnerDashboard from './pages/OwnerDashboard.js';
import RenterDashboard from './pages/RenterDashboard.js';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRole?: string;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRole }) => {
    const { user, loading } = useContext(AuthContext);
    if (loading) return <div className="p-5 text-center text-white">Loading Revora platform...</div>;
    if (!user) return <Navigate to="/" />;
    if (allowedRole && user.role !== allowedRole) return <Navigate to="/" />;
    return <>{children}</>;
};

export default function App(): React.JSX.Element {
    return (
        <AuthProvider>
            <Routes>
                <Route path="/" element={<Login />} />
                
                <Route path="/owner" element={
                    <ProtectedRoute allowedRole="owner">
                        <OwnerDashboard />
                    </ProtectedRoute>
                } />
                
                <Route path="/renter" element={
                    <ProtectedRoute allowedRole="renter">
                        <RenterDashboard />
                    </ProtectedRoute>
                } />
            </Routes>
        </AuthProvider>
    );
}
