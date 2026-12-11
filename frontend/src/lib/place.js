// Listing locations are saved as "House 12, Road, Candolim, Goa, India - 403515".
const parts = (loc) => (loc || '').replace(/\s*-\s*\d{6}\s*$/, '').split(',').map((x) => x.trim()).filter((x) => x && x.toLowerCase() !== 'india');

/** "Candolim" */
export const placeOf = (loc) => { const p = parts(loc); return p.length >= 2 ? p[p.length - 2] : (p[0] || ''); };

/** "Candolim, Goa" */
export const placeShort = (loc) => parts(loc).slice(-2).join(', ');
