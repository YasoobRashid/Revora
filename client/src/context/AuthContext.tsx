import React, { createContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { jwtDecode } from "jwt-decode";
import axios from 'axios';
import { AuthContextType, UserProfile } from '../types/index.js';

export const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  login: () => {},
  logout: () => {},
  loading: true,
  API_URL: 'http://localhost:4000/api'
});

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'));
    const [user, setUser] = useState<UserProfile | null>(() => {
        const storedToken = localStorage.getItem('token');
        if (storedToken) {
            try {
                const decoded = jwtDecode<UserProfile>(storedToken);
                if (decoded.exp && decoded.exp * 1000 > Date.now()) {
                    axios.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
                    return decoded;
                }
            } catch {
                localStorage.removeItem('token');
            }
        }
        return null;
    });
    const [loading, setLoading] = useState<boolean>(false);

    const API_URL = 'http://localhost:4000/api';

    const logout = useCallback(() => {
        localStorage.removeItem('token');
        setToken(null);
        setUser(null);
        delete axios.defaults.headers.common['Authorization'];
    }, []);

    const login = useCallback((newToken: string) => {
        try {
            const decoded = jwtDecode<UserProfile>(newToken);
            localStorage.setItem('token', newToken);
            axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
            setToken(newToken);
            setUser(decoded);
        } catch {
            logout();
        }
    }, [logout]);

    useEffect(() => {
        if (!token) return;
        try {
            const decoded = jwtDecode<UserProfile>(token);
            if (decoded.exp && decoded.exp * 1000 < Date.now()) {
                logout();
            }
        } catch {
            logout();
        }
    }, [token, logout]);

    return (
        <AuthContext.Provider value={{ user, token, login, logout, loading, API_URL }}>
            {!loading && children}
        </AuthContext.Provider>
    );
};
