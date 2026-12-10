/**
 * React Query Hooks for GoBnB
 * Provides centralized data fetching with automatic caching
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { API } from '../lib/config';


// Helper to get auth headers
const getAuthHeaders = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
});

// ==================== PROPERTIES ====================

export const useProperties = (params = {}) => {
  return useQuery({
    queryKey: ['properties', params],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/properties`, { params });
      return data;
    },
  });
};

export const useProperty = (propertyId) => {
  return useQuery({
    queryKey: ['property', propertyId],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/properties/${propertyId}`);
      return data;
    },
    enabled: !!propertyId,
  });
};

export const useHostProperties = () => {
  return useQuery({
    queryKey: ['hostProperties'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/host/properties`, getAuthHeaders());
      return data;
    },
  });
};

// ==================== BOOKINGS ====================

export const useMyBookings = () => {
  return useQuery({
    queryKey: ['myBookings'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/bookings/my-trips`, getAuthHeaders());
      return data;
    },
  });
};

export const useHostBookings = () => {
  return useQuery({
    queryKey: ['hostBookings'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/bookings/host`, getAuthHeaders());
      return data;
    },
  });
};

export const useAcceptBooking = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (bookingId) => {
      const { data } = await axios.post(
        `${API}/bookings/${bookingId}/accept`,
        {},
        getAuthHeaders()
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hostBookings'] });
      queryClient.invalidateQueries({ queryKey: ['adminBookings'] });
    },
  });
};

export const useRejectBooking = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (bookingId) => {
      const { data } = await axios.post(
        `${API}/bookings/${bookingId}/reject`,
        {},
        getAuthHeaders()
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hostBookings'] });
      queryClient.invalidateQueries({ queryKey: ['adminBookings'] });
    },
  });
};

// ==================== CONVERSATIONS ====================

export const useConversations = () => {
  return useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/conversations`, getAuthHeaders());
      return data;
    },
    refetchInterval: 10000, // Refetch every 10 seconds for real-time feel
  });
};

export const useMessages = (conversationId) => {
  return useQuery({
    queryKey: ['messages', conversationId],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/messages/${conversationId}`, getAuthHeaders());
      return data;
    },
    enabled: !!conversationId,
    refetchInterval: 3000, // Refetch every 3 seconds
  });
};

export const useSendMessage = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ conversationId, content }) => {
      const { data } = await axios.post(
        `${API}/messages`,
        { conversation_id: conversationId, content },
        getAuthHeaders()
      );
      return data;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['messages', variables.conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

// ==================== ADMIN ====================

export const useAdminStats = () => {
  return useQuery({
    queryKey: ['adminStats'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/admin/stats`, getAuthHeaders());
      return data;
    },
  });
};

export const useAdminProperties = (status = 'all') => {
  return useQuery({
    queryKey: ['adminProperties', status],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/admin/properties?status=${status}`, getAuthHeaders());
      return data;
    },
  });
};

export const useApproveProperty = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (propertyId) => {
      const { data } = await axios.post(
        `${API}/admin/properties/${propertyId}/approve`,
        {},
        getAuthHeaders()
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminProperties'] });
      queryClient.invalidateQueries({ queryKey: ['adminStats'] });
    },
  });
};

export const useRejectProperty = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (propertyId) => {
      const { data } = await axios.post(
        `${API}/admin/properties/${propertyId}/reject`,
        {},
        getAuthHeaders()
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminProperties'] });
      queryClient.invalidateQueries({ queryKey: ['adminStats'] });
    },
  });
};

export const useAdminHosts = () => {
  return useQuery({
    queryKey: ['adminHosts'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/admin/hosts`, getAuthHeaders());
      return data;
    },
  });
};

export const useAdminGuests = () => {
  return useQuery({
    queryKey: ['adminGuests'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/admin/guests`, getAuthHeaders());
      return data;
    },
  });
};

export const useAdminBookings = (status) => {
  return useQuery({
    queryKey: ['adminBookings', status],
    queryFn: async () => {
      const url = status ? `${API}/admin/bookings?status=${status}` : `${API}/admin/bookings`;
      const { data } = await axios.get(url, getAuthHeaders());
      return data;
    },
  });
};

// ==================== HOST ====================

export const useHostStats = () => {
  return useQuery({
    queryKey: ['hostStats'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/host/stats`, getAuthHeaders());
      return data;
    },
  });
};

export const useOTAConnections = () => {
  return useQuery({
    queryKey: ['otaConnections'],
    queryFn: async () => {
      const { data } = await axios.get(`${API}/host/ota-connections`, getAuthHeaders());
      return data;
    },
  });
};

export const useCreateOTAConnection = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (connectionData) => {
      const { data } = await axios.post(
        `${API}/host/ota-connections`,
        connectionData,
        getAuthHeaders()
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['otaConnections'] });
    },
  });
};

export const useSyncOTAConnection = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (connectionId) => {
      const { data } = await axios.post(
        `${API}/host/ota-connections/${connectionId}/sync`,
        {},
        getAuthHeaders()
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['otaConnections'] });
    },
  });
};

export const useDeleteOTAConnection = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (connectionId) => {
      const { data } = await axios.delete(
        `${API}/host/ota-connections/${connectionId}`,
        getAuthHeaders()
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['otaConnections'] });
    },
  });
};
