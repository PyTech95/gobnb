// Brand assets in one place. The logo is served by our own API
// (GET /api/brand/logo): the one uploaded in Admin > System Settings > Brand,
// else our saved copy of the original GoBnB logo. REACT_APP_LOGO_URL can still override it.
import { API } from './config';

export const LOGO_URL = process.env.REACT_APP_LOGO_URL || `${API}/brand/logo`;
export const BRAND_COLOR = '#e07b39';
