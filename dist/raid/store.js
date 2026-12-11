const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';

function splitPath(p) { return p.split('/').filter(Boolean); }

function createMock() {
  const KEY = 'raid-board-mock';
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
  let editor = sessionStorage.getItem(KEY + '-editor') === '1';
  return {
    mode: 'test',
    sub(path, cb) { const s = { path, cb }; subs.add(s); setTimeout(() => cb(structuredClone(get(path) ?? null))); return () => subs.delete(s); },
    async set(path, v) { if (!editor) throw new Error('read-only'); put(path, v); persist(); },
    async update(path, patch) { if (!editor) throw new Error('read-only'); for (const [k, v] of Object.entries(patch)) put(path + '/' + k, v); persist(); },
    async remove(path) { if (!editor) throw new Error('read-only'); put(path, null); persist(); },
    id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
    async login(pw) { editor = pw === 'test'; editor && sessionStorage.setItem(KEY + '-editor', '1'); return editor; },
    logout() { editor = false; sessionStorage.removeItem(KEY + '-editor'); },
    isEditor() { return editor; },
  };
}

async function createFirebase(config) {
  const [{ initializeApp }, dbm, authm] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-database.js'), import(FB + 'firebase-auth.js'),
  ]);
  const app = initializeApp(config);
  const db = dbm.getDatabase(app);
  const auth = authm.getAuth(app);
  const FLAG = 'raid-board-editor';
  let editor = false;
  await new Promise(res => { const u = authm.onAuthStateChanged(auth, user => { u(); res(user); }); });
  if (auth.currentUser && localStorage.getItem(FLAG) === auth.currentUser.uid) editor = true;
  const r = p => dbm.ref(db, p);
  return {
    mode: 'live',
    sub(path, cb) { return dbm.onValue(r(path), snap => cb(snap.val())); },
    set: (path, v) => dbm.set(r(path), v ?? null),
    update: (path, patch) => dbm.update(r(path), patch),
    remove: path => dbm.remove(r(path)),
    id: () => dbm.push(r('ids')).key,
    async login(pw) {
      try {
        if (!auth.currentUser) await authm.signInAnonymously(auth);
        await dbm.set(r('editors/' + auth.currentUser.uid), pw);
        editor = true; localStorage.setItem(FLAG, auth.currentUser.uid); return true;
      } catch { return false; }
    },
    logout() { editor = false; localStorage.removeItem(FLAG); },
    isEditor: () => editor,
  };
}

export async function createStore() {
  const cfg = window.RAID_FIREBASE_CONFIG;
  if (cfg && cfg.apiKey && cfg.databaseURL) {
    try { return await createFirebase(cfg); } catch (e) { console.error(e); }
  }
  return createMock();
}
