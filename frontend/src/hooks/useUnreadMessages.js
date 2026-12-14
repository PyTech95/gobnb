import { useEffect, useState } from 'react';
import { api } from '../lib/api';

/** Total unread chat messages for the signed-in user (nav badges). Re-checks every 30 s while the tab is visible. */
export default function useUnreadMessages(enabled = true) {
    const [count, setCount] = useState(0);
    useEffect(() => {
        if (!enabled || !localStorage.getItem('token')) { setCount(0); return undefined; }
        let alive = true;
        const load = () => {
            if (document.hidden) return;
            api.get('/chat/unread').then((r) => alive && setCount(r.data?.unread || 0)).catch(() => {});
        };
        load();
        const t = setInterval(load, 30000);
        const onVis = () => load();
        document.addEventListener('visibilitychange', onVis);
        return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
    }, [enabled]);
    return count;
}
