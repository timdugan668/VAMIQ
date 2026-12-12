const WAHOO = 'https://api.wahooligan.com';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const { access_token, refresh_token, mode, workout_id } = req.query;
  if (!access_token) return res.status(400).json({ error: 'No access token' });

  let currentToken = access_token;
  let newTokens = null;       // set if we refreshed during this request — MUST go back to the client
  let refreshFailed = false;

  const headers = (t) => ({ Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' });

  // Refresh at most once per request. Wahoo refresh tokens are single-use, so a second
  // attempt with the same token would fail and could invalidate the session.
  async function refreshOnce() {
    if (newTokens) return true;
    if (refreshFailed || !refresh_token) return false;
    try {
      const rr = await fetch(WAHOO + '/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token,
          client_id: process.env.WAHOO_CLIENT_ID || 'YqeOHPR6TZ8M5rqCMepKNDB23XqEFDWgQlrMbB6aPnI',
          client_secret: process.env.WAHOO_CLIENT_SECRET || ''
        }).toString()
      });
      const d = await rr.json().catch(() => ({}));
      if (rr.ok && d.access_token) {
        newTokens = { access_token: d.access_token, refresh_token: d.refresh_token || refresh_token };
        currentToken = d.access_token;
        return true;
      }
      console.error('[wahoo] refresh rejected:', rr.status, JSON.stringify(d).slice(0, 200));
    } catch (e) {
      console.error('[wahoo] refresh error:', e.message);
    }
    refreshFailed = true;
    return false;
  }

  // GET from Wahoo; on a 401, refresh once and retry
  async function wahooGet(path) {
    let r = await fetch(WAHOO + path, { headers: headers(currentToken) });
    if (r.status === 401 && (await refreshOnce())) {
      r = await fetch(WAHOO + path, { headers: headers(currentToken) });
    }
    return r;
  }

  // Send the response, always attaching refreshed tokens (even on errors) so the client can save them
  async function respond(r) {
    const text = await r.text();
    let body;
    try { body = text ? JSON.parse(text) : {}; }
    catch { body = { error: 'Unexpected response from Wahoo', status: r.status }; }

    let status = r.status;
    if (r.status === 401) {
      body = {
        error: 'refresh_failed',
        error_description: 'Wahoo rejected the saved tokens — please reconnect Wahoo.'
      };
    }
    if (newTokens && body && typeof body === 'object' && !Array.isArray(body)) {
      body.new_access_token = newTokens.access_token;
      body.new_refresh_token = newTokens.refresh_token;
    }
    return res.status(status).json(body);
  }

  try {
    if (mode === 'workout') {
      if (!/^\d+$/.test(String(workout_id || ''))) return res.status(400).json({ error: 'Invalid workout_id' });
      return respond(await wahooGet('/v1/workouts/' + workout_id));
    }
    if (mode === 'power_zones') return respond(await wahooGet('/v1/power_zones'));
    if (mode === 'user') return respond(await wahooGet('/v1/user'));

    // Default: list workouts
    return respond(await wahooGet('/v1/workouts?page=1&per_page=60&order=desc'));
  } catch (e) {
    console.error('[wahoo] handler error:', e.message);
    return res.status(500).json({ error: e.message });
  }
}
