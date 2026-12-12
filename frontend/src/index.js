import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import "@/index.css";
import App from "@/App";
import * as serviceWorkerRegistration from './serviceWorkerRegistration';
import { initNativeApp, isNativeApp } from './lib/native';

// Create a client with default options for caching
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30, // Re-check data after 30 seconds so screens stay current
      gcTime: 1000 * 60 * 30, // Cache for 30 minutes
      refetchOnWindowFocus: true, // Refetch when user comes back
      retry: 1, // Retry failed requests once
    },
  },
});

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);

initNativeApp();

// Register service worker for PWA functionality (website only; the
// Android/iOS app already ships its files inside the app).
if (!isNativeApp) serviceWorkerRegistration.register({
  onSuccess: () => {
    console.log('GoBnB PWA is ready for offline use!');
  },
  onUpdate: (registration) => {
    console.log('New version available! Please refresh.');
    // Optional: Show update notification to user
  }
});

// Request notification permission (optional - can be done later based on user action)
// serviceWorkerRegistration.requestNotificationPermission();

// App Review demo video only (built with REACT_APP_DEMO_AUTOPILOT=1, never in store builds).
if (process.env.REACT_APP_DEMO_AUTOPILOT === '1') {
  import('./demo/autopilot').then((m) => m.runAutopilot({ city: process.env.REACT_APP_DEMO_CITY || 'Goa' }));
}
