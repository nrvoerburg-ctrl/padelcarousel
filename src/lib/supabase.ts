import { createClient } from '@supabase/supabase-js';

const clean = (v: unknown) =>
  typeof v === 'string' ? v.trim().replace(/^["']|["']$/g, '').trim() : '';

/**
 * Maakt van wat er in Vercel is ingevuld een bruikbaar database-adres.
 * Vangt veelvoorkomende plakfouten op: spaties, aanhalingstekens, een
 * dashboard-link, ontbrekende https:// of een pad als /rest/v1/ erachter.
 */
export function normalizeUrl(raw: unknown): string {
  let v = clean(raw);
  if (!v) return '';
  const dash = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    return new URL(v).origin;
  } catch {
    return v;
  }
}

const url = normalizeUrl(import.meta.env.VITE_SUPABASE_URL);
const key = clean(import.meta.env.VITE_SUPABASE_KEY);

export const isConfigured = Boolean(url && key);
export const databaseHost = url ? url.replace(/^https?:\/\//, '') : '';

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
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg))
    return `De database is niet bereikbaar (${databaseHost}). Staat het Supabase-project op pauze, of klopt VITE_SUPABASE_URL in Vercel niet?`;
  if (/Invalid API key|No API key/i.test(msg))
    return 'De database weigert de sleutel. Controleer VITE_SUPABASE_KEY in Vercel (de Publishable key).';
  return msg;
}
