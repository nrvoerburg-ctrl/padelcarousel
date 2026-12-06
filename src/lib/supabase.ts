import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

export const isConfigured = Boolean(url && key);

export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Vertaalt Supabase-foutmeldingen naar leesbaar Nederlands waar dat kan. */
export function errorText(e: unknown): string {
  const msg =
    typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  if (/Invalid login credentials/i.test(msg)) return 'E-mailadres of wachtwoord klopt niet.';
  if (/already registered|already exists/i.test(msg)) return 'Er bestaat al een account met dit e-mailadres. Log in.';
  if (/Password should be at least/i.test(msg)) return 'Kies een wachtwoord van minimaal 6 tekens.';
  if (/rate limit/i.test(msg)) return 'Even te veel pogingen. Probeer het over een paar minuten opnieuw.';
  if (/Email not confirmed/i.test(msg)) return 'Je e-mailadres is nog niet bevestigd.';
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Geen verbinding. Check je internet en probeer opnieuw.';
  return msg;
}
