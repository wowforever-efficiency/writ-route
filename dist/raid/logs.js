const CLASS_MAP = { Warrior: 'warrior', Paladin: 'paladin', Hunter: 'hunter', Rogue: 'rogue', Priest: 'priest', Shaman: 'shaman', Mage: 'mage', Warlock: 'warlock', Druid: 'druid' };
const MELEE_SPECS = new Set(['Arms', 'Fury', 'Retribution', 'Enhancement', 'Feral', 'Survival', 'Combat', 'Assassination', 'Subtlety', 'Outlaw', 'Gladiator']);
export const ZONES = { underground: 3003, hyjal: 3002 };
const STEP = 500;

export function makeApi(base) {
  const call = async (query, variables) => {
    const r = await fetch(`${base}/gql`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables, lang: 'ko', cv: 2 }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) { const m = j.error || `HTTP ${r.status}`; throw new Error(/429/.test(m) ? '워크래프트 로그가 잠시 요청을 막았어요(요청이 너무 많음). 몇 분 뒤 다시 시도해 주세요.' : m); }
    if (j.errors?.length) throw new Error(j.errors[0].message || 'API error');
    return j.data;
  };
  return {
    async encounters(zoneId) {
      const d = await call('query($z:Int!){ worldData{ zone(id:$z){ id name encounters{ id name } } } }', { z: zoneId });
      return d.worldData.zone?.encounters || [];
    },
    async topKills(encounterId, page = 1, metric = 'speed') {
      const m = metric === 'execution' ? 'execution' : 'speed';
      const d = await call(`query($e:Int!,$p:Int){ worldData{ encounter(id:$e){ name fightRankings(metric: ${m}, page:$p) } } }`, { e: encounterId, p: page });
      const fr = d.worldData.encounter?.fightRankings;
      const list = (fr?.rankings || []).map((r, i) => ({ rank: (page - 1) * 50 + i + 1, code: r.report.code, fight: r.report.fightID, duration: r.duration, guild: r.guild?.name || '', region: r.server?.region || '', size: r.size, deaths: r.deaths, damageTaken: r.damageTaken, comp: { tank: r.tanks, heal: r.healers, melee: r.melee, ranged: r.ranged } }));
      list.more = !!fr?.hasMorePages;
      return list;
    },
    async lastPage(encounterId) {
      let lo = 1, hi = 1;
      while (hi < 128) { const l = await this.topKills(encounterId, hi * 2); if (!l.length) { hi = hi * 2; break; } lo = hi * 2; if (!l.more) return lo; hi = lo; }
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; const l = await this.topKills(encounterId, mid); if (l.length) lo = mid; else hi = mid; }
      return lo;
    },
    async fights(code) {
      const d = await call('query($c:String!){ reportData{ report(code:$c){ title fights(killType: Encounters){ id name encounterID kill startTime endTime fightPercentage } } } }', { c: code });
      const rep = d.reportData.report; if (!rep) throw new Error('로그를 찾지 못했어요.');
      return { title: rep.title, fights: rep.fights || [] };
    },
    async fight(code, fightId) {
      const d = await call('query($c:String!,$f:[Int]){ reportData{ report(code:$c){ title fights(fightIDs:$f){ id name encounterID kill startTime endTime enemyNPCs{ id gameID } } masterData{ actors{ id name type subType gameID petOwner } abilities{ gameID name icon } } playerDetails(fightIDs:$f) } } }', { c: code, f: [fightId] });
      const rep = d.reportData.report; if (!rep?.fights?.length) throw new Error('전투를 찾지 못했어요.');
      const f = rep.fights[0];
      let encName = null;
      try { const en = await call('query($e:Int!){ worldData{ encounter(id:$e){ name zone{ encounters{ id name } } } } }', { e: f.encounterID }); const ec = en.worldData.encounter; encName = ec?.zone?.encounters?.find(x => x.id === f.encounterID)?.name || ec?.name || null; } catch {}
      const events = [], casts = [], hits = [], begins = [];
      const playerIds = new Set(rep.masterData.actors.filter(a => a.type === 'Player').map(a => a.id)), petIds = new Set(rep.masterData.actors.filter(a => a.type === 'Pet').map(a => a.id));
      let start = f.startTime;
      for (let i = 0; i < 40 && start != null && start < f.endTime; i++) {
        const e = await call('query($c:String!,$f:[Int],$s:Float,$e:Float){ reportData{ report(code:$c){ events(fightIDs:$f, startTime:$s, endTime:$e, includeResources:true, limit:10000){ data nextPageTimestamp } } } }', { c: code, f: [fightId], s: start, e: f.endTime });
        const ev = e.reportData.report.events;
        for (const x of ev.data || []) {
          if (x.type === 'begincast' && x.abilityGameID) begins.push([x.timestamp, x.sourceID, x.abilityGameID, x.duration || 0]);
          if (x.type === 'cast' && x.abilityGameID) casts.push([x.timestamp, x.sourceID, x.abilityGameID, x.targetID]);
          else if ((x.type === 'damage' || x.type === 'applydebuff') && x.abilityGameID && playerIds.has(x.targetID) && !playerIds.has(x.sourceID) && !petIds.has(x.sourceID)) hits.push([x.timestamp, x.sourceID, x.abilityGameID, x.targetID, x.type === 'damage' ? (x.amount || 0) + (x.absorbed || 0) : 0]);
          if (x.x !== undefined && x.resourceActor) events.push([x.timestamp, x.resourceActor === 1 ? x.sourceID : x.targetID, x.x, x.y, x.hitPoints, x.maxHitPoints]);
        }
        start = ev.nextPageTimestamp;
      }
      return { title: rep.title, encName, fight: f, actors: rep.masterData.actors, abilities: rep.masterData.abilities || [], casts, hits, begins, details: rep.playerDetails?.data?.playerDetails || rep.playerDetails?.playerDetails || {}, events };
    },
  };
}

export function parseReportUrl(s) {
  s = String(s || '').trim();
  const code = (s.match(/reports\/([A-Za-z0-9]{8,})/) || s.match(/^([A-Za-z0-9]{14,20})$/) || [])[1];
  const fm = s.match(/[#?&]fight=(\d+|last)/);
  return code ? { code, fight: fm ? (fm[1] === 'last' ? 'last' : Number(fm[1])) : null } : null;
}

function roster(log) {
  const players = new Map();
  const add = (arr, role) => (arr || []).forEach(p => {
    const spec = p.specs?.[0]?.spec || '';
    const cls = CLASS_MAP[p.type] || null;
    let r = role;
    if (role === 'dps') r = MELEE_SPECS.has(spec) || p.type === 'Rogue' || (p.type === 'Warrior' && !spec) ? 'melee' : 'ranged';
    players.set(p.id, { id: p.id, name: p.name, cls, role: r, spec });
  });
  add(log.details.tanks, 'tank'); add(log.details.healers, 'heal'); add(log.details.dps, 'dps');
  const npcIds = new Set((log.fight.enemyNPCs || []).map(n => n.id)), count = new Map();
  for (const e of log.events) if (npcIds.has(e[1])) count.set(e[1], (count.get(e[1]) || 0) + 1);
  const npcs = log.actors.filter(a => a.type === 'NPC' && npcIds.has(a.id) && (count.get(a.id) || 0) >= 15).map(a => ({ id: a.id, name: a.name, n: count.get(a.id), named: a.name === log.fight.name, sub: a.subType === 'Boss' }));
  npcs.sort((a, b) => b.n - a.n);
  const main = npcs.find(n => n.named) || npcs.find(n => n.sub) || npcs[0];
  const maxN = main?.n || 0;
  npcs.forEach(n => { n.boss = n === main || (n.sub && n.n >= maxN * 0.3); });
  return { players, npcs };
}

function rawTracks(log, ids) {
  const t0 = log.fight.startTime, by = new Map();
  for (const [ts, id, x, y] of log.events) {
    if (!ids.has(id)) continue;
    let a = by.get(id); if (!a) by.set(id, a = []);
    a.push([ts - t0, -y, -x]);
  }
  for (const a of by.values()) a.sort((p, q) => p[0] - q[0]);
  return by;
}

export function frameOf(points) {
  const xs = points.map(p => p[1]).sort((a, b) => a - b), ys = points.map(p => p[2]).sort((a, b) => a - b);
  const q = (arr, k) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(arr.length * k)))];
  const x0 = q(xs, 0.02), x1 = q(xs, 0.98), y0 = q(ys, 0.02), y1 = q(ys, 0.98);
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), pad = 0.12;
  const s = Math.min(1600 * (1 - 2 * pad) / w, 1000 * (1 - 2 * pad) / h, 1.2);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { s, cx, cy, map: (x, y) => [Math.round(Math.max(20, Math.min(1580, 800 + (x - cx) * s))), Math.round(Math.max(20, Math.min(980, 500 + (y - cy) * s)))] };
}

function resample(track, dur, fr) {
  const out = [];
  let j = 0, last = null;
  for (let t = 0; t <= dur; t += STEP) {
    while (j < track.length - 1 && track[j + 1][0] <= t) j++;
    if (track[j][0] > t) continue;
    let p = track[j];
    if (j < track.length - 1 && track[j + 1][0] - track[j][0] < 4000) { const b = track[j + 1], k = (t - p[0]) / Math.max(1, b[0] - p[0]); p = [t, p[1] + (b[1] - p[1]) * k, p[2] + (b[2] - p[2]) * k]; }
    const [x, y] = fr.map(p[1], p[2]);
    if (last && last[1] === x && last[2] === y) { last.hold = t; continue; }
    if (last?.hold) out.push([last.hold, last[1], last[2]]);
    last = [t, x, y]; out.push(last);
  }
  if (last?.hold) out.push([last.hold, last[1], last[2]]);
  return out.map(p => [p[0], p[1], p[2]]);
}

const shortName = n => { const w = String(n || '').split(/\s+/)[0]; return w.length > 8 ? w.slice(0, 8) : w; };

export function buildTimelapse(log, newId) {
  const { players, npcs } = roster(log);
  const ids = new Set([...players.keys(), ...npcs.map(n => n.id)]);
  const tracks = rawTracks(log, ids);
  const all = []; for (const a of tracks.values()) for (const p of a) all.push(p);
  if (!all.length) throw new Error('이 전투에는 위치 기록이 없어요. 고급 전투 기록이 켜진 로그만 가져올 수 있어요.');
  const fr = frameOf(all), dur = log.fight.endTime - log.fight.startTime;
  const items = {}, rec = {}, itemOf = new Map(); let z = Date.now();
  const place = (aid, item) => {
    const tr = tracks.get(aid); if (!tr?.length) return;
    const r = resample(tr, dur, fr); if (!r.length) return;
    const id = newId(); items[id] = { ...item, x: r[0][1], y: r[0][2], z: z++ }; itemOf.set(aid, id);
    if (r.length > 1) rec[id] = r;
  };
  npcs.filter(n => n.boss).forEach(n => place(n.id, { k: 'boss', label: n.named && log.encName ? log.encName : n.name }));
  npcs.filter(n => !n.boss).slice(0, 12).forEach(n => place(n.id, { k: 'add', label: n.name.length > 10 ? n.name.slice(0, 10) : n.name }));
  const order = { tank: 0, heal: 1, melee: 2, ranged: 3 };
  [...players.values()].sort((a, b) => order[a.role] - order[b.role]).forEach(p => place(p.id, { k: 'tok', cls: p.cls, role: p.role, label: shortName(p.name), spec: p.spec }));
  return { items, rec: { dur, tracks: rec }, casts: buildCasts(log, players, npcs, itemOf), hp: buildHp(log, npcs), playerCount: players.size };
}

function buildHp(log, npcs) {
  const t0 = log.fight.startTime, dur = log.fight.endTime - t0, out = [];
  for (const n of npcs.filter(n => n.boss).slice(0, 4)) {
    const raw = log.events.filter(e => e[1] === n.id && e[4] != null && e[5] > 0).map(e => [e[0] - t0, e[4], e[5]]);
    if (raw.length < 2) continue;
    const max = Math.max(...raw.map(r => r[2]));
    const pts = []; let j = 0;
    for (let t = 0; t <= dur; t += 100) {
      while (j < raw.length - 1 && raw[j + 1][0] <= t) j++;
      const v = raw[j][0] <= t ? raw[j][1] : max;
      const hp = Math.round(Math.max(0, Math.min(max, v)));
      if (!pts.length || pts[pts.length - 1][1] !== hp) pts.push([Math.round(t / 100), hp]);
    }
    out.push({ name: n.named && log.encName ? log.encName : n.name, max, pts });
  }
  return out.length ? out : null;
}

const SKIP_ALLY = /^(Auto Shot|Shoot|자동 사격|사격|Attack|공격|Melee|근접 공격|자동 공격|Auto Attack)$/i;
const SKIP_ENEMY = /^(Melee|근접 공격|자동 공격|Auto Attack|Attack|공격)$/i;
function buildCasts(log, players, npcs, itemOf = new Map()) {
  if (!log.casts?.length && !log.hits?.length) return null;
  const abil = new Map((log.abilities || []).map(a => [a.gameID, a]));
  const actorsById = new Map(log.actors.map(a => [a.id, a]));
  const enemyIds = new Set([...(log.fight.enemyNPCs || []).map(n => n.id), ...npcs.map(n => n.id)]);
  const ab = [], abIdx = new Map(), ac = [], acIdx = new Map();
  const abOf = id => { if (!abIdx.has(id)) { const a = abil.get(id); abIdx.set(id, ab.length); ab.push([a?.name || `#${id}`, a?.icon || '']); } return abIdx.get(id); };
  const acOf = (id, info) => { if (!acIdx.has(id)) { acIdx.set(id, ac.length); ac.push(info); } return acIdx.get(id); };
  const allyOf = id => { const p = players.get(id); return acOf(id, [p.name.split(/\s+/)[0], p.cls || '', p.role, itemOf.get(id) || '']); };
  const enemyOf = id => { const n = actorsById.get(id); return acOf(id, [n?.name === log.fight.name && log.encName ? log.encName : (n?.name || '적'), '', 'enemy']); };
  const t0 = log.fight.startTime, e = [], a = [];
  for (const [ts, src, abId] of log.casts || []) {
    const t = Math.round((ts - t0) / 100); if (t < 0) continue;
    const name = abil.get(abId)?.name || '';
    if (players.has(src)) {
      if (SKIP_ALLY.test(name)) continue;
      a.push([t, abOf(abId), allyOf(src)]);
    } else if (enemyIds.has(src)) {
      if (SKIP_ENEMY.test(name)) continue;
      e.push({ ts, src, abId, hits: new Map() });
    }
  }
  const bySkill = new Map(), byAb = new Map(), byName = new Map();
  for (const c of e) { const k = `${c.src}:${c.abId}`; if (!bySkill.has(k)) bySkill.set(k, []); bySkill.get(k).push(c); if (!byAb.has(c.abId)) byAb.set(c.abId, []); byAb.get(c.abId).push(c); const nm = abil.get(c.abId)?.name; if (nm) { if (!byName.has(nm)) byName.set(nm, []); byName.get(nm).push(c); } }
  const loose = new Map();
  for (const [ts, src, abId, tgt, amt] of log.hits || []) {
    if (!players.has(tgt) || ts < t0) continue;
    if (SKIP_ENEMY.test(abil.get(abId)?.name || '')) continue;
    const near = list => { if (!list) return null; for (let i = list.length - 1; i >= 0; i--) if (list[i].ts <= ts) return ts - list[i].ts <= 6000 ? list[i] : null; return null; };
    let owner = near(bySkill.get(`${src}:${abId}`)) || near(byAb.get(abId)) || near(byName.get(abil.get(abId)?.name));
    if (!owner) {
      const k = `${src}:${abId}`, g = loose.get(k);
      if (g && ts - g.last <= 1500) owner = g; else { owner = { ts, src, abId, hits: new Map(), last: ts, loose: true }; loose.set(k, owner); e.push(owner); }
      owner.last = ts;
    }
    owner.hits.set(tgt, (owner.hits.get(tgt) || 0) + amt);
  }
  e.sort((p, q) => p.ts - q.ts);
  const enemy = e.filter(c => c.ts >= t0 && (enemyIds.has(c.src) || c.loose)).map(c => {
    const row = [Math.round((c.ts - t0) / 100), abOf(c.abId), enemyOf(c.src)];
    if (c.hits.size) row.push([...c.hits].sort((p, q) => q[1] - p[1]).slice(0, 40).map(([id, amt]) => [allyOf(id), Math.round(amt)]));
    return row;
  });
  const dedupe = arr => arr.filter((x, i) => !(i && arr[i - 1][0] === x[0] && arr[i - 1][1] === x[1] && arr[i - 1][2] === x[2] && !x[3] && !arr[i - 1][3]));
  const bySrc = new Map();
  for (const c of log.casts || []) { if (!bySrc.has(c[1])) bySrc.set(c[1], []); bySrc.get(c[1]).push(c); }
  const bSrc = new Map();
  for (const b of log.begins || []) { if (!bSrc.has(b[1])) bSrc.set(b[1], []); bSrc.get(b[1]).push(b); }
  const b = [];
  for (const [src, list] of bSrc) {
    const isAlly = players.has(src), isEnemy = enemyIds.has(src);
    if (!isAlly && !isEnemy) continue;
    const cs = bySrc.get(src) || [];
    list.forEach((bg, i) => {
      const [ts, , abId, d] = bg; if (ts < t0) return;
      const nextBegin = list[i + 1]?.[0] ?? Infinity;
      const done = cs.find(c => c[0] >= ts && c[2] === abId && c[0] - ts <= 15000 && c[0] <= nextBegin + 50);
      let end = done ? done[0] : Math.min(nextBegin, ts + (d || 3000));
      if (end <= ts) end = ts + 300;
      b.push([Math.round((ts - t0) / 100), abOf(abId), isAlly ? allyOf(src) : enemyOf(src), Math.round((end - t0) / 100), done ? 1 : 0, isAlly ? 1 : 0]);
    });
  }
  b.sort((p, q) => p[0] - q[0]);
  return { ab, ac, e: dedupe(enemy).slice(0, 3000), a: dedupe(a).slice(0, 6000), b: b.slice(0, 5000) };
}

export function buildRecommend(logs, opts = {}) {
  const from = opts.from ?? 0, to = opts.to ?? Infinity;
  const pts = { boss: [], tank: [], heal: [], melee: [], ranged: [] };
  for (const log of logs) {
    const { players, npcs } = roster(log);
    const boss = npcs.find(n => n.named) || npcs.find(n => n.boss);
    const ids = new Set([...players.keys(), ...(boss ? [boss.id] : [])]);
    const tracks = rawTracks(log, ids);
    for (const [id, tr] of tracks) {
      const role = boss && id === boss.id ? 'boss' : players.get(id)?.role;
      if (!role) continue;
      const dur = log.fight.endTime - log.fight.startTime;
      for (let t = Math.max(0, from); t <= Math.min(dur, to); t += 1000) {
        let j = 0; while (j < tr.length - 1 && tr[j + 1][0] <= t) j++;
        if (tr[j][0] <= t) pts[role].push([t, tr[j][1], tr[j][2]]);
      }
    }
  }
  const all = Object.values(pts).flat();
  if (!all.length) throw new Error('위치 기록이 있는 로그가 없어요.');
  const fr = frameOf(all);
  const med = arr => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const out = {};
  for (const [role, arr] of Object.entries(pts)) {
    if (!arr.length) continue;
    const cx = med(arr.map(p => p[1])), cy = med(arr.map(p => p[2]));
    const d = med(arr.map(p => Math.hypot(p[1] - cx, p[2] - cy)));
    const [x, y] = fr.map(cx, cy);
    out[role] = { x, y, r: Math.max(30, Math.round(d * fr.s)), n: arr.length };
  }
  return out;
}

export const fmtDur = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
