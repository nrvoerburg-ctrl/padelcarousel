// Dagelijkse check (Vercel Cron, zie vercel.json): spreekt de database even aan,
// zodat Supabase het gratis project niet op pauze zet wegens inactiviteit.
// Leest of schrijft geen persoonsgegevens.

function databaseUrl(raw) {
  let v = String(raw ?? '').trim().replace(/^["']|["']$/g, '');
  const dash = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
  if (v && !/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    return new URL(v).origin;
  } catch {
    return '';
  }
}

export default async function handler(req, res) {
  const url = databaseUrl(process.env.VITE_SUPABASE_URL);
  const key = String(process.env.VITE_SUPABASE_KEY ?? '').trim();
  if (!url || !key) {
    res.status(500).json({ ok: false, error: 'VITE_SUPABASE_URL of VITE_SUPABASE_KEY ontbreekt' });
    return;
  }
  const results = [];
  for (const table of ['tournaments', 'rounds', 'profiles']) {
    try {
      const r = await fetch(`${url}/rest/v1/${table}?select=id&limit=1`, { headers: { apikey: key } });
      results.push({ table, status: r.status });
    } catch (e) {
      results.push({ table, error: String(e) });
    }
  }
  res.status(200).json({ ok: true, at: new Date().toISOString(), results });
}
