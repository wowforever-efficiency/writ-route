const TOKEN_HOST = 'https://www.warcraftlogs.com';
const HOSTS = ['https://forever.warcraftlogs.com', 'https://www.forever.warcraftlogs.com', 'https://ko.forever.warcraftlogs.com'];
const ORIGINS = ['https://wowforever-efficiency.github.io', 'http://localhost:8790'];
let token = null, tokenExp = 0, host = null;
const ZQ = '{ worldData { zones { id name encounters { id name } } } }';

function cors(req) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}
const json = (req, body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(req), ...extra } });

async function getToken(env) {
  if (token && Date.now() < tokenExp - 60000) return token;
  const cache = caches.default, key = new Request('https://cache.raid-logs/token-v1');
  const hit = await cache.match(key);
  if (hit) {
    const j = await hit.json();
    if (j.exp > Date.now() + 60000) { token = j.token; tokenExp = j.exp; return token; }
  }
  let r;
  for (let i = 0; i < 3; i++) {
    r = await fetch(`${TOKEN_HOST}/oauth/token`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(`${env.WCL_ID}:${env.WCL_SECRET}`), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (r.status !== 429) break;
    await new Promise(res => setTimeout(res, 1500 * (i + 1)));
  }
  if (!r.ok) throw new Error(`token ${r.status}`);
  const j = await r.json();
  token = j.access_token; tokenExp = Date.now() + (j.expires_in || 3600) * 1000;
  const ttl = Math.max(60, Math.floor((tokenExp - Date.now()) / 1000) - 120);
  await cache.put(key, new Response(JSON.stringify({ token, exp: tokenExp }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${ttl}` } }));
  return token;
}

async function gql(env, h, query, variables) {
  const t = await getToken(env);
  const r = await fetch(`${h}/api/v2/client`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { throw new Error(`api ${r.status}: ${text.slice(0, 120)}`); }
  if (!r.ok) throw new Error(`api ${r.status}: ${JSON.stringify(j).slice(0, 200)}`);
  return j;
}

async function pickHost(env) {
  if (env.WCL_HOST) return env.WCL_HOST;
  if (host) return host;
  const errors = [];
  for (const h of HOSTS) {
    try { const j = await gql(env, h, ZQ); if (j.data?.worldData) { host = h; return h; } errors.push(`${h}: ${JSON.stringify(j.errors || j).slice(0, 120)}`); }
    catch (e) { errors.push(`${h}: ${e.message}`); }
  }
  throw new Error(errors.join(' | '));
}

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    const url = new URL(req.url);
    if (!env.WCL_ID || !env.WCL_SECRET) return json(req, { error: 'WCL_ID / WCL_SECRET 비밀값이 설정되지 않았어요.' }, 500);
    try {
      if (url.pathname === '/probe') {
        const out = {};
        for (const h of HOSTS) {
          try { const j = await gql(env, h, ZQ); out[h] = j.data?.worldData ? { ok: true, zones: j.data.worldData.zones.map(z => `${z.id} ${z.name}`) } : { ok: false, res: JSON.stringify(j).slice(0, 300) }; }
          catch (e) { out[h] = { ok: false, error: e.message }; }
        }
        return json(req, out);
      }
      if (url.pathname === '/health') {
        const h = await pickHost(env);
        const j = await gql(env, h, '{ worldData { zones { id name encounters { id name } } } }');
        return json(req, { ok: true, host: h, zones: j.data?.worldData?.zones || [], errors: j.errors });
      }
      if (url.pathname === '/gql' && req.method === 'POST') {
        const body = await req.text();
        if (body.length > 20000) return json(req, { error: 'too large' }, 413);
        const { query, variables, lang } = JSON.parse(body);
        if (typeof query !== 'string' || /\bmutation\b/i.test(query)) return json(req, { error: 'bad query' }, 400);
        const cache = caches.default, key = new Request(`https://cache.raid-logs/${await sha(body)}`);
        const hit = await cache.match(key);
        if (hit) { const r = new Response(hit.body, hit); for (const [k, v] of Object.entries(cors(req))) r.headers.set(k, v); return r; }
        const h = lang === 'ko' ? 'https://ko.forever.warcraftlogs.com' : await pickHost(env);
        const j = await gql(env, h, query, variables);
        const res = json(req, j, 200, { 'Cache-Control': 'public, max-age=3600' });
        if (!j.errors) ctx.waitUntil(cache.put(key, res.clone()));
        return res;
      }
      return json(req, { error: 'not found' }, 404);
    } catch (e) {
      return json(req, { error: String(e.message || e) }, 502);
    }
  },
};
