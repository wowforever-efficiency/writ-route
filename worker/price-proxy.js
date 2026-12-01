const ALLOWED_ORIGINS = ['https://wowforever-efficiency.github.io'];
const HOUSE = 110;
const MAX_IDS = 45;
const TTL_MS = 3 * 60 * 1000;
const memory = new Map();

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(origin) },
  });
}

async function latest(id) {
  const hit = memory.get(id);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const res = await fetch(`https://wow.kraplo.com/item/history?item_id=${id}&house=${HOUSE}&days=1`, {
    headers: { 'User-Agent': 'writ-route price proxy (wowforever-efficiency.github.io/writ-route)', 'Accept': 'application/json' },
  });
  if (!res.ok) throw new Error(`kraplo ${res.status}`);
  const data = await res.json();
  const point = (data.points || []).at(-1);
  const value = point ? { min: point.min, market: point.market, stock: point.quantity, t: point.t } : null;
  memory.set(id, { at: Date.now(), value });
  return value;
}

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    const url = new URL(request.url);
    if (url.pathname !== '/prices') return json({ error: 'not found' }, 404, origin);
    const ids = [...new Set((url.searchParams.get('ids') || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))];
    if (!ids.length || ids.length > MAX_IDS) return json({ error: `ids 1-${MAX_IDS}` }, 400, origin);
    const values = {};
    const failures = [];
    await Promise.all(ids.map(async id => {
      try { values[id] = await latest(id); } catch { failures.push(id); }
    }));
    return json({ house: HOUSE, values, failures, fetchedAt: new Date().toISOString() }, 200, origin);
  },
};
