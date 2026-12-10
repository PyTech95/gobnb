// Brand assets in one place. The logo still loads from the old Emergent CDN;
// put the real logo file at public/logo.png and set REACT_APP_LOGO_URL=/logo.png
// (or just change the default below) so the app does not depend on Emergent.
export const LOGO_URL =
  process.env.REACT_APP_LOGO_URL ||
  'https://customer-assets.emergentagent.com/job_rentals-gobnb/artifacts/qjzvg2xq_GOBnb.png';
export const BRAND_COLOR = '#e07b39';
