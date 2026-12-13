import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import { googleLogout } from '@react-oauth/google';
import { resetWishlistCache } from '../hooks/useWishlist';
import { API } from '../lib/config';

const AuthContext = createContext();


export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      fetchUser();
    } else {
      delete axios.defaults.headers.common['Authorization'];
      setUser(null); // Clear user state when token is removed
      setLoading(false);
    }
  }, [token]);

  const fetchUser = async () => {
    try {
      const res = await axios.get(`${API}/auth/me`);
      setUser(res.data);
      localStorage.setItem('user', JSON.stringify(res.data));
    } catch (error) {
      console.error("Failed to fetch user", error);
      // Only sign out when the server rejects the token; a network blip
      // (common on phones) keeps the saved session.
      const status = error?.response?.status;
      if (status === 401 || status === 403) {
        logout();
      } else {
        const saved = localStorage.getItem('user');
        if (saved) { try { setUser(JSON.parse(saved)); } catch (e) { /* ignore */ } }
      }
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    resetWishlistCache();
    try {
      const res = await axios.post(`${API}/auth/login`, { email, password });
      const { access_token, user } = res.data;
      localStorage.setItem('token', access_token);
      localStorage.setItem('user', JSON.stringify(user));
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
      setToken(access_token);
      setUser(user);
      return user;
    } catch (error) {
      console.error("Login failed", error);
      throw error;
    }
  };

  const googleLogin = async (credential) => {
    try {
        // Send the JWT credential from Google to backend
        const res = await axios.post(`${API}/auth/google/callback`, { credential });
        const { access_token, user } = res.data;
        localStorage.setItem('token', access_token);
        localStorage.setItem('user', JSON.stringify(user));
        axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
        setToken(access_token);
        setUser(user);
        return user;
    } catch (error) {
        console.error("Google login failed", error);
        throw error;
    }
  };

  const register = async (name, email, password, role="guest", phone="") => {
      try {
          const res = await axios.post(`${API}/auth/register`, { name, email, password, role, ...(phone ? { phone } : {}) });
          const { access_token, user } = res.data;
          localStorage.setItem('token', access_token);
          localStorage.setItem('user', JSON.stringify(user));
          axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
          setToken(access_token);
          setUser(user);
          return user;
      } catch (error) {
          console.error("Registration failed", error);
          throw error;
      }
  }

  // Mobile OTP sign-in: returns the user, or { need_details: true } for a new number.
  const otpLogin = async (phone, otp, extra = {}) => {
    resetWishlistCache();
    const res = await axios.post(`${API}/auth/otp/verify`, { phone, otp, ...extra });
    if (res.data.need_details) return res.data;
    const { access_token, user } = res.data;
    localStorage.setItem('token', access_token);
    localStorage.setItem('user', JSON.stringify(user));
    axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
    setToken(access_token);
    setUser(user);
    return user;
  };

  // One app, two modes: a guest account starts hosting (keeps its trips).
  const becomeHost = async () => {
    const res = await axios.post(`${API}/auth/become-host`);
    setUser(res.data);
    localStorage.setItem('user', JSON.stringify(res.data));
    return res.data;
  };

  const logout = () => {
    try { googleLogout(); } catch (e) { /* Google sign-in not configured */ }
    resetWishlistCache();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    delete axios.defaults.headers.common['Authorization'];
  };

  return (
    <AuthContext.Provider value={{ user, token, login, otpLogin, googleLogin, logout, register, loading, refreshUser: fetchUser, becomeHost }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
