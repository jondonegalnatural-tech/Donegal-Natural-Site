export const BRAND = {
  green: '#1E4D2B',
  brown: '#6B4423',
  cream: '#F8F1E9',
  tan: '#D4B78F',
} as const;

export const SITE_ORIGIN = 'https://www.donegalnaturaldogtreats.com';
export const LOGIN_URL = `${SITE_ORIGIN}/login-portal`;
export const PRIVACY_URL = `${SITE_ORIGIN}/privacy`;
export const TERMS_URL = `${SITE_ORIGIN}/terms`;

export const APP_USER_AGENT_TOKEN = 'DonegalNaturalApp/1.0';

export type PortalRole = 'admin' | 'salesman' | 'customer';

/**
 * Who can use the iPhone app.
 * Admin view-as switches the saved role to salesman or customer, so those
 * roles stay open with admin.
 */
export const APP_ALLOWED_ROLES: readonly PortalRole[] = ['admin', 'salesman', 'customer'];

export const ROLE_PORTAL_PATHS: Record<PortalRole, readonly string[]> = {
  admin: ['/internal-portal', '/internal-portal.html'],
  salesman: ['/salesman-portal', '/salesman-portal.html'],
  customer: ['/wholesale-portal', '/wholesale-portal.html'],
};

export const SHARED_APP_PATHS = [
  '/login-portal',
  '/login-portal.html',
  '/privacy',
  '/privacy.html',
  '/terms',
  '/terms.html',
] as const;
