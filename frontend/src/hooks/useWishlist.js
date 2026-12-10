import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, errorMessage } from '../lib/api';

let shared = null; // Set of saved property ids, shared across screens
const listeners = new Set();
const emit = () => listeners.forEach((l) => l(new Set(shared)));

export default function useWishlist() {
  const navigate = useNavigate();
  const [ids, setIds] = useState(shared ? new Set(shared) : new Set());

  useEffect(() => {
    listeners.add(setIds);
    if (!shared && localStorage.getItem('token')) {
      api.get('/wishlist/ids').then((r) => { shared = new Set(r.data); emit(); }).catch(() => {});
    }
    return () => listeners.delete(setIds);
  }, []);

  const toggle = useCallback(async (propertyId, e) => {
    e?.preventDefault?.(); e?.stopPropagation?.();
    if (!localStorage.getItem('token')) {
      toast.info('Log in to save places you like');
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    shared = shared || new Set();
    const saved = shared.has(propertyId);
    saved ? shared.delete(propertyId) : shared.add(propertyId);
    emit();
    try {
      if (saved) await api.delete(`/wishlist/${propertyId}`);
      else { await api.post(`/wishlist/${propertyId}`); toast.success('Saved to your wishlist'); }
    } catch (err) {
      saved ? shared.add(propertyId) : shared.delete(propertyId);
      emit();
      toast.error(errorMessage(err));
    }
  }, [navigate]);

  return { saved: ids, isSaved: (id) => ids.has(id), toggle };
}

export const resetWishlistCache = () => { shared = null; };
