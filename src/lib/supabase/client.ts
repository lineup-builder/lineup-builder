import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase environment variables. Please check your .env.local file."
  );
}

// Keep a single client per browser tab. Vite HMR re-runs this module on
// edits; creating a second auth client in the same tab makes the two compete
// for the auth-token lock ("Acquiring an exclusive Navigator LockManager lock
// ... immediately failed").
const globalForSupabase = globalThis as typeof globalThis & {
  __lineupSupabase?: SupabaseClient<Database>;
};

export const supabase: SupabaseClient<Database> =
  globalForSupabase.__lineupSupabase ??
  createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });

globalForSupabase.__lineupSupabase = supabase;
