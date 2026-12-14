import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Toaster } from 'sonner';

// Desktop Pages
import LandingPage from './pages/LandingPage';
import AuthPage, { homeFor } from './pages/AuthPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import LegalPage from './pages/LegalPage';
import NewHostDashboard from './pages/NewHostDashboard';
import GuestDashboard from './pages/GuestDashboard';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import PropertyDetails from './pages/PropertyDetails';
import HostLandingPage from './pages/HostLandingPage';
import Navbar from './components/Navbar';
import useReferralClaim from './hooks/useReferralClaim';
import { initNativePush } from './lib/push';
import SharedWishlist from './pages/SharedWishlist';
import Footer from './components/Footer';

// Mobile Pages
import MobileLanding from './pages/mobile/MobileLanding';
import MobileHostDashboard from './pages/mobile/MobileHostDashboard';
import MobileAdminDashboard from './pages/mobile/MobileAdminDashboard';
import AppWelcome from './pages/mobile/AppWelcome';
import CookieConsent, { RouteTracker } from './components/CookieConsent';
import SupportWidget from './components/SupportWidget';
import ReviewPrompt from './components/ReviewPrompt';
import AppLaunch from './components/app/AppLaunch';
import { GOOGLE_CLIENT_ID, GOOGLE_ENABLED } from './lib/config';
import { isNativeApp } from './lib/native';
import CityPage from './pages/growth/CityPage';
import ComparePage from './pages/growth/ComparePage';
import InvoicePage from './pages/growth/InvoicePage';
import OffersPage from './pages/growth/OffersPage';

// Hook to detect mobile
const useIsMobile = () => {
    // Decide on the first render (no desktop flash on phones). The Android/iOS
    // app always uses the mobile layout.
    const detect = () => isNativeApp || window.innerWidth < 768;
    const [isMobile, setIsMobile] = useState(detect);
    
    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(detect());
        };
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);
    
    return isMobile;
};

// Protected Route Wrapper
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
    const { user, loading } = useAuth();
    const location = useLocation();
    
    if (loading) return (
        <div className="min-h-screen flex items-center justify-center bg-stone-50">
            <div className="text-center">
                <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-stone-500">Loading...</p>
            </div>
        </div>
    );
    
    if (!user) {
        return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
        return <Navigate to={homeFor(user.role)} replace />;
    }

    return children;
};

// Desktop Layout (only for non-mobile)
const DesktopLayout = ({ children }) => {
    return (
        <div className="min-h-screen bg-stone-50 flex flex-col font-sans text-stone-900">
            <Navbar />
            <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {children}
            </main>
            <Footer />
        </div>
    );
};

// Main Layout - chooses mobile or desktop
const Layout = ({ children }) => {
    const isMobile = useIsMobile();
    
    if (isMobile) {
        // Mobile views handle their own layout
        return (
            <>
                {children}
            </>
        );
    }
    
    return <DesktopLayout>{children}</DesktopLayout>;
};

// Android / iOS app: open on the sign-in screen (Airbnb-style) when nobody is signed in.
const AppHome = () => {
    const { user, loading } = useAuth();
    if (isNativeApp && loading) return <div className="min-h-screen bg-white" />;
    if (isNativeApp && !loading && !user && !sessionStorage.getItem('gobnb_welcome_done')) {
        return <Navigate to="/welcome" replace />;
    }
    return <MobileLanding />;
};

// Responsive Landing Page
const ResponsiveLandingPage = () => {
    const isMobile = useIsMobile();
    return isMobile ? <MobileLanding /> : <LandingPage />;
};

// Responsive Host Dashboard
const ResponsiveHostDashboard = () => {
    const isMobile = useIsMobile();
    return isMobile ? <MobileHostDashboard /> : <NewHostDashboard />;
};

// Responsive Super Admin Dashboard
const ResponsiveSuperAdminDashboard = () => {
    const isMobile = useIsMobile();
    return isMobile ? <MobileAdminDashboard /> : <SuperAdminDashboard />;
};

function AppRoutes() {
  const isMobile = useIsMobile();
  const { user } = useAuth();
  useReferralClaim(user);
  const navigateTo = useNavigate();
  useEffect(() => { initNativePush(navigateTo); }, [navigateTo]);
  
  return (
    <Routes>
      {/* Super Admin Routes - Full Dashboard without Navbar/Footer */}
      <Route path="/super-admin/*" element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
              <ResponsiveSuperAdminDashboard />
          </ProtectedRoute>
      } />
      
      {/* Host Dashboard - Full Dashboard without Navbar/Footer */}
      <Route path="/host/dashboard" element={
          <ProtectedRoute allowedRoles={['host', 'super_admin']}>
              <ResponsiveHostDashboard />
          </ProtectedRoute>
      } />
      
      {/* City pages (SEO), compare saved places, booking invoice: same on phone and desktop */}
      <Route path="/stays/:city" element={<CityPage />} />
      <Route path="/compare" element={<ComparePage />} />
      <Route path="/saved/:token" element={<SharedWishlist />} />
      <Route path="/offers" element={<OffersPage />} />
      <Route path="/invoice/:bookingId" element={<ProtectedRoute allowedRoles={['guest', 'host', 'admin', 'super_admin']}><InvoicePage /></ProtectedRoute>} />

      {/* Mobile routes without Layout wrapper */}
      {isMobile ? (
        <Route path="*" element={
          <>
          <Routes>
            <Route path="/" element={<AppHome />} />
            <Route path="/welcome" element={<AppWelcome />} />
            <Route path="/explore" element={<MobileLanding key="explore" />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/privacy" element={<LegalPage />} />
            <Route path="/terms" element={<LegalPage />} />
            <Route path="/properties/:id" element={<PropertyDetails />} />
            <Route path="/host-your-home" element={<HostLandingPage />} />
            
            {/* Guest Routes */}
            <Route path="/dashboard" element={
                <ProtectedRoute allowedRoles={['guest', 'host']}>
                    <GuestDashboard />
                </ProtectedRoute>
            } />
            
            {/* Admin Routes */}
            <Route path="/admin/dashboard" element={
                <ProtectedRoute allowedRoles={['admin', 'super_admin']}>
                    <MobileAdminDashboard />
                </ProtectedRoute>
            } />
            
            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
          </>
        } />
      ) : (
        /* Desktop routes - some with Layout, some without */
        <>
          {/* Guest-facing pages with built-in headers/footers - NO Layout wrapper */}
          <Route path="/" element={
            <>
              <LandingPage />
            </>
          } />
          <Route path="/welcome" element={<Navigate to="/login" replace />} />
          <Route path="/properties/:id" element={
            <>
              <PropertyDetails />
            </>
          } />
          <Route path="/host-your-home" element={
            <>
              <HostLandingPage />
            </>
          } />
          
          {/* Sign in / sign up and static pages - full-screen, own header */}
          {['/login', '/reset-password', '/privacy', '/terms'].map((path) => (
            <Route key={path} path={path} element={
              <>
                {path === '/login' ? <AuthPage /> : path === '/reset-password' ? <ResetPasswordPage /> : <LegalPage />}
              </>
            } />
          ))}

          {/* Guest Dashboard - has its own header, NO Layout wrapper */}
          <Route path="/dashboard" element={
            <ProtectedRoute allowedRoles={['guest', 'host']}>
              <GuestDashboard />
            </ProtectedRoute>
          } />
          
          {/* Other pages with Layout wrapper */}
          <Route path="*" element={
            <Layout>
              <Routes>
                {/* Admin Routes */}
                <Route path="/admin/dashboard" element={<Navigate to="/super-admin" replace />} />
                
                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" />} />
              </Routes>
            </Layout>
          } />
        </>
      )}
    </Routes>
  );
}

function App() {
  const app = (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
        <RouteTracker />
        <SupportWidget />
        <ReviewPrompt />
        <CookieConsent />
        <AppLaunch />
        <Toaster position="top-center" richColors closeButton mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }} />
      </BrowserRouter>
    </AuthProvider>
  );

  // Only load Google's sign-in script when a real client id is configured.
  return GOOGLE_ENABLED
    ? <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>{app}</GoogleOAuthProvider>
    : app;
}

export default App;
