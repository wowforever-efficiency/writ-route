const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CATS = { fix: ['🔧 고쳐주세요', 'fix'], add: ['✨ 추가해주세요', 'add'], etc: ['💬 기타 문의', 'etc'] };
const STATUS = { new: '접수', doing: '진행 중', done: '완료', hold: '보류' };
const PAGE = 30;

const S = { posts: {}, cat: 'fix', filter: 'all', hideDone: false, admin: false, shown: PAGE, api: null };

function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400); }

function ask({ title, text = '', value = '', input = true, type = 'text', ok = '확인', area = false }) {
  return new Promise(res => {
    const d = $('dlg'); let inp = $('dlgInput');
    if (area && inp.tagName !== 'TEXTAREA') { const ta = document.createElement('textarea'); ta.id = 'dlgInput'; inp.replaceWith(ta); inp = ta; }
    if (!area && inp.tagName === 'TEXTAREA') { const i = document.createElement('input'); i.id = 'dlgInput'; i.autocomplete = 'off'; inp.replaceWith(i); inp = i; }
    $('dlgTitle').textContent = title; $('dlgText').textContent = text;
    inp.hidden = !input; if (!area) inp.type = type; inp.value = value; $('dlgOk').textContent = ok;
    d.returnValue = '';
    d.onclose = () => res(d.returnValue === 'ok' ? (input ? inp.value.trim() : true) : null);
    d.showModal(); if (input) inp.focus();
  });
}

function timeAgo(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}일 전`;
  const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
}

async function firebaseApi(cfg) {
  const [{ initializeApp }, dbm, authm] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-database.js'), import(FB + 'firebase-auth.js')]);
  const app = initializeApp(cfg), db = dbm.getDatabase(app), auth = authm.getAuth(app);
  await new Promise(res => { const u = authm.onAuthStateChanged(auth, x => { u(); res(x); }); });
  const uid = async () => { if (!auth.currentUser) await authm.signInAnonymously(auth); return auth.currentUser.uid; };
  const r = p => p ? dbm.ref(db, p) : dbm.ref(db);
  return {
    mode: 'live', me: () => auth.currentUser?.uid || null,
    watch: cb => dbm.onValue(dbm.query(r('feedback'), dbm.limitToLast(300)), s => cb(s.val() || {}), () => cb({})),
    async post(p) { const u = await uid(); const id = dbm.push(r('feedback')).key; await dbm.update(r(''), { [`feedback/${id}`]: { ...p, uid: u, t: dbm.serverTimestamp() }, [`fbLast/${u}`]: dbm.serverTimestamp() }); },
    remove: id => dbm.remove(r(`feedback/${id}`)),
    patch: (id, v) => dbm.update(r(`feedback/${id}`), v),
    async adminLogin(pw) { const u = await uid(); try { await dbm.set(r(`admins/${u}`), pw); return true; } catch { return false; } },
    rooms: cb => dbm.onValue(r('roomIndex'), s => cb(s.val() || {}), () => cb(null)),
  };
}

function mockApi() {
  const KEY = 'raid-feedback-mock', subs = new Set();
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = v => { localStorage.setItem(KEY, JSON.stringify(v)); subs.forEach(cb => cb(v)); };
  return {
    mode: 'test', me: () => 'local',
    watch: cb => { subs.add(cb); setTimeout(() => cb(load())); return () => subs.delete(cb); },
    async post(p) { const v = load(); v[Date.now().toString(36)] = { ...p, uid: 'local', t: Date.now() }; save(v); },
    async remove(id) { const v = load(); delete v[id]; save(v); },
    async patch(id, x) { const v = load(); Object.assign(v[id], x); for (const k in x) if (x[k] === null) delete v[id][k]; save(v); },
    async adminLogin(pw) { return pw === 'test'; },
    rooms: cb => { const read = () => { try { return JSON.parse(localStorage.getItem('raid-board-mock2'))?.roomIndex || {}; } catch { return {}; } }; setTimeout(() => cb(read())); return () => {}; },
  };
}

function list() {
  return Object.entries(S.posts).map(([id, v]) => ({ id, ...v })).filter(p => p.body).sort((a, b) => (b.t || 0) - (a.t || 0));
}

function render() {
  const all = list();
  const cnt = k => all.filter(p => p.cat === k).length;
  $('cAll').textContent = all.length; $('cFix').textContent = cnt('fix'); $('cAdd').textContent = cnt('add'); $('cEtc').textContent = cnt('etc');
  const rows = all.filter(p => (S.filter === 'all' || p.cat === S.filter) && !(S.hideDone && p.status === 'done'));
  const me = S.api.me();
  $('list').innerHTML = rows.slice(0, S.shown).map(p => {
    const st = p.status || 'new', mine = me && p.uid === me;
    return `<li class="fb-item${st === 'done' ? ' is-done' : ''}">
      <div class="fb-meta"><span class="tag ${CATS[p.cat]?.[1] || 'etc'}">${esc(CATS[p.cat]?.[0] || '기타')}</span><span class="st ${st}">${STATUS[st] || '접수'}</span><b>${esc(p.nick || '익명')}</b><span>${timeAgo(p.t || Date.now())}</span>
        <span class="fb-actions">${mine || S.admin ? `<button type="button" data-del="${p.id}">삭제</button>` : ''}</span></div>
      <div class="fb-body">${esc(p.body)}</div>
      ${p.reply ? `<div class="fb-reply"><b>운영자 답변</b>${esc(p.reply)}</div>` : ''}
      ${S.admin ? `<div class="fb-admin"><select data-status="${p.id}" aria-label="처리 상태">${Object.entries(STATUS).map(([k, n]) => `<option value="${k}"${k === st ? ' selected' : ''}>${n}</option>`).join('')}</select><button type="button" class="btn ghost" data-reply="${p.id}">${p.reply ? '답변 고치기' : '답변 달기'}</button></div>` : ''}
    </li>`;
  }).join('') + (rows.length > S.shown ? '' : '');
  $('empty').hidden = rows.length > 0;
  $('empty').textContent = all.length ? '조건에 맞는 글이 없어요.' : '아직 남겨진 글이 없어요. 첫 글을 남겨주세요.';
  let more = document.querySelector('.fb-more');
  if (rows.length > S.shown) { if (!more) { more = document.createElement('button'); more.className = 'btn ghost fb-more'; more.type = 'button'; more.onclick = () => { S.shown += PAGE; render(); }; $('list').after(more); } more.textContent = `더 보기 (${rows.length - S.shown})`; }
  else more?.remove();
}

function renderRooms() {
  const box = $('rooms');
  if (!S.admin) { box.hidden = true; return; }
  box.hidden = false;
  if (S.roomData === null) { $('roomList').innerHTML = '<li class="fb-empty">방 목록을 불러오지 못했어요. Firebase 규칙이 최신인지 확인해 주세요.</li>'; $('roomCount').textContent = ''; return; }
  const rooms = Object.entries(S.roomData || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.created || 0) - (a.created || 0));
  $('roomCount').textContent = rooms.length;
  const base = location.pathname.replace(/feedback\.html$/, '');
  $('roomList').innerHTML = rooms.length ? rooms.map(r => `<li><a href="${base}?room=${encodeURIComponent(r.id)}" target="_blank" rel="noopener"><b>${esc(r.name)}</b><span class="room-id">?room=${esc(r.id)}</span><small>${r.created ? timeAgo(r.created) + ' 생성' : ''}</small></a></li>`).join('') : '<li class="fb-empty">아직 등록된 방이 없어요.</li>';
}
function watchRooms() {
  if (S.unRooms) { S.unRooms(); S.unRooms = null; }
  if (!S.admin) { renderRooms(); return; }
  S.roomData = {}; renderRooms();
  S.unRooms = S.api.rooms(v => { S.roomData = v; renderRooms(); });
}

function bind() {
  $('catPick').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    S.cat = b.dataset.cat;
    document.querySelectorAll('[data-cat]').forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', on); });
  });
  $('body').addEventListener('input', () => { $('count').textContent = `${$('body').value.length} / 1000`; });
  try { $('nick').value = localStorage.getItem('raid-fb-nick') || ''; } catch {}
  $('writeForm').addEventListener('submit', async e => {
    e.preventDefault();
    const body = $('body').value.trim(), nick = $('nick').value.trim().slice(0, 20);
    if (body.length < 2) { $('writeErr').textContent = '내용을 적어주세요.'; $('body').focus(); return; }
    $('writeErr').textContent = ''; $('submitBtn').disabled = true;
    try {
      await S.api.post({ cat: S.cat, body: body.slice(0, 1000), nick });
      try { localStorage.setItem('raid-fb-nick', nick); } catch {}
      $('body').value = ''; $('count').textContent = '0 / 1000'; toast('남겼어요. 고마워요!');
    } catch { $('writeErr').textContent = '저장하지 못했어요. 글은 30초에 한 번 남길 수 있어요. 잠시 뒤 다시 시도해 주세요.'; }
    $('submitBtn').disabled = false;
  });
  $('filter').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    S.filter = b.dataset.f; S.shown = PAGE;
    document.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('is-on', x === b));
    render();
  });
  $('hideDone').onchange = e => { S.hideDone = e.target.checked; render(); };
  $('list').addEventListener('click', async e => {
    const del = e.target.closest('[data-del]')?.dataset.del, rep = e.target.closest('[data-reply]')?.dataset.reply;
    if (del) { const ok = await ask({ title: '글 삭제', text: '이 글을 지울까요? 되돌릴 수 없어요.', input: false, ok: '삭제' }); if (ok) { try { await S.api.remove(del); toast('지웠어요.'); } catch { toast('지우지 못했어요.'); } } }
    if (rep) {
      const v = await ask({ title: '운영자 답변', value: S.posts[rep]?.reply || '', area: true, ok: '저장' });
      if (v !== null) { try { await S.api.patch(rep, { reply: v ? v.slice(0, 1000) : null }); toast('답변을 저장했어요.'); } catch { toast('저장하지 못했어요.'); } }
    }
  });
  $('list').addEventListener('change', async e => {
    const id = e.target.dataset.status; if (!id) return;
    try { await S.api.patch(id, { status: e.target.value === 'new' ? null : e.target.value }); toast('상태를 바꿨어요.'); } catch { toast('바꾸지 못했어요.'); }
  });
  $('adminBtn').onclick = async () => {
    if (S.admin) { S.admin = false; try { localStorage.removeItem('raid-fb-admin'); } catch {} $('adminBtn').textContent = '관리자'; render(); watchRooms(); return; }
    const pw = await ask({ title: '관리자', text: '관리자 비밀번호를 입력하세요.', type: 'password', ok: '들어가기' });
    if (!pw) return;
    if (await S.api.adminLogin(pw.toLowerCase())) { S.admin = true; try { localStorage.setItem('raid-fb-admin', S.api.me()); } catch {} $('adminBtn').textContent = '관리자 나가기'; toast('관리자 모드예요. 상태와 답변을 바꿀 수 있어요.'); render(); watchRooms(); }
    else toast('비밀번호가 맞지 않아요.');
  };
}

async function main() {
  const cfg = window.RAID_FIREBASE_CONFIG;
  try { S.api = cfg?.apiKey ? await firebaseApi(cfg) : mockApi(); } catch (e) { console.error(e); S.api = mockApi(); }
  $('modeChip').textContent = S.api.mode === 'test' ? '테스트 모드' : '● 실시간';
  try { if (S.api.me() && localStorage.getItem('raid-fb-admin') === S.api.me()) { S.admin = true; $('adminBtn').textContent = '관리자 나가기'; } } catch {}
  const back = document.referrer && new URL(document.referrer).pathname === location.pathname.replace(/feedback\.html$/, '') ? document.referrer : null;
  if (back) $('backLink').href = back;
  bind();
  S.api.watch(v => { S.posts = v; render(); });
  watchRooms();
  setInterval(render, 60000);
}
main();
