// Listing badges shared by every property card and the property page.
// "Guest favourite": well rated by enough guests (like Airbnb's badge, based only on real reviews).
export const isGuestFavourite = (p) => Number(p?.rating_avg || 0) >= 4.7 && Number(p?.review_count || 0) >= 3;

export const isInstantBook = (p) => Boolean(p?.instant_book);

// Google Maps link for a listing's address (no API key needed).
export const mapsUrl = (p) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    p?.latitude != null && p?.longitude != null ? `${p.latitude},${p.longitude}` : [p?.title, p?.location].filter(Boolean).join(', '))}`;

// WhatsApp share link with the listing URL (most Indian guests share stays on WhatsApp).
export const whatsappShareUrl = (title, url) =>
  `https://wa.me/?text=${encodeURIComponent(`${title ? `${title} on GoBnB: ` : ''}${url}`)}`;

// Cancellation policies in guest-friendly words (same rules as backend CANCELLATION_POLICIES).
export const CANCELLATION_TEXT = {
  flexible: { label: 'Flexible', text: 'Full refund if you cancel at least 24 hours before check-in.' },
  moderate: { label: 'Moderate', text: 'Full refund if you cancel at least 5 days before check-in.' },
  strict: { label: 'Strict', text: '50% refund if you cancel at least 7 days before check-in.' },
};

// "14:00" -> "2:00 PM"
export const formatTime = (t) => {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t)) return t || '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
