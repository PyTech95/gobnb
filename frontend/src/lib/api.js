// Shared axios client: base URL + the signed-in user's token on every call.
import axios from 'axios';
import { API } from './config';

export const api = axios.create({ baseURL: API, timeout: 30000 });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

// Turn any API error into one readable sentence.
export const errorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  const d = err?.response?.data?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d) && d[0]?.msg) return d[0].msg.replace(/^Value error, /, '');
  if (err?.code === 'ERR_NETWORK') return 'No internet connection or the server is not reachable.';
  return fallback;
};

export const formatINR = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
