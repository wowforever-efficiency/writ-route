const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const ROOM_RE = /^[a-z0-9-]{3,20}$/;

function splitPath(p) { return p.split('/').filter(Boolean); }

async function hashPw(room, pw) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`raid-board:${room}:${pw}`));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function createMock() {
  const KEY = 'raid-board-mock2';
  const UID = 'local';
  let tree = {};
  try { tree = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const subs = new Set();
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel(KEY) : null;
  const get = p => splitPath(p).reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), tree);
  const emit = () => { for (const s of subs) s.cb(structuredClone(get(s.path) ?? null)); };
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(tree)); } catch {} chan && chan.postMessage(1); emit(); };
  chan && (chan.onmessage = () => { try { tree = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {} emit(); });
  const put = (p, v) => {
    const ks = splitPath(p); let n = tree;
    for (let i = 0; i < ks.length - 1; i++) { if (!n[ks[i]] || typeof n[ks[i]] !== 'object') n[ks[i]] = {}; n = n[ks[i]]; }
    if (v === null || v === undefined) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = structuredClone(v);
  };
  const can = p => { const [a, room] = splitPath(p); return a === 'rooms' && room && get(`rooms/${room}/editors/${UID}`) === get(`rooms/${room}/pw`) && get(`rooms/${room}/pw`); };
  return {
    mode: 'test', uid: () => UID,
    sub(path, cb) { const s = { path, cb }; subs.add(s); setTimeout(() => cb(structuredClone(get(path) ?? null))); return () => subs.delete(s); },
    async get(path) { return structuredClone(get(path) ?? null); },
    async set(path, v) { if (!can(path)) throw new Error('PERMISSION_DENIED'); put(path, v); persist(); },
    async update(path, patch) { if (!can(path)) throw new Error('PERMISSION_DENIED'); for (const [k, v] of Object.entries(patch)) put(path + '/' + k, v); persist(); },
    async remove(path) { if (!can(path)) throw new Error('PERMISSION_DENIED'); put(path, null); persist(); },
    id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
    async createRoom(room, name, h) { if (get(`rooms/${room}/meta`)) throw new Error('exists'); put(`rooms/${room}`, { meta: { name, created: Date.now() }, pw: h, editors: { [UID]: h }, owner: UID }); persist(); },
    async indexRoom(room, m) { put(`roomIndex/${room}`, { name: m.name, created: m.created || 0 }); persist(); },
    async claim(room, h) { if (get(`rooms/${room}/pw`) !== h) throw new Error('PERMISSION_DENIED'); put(`rooms/${room}/editors/${UID}`, h); persist(); },
    async changePw(room, h, claim) { const o = get(`rooms/${room}/owner`); if (o && o !== UID) throw new Error('PERMISSION_DENIED'); put(`rooms/${room}/pw`, h); put(`rooms/${room}/editors/${UID}`, h); if (claim) put(`rooms/${room}/owner`, UID); persist(); },
  };
}

async function createFirebase(config) {
  const [{ initializeApp }, dbm, authm] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-database.js'), import(FB + 'firebase-auth.js'),
  ]);
  const app = initializeApp(config);
  const db = dbm.getDatabase(app);
  const auth = authm.getAuth(app);
  await new Promise(res => { const u = authm.onAuthStateChanged(auth, user => { u(); res(user); }); });
  const ensure = async () => { if (!auth.currentUser) await authm.signInAnonymously(auth); return auth.currentUser.uid; };
  const r = p => dbm.ref(db, p);
  return {
    mode: 'live', uid: () => auth.currentUser?.uid || null,
    sub(path, cb) { return dbm.onValue(r(path), snap => cb(snap.val()), () => cb(null)); },
    async get(path) { return (await dbm.get(r(path))).val(); },
    set: (path, v) => dbm.set(r(path), v ?? null),
    update: (path, patch) => dbm.update(r(path), patch),
    remove: path => dbm.remove(r(path)),
    id: () => dbm.push(r('ids')).key,
    async createRoom(room, name, h) { const uid = await ensure(); await dbm.update(r(`rooms/${room}`), { meta: { name, created: Date.now() }, pw: h, [`editors/${uid}`]: h, owner: uid }); },
    async indexRoom(room, m) { await ensure(); await dbm.set(r(`roomIndex/${room}`), { name: m.name, created: m.created || 0 }); },
    async claim(room, h) { const uid = await ensure(); await dbm.set(r(`rooms/${room}/editors/${uid}`), h); },
    async changePw(room, h, claim) { const uid = await ensure(); await dbm.update(r(`rooms/${room}`), { pw: h, [`editors/${uid}`]: h, ...(claim ? { owner: uid } : {}) }); },
  };
}

function scope(base, room) {
  const P = p => `rooms/${room}/${p}`;
  const FLAG = `raid-board-editor:${room}`;
  let editor = false;
  try { editor = !!base.uid() && localStorage.getItem(FLAG) === base.uid(); } catch {}
  const mark = on => { editor = on; try { on ? localStorage.setItem(FLAG, base.uid()) : localStorage.removeItem(FLAG); } catch {} };
  return {
    mode: base.mode, room,
    sub: (p, cb) => base.sub(P(p), cb),
    set: (p, v) => base.set(P(p), v),
    update: (p, v) => base.update(P(p), v),
    remove: p => base.remove(P(p)),
    id: () => base.id(),
    async login(pw) { try { await base.claim(room, await hashPw(room, pw)); mark(true); return true; } catch { return false; } },
    logout() { mark(false); },
    isEditor: () => editor,
    async changePw(pw, claim) { await base.changePw(room, await hashPw(room, pw), claim); mark(true); },
    async owner() { try { return await base.get(`rooms/${room}/owner`); } catch { return null; } },
    uid: () => base.uid(),
    isAdmin() { try { const u = base.uid(); return !!u && localStorage.getItem('raid-fb-admin') === u; } catch { return false; } },
    async rename(name) { await base.set(`rooms/${room}/meta/name`, name); },
  };
}

export async function createStore() {
  const cfg = window.RAID_FIREBASE_CONFIG;
  let base = null;
  if (cfg && cfg.apiKey && cfg.databaseURL) {
    try { base = await createFirebase(cfg); } catch (e) { console.error(e); }
  }
  base = base || createMock();
  const indexed = new Map();
  return {
    mode: base.mode,
    async roomMeta(room) { if (!ROOM_RE.test(room)) return null; try { return await base.get(`rooms/${room}/meta`); } catch { return null; } },
    async createRoom(room, name, pw) {
      if (!ROOM_RE.test(room)) throw new Error('bad-id');
      if (await this.roomMeta(room)) throw new Error('exists');
      await base.createRoom(room, name, await hashPw(room, pw));
      const s = scope(base, room); s.logout(); try { localStorage.setItem(`raid-board-editor:${room}`, base.uid()); } catch {}
      return scope(base, room);
    },
    room: room => scope(base, room),
    async adminRooms() { let f = null; try { f = localStorage.getItem('raid-fb-admin'); } catch {} if (!f || f !== base.uid()) return null; try { return (await base.get('roomIndex')) || {}; } catch { return null; } },
    async legacy() { try { const raids = await base.get('raids'), boards = await base.get('boards'); return raids ? { raids, boards: boards || {} } : null; } catch { return null; } },
    subMeta: (room, cb) => base.sub(`rooms/${room}/meta`, cb),
    indexRoom(room, m) { const k = `raid-indexed:${room}`; if (indexed.get(room) === m.name) return; try { if (sessionStorage.getItem(k) === m.name) return; } catch {} indexed.set(room, m.name); base.indexRoom(room, m).then(() => { try { sessionStorage.setItem(k, m.name); } catch {} }, () => indexed.delete(room)); },
  };
}
