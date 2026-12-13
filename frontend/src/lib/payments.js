// Razorpay checkout. In demo mode (no keys saved by the admin yet) the
// payment is simulated so the whole booking flow can still be tested.
import { api } from './api';

const loadScript = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment page. Check your internet connection.'));
    document.body.appendChild(s);
  });

export async function createOrder(bookingId, plan = 'full') {
  const { data } = await api.post('/payments/order', { booking_id: bookingId, plan });
  return data;
}

export async function completeDemoPayment(bookingId) {
  await api.post('/payments/verify', { booking_id: bookingId, demo: true });
}

/** Opens Razorpay; resolves when the payment is verified, rejects on failure/close. */
export async function openRazorpay(bookingId, order) {
  await loadScript();
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount,
      currency: order.currency,
      name: order.name,
      description: order.description,
      prefill: order.prefill,
      theme: { color: '#e07b39' },
      handler: async (resp) => {
        try {
          await api.post('/payments/verify', { booking_id: bookingId, ...resp });
          resolve('paid');
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => reject(new Error('Payment was cancelled')) },
    });
    rzp.on('payment.failed', (r) => reject(new Error(r?.error?.description || 'Payment failed')));
    rzp.open();
  });
}
