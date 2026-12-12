// Daily ping so the free-tier Supabase project never goes idle and pauses.
// Called by the cron in vercel.json. A harmless read counts as activity.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://cjonjfzpqtjpvrabjkla.supabase.co';
// The anon key is already public in the app; set SUPABASE_ANON_KEY in Vercel to avoid hardcoding it here.
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || '';

export default async function handler(req, res) {
  if (!SUPABASE_KEY) {
    return res.status(500).json({ ok: false, error: 'SUPABASE_ANON_KEY env var not set' });
  }
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/profiles?select=id&limit=1', {
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }
    });
    return res.status(200).json({ ok: r.ok, status: r.status, at: new Date().toISOString() });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message });
  }
}

