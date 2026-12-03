import React, { createContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { jwtDecode } from 'jwt-decode';
import axios from 'axios';
import { AuthContextType, UserProfile } from '../types/index.js';

const API_URL = 'http://localhost:4000/api';

export const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  login: () => {},
  logout: () => {},
  refreshProfile: async () => {},
  loading: true,
  API_URL,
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
  const [loading] = useState<boolean>(false);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    delete axios.defaults.headers.common['Authorization'];
  }, []);

  const refreshProfile = useCallback(async () => {
    const activeToken = localStorage.getItem('token');
    if (!activeToken) return;
    try {
      const res = await axios.get(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.data?.user) {
        setUser((prev) => ({ ...(prev || {}), ...res.data.user }));
      }
    } catch (err: any) {
      if (err?.response?.status === 401) {
        logout();
      }
    }
  }, [logout]);

  const login = useCallback(
    (newToken: string) => {
      try {
        const decoded = jwtDecode<UserProfile>(newToken);
        localStorage.setItem('token', newToken);
        axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
        setToken(newToken);
        setUser(decoded);
        void refreshProfile();
      } catch {
        logout();
      }
    },
    [logout, refreshProfile]
  );

  useEffect(() => {
    if (!token) return;
    try {
      const decoded = jwtDecode<UserProfile>(token);
      if (decoded.exp && decoded.exp * 1000 < Date.now()) {
        logout();
      } else {
        void refreshProfile();
      }
    } catch {
      logout();
    }
  }, [token, logout, refreshProfile]);

  return (
    <AuthContext.Provider value={{ user, token, login, logout, refreshProfile, loading, API_URL }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
