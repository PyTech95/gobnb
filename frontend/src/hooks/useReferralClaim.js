import { useEffect } from 'react';
import { toast } from 'sonner';
import { api } from '../lib/api';

const KEY = 'gobnb_ref';

/** Remember ?ref=CODE from an invite link; once the visitor is signed in as a guest/host, claim it (once). */
export default function useReferralClaim(user) {
    useEffect(() => {
        try {
            const code = new URLSearchParams(window.location.search).get('ref');
            if (code && /^[A-Za-z0-9]{3,20}$/.test(code)) localStorage.setItem(KEY, code.toUpperCase());
        } catch { /* private mode */ }
    }, []);
    useEffect(() => {
        if (!user || !['guest', 'host'].includes(user.role)) return;
        let code;
        try { code = localStorage.getItem(KEY); } catch { return; }
        if (!code) return;
        localStorage.removeItem(KEY);
        api.post('/referrals/claim', { code })
            .then((r) => toast.success(`🎉 ${r.data.coins} GoCoins added${r.data.inviter ? ` (invited by ${r.data.inviter})` : ''}`))
            .catch(() => { /* old account, own code or bad code: nothing to do */ });
    }, [user]);
}
