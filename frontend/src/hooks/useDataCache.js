import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API } from '../lib/config';


// Cache store
const cache = new Map();
const subscribers = new Map();

// Cache utilities
export const invalidateCache = (key) => {
    if (key) {
        cache.delete(key);
        // Notify subscribers
        const subs = subscribers.get(key) || [];
        subs.forEach(cb => cb());
    } else {
        cache.clear();
        subscribers.forEach((subs) => subs.forEach(cb => cb()));
    }
};

export const invalidateCachePattern = (pattern) => {
    const regex = new RegExp(pattern);
    cache.forEach((_, key) => {
        if (regex.test(key)) {
            cache.delete(key);
            const subs = subscribers.get(key) || [];
            subs.forEach(cb => cb());
        }
    });
};

// Custom hook for data fetching with cache
export const useQuery = (key, fetchFn, options = {}) => {
    const { enabled = true, staleTime = 30000, refetchOnMount = true } = options;
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchData = useCallback(async (forceRefresh = false) => {
        if (!enabled) return;

        const cached = cache.get(key);
        const now = Date.now();

        // Use cache if valid and not forcing refresh
        if (cached && !forceRefresh && (now - cached.timestamp < staleTime)) {
            setData(cached.data);
            setLoading(false);
            return;
        }

        setLoading(true);
        try {
            const result = await fetchFn();
            cache.set(key, { data: result, timestamp: now });
            setData(result);
            setError(null);
        } catch (err) {
            setError(err);
        } finally {
            setLoading(false);
        }
    }, [key, fetchFn, enabled, staleTime]);

    // Subscribe to cache invalidation
    useEffect(() => {
        const subs = subscribers.get(key) || [];
        const callback = () => fetchData(true);
        subs.push(callback);
        subscribers.set(key, subs);

        return () => {
            const idx = subs.indexOf(callback);
            if (idx > -1) subs.splice(idx, 1);
        };
    }, [key, fetchData]);

    // Initial fetch
    useEffect(() => {
        if (refetchOnMount) {
            fetchData();
        }
    }, [fetchData, refetchOnMount]);

    return { data, loading, error, refetch: () => fetchData(true) };
};

// Custom hook for mutations with automatic cache invalidation
export const useMutation = (mutationFn, options = {}) => {
    const { onSuccess, onError, invalidateKeys = [] } = options;
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const mutate = async (variables) => {
        setLoading(true);
        setError(null);
        try {
            const result = await mutationFn(variables);
            // Invalidate related caches
            invalidateKeys.forEach(key => invalidateCache(key));
            onSuccess?.(result, variables);
            return result;
        } catch (err) {
            setError(err);
            onError?.(err, variables);
            throw err;
        } finally {
            setLoading(false);
        }
    };

    return { mutate, loading, error };
};

// Pre-built API hooks
export const useProperties = (options = {}) => {
    const token = localStorage.getItem('token');
    return useQuery(
        'properties',
        async () => {
            const res = await axios.get(`${API}/properties`);
            return res.data;
        },
        options
    );
};

export const useHostProperties = (options = {}) => {
    const token = localStorage.getItem('token');
    return useQuery(
        'host-properties',
        async () => {
            const res = await axios.get(`${API}/host/properties`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        },
        options
    );
};

export const useBookings = (options = {}) => {
    const token = localStorage.getItem('token');
    return useQuery(
        'bookings',
        async () => {
            const res = await axios.get(`${API}/bookings/host`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        },
        options
    );
};

export const useAdminProperties = (options = {}) => {
    const token = localStorage.getItem('token');
    return useQuery(
        'admin-properties',
        async () => {
            const res = await axios.get(`${API}/admin/properties`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        },
        options
    );
};

// Mutation hooks with cache invalidation
export const useApproveProperty = () => {
    const token = localStorage.getItem('token');
    return useMutation(
        async (propertyId) => {
            const res = await axios.post(`${API}/admin/properties/${propertyId}/approve`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        },
        {
            invalidateKeys: ['admin-properties', 'properties', 'host-properties'],
            onSuccess: () => {
                console.log('Property approved, cache invalidated');
            }
        }
    );
};

export const useRejectProperty = () => {
    const token = localStorage.getItem('token');
    return useMutation(
        async (propertyId) => {
            const res = await axios.post(`${API}/admin/properties/${propertyId}/reject`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        },
        {
            invalidateKeys: ['admin-properties', 'properties', 'host-properties'],
            onSuccess: () => {
                console.log('Property rejected, cache invalidated');
            }
        }
    );
};

export const useCreateProperty = () => {
    const token = localStorage.getItem('token');
    return useMutation(
        async (propertyData) => {
            const res = await axios.post(`${API}/host/properties`, propertyData, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        },
        {
            invalidateKeys: ['host-properties', 'admin-properties'],
            onSuccess: () => {
                console.log('Property created, cache invalidated');
            }
        }
    );
};

export const useUpdateBooking = () => {
    const token = localStorage.getItem('token');
    return useMutation(
        async ({ bookingId, status }) => {
            const res = await axios.post(`${API}/bookings/${bookingId}/respond`, { status }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        },
        {
            invalidateKeys: ['bookings', 'host-bookings'],
            onSuccess: () => {
                console.log('Booking updated, cache invalidated');
            }
        }
    );
};

export default {
    useQuery,
    useMutation,
    invalidateCache,
    invalidateCachePattern,
    useProperties,
    useHostProperties,
    useBookings,
    useAdminProperties,
    useApproveProperty,
    useRejectProperty,
    useCreateProperty,
    useUpdateBooking
};
