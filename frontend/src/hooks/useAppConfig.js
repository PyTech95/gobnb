import { useEffect, useState } from 'react';
import { api } from '../lib/api';

let cache = null;
let inflight = null;

export const loadAppConfig = () => {
  if (cache) return Promise.resolve(cache);
  if (!inflight) {
    inflight = api.get('/config').then((r) => (cache = r.data)).catch(() => {
      inflight = null;
      return { guest_service_fee_percent: 12, payments: { demo: true, enabled: true } };
    });
  }
  return inflight;
};

export const refreshAppConfig = () => { cache = null; inflight = null; return loadAppConfig(); };

export default function useAppConfig() {
  const [config, setConfig] = useState(cache);
  useEffect(() => { let on = true; loadAppConfig().then((c) => on && setConfig(c)); return () => { on = false; }; }, []);
  return config;
}
