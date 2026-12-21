// The two services behind playing together. These three values are public by design: they end up in every visitor's browser, and the rules in supabase/schema.sql are what protects the data.
// NEVER put a secret here: nothing that starts with sk_ (Clerk) or sb_secret_ (Supabase), and no service_role key. `npm test` refuses them.
// While they are empty the button "Chơi cùng bạn" stays hidden and the page works as a game for one.
export const KEYS = {
  clerk: import.meta.env?.VITE_CLERK_PUBLISHABLE_KEY ?? 'pk_test_YWR2YW5jZWQtbGVtbWluZy0zOTkyLmNsZXJrLmFjY291bnRzLmRldiQ',          // pk_test_...   Clerk > API keys
  supabaseUrl: import.meta.env?.VITE_SUPABASE_URL ?? 'https://xruqcgcgqwwhkrvvlliw.supabase.co',             // https://xxxx.supabase.co   Supabase > Project Settings > Data API
  supabaseKey: import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_h_foykhHMj4FAJ3OCfjN-Q_v6okb3vB'  // sb_publishable_...   Supabase > Project Settings > API Keys
}
