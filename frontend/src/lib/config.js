// Single place for backend URLs.
// - Web: set REACT_APP_BACKEND_URL at build time, or leave it empty when the
//   API is served from the same domain as the site (e.g. behind a /api proxy).
// - Android/iOS (Capacitor): REACT_APP_BACKEND_URL MUST be the full https URL
//   of the API, because the app itself runs from a local origin.
// A bare host (e.g. from a Render blueprint) gets https:// in front.
const withScheme = (v) => (v && !/^[a-z]+:\/\//i.test(v) ? `https://${v}` : v);
const fromEnv = withScheme((process.env.REACT_APP_BACKEND_URL || '').trim().replace(/\/+$/, ''));

export const BACKEND_URL =
  fromEnv || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8001');
export const API = `${BACKEND_URL}/api`;
export const WS_URL = BACKEND_URL.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');

export const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID || '';
// Hide "Continue with Google" until a real OAuth client id is configured.
export const GOOGLE_ENABLED = Boolean(GOOGLE_CLIENT_ID) && GOOGLE_CLIENT_ID !== 'YOUR_GOOGLE_CLIENT_ID';

// Public website address, used for share links (inside the mobile app
// window.location.origin is a local address, so set REACT_APP_PUBLIC_WEB_URL).
export const PUBLIC_WEB_URL = withScheme((process.env.REACT_APP_PUBLIC_WEB_URL || '').trim().replace(/\/+$/, '')) ||
  (typeof window !== 'undefined' ? window.location.origin : '');
