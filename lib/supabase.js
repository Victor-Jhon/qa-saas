import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // O callback da aplicação troca o código PKCE explicitamente.
    detectSessionInUrl: false,
  },
})

export async function verifyPassword(email, password) {
  const verifier = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await verifier.auth.signInWithPassword({ email, password });
  return { user: data?.user || null, client: verifier, error };
}
