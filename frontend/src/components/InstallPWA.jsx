import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Download, X } from 'lucide-react';
import { LOGO_URL } from '../lib/brand';

const InstallPWA = () => {
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [showPrompt, setShowPrompt] = useState(false);

    useEffect(() => {
        const handler = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
            
            // Check if user has dismissed before
            const dismissed = localStorage.getItem('pwa-install-dismissed');
            if (!dismissed) {
                setShowPrompt(true);
            }
        };

        window.addEventListener('beforeinstallprompt', handler);

        // Check if already installed
        if (window.matchMedia('(display-mode: standalone)').matches) {
            setShowPrompt(false);
        }

        return () => window.removeEventListener('beforeinstallprompt', handler);
    }, []);

    const handleInstall = async () => {
        if (!deferredPrompt) return;

        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;

        if (outcome === 'accepted') {
            console.log('User accepted PWA install');
        }

        setDeferredPrompt(null);
        setShowPrompt(false);
    };

    const handleDismiss = () => {
        setShowPrompt(false);
        localStorage.setItem('pwa-install-dismissed', 'true');
    };

    if (!showPrompt) return null;

    return (
        <div className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 bg-white rounded-lg shadow-2xl border border-stone-200 p-4 z-50 animate-in slide-in-from-bottom">
            <button
                onClick={handleDismiss}
                className="absolute top-2 right-2 text-stone-400 hover:text-stone-600"
            >
                <X className="h-4 w-4" />
            </button>

            <div className="flex gap-3">
                <div className="shrink-0">
                    <img 
                        src={LOGO_URL}
                        alt="GoBnB"
                        className="w-12 h-12 rounded-lg"
                    />
                </div>
                <div className="flex-1">
                    <h3 className="font-bold text-stone-900 mb-1">Install GoBnB App</h3>
                    <p className="text-sm text-stone-600 mb-3">
                        Install our app for quick access and offline support
                    </p>
                    <Button onClick={handleInstall} className="w-full" size="sm">
                        <Download className="h-4 w-4 mr-2" />
                        Install App
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default InstallPWA;
