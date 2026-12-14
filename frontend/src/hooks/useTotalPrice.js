import { useEffect, useState } from 'react';

const KEY = 'gobnb_show_total';
const EVT = 'gobnb-total-price';

/** Airbnb-style "Display total price" switch, remembered on this device and shared by every listing card. */
export default function useTotalPrice() {
    const [on, setOn] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
    useEffect(() => {
        const sync = () => { try { setOn(localStorage.getItem(KEY) === '1'); } catch { /* ignore */ } };
        window.addEventListener(EVT, sync);
        return () => window.removeEventListener(EVT, sync);
    }, []);
    const set = (v) => {
        try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* ignore */ }
        window.dispatchEvent(new Event(EVT));
    };
    return [on, set];
}
