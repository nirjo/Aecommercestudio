const BLOCKED_REDIRECT_PREFIXES = ['/login', '/register', '/auth/callback', '/api/'];

export function getSafeRedirectPath(rawNext: string | null | undefined, fallback = '/'): string {
  if (!rawNext || typeof rawNext !== 'string') return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  const lower = trimmed.toLowerCase();
  if (BLOCKED_REDIRECT_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(prefix))) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, 'https://aecommercestudio.vercel.app');
    if (parsed.origin !== 'https://aecommercestudio.vercel.app') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
