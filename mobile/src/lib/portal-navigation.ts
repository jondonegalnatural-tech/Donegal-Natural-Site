import {
  APP_ALLOWED_ROLES,
  ROLE_PORTAL_PATHS,
  SHARED_APP_PATHS,
  SITE_ORIGIN,
  type PortalRole,
} from '@/constants/app';

const SITE_HOSTS = new Set([
  'www.donegalnaturaldogtreats.com',
  'donegalnaturaldogtreats.com',
]);

const IN_APP_HOST_SUFFIXES = [
  '.supabase.co',
  '.jsdelivr.net',
  '.cloudflare.com',
  '.googleapis.com',
  '.gstatic.com',
  '.google.com',
  '.openstreetmap.org',
  'unpkg.com',
];

export type NavigationDecision =
  | { action: 'allow' }
  | { action: 'external'; url: string }
  | { action: 'blocked-role'; url: string }
  | { action: 'deny' };

function hostAllowedInApp(hostname: string): boolean {
  if (SITE_HOSTS.has(hostname)) return true;
  return IN_APP_HOST_SUFFIXES.some(
    (suffix) => hostname === suffix.replace(/^\./, '') || hostname.endsWith(suffix),
  );
}

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

function pathMatches(pathname: string, allowed: readonly string[]): boolean {
  const path = normalizePath(pathname);
  return allowed.some((entry) => path === entry || path.startsWith(`${entry}/`));
}

export function portalPathForRole(role: string | null | undefined): string | null {
  if (role === 'admin' || role === 'salesman' || role === 'customer') {
    return ROLE_PORTAL_PATHS[role][0];
  }
  return null;
}

export function isAllowedRole(role: string | null | undefined): role is PortalRole {
  return APP_ALLOWED_ROLES.includes(role as PortalRole);
}

export function allowedSitePaths(): string[] {
  const rolePaths = APP_ALLOWED_ROLES.flatMap((role) => [...ROLE_PORTAL_PATHS[role]]);
  return [...SHARED_APP_PATHS, ...rolePaths, '/js', '/css', '/media'];
}

export function decideNavigation(rawUrl: string): NavigationDecision {
  if (!rawUrl || rawUrl === 'about:blank' || rawUrl.startsWith('about:')) {
    return { action: 'allow' };
  }

  if (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
    return { action: 'allow' };
  }

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { action: 'deny' };
  }

  if (url.protocol === 'mailto:' || url.protocol === 'tel:' || url.protocol === 'sms:') {
    return { action: 'external', url: rawUrl };
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { action: 'deny' };
  }

  if (!hostAllowedInApp(url.hostname)) {
    return { action: 'external', url: rawUrl };
  }

  if (!SITE_HOSTS.has(url.hostname)) {
    return { action: 'allow' };
  }

  const path = normalizePath(url.pathname);
  const blockedRole = (Object.keys(ROLE_PORTAL_PATHS) as PortalRole[]).find((role) =>
    pathMatches(path, ROLE_PORTAL_PATHS[role]),
  );

  if (blockedRole && !APP_ALLOWED_ROLES.includes(blockedRole)) {
    return { action: 'blocked-role', url: rawUrl };
  }

  if (
    pathMatches(path, allowedSitePaths()) ||
    path.startsWith('/js/') ||
    path.startsWith('/css/') ||
    path.startsWith('/media/')
  ) {
    return { action: 'allow' };
  }

  // Marketing pages stay on the website. The app opens the portals.
  if (path === '/' || path === '/index.html' || path === '/shop' || path === '/shop.html') {
    return { action: 'external', url: `${SITE_ORIGIN}${path === '/index.html' ? '/' : path}` };
  }

  return { action: 'allow' };
}

export const PORTAL_BOOTSTRAP_JS = `
(function () {
  try {
    document.documentElement.classList.add('dn-native-app');
    var meta = document.querySelector('meta[name="viewport"]');
    if (meta && meta.content.indexOf('viewport-fit') === -1) {
      meta.setAttribute('content', meta.content + ', viewport-fit=cover');
    }
    var raw = localStorage.getItem('currentUser');
    var role = null;
    if (raw) {
      try { role = JSON.parse(raw).role || null; } catch (e) {}
    }
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'session',
      role: role,
      href: location.href
    }));
  } catch (e) {}
})();
true;
`;

export const PORTAL_SIGNOUT_JS = `
(function () {
  try { localStorage.removeItem('currentUser'); } catch (e) {}
  try {
    if (window.supabaseClient && window.supabaseClient.auth) {
      window.supabaseClient.auth.signOut();
    }
  } catch (e) {}
})();
true;
`;
