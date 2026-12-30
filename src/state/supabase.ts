import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type OAuthProvider = 'google' | 'github';

export const OAUTH_RETURN_HASH_KEY = 'arithma.oauthReturnHash';

const supabaseUrl =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
    : undefined;
const supabaseAnonKey =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()
    : undefined;

export const isCloudConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

const handledCodes = new Set<string>();
let inflightRedirect: Promise<{ error: string | null }> | null = null;

export function stripOAuthParams(restoreHash: boolean): void {
  if (typeof window === 'undefined') return;
  const prevHash = window.location.hash;
  const url = new URL(window.location.href);
  for (const param of ['code', 'state', 'error', 'error_description', 'error_code']) {
    url.searchParams.delete(param);
  }
  let nextHash = url.hash;
  if (restoreHash && (!nextHash || nextHash === '#/' || nextHash === '#')) {
    try {
      const saved = window.sessionStorage.getItem(OAUTH_RETURN_HASH_KEY);
      if (saved && saved.startsWith('#/')) {
        nextHash = saved;
      }
      window.sessionStorage.removeItem(OAUTH_RETURN_HASH_KEY);
    } catch {
      // sessionStorage unavailable
    }
  }
  const cleanUrl = `${url.pathname}${url.search}${nextHash}`;
  window.history.replaceState(window.history.state, '', cleanUrl);
  if (nextHash !== prevHash) {
    window.dispatchEvent(new Event('hashchange'));
  }
}

/**
 * Exchanges a PKCE ?code= query parameter once (safe under React 19 StrictMode)
 * and cleans query params without clobbering Arithma's #/ hash route.
 */
export function completeOAuthRedirect(): Promise<{ error: string | null }> {
  if (!supabase || typeof window === 'undefined') {
    return Promise.resolve({ error: null });
  }
  if (inflightRedirect) return inflightRedirect;

  const params = new URLSearchParams(window.location.search);
  const oauthError = params.get('error_description') || params.get('error');
  const code = params.get('code');

  if (!oauthError && !code) {
    return Promise.resolve({ error: null });
  }

  if (oauthError) {
    stripOAuthParams(true);
    return Promise.resolve({ error: oauthError });
  }

  if (!code || handledCodes.has(code)) {
    stripOAuthParams(true);
    return Promise.resolve({ error: null });
  }

  handledCodes.add(code);
  inflightRedirect = (async () => {
    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      stripOAuthParams(true);
      return { error: error ? error.message : null };
    } catch (err) {
      stripOAuthParams(true);
      return {
        error: err instanceof Error ? err.message : 'Unable to complete sign-in.',
      };
    } finally {
      inflightRedirect = null;
    }
  })();

  return inflightRedirect;
}

export async function signInWithOAuthProvider(
  provider: OAuthProvider,
): Promise<{ error: string | null }> {
  if (!supabase || typeof window === 'undefined') {
    return { error: 'Cloud sync is unavailable in this build.' };
  }
  try {
    const returnHash = window.location.hash.startsWith('#/')
      ? window.location.hash
      : '#/community';
    window.sessionStorage.setItem(OAUTH_RETURN_HASH_KEY, returnHash);
  } catch {
    // Ignore storage restriction
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}/`,
    },
  });
  return { error: error ? error.message : null };
}

export async function signOutCloud(): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  const { error } = await supabase.auth.signOut();
  return { error: error ? error.message : null };
}
