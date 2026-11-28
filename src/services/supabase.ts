import { createClient, SupabaseClient, Session, User } from '@supabase/supabase-js';
import { UserProfile } from '../types';

const STORAGE_KEYS = {
  SUPABASE_URL: 'gpt_supabase_url_v1',
  SUPABASE_ANON_KEY: 'gpt_supabase_anon_key_v1',
};

// Retrieve configured Supabase URL & Anon Key from localStorage or Vite environment
export function getSupabaseConfig(): { url: string; anonKey: string } {
  const localUrl = localStorage.getItem(STORAGE_KEYS.SUPABASE_URL)?.trim() || '';
  const localKey = localStorage.getItem(STORAGE_KEYS.SUPABASE_ANON_KEY)?.trim() || '';

  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string)?.trim() || '';
  const envKey =
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string)?.trim() ||
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string)?.trim() ||
    '';

  return {
    url: localUrl || envUrl,
    anonKey: localKey || envKey,
  };
}

export function saveSupabaseConfig(url: string, anonKey: string): void {
  if (url.trim()) {
    localStorage.setItem(STORAGE_KEYS.SUPABASE_URL, url.trim());
  } else {
    localStorage.removeItem(STORAGE_KEYS.SUPABASE_URL);
  }

  if (anonKey.trim()) {
    localStorage.setItem(STORAGE_KEYS.SUPABASE_ANON_KEY, anonKey.trim());
  } else {
    localStorage.removeItem(STORAGE_KEYS.SUPABASE_ANON_KEY);
  }

  // Reset client singleton so new config takes effect
  supabaseInstance = null;
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(url && anonKey && url.startsWith('http'));
}

// Singleton Supabase Client
let supabaseInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance;

  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey || !url.startsWith('http')) return null;

  try {
    supabaseInstance = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    return supabaseInstance;
  } catch (err) {
    console.error('Failed to create Supabase client', err);
    return null;
  }
}

// Convert Supabase User to UserProfile
export function mapSupabaseUserToProfile(user: User): UserProfile {
  const meta = user.user_metadata || {};
  const name = meta.full_name || meta.name || user.email?.split('@')[0] || 'Student';
  return {
    id: user.id,
    name,
    email: user.email || '',
    picture: meta.avatar_url || meta.picture || undefined,
    givenName: name.split(' ')[0],
    familyName: name.split(' ').slice(1).join(' '),
    provider: (user.app_metadata?.provider as 'google' | 'demo') || 'google',
    signedInAt: user.last_sign_in_at || new Date().toISOString(),
  };
}

// Test connectivity
export async function testSupabaseConnection(): Promise<{ success: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, message: 'Supabase URL or Anon Key is missing.' };
  }

  try {
    // Attempt a light ping by querying current auth session
    const { error } = await client.auth.getSession();
    if (error) {
      return { success: false, message: error.message };
    }
    return { success: true, message: 'Successfully connected to your Supabase project!' };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Connection failed';
    return { success: false, message: errorMsg };
  }
}

// Auth Actions
export async function supabaseSignInWithGoogle(): Promise<{ error: Error | null }> {
  const client = getSupabaseClient();
  if (!client) return { error: new Error('Supabase is not configured yet.') };

  try {
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    return { error: error ? new Error(error.message) : null };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err : new Error('Google OAuth failed') };
  }
}

export async function supabaseSignInWithEmail(
  email: string,
  pass: string
): Promise<{ user: UserProfile | null; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { user: null, error: 'Supabase is not configured yet.' };

  try {
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password: pass,
    });
    if (error) return { user: null, error: error.message };
    if (!data.user) return { user: null, error: 'No user returned' };

    return { user: mapSupabaseUserToProfile(data.user), error: null };
  } catch (err: unknown) {
    return { user: null, error: err instanceof Error ? err.message : 'Sign in failed' };
  }
}

export async function supabaseSignUpWithEmail(
  email: string,
  pass: string,
  fullName: string
): Promise<{ user: UserProfile | null; error: string | null; message?: string }> {
  const client = getSupabaseClient();
  if (!client) return { user: null, error: 'Supabase is not configured yet.' };

  try {
    const { data, error } = await client.auth.signUp({
      email,
      password: pass,
      options: {
        data: {
          full_name: fullName,
        },
      },
    });
    if (error) return { user: null, error: error.message };
    if (!data.user) return { user: null, error: 'Registration failed' };

    // If confirmation is required
    if (data.user && !data.session) {
      return {
        user: mapSupabaseUserToProfile(data.user),
        error: null,
        message: 'Account created! Please check your email to confirm registration before logging in.',
      };
    }

    return { user: mapSupabaseUserToProfile(data.user), error: null };
  } catch (err: unknown) {
    return { user: null, error: err instanceof Error ? err.message : 'Sign up failed' };
  }
}

export async function supabaseSignOut(): Promise<void> {
  const client = getSupabaseClient();
  if (client) {
    await client.auth.signOut();
  }
}

export function subscribeToSupabaseAuth(
  callback: (user: UserProfile | null, session: Session | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      callback(mapSupabaseUserToProfile(session.user), session);
    } else {
      callback(null, null);
    }
  });

  return () => {
    subscription.unsubscribe();
  };
}
