// Shared axios client: base URL + the signed-in user's token on every call.
import axios from 'axios';
import { API } from './config';

export const api = axios.create({ baseURL: API, timeout: 30000 });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

// A saved token that the server no longer accepts (expired / reset demo database):
// sign the user out and send them to the login page instead of failing silently.
export const handleSessionExpired = () => {
  if (!localStorage.getItem('token')) return;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  if (!window.location.pathname.startsWith('/login')) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.assign(`/login?expired=1&redirect=${next}`);
  }
};

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err?.config?.url || '';
    if (err?.response?.status === 401 && !/\/auth\/(login|register|google)/.test(url)) handleSessionExpired();
    return Promise.reject(err);
  },
);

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
