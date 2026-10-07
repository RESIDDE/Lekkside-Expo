import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase URL and Anon Key are missing from environment variables.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Always queries as the anon role, even when the visitor is signed in.
// RLS limits signed-in users to events/forms they created (admin isolation),
// so public listings of events and registration forms must go through this client.
export const publicSupabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storageKey: 'sb-public-anon',
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

// Public listings give up after this long so a hung request shows an error instead of an endless skeleton.
export const PUBLIC_FETCH_TIMEOUT_MS = 15_000;
