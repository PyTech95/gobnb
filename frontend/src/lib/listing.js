// Listing badges shared by every property card and the property page.
// "Guest favourite": well rated by enough guests (like Airbnb's badge, based only on real reviews).
export const isGuestFavourite = (p) => Number(p?.rating_avg || 0) >= 4.7 && Number(p?.review_count || 0) >= 3;

export const isInstantBook = (p) => Boolean(p?.instant_book);

// Google Maps link for a listing's address (no API key needed).
export const mapsUrl = (p) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p?.title, p?.location].filter(Boolean).join(', '))}`;

// WhatsApp share link with the listing URL (most Indian guests share stays on WhatsApp).
export const whatsappShareUrl = (title, url) =>
  `https://wa.me/?text=${encodeURIComponent(`${title ? `${title} on GoBnB: ` : ''}${url}`)}`;
