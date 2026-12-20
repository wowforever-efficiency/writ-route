import { createStore, ROOM_RE } from './store.js?v=__V__';
import { makeApi, parseReportUrl, buildTimelapse, buildRecommend, fmtDur, ZONES } from './logs.js?v=__V__';
import { PATTERNS, TAGS, PATTERN_SOURCE, patternById, matchPattern, skillKey } from './patterns.js?v=__V__';

const RAIDS = [{ id: 'underground', name: '지하심굴' }, { id: 'hyjal', name: '하이잘 정상' }];
const CLASSES = {
  warrior: { n: '전사', c: '#C69B6D', roles: ['tank', 'melee'] },
  paladin: { n: '성기사', c: '#F48CBA', roles: ['tank', 'heal', 'melee'] },
  hunter: { n: '사냥꾼', c: '#AAD372', roles: ['ranged', 'melee'] },
  rogue: { n: '도적', c: '#FFF468', roles: ['melee'] },
  priest: { n: '사제', c: '#F2F2F2', roles: ['heal', 'ranged'] },
  shaman: { n: '주술사', c: '#0070DD', roles: ['heal', 'melee', 'ranged'] },
  mage: { n: '마법사', c: '#3FC7EB', roles: ['ranged'] },
  warlock: { n: '흑마법사', c: '#8788EE', roles: ['ranged'] },
  druid: { n: '드루이드', c: '#FF7C0A', roles: ['tank', 'heal', 'melee', 'ranged'] },
};
const SPECS = [
  ['warrior', 'tank', '전탱'], ['warrior', 'melee', '전딜'],
  ['paladin', 'tank', '보기'], ['paladin', 'heal', '신기'], ['paladin', 'melee', '징기'],
  ['hunter', 'ranged', '격냥'], ['hunter', 'ranged', '야냥'], ['hunter', 'melee', '생냥'],
  ['rogue', 'melee', '도적'],
  ['priest', 'heal', '힐사'], ['priest', 'ranged', '암사'],
  ['shaman', 'heal', '복술'], ['shaman', 'melee', '고술'], ['shaman', 'ranged', '정술'],
  ['mage', 'ranged', '마법사'], ['warlock', 'ranged', '흑마'],
  ['druid', 'tank', '야탱'], ['druid', 'melee', '야딜'], ['druid', 'heal', '회드'], ['druid', 'ranged', '조드'],
];
const ROLES = {
  tank: { n: '탱커', s: '탱', c: '#3567c9' },
  heal: { n: '힐러', s: '힐', c: '#2c9a47' },
  melee: { n: '근접 딜러', s: '근딜', c: '#c23d33' },
  ranged: { n: '원거리 딜러', s: '원딜', c: '#9b45c9' },
};
const MARKS = [
  { id: 'star', n: '별', c: '#f3d33b' }, { id: 'circle', n: '동그라미', c: '#f08a24' },
  { id: 'diamond', n: '다이아', c: '#c44fe0' }, { id: 'triangle', n: '세모', c: '#3fc24f' },
  { id: 'moon', n: '달', c: '#c9d3dc' }, { id: 'square', n: '네모', c: '#2f8ff0' },
  { id: 'cross', n: '엑스', c: '#e2392c' }, { id: 'skull', n: '해골', c: '#f4f1e6' },
];
const DRAW_COLORS = ['#e2392c', '#f08a24', '#e0b100', '#2fa84a', '#2f7fe0', '#a43fd0', '#3b2a1c'];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NS = 'http://www.w3.org/2000/svg';
const clone = o => JSON.parse(JSON.stringify(o ?? null));

const S = {
  store: null, raids: {}, raid: RAIDS[0].id, boss: null, phase: null,
  board: { items: {} }, unsubBoard: null, tool: 'select', color: DRAW_COLORS[0],
  sel: null, drag: null, undo: [], redo: [], follow: true, live: null,
};

const ICON = {
  tank: '<path d="M0-11L9-7.5V-1C9 5 5 9.5 0 11.5C-5 9.5-9 5-9-1V-7.5Z"/><path d="M0-7.5L5.5-5.3V-1C5.5 3 3.2 6 0 7.6Z" fill="#ffffff55" stroke="none"/>',
  heal: '<path d="M-3.6-10H3.6V-3.6H10V3.6H3.6V10H-3.6V3.6H-10V-3.6H-3.6Z"/>',
  melee: '<path d="M8.6-11.2L11.2-8.6L-0.6 3.2L-3.2 0.6Z"/><path d="M-7.6-0.2L0.2 7.6L-1.6 9.4L-9.4 1.6Z"/><path d="M-4.4 5.6L-8.8 10L-10.6 8.2L-6.2 3.8Z"/>',
  ranged: '<path d="M-4-11C9-6 9 6-4 11" fill="none" stroke-width="2.8"/><path d="M-4-11V11" fill="none" stroke-width="1.3"/><path d="M-10 0H8.5" fill="none" stroke-width="2.2"/><path d="M11 0L4.5-4.2V4.2Z"/>',
};

function roleGlyph(role, scale = 1) {
  return `<g transform="scale(${scale})" fill="#fff" stroke="#00000099" stroke-width="1.1" stroke-linejoin="round">${ICON[role] || ''}</g>`;
}
function tokenBody(color, role, r = 26) {
  return `<circle r="${r}" fill="url(#gold)"/><circle r="${r - 3.5}" fill="#120d06"/><circle r="${r - 5}" fill="${color}"/><circle r="${r - 5}" fill="url(#shade)"/>${roleGlyph(role, (r - 6) / 14)}`;
}
function markShape(id, c, r = 17) {
  const k = r / 17, o = 'stroke="#0009" stroke-width="2" stroke-linejoin="round"';
  switch (id) {
    case 'star': { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = (i % 2 ? 7 : 17) * k; p.push(`${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`); } return `<polygon points="${p.join(' ')}" fill="${c}" ${o}/>`; }
    case 'circle': return `<circle r="${14 * k}" fill="${c}" ${o}/>`;
    case 'diamond': return `<polygon points="0,${-17 * k} ${12 * k},0 0,${17 * k} ${-12 * k},0" fill="${c}" ${o}/>`;
    case 'triangle': return `<polygon points="0,${-16 * k} ${15 * k},${12 * k} ${-15 * k},${12 * k}" fill="${c}" ${o}/>`;
    case 'moon': return `<path d="M${5 * k},${-15 * k}A${15.5 * k},${15.5 * k} 0 1 0 ${5 * k},${15 * k}A${12 * k},${12 * k} 0 0 1 ${5 * k},${-15 * k}Z" fill="${c}" ${o}/>`;
    case 'square': return `<rect x="${-13 * k}" y="${-13 * k}" width="${26 * k}" height="${26 * k}" fill="${c}" ${o}/>`;
    case 'cross': return `<path d="M${-13 * k},${-9 * k}L${-9 * k},${-13 * k}L0,${-4 * k}L${9 * k},${-13 * k}L${13 * k},${-9 * k}L${4 * k},0L${13 * k},${9 * k}L${9 * k},${13 * k}L0,${4 * k}L${-9 * k},${13 * k}L${-13 * k},${9 * k}L${-4 * k},0Z" fill="${c}" ${o}/>`;
    case 'skull': return `<path d="M0,${-15 * k}C${10 * k},${-15 * k} ${14 * k},${-8 * k} ${13 * k},${-1 * k}C${12 * k},${5 * k} ${8 * k},${6 * k} ${7 * k},${11 * k}H${-7 * k}C${-8 * k},${6 * k} ${-12 * k},${5 * k} ${-13 * k},${-1 * k}C${-14 * k},${-8 * k} ${-10 * k},${-15 * k} 0,${-15 * k}Z" fill="${c}" ${o}/><circle cx="${-5 * k}" cy="${-1 * k}" r="${3.6 * k}" fill="#111"/><circle cx="${5 * k}" cy="${-1 * k}" r="${3.6 * k}" fill="#111"/><path d="M${-3 * k},${11 * k}V${15 * k}M0,${11 * k}V${15 * k}M${3 * k},${11 * k}V${15 * k}" stroke="${c}" stroke-width="${2 * k}"/>`;
  }
  return '';
}
function bossBody(r = 40) {
  const k = r / 40;
  return `<circle r="${r}" fill="url(#gold)"/><circle r="${r - 4}" fill="#1a0806"/><circle r="${r - 6}" fill="#7e1d16"/><circle r="${r - 6}" fill="url(#shade)"/>
  <g transform="scale(${k})" stroke="#000a" stroke-width="1.5" stroke-linejoin="round">
  <path d="M-13-10C-21-15-23-23-19-29C-17-21-13-17-8-15Z M13-10C21-15 23-23 19-29C17-21 13-17 8-15Z" fill="#e8dcc0"/>
  <path d="M0-19C12-19 17-10 16-2C15 6 10 8 9 14H-9C-10 8-15 6-16-2C-17-10-12-19 0-19Z" fill="#f1e8d2"/>
  <path d="M-6.5-4L-2-1.5L-4 3L-9 1Z M6.5-4L2-1.5L4 3L9 1Z" fill="#c4271c"/>
  <path d="M-5 14V19M0 14V19M5 14V19" stroke="#f1e8d2" stroke-width="2.4"/></g>`;
}
function addBody(r = 19) {
  const k = r / 19;
  return `<circle r="${r}" fill="#6b6255"/><circle r="${r - 2.5}" fill="#120d06"/><circle r="${r - 4}" fill="#8a4a1c"/><circle r="${r - 4}" fill="url(#shade)"/>
  <g transform="scale(${k})" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"><path d="M-7-6L-2 7M-1-8L3 6M5-7L8 4"/></g>`;
}

function itemSVG(it) {
  let body = '', labelY = 0;
  if (it.k === 'tok') {
    const c = it.cls && CLASSES[it.cls] ? CLASSES[it.cls].c : ROLES[it.role]?.c || '#888';
    body = tokenBody(c, it.role); labelY = 44;
  } else if (it.k === 'boss') { body = bossBody(); labelY = 60; }
  else if (it.k === 'add') { body = addBody(); labelY = 36; }
  else if (it.k === 'mark') { body = markShape(it.mark, MARKS.find(m => m.id === it.mark)?.c || '#fff', 19); labelY = 36; }
  else if (it.k === 'text') {
    return `<text class="label free" x="0" y="0" style="font-size:${it.size || 26}px;fill:${esc(it.color || '#fff')}" dominant-baseline="middle">${esc(it.label)}</text><rect class="hitbox" x="${-(String(it.label || '').length * (it.size || 26) * 0.55)}" y="${-(it.size || 26) * 0.7}" width="${String(it.label || '').length * (it.size || 26) * 1.1}" height="${(it.size || 26) * 1.4}" fill="transparent"/>`;
  }
  return body + (it.label ? `<text class="label" y="${labelY}">${esc(it.label)}</text>` : '');
}
const SCALE = 1.45;
const tokPct = () => Math.max(40, Math.min(160, Number(S.board?.tokScale) || 100));
const itemPct = it => Math.max(40, Math.min(250, Number(it.s) || 100)) / 100;
const scaleOf = it => (it.k === 'text' ? 1 : it.k === 'tok' ? tokPct() / 100 : SCALE) * itemPct(it);
const ITEM_R = it => scaleOf(it) * (it.k === 'boss' ? 44 : it.k === 'tok' ? 30 : it.k === 'add' ? 22 : it.k === 'mark' ? 22 : 26);

function shapeSVG(sh) {
  const c = esc(sh.color || '#fff');
  if (sh.k === 'circle') return `<circle class="shape" cx="${sh.x}" cy="${sh.y}" r="${sh.r}" stroke="${c}" stroke-width="4" fill="${c}" fill-opacity=".16"/><circle class="shape-hit" cx="${sh.x}" cy="${sh.y}" r="${sh.r}"/>`;
  const pts = sh.pts || [];
  if (pts.length < 2) return '';
  const d = 'M' + pts.map(p => p.map(n => Math.round(n)).join(',')).join('L');
  let head = '';
  if (sh.k === 'arrow') {
    const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 22;
    const p1 = [b[0] - L * Math.cos(ang - 0.45), b[1] - L * Math.sin(ang - 0.45)], p2 = [b[0] - L * Math.cos(ang + 0.45), b[1] - L * Math.sin(ang + 0.45)];
    head = `<polygon points="${b.join(',')} ${p1.map(Math.round).join(',')} ${p2.map(Math.round).join(',')}" fill="${c}" stroke="#FFFFFFcc" stroke-width="2"/>`;
  }
  const w = sh.k === 'pen' ? 4 : 6, dash = sh.k === 'line' ? '' : '';
  return `<path class="shape" d="${d}" stroke="#FFFFFFcc" stroke-width="${w + 4}"/><path class="shape" d="${d}" stroke="${c}" stroke-width="${w}" ${dash}/>${head}<path class="shape-hit" d="${d}"/>`;
}

const isShape = it => ['arrow', 'line', 'circle', 'pen'].includes(it.k);
const bp = () => `boards/${S.boss}/${S.phase}`;
const editing = () => document.body.classList.contains('editing');

function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }

function ask({ title, text = '', value = '', input = true, ok = '확인', type = 'text', danger = false }) {
  return new Promise(res => {
    const d = $('dlg'), inp = $('dlgInput');
    $('dlgTitle').textContent = title; $('dlgText').textContent = text;
    inp.hidden = !input; inp.type = type; inp.value = value; $('dlgOk').textContent = ok;
    $('dlgOk').classList.toggle('danger', danger);
    d.returnValue = '';
    d.onclose = () => res(d.returnValue === 'ok' ? (input ? inp.value.trim() : true) : null);
    d.showModal(); if (input) { inp.focus(); inp.select(); }
  });
}

async function write(fn, okMsg) {
  try { await fn(); if (okMsg) toast(okMsg); }
  catch (e) { console.error(e); toast('저장하지 못했습니다. 편집 비밀번호가 바뀌었다면 다시 들어와 주세요.'); S.store.logout(); setEditing(false); }
}

function bossesOf(rid) {
  const b = S.raids?.[rid]?.bosses || {};
  return Object.entries(b).map(([id, v]) => ({ id, ...v })).sort((a, c) => (a.order || 0) - (c.order || 0));
}
function phasesOf(boss) {
  const p = boss?.phases || {};
  return Object.entries(p).map(([id, v]) => ({ id, ...v })).sort((a, c) => (a.order || 0) - (c.order || 0));
}
const curBoss = () => bossesOf(S.raid).find(b => b.id === S.boss);

function renderRaidTabs() {
  $('raidTabs').innerHTML = RAIDS.map(r => `<button class="raid-tab${r.id === S.raid ? ' is-on' : ''}" data-raid="${r.id}" type="button">${esc(S.raids?.[r.id]?.name || r.name)}</button>`).join('');
  $('raidTitle').textContent = S.raids?.[S.raid]?.name || RAIDS.find(r => r.id === S.raid).name;
}

function renderBosses() {
  const list = bossesOf(S.raid);
  $('bossList').innerHTML = list.map((b, i) => `<li class="boss-item${b.id === S.boss ? ' is-on' : ''}" data-boss="${b.id}"${editing() ? ' draggable="true"' : ''}><button class="pick" type="button" data-pick="${b.id}"><span class="num">${i + 1}</span><span>${esc(b.name)}</span></button><span class="mini edit-only"><button type="button" data-move="${b.id}" data-dir="-1" title="위로"${i === 0 ? ' disabled' : ''}>▲</button><button type="button" data-move="${b.id}" data-dir="1" title="아래로"${i === list.length - 1 ? ' disabled' : ''}>▼</button><button type="button" data-rename="${b.id}" title="이름 바꾸기">✎</button><button type="button" data-delboss="${b.id}" title="삭제">✕</button></span></li>`).join('');
  $('bossHint').textContent = list.length ? '' : (editing() ? '＋를 눌러 보스를 추가하세요.' : '아직 등록된 보스가 없어요.');
}

function renderPhases() {
  const boss = curBoss();
  $('bossTitle').textContent = boss ? boss.name : (bossesOf(S.raid).length ? '보스를 고르세요' : '보스가 없습니다');
  const ph = phasesOf(boss);
  $('phaseTabs').innerHTML = boss ? ph.map(p => `<button class="phase-tab${p.id === S.phase ? ' is-on' : ''}" data-phase="${p.id}" type="button" title="${editing() ? '두 번 눌러 이름 바꾸기' : ''}">${esc(p.name)}${editing() && ph.length > 1 ? `<span class="x" data-delphase="${p.id}" title="페이즈 삭제">✕</span>` : ''}</button>`).join('') + (editing() ? '<button class="phase-tab phase-add" id="addPhase" type="button">＋ 페이즈</button>' : '') : '';
}

function renderBoard() {
  const items = S.board?.items || {};
  const entries = Object.entries(items).sort((a, b) => (a[1].z || 0) - (b[1].z || 0));
  let sh = '', it = '';
  for (const [id, v] of entries) {
    if (isShape(v)) sh += `<g class="item shape-item" data-id="${id}">${shapeSVG(v)}</g>`;
    else it += `<g class="item" data-id="${id}" transform="translate(${Math.round(v.x)},${Math.round(v.y)}) scale(${scaleOf(v)})">${itemSVG(v)}</g>`;
  }
  $('shapes').innerHTML = sh; $('items').innerHTML = it;
  const bg = $('bgImage');
  if (S.board?.bg) bg.setAttribute('href', S.board.bg); else bg.removeAttribute('href');
  renderSelection(); syncTeam(); syncSize();
  applyFrame(); renderRecBar(); renderCastPanels(); renderMembers(); renderHp();
  const empty = !S.boss ? (bossesOf(S.raid).length ? '왼쪽에서 보스를 고르세요.' : (editing() ? '왼쪽의 ＋로 보스를 추가하세요.' : '공대장이 아직 작전을 그리지 않았어요.')) : '';
  $('emptyNote').textContent = empty;
}

function renderSelection() {
  const ov = $('overlay');
  [...ov.querySelectorAll('.sel')].forEach(n => n.remove());
  const v = S.sel && S.board?.items?.[S.sel];
  if (!v || !editing()) { renderProps(); return; }
  let s = '';
  if (v.k === 'circle') s = `<circle class="sel-ring sel" cx="${v.x}" cy="${v.y}" r="${v.r + 6}"/><circle class="sel handle" data-handle="r" cx="${v.x + v.r}" cy="${v.y}" r="9" fill="#e7c873" stroke="#000" stroke-width="2" style="cursor:ew-resize"/>`;
  else if (isShape(v)) { const xs = v.pts.map(p => p[0]), ys = v.pts.map(p => p[1]); const x = Math.min(...xs) - 10, y = Math.min(...ys) - 10; s = `<rect class="sel-ring sel" x="${x}" y="${y}" width="${Math.max(...xs) - x + 10}" height="${Math.max(...ys) - y + 10}" rx="6"/>`; }
  else s = `<circle class="sel-ring sel" cx="${v.x}" cy="${v.y}" r="${v.k === 'text' ? 0 : ITEM_R(v) + 5}"/>`;
  ov.insertAdjacentHTML('beforeend', s);
  renderProps();
}

function renderProps() {
  const el = $('props'), v = S.sel && S.board?.items?.[S.sel];
  syncSize();
  if (!v || !editing()) { el.innerHTML = ''; el.dataset.sel = ''; return; }
  if (el.dataset.sel === S.sel && el.contains(document.activeElement) && document.activeElement.matches('input')) { const ps = $('propSize'); if (ps && document.activeElement !== ps) ps.value = Math.round(itemPct(v) * 100); return; }
  el.dataset.sel = S.sel;
  let h = '<h3>선택한 항목</h3>';
  if (v.k !== 'mark' && !isShape(v)) h += `<label for="propLabel">${v.k === 'text' ? '글자' : '이름표'}</label><input type="text" id="propLabel" maxlength="24" value="${esc(v.label || '')}" placeholder="${v.k === 'tok' ? '예: 1탱 홍길동' : '이름'}">`;
  if (v.k === 'tok') {
    h += `<label>직업색</label><div class="row">${`<button type="button" class="cls-dot${!v.cls ? ' is-on' : ''}" data-cls="" title="역할색" style="background:${ROLES[v.role].c}"></button>`}${Object.entries(CLASSES).map(([k, c]) => `<button type="button" class="cls-dot${v.cls === k ? ' is-on' : ''}" data-cls="${k}" title="${c.n}" style="background:${c.c}"></button>`).join('')}</div>`;
    h += `<label>역할</label><div class="row">${Object.entries(ROLES).map(([k, r]) => `<button type="button" class="chip${v.role === k ? ' is-on' : ''}" data-role="${k}">${r.n}</button>`).join('')}</div>`;
  }
  if (isShape(v) || v.k === 'text') h += `<label>색</label><div class="row">${DRAW_COLORS.map(c => `<button type="button" class="swatch${v.color === c ? ' is-on' : ''}" data-pcolor="${c}" style="background:${c}"></button>`).join('')}</div>`;
  if (!isShape(v)) h += `<label for="propSize">크기 <b class="prop-size-val">${Math.round(itemPct(v) * 100)}%</b></label><div class="row"><input type="range" id="propSize" min="40" max="250" step="10" value="${Math.round(itemPct(v) * 100)}"><button type="button" class="chip" id="propSizeReset">원래대로</button></div>`;
  h += `<div class="row" style="margin-top:12px"><button type="button" class="btn ghost" id="propFront">맨 앞으로</button><button type="button" class="btn ghost" id="propDel">삭제</button></div>`;
  el.innerHTML = h;
}

function renderPalette() {
  const tok = (color, role) => `<svg viewBox="-30 -30 60 60">${tokenBody(color, role)}</svg>`;
  let roster = '';
  for (const [k, r, s] of SPECS) { const c = CLASSES[k]; roster += `<button type="button" class="pal" data-add='${JSON.stringify({ k: 'tok', cls: k, role: r, spec: s })}' title="${s} · ${c.n} ${ROLES[r].n}">${tok(c.c, r)}<small>${s}</small></button>`; }
  $('palRoster').innerHTML = roster;
  $('teamSpec').innerHTML = SPECS.map(([, , s], i) => `<option value="${i}">${s}</option>`).join('');
  renderTeam();
  $('palRoles').innerHTML = Object.entries(ROLES).map(([k, r]) => `<button type="button" class="pal" data-add='${JSON.stringify({ k: 'tok', role: k })}' title="${r.n}">${tok(r.c, k)}<small>${r.s}</small></button>`).join('');
  $('palEnemies').innerHTML = `<button type="button" class="pal" data-add='{"k":"boss","label":"보스"}' title="보스"><svg viewBox="-46 -46 92 92">${bossBody()}</svg><small>보스</small></button><button type="button" class="pal" data-add='{"k":"add"}' title="쫄"><svg viewBox="-22 -22 44 44">${addBody()}</svg><small>쫄</small></button>`;
  $('palMarks').innerHTML = MARKS.map(m => `<button type="button" class="pal" data-add='{"k":"mark","mark":"${m.id}"}' title="${m.n}"><svg viewBox="-22 -22 44 44">${markShape(m.id, m.c, 19)}</svg><small>${m.n}</small></button>`).join('');
  $('drawColors').innerHTML = DRAW_COLORS.map(c => `<button type="button" class="swatch${c === S.color ? ' is-on' : ''}" data-color="${c}" style="background:${c}" title="그리기 색"></button>`).join('');
}

function teamList() {
  return Object.entries(S.raids?._roster || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.order || 0) - (b.order || 0));
}
function placedMembers() {
  const items = Object.values(S.board?.items || {}).filter(v => v.k === 'tok');
  return new Set(teamList().filter(m => items.some(v => v.member ? v.member === m.id : v.label === m.name && v.spec === m.spec)).map(m => m.id));
}
function renderTeam() {
  const tok = (color, role) => `<svg viewBox="-30 -30 60 60">${tokenBody(color, role)}</svg>`;
  const list = teamList(), placed = placedMembers(), left = list.filter(m => !placed.has(m.id));
  S.teamKey = list.map(m => m.id + (placed.has(m.id) ? '+' : '')).join(',');
  $('palTeam').innerHTML = left.map(m => { const c = CLASSES[m.cls] || { c: '#888', n: '' }; return `<button type="button" class="pal member" data-add='${JSON.stringify({ k: 'tok', cls: m.cls, role: m.role, spec: m.spec, label: m.name, member: m.id }).replace(/'/g, '&#39;')}' title="${esc(m.name)} · ${esc(m.spec)}">${tok(c.c, m.role)}<small>${esc(m.name)}</small><span class="spec">${esc(m.spec)}</span><span class="del" data-delmember="${m.id}" title="공대원 삭제">✕</span></button>`; }).join('');
  $('teamEmpty').hidden = list.length > 0;
  $('teamPlaced').textContent = !list.length ? '' : !left.length ? `공대원 ${list.length}명을 모두 배치했어요. 판에서 지우면 다시 여기로 돌아와요.` : placed.size ? `배치 ${placed.size}명 · 남은 공대원 ${left.length}명` : '';
  setPalTab(S.palTab || (list.length ? 'team' : 'all'), true);
}
function syncTeam() {
  const placed = placedMembers(), key = teamList().map(m => m.id + (placed.has(m.id) ? '+' : '')).join(',');
  if (key !== S.teamKey) renderTeam();
}
function setPalTab(t, keep) {
  if (!keep) { S.palTab = t; try { localStorage.setItem('raid-pal-tab', t); } catch {} }
  const cur = S.palTab || t;
  document.querySelectorAll('[data-ptab]').forEach(b => { b.classList.toggle('is-on', b.dataset.ptab === cur); b.setAttribute('aria-selected', b.dataset.ptab === cur); });
  $('palTeamWrap').hidden = cur !== 'team'; $('palRoster').hidden = cur !== 'all';
}

function syncSize() {
  const r = $('tokSize'); if (!r) return;
  const v = S.sel && S.board?.items?.[S.sel], sizable = v && !isShape(v);
  const mode = sizable ? 'item' : 'all', p = sizable ? Math.round(itemPct(v) * 100) : tokPct();
  r.max = mode === 'item' ? 250 : 160;
  r.disabled = !!(v && !sizable);
  if (S.sizeDrag?.mode !== mode || document.activeElement !== r) r.value = p;
  $('tokSizeVal').textContent = p + '%';
  $('tokSizeLabel').textContent = v ? (sizable ? '선택한 아이콘' : '선/원은 크기 고정') : '공대원 전체';
  r.closest('.size-ctl').classList.toggle('is-item', !!sizable);
}

function renderDefs() {
  $('defs').innerHTML = `<radialGradient id="boardFill" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#FFFBF6"/><stop offset="1" stop-color="#F7E6D2"/></radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2d68a"/><stop offset=".5" stop-color="#b8892f"/><stop offset="1" stop-color="#6e4f17"/></linearGradient>
  <radialGradient id="shade" cx="40%" cy="32%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>`;
  let g = '';
  for (let x = 50; x < 1600; x += 50) g += `<line class="grid-line" x1="${x}" y1="0" x2="${x}" y2="1000"${x % 200 ? '' : ' style="stroke:#8A715A33"'}/>`;
  for (let y = 50; y < 1000; y += 50) g += `<line class="grid-line" x1="0" y1="${y}" x2="1600" y2="${y}"${y % 200 ? '' : ' style="stroke:#8A715A33"'}/>`;
  $('grid').innerHTML = g;
}

function memoImgList() {
  return Object.entries(S.memoImgs || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.t || 0) - (b.t || 0));
}
function renderMemoImgs() {
  const list = memoImgList();
  $('memoImgs').innerHTML = list.map(m => `<figure class="memo-img"><button type="button" class="memo-thumb" data-viewimg="${m.id}" title="크게 보기"><img src="${m.src}" alt="첨부 사진" loading="lazy"></button><button type="button" class="memo-img-del edit-only" data-delimg="${m.id}" title="사진 삭제">✕</button></figure>`).join('');
  $('memoImgs').hidden = !list.length;
}
function renderRoles() {
  const boss = curBoss(), team = teamList(), roles = S.roles || {};
  const filled = team.filter(m => (roles[m.id] || '').trim());
  $('roles').hidden = !boss || (!editing() && !filled.length);
  $('rolesBoss').textContent = boss ? `· ${boss.name}` : '';
  const tok = m => `<svg viewBox="-30 -30 60 60" aria-hidden="true">${tokenBody(CLASSES[m.cls]?.c || '#888', m.role)}</svg>`;
  const key = (editing() ? 'e' : 'v') + S.rolesBoss + team.map(m => m.id + m.name + m.spec).join(',') + (editing() ? '' : filled.map(m => m.id + roles[m.id]).join(','));
  if (key !== S.rolesKey) {
    S.rolesKey = key;
    const rows = editing() ? team : filled;
    $('rolesList').innerHTML = rows.length ? rows.map(m => `<div class="role-row">${tok(m)}<span class="role-name"><b>${esc(m.name)}</b><small>${esc(m.spec)}</small></span>${editing() ? `<input type="text" data-roleof="${m.id}" maxlength="80" placeholder="역할 입력 (예: 메인탱, 3징 해제)">` : `<span class="role-text">${esc(roles[m.id])}</span>`}</div>`).join('') : `<p class="hint">오른쪽 우리 공대 탭에서 공대원을 추가하면 여기에 이름이 나와요.</p>`;
  }
  document.querySelectorAll('[data-roleof]').forEach(inp => { if (document.activeElement !== inp) inp.value = roles[inp.dataset.roleof] || ''; });
}
function renderMemo() {
  const boss = curBoss();
  $('memo').hidden = !boss || (!editing() && !S.memo && !memoImgList().length);
  renderMemoImgs(); renderRoles();
  $('memoBoss').textContent = boss ? `· ${boss.name}` : '';
  $('memoView').textContent = S.memo || '';
  const ta = $('memoText');
  if (document.activeElement !== ta) ta.value = S.memo || '';
  renderPatterns();
}

const P = { filter: '', key: null };
function enemyCasts() {
  const c = castData(), m = new Map();
  if (!c) return m;
  const ab = castArr(c.ab);
  for (const x of castArr(c.e)) {
    const a = ab[x[1]]; if (!a?.[0]) continue;
    const k = skillKey(a[0]), o = m.get(k) || { name: a[0], icon: a[1], n: 0 };
    o.n++; m.set(k, o);
  }
  return m;
}
function curPattern(casts) {
  const boss = curBoss();
  if (!boss || boss.pattern === 'none') return null;
  if (boss.pattern) return patternById(boss.pattern);
  return matchPattern(S.raid, boss.name, [...(casts || enemyCasts()).values()].map(o => o.name));
}
function renderPatterns() {
  const boss = curBoss(), ed = editing(), casts = enemyCasts(), p = curPattern(casts);
  $('patterns').hidden = !boss || (!p && !ed);
  if ($('patterns').hidden) { P.key = null; return; }
  const ck = [...casts.values()].map(o => o.name + o.n).join(',');
  const key = [S.boss, boss.name, boss.pattern || '', p?.id || '', ed, P.filter, ck].join('|');
  if (key === P.key) return;
  P.key = key;
  $('patBoss').textContent = `· ${boss.name}`;
  $('patState').textContent = p ? `${p.ko} · ${p.en}${ed ? (boss.pattern && boss.pattern !== 'none' ? ' (직접 연결)' : ' (자동 연결)') : ''}` : '';
  if (ed) {
    const cur = boss.pattern || '';
    const group = rid => PATTERNS.filter(x => x.raid === rid).map(x => `<option value="${x.id}"${x.id === cur ? ' selected' : ''}>${esc(x.ko)} (${esc(x.en)})</option>`).join('');
    $('patPick').innerHTML = `<option value=""${cur ? '' : ' selected'}>자동 (보스 이름으로 찾기)</option>` + RAIDS.map(r => `<optgroup label="${esc(r.name)}">${group(r.id)}</optgroup>`).join('') + `<option value="none"${cur === 'none' ? ' selected' : ''}>패턴 숨기기</option>`;
  }
  if (!p) {
    $('patFilter').innerHTML = '';
    $('patList').innerHTML = `<p class="hint">${boss.pattern === 'none' ? '이 보스는 패턴을 숨겨 두었어요.' : '보스 이름으로 맞는 패턴을 찾지 못했어요. 오른쪽 "패턴 연결"에서 골라 주세요.'}</p>`;
    $('patExtra').hidden = true; $('patSrc').textContent = '';
    return;
  }
  const tags = [...new Set(p.skills.map(k => k[2]))];
  if (P.filter && !tags.includes(P.filter)) P.filter = '';
  $('patFilter').innerHTML = `<button type="button" class="chip${P.filter ? '' : ' is-on'}" data-pfilter="">전체 ${p.skills.length}</button>` + tags.map(t => `<button type="button" class="chip${P.filter === t ? ' is-on' : ''}" data-pfilter="${t}" style="--c:${TAGS[t].c}">${TAGS[t].n}</button>`).join('');
  const rows = p.skills.filter(k => !P.filter || k[2] === P.filter);
  $('patList').innerHTML = rows.map(k => {
    const t = TAGS[k[2]] || TAGS.info, c = casts.get(skillKey(k[0]));
    return `<article class="pat-card" data-pskill="${esc(skillKey(k[0]))}" style="--c:${t.c}"><div class="pat-top">${c?.icon ? `<img src="${ICON_BASE}${esc(c.icon)}" alt="" loading="lazy">` : ''}<b>${esc(k[1])}</b><small>${esc(k[0])}</small><span class="pat-tag">${t.n}</span>${c ? `<span class="pat-cnt" title="이 페이즈 로그에서 쓴 횟수">로그 ${c.n}회</span>` : ''}</div><p class="pat-desc">${esc(k[3])}</p>${k[4] ? `<p class="pat-tip">${esc(k[4])}</p>` : ''}</article>`;
  }).join('');
  const known = new Set(p.skills.map(k => skillKey(k[0])));
  const extra = [...casts.entries()].filter(([k]) => !known.has(k)).map(([, o]) => o.name);
  $('patExtra').hidden = !extra.length;
  $('patExtra').textContent = extra.length ? `로그에만 있는 스킬(설명 없음): ${extra.join(', ')}` : '';
  $('patSrc').textContent = PATTERN_SOURCE;
}
function flashPattern(name) {
  if ($('patterns').hidden || $('patterns').classList.contains('collapsed')) return;
  const k = skillKey(name);
  let card = $('patList').querySelector(`[data-pskill="${CSS.escape(k)}"]`);
  if (!card && P.filter) { P.filter = ''; P.key = null; renderPatterns(); card = $('patList').querySelector(`[data-pskill="${CSS.escape(k)}"]`); }
  if (!card) return;
  card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
}

function renderAll() { renderRaidTabs(); renderBosses(); renderPhases(); renderBoard(); renderMemo(); }

function setHash() {
  const h = [S.raid, S.boss, S.phase].filter(Boolean).join('/');
  if (location.hash.slice(1) !== h) history.replaceState(null, '', '#' + h);
}

function selectBoard(raid, boss, phase, fromUser) {
  if (R.on) stopRec();
  R.playing = false; R.active = false; R.t = 0; cancelAnimationFrame(R.raf);
  if (fromUser && !editing() && S.follow) setFollow(false);
  S.raid = raid;
  const bosses = bossesOf(raid);
  const b = bosses.find(x => x.id === boss) || (fromUser === 'raid' ? bosses[0] : null) || (boss === undefined ? bosses[0] : null);
  S.boss = b ? b.id : null;
  const ph = phasesOf(b);
  S.phase = ph.find(p => p.id === phase)?.id || ph[0]?.id || null;
  S.sel = null; S.undo = []; S.redo = [];
  if (S.unsubBoard) { S.unsubBoard(); S.unsubBoard = null; }
  if (S.unsubMemo && S.memoBoss !== S.boss) { S.unsubMemo.forEach(u => u()); S.unsubMemo = null; }
  if (S.boss && S.memoBoss !== S.boss) {
    const mb = S.boss; S.memoBoss = mb; S.rolesBoss = mb; S.memo = ''; S.memoImgs = {}; S.roles = {};
    clearTimeout(S.memoT); $('memoState').textContent = ''; $('rolesState').textContent = '';
    S.unsubMemo = [
      S.store.sub(`boards/${mb}/memo`, v => { if (S.memoBoss !== mb) return; S.memo = v || ''; renderMemo(); }),
      S.store.sub(`boards/${mb}/memoImgs`, v => { if (S.memoBoss !== mb) return; S.memoImgs = v || {}; renderMemo(); }),
      S.store.sub(`boards/${mb}/roles`, v => { if (S.memoBoss !== mb) return; S.roles = v || {}; renderRoles(); }),
    ];
  }
  if (!S.boss) { S.memoBoss = null; S.memo = ''; S.memoImgs = {}; S.roles = {}; }
  S.board = { items: {} };
  if (S.boss && S.phase) {
    const path = bp();
    S.unsubBoard = S.store.sub(path, v => { if (path !== bp()) return; const local = S.drag?.id && S.board.items?.[S.drag.id]; S.board = v || { items: {} }; S.board.items = S.board.items || {}; if (local) S.board.items[S.drag.id] = local; renderBoard(); });
  }
  setHash(); renderAll();
  if (editing()) S.store.set('live', { raid: S.raid, boss: S.boss, phase: S.phase, t: Date.now() }).catch(() => {});
}

function setFollow(on) {
  S.follow = on; const c = $('followBox'); if (c) c.checked = on;
  if (on && S.live) selectBoard(S.live.raid, S.live.boss, S.live.phase);
}

function setEditing(on) {
  if (!on && R.on) stopRec();
  document.body.classList.toggle('editing', on);
  $('editBtn').textContent = on ? '✓ 편집 중' : '🔒 편집하기';
  $('editBtn').classList.toggle('is-editing', on);
  $('followWrap').hidden = on;
  if (!on) S.sel = null;
  renderAll();
}

function svgPoint(evt) {
  const svg = $('board'), pt = svg.createSVGPoint();
  pt.x = evt.clientX; pt.y = evt.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  return [Math.max(0, Math.min(1600, p.x)), Math.max(0, Math.min(1000, p.y))];
}
const insideBoard = evt => { const r = $('board').getBoundingClientRect(); return evt.clientX >= r.left && evt.clientX <= r.right && evt.clientY >= r.top && evt.clientY <= r.bottom; };

function snapshot() { return JSON.stringify(S.board.items || {}); }
function pushUndo(snap) { S.undo.push(snap); if (S.undo.length > 60) S.undo.shift(); S.redo = []; }

async function addItem(obj, x = 800, y = 500) {
  if (!S.boss || !S.phase) { toast('먼저 보스를 추가하거나 고르세요.'); return; }
  const id = S.store.id(), item = { ...obj, x, y, z: Date.now() };
  pushUndo(snapshot());
  S.board.items[id] = item; S.sel = id; renderBoard();
  await write(() => S.store.set(`${bp()}/items/${id}`, item));
}
async function patchItem(id, patch, history = true) {
  if (!S.board.items[id]) return;
  if (history) pushUndo(snapshot());
  Object.assign(S.board.items[id], patch); renderBoard();
  await write(() => S.store.update(`${bp()}/items/${id}`, patch));
}
async function deleteItem(id) {
  if (!id || !S.board.items[id]) return;
  pushUndo(snapshot());
  delete S.board.items[id]; if (S.sel === id) S.sel = null; renderBoard();
  await write(() => S.store.remove(`${bp()}/items/${id}`));
}
async function restore(stack, other) {
  if (!stack.length) return;
  other.push(snapshot());
  const items = JSON.parse(stack.pop()); S.board.items = items; S.sel = null; renderBoard();
  await write(() => S.store.set(`${bp()}/items`, items));
}

let lastSend = 0, pendingSend = null;

const REC_MAX = 120000, REC_STEP = 50;
const R = { on: false, t0: 0, take: null, base: null, active: false, playing: false, t: 0, speed: 1, loop: false, last: 0, raf: 0 };
const recData = () => S.board?.rec || null;
const recTracks = () => recData()?.tracks || {};
const recDur = () => recData()?.dur || 0;
const fmtT = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function trackOf(id) {
  if (R.on && R.take?.[id]) return R.take[id];
  const t = recTracks()[id];
  return Array.isArray(t) ? t : t ? Object.values(t) : null;
}
function posAt(tr, t) {
  if (!tr?.length || t < tr[0][0]) return null;
  if (t >= tr[tr.length - 1][0]) return tr[tr.length - 1];
  let lo = 0, hi = tr.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m][0] <= t) lo = m; else hi = m; }
  const a = tr[lo], b = tr[hi], k = (t - a[0]) / Math.max(1, b[0] - a[0]);
  return [t, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
function applyFrame() {
  const trails = $('trails'); if (!trails) return;
  if (!R.active && !R.on) { trails.innerHTML = ''; return; }
  const t = R.t, ids = new Set([...Object.keys(recTracks()), ...Object.keys(R.take || {})]);
  let tr = '';
  for (const id of ids) {
    const it = S.board?.items?.[id]; if (!it || isShape(it)) continue;
    const track = trackOf(id); if (!track?.length) continue;
    const live = R.on && R.take?.[id];
    const upto = live ? track : track.filter(p => p[0] <= t);
    const p = live ? null : posAt(track, t);
    if (upto.length > 1) tr += `<polyline class="trail" points="${upto.map(q => `${Math.round(q[1])},${Math.round(q[2])}`).join(' ')}${p ? ` ${Math.round(p[1])},${Math.round(p[2])}` : ''}"/>`;
    if (!p) continue;
    const el = $('items').querySelector(`[data-id="${id}"]`);
    if (el) el.setAttribute('transform', `translate(${Math.round(p[1])},${Math.round(p[2])}) scale(${scaleOf(it)})`);
  }
  const cd = castData();
  if (cd && R.active) {
    const ac = castArr(cd.ac), rings = new Map();
    for (const x of castArr(cd.e)) {
      const dt = t - x[0] * 100; if (dt < 0) break; if (dt > 1800) continue;
      for (const h of castArr(x[3])) { const iid = ac[h[0]]?.[3]; if (iid) rings.set(iid, Math.max(rings.get(iid) || 0, 1 - dt / 1800)); }
    }
    for (const [iid, k] of rings) {
      const it = S.board.items?.[iid]; if (!it) continue;
      const p = posAt(trackOf(iid), t) || [0, it.x, it.y];
      tr += `<circle class="hit-ring" cx="${Math.round(p[1])}" cy="${Math.round(p[2])}" r="${Math.round(30 * scaleOf(it) + (1 - k) * 18)}" style="opacity:${k.toFixed(2)}"/>`;
    }
  }
  trails.innerHTML = tr;
}
function renderRecBar() {
  const bar = $('recBar'); if (!bar) return;
  const dur = R.on ? REC_MAX : recDur(), has = recDur() > 0;
  bar.hidden = !S.boss || !S.phase || (!editing() && !has);
  bar.classList.toggle('is-rec', R.on);
  $('recBtn').textContent = R.on ? '⏹ 녹화 끝내기' : (has ? '⏺ 덧입혀 녹화' : '⏺ 녹화');
  $('playBtn').textContent = R.playing ? '⏸' : '▶';
  $('playBtn').disabled = R.on || !has; $('rewBtn').disabled = R.on || !has; $('recSeek').disabled = R.on || !has; $('recDel').disabled = R.on || !has;
  $('recTime').textContent = R.on ? `⏺ ${fmtT(R.t)} / ${fmtT(REC_MAX)}` : `${fmtT(R.active ? R.t : 0)} / ${fmtT(dur)}`;
  if (document.activeElement !== $('recSeek')) $('recSeek').value = dur ? Math.round((R.active || R.on ? R.t : 0) / dur * 1000) : 0;
  $('recHint').textContent = R.on ? '아이콘을 끌어서 움직이세요. 끝내면 저장돼요.' : (!has && editing() ? '녹화를 누르고 아이콘을 끌면 움직임이 시간과 함께 기록돼요.' : (has && editing() ? '덧입혀 녹화하면 기존 움직임을 재생하면서 다른 아이콘을 더 녹화할 수 있어요.' : ''));
}
function recLoop(now) {
  const dt = Math.min(100, now - R.last); R.last = now;
  if (R.on) {
    R.t = now - R.t0;
    if (R.t >= REC_MAX) { stopRec(); return; }
  } else if (R.playing) {
    R.t += dt * R.speed;
    const D = recDur();
    if (R.t >= D) { if (R.loop && D > 0) R.t %= D; else { R.t = D; R.playing = false; } }
  }
  applyFrame(); renderRecBar(); syncCasts(); syncHp();
  if (R.on || R.playing) R.raf = requestAnimationFrame(recLoop);
}
function kick() { cancelAnimationFrame(R.raf); R.last = performance.now(); R.raf = requestAnimationFrame(recLoop); }
function playRec() {
  if (R.on || !recDur()) return;
  if (!R.active || R.t >= recDur()) R.t = 0;
  R.active = true; R.playing = true; S.sel = null; renderSelection(); kick();
}
function pauseRec() { R.playing = false; cancelAnimationFrame(R.raf); renderRecBar(); }
function resetRec() {
  cancelAnimationFrame(R.raf); R.playing = false; R.active = false; R.t = 0;
  if (S.board) renderBoard(); else applyFrame();
  renderRecBar(); syncCasts(true); syncHp();
}
function startRec() {
  if (!editing() || !S.boss || !S.phase) return;
  resetRec();
  R.base = {}; for (const [id, v] of Object.entries(S.board.items || {})) if (!isShape(v)) R.base[id] = { x: v.x, y: v.y };
  R.take = {}; R.on = true; R.active = true; R.t = 0; R.t0 = performance.now(); R.path = bp();
  setTool('select'); S.sel = null; renderSelection();
  toast('녹화를 시작했어요. 아이콘을 끌어서 움직이세요.');
  kick();
}
async function stopRec(discard) {
  if (!R.on) return;
  const elapsed = Math.min(REC_MAX, Math.round(performance.now() - R.t0)), take = R.take, path = R.path;
  R.on = false; cancelAnimationFrame(R.raf);
  for (const [id, b] of Object.entries(R.base || {})) if (S.board.items?.[id]) Object.assign(S.board.items[id], b);
  R.take = null; R.base = null;
  const fresh = Object.fromEntries(Object.entries(take || {}).filter(([, v]) => v.length > 1));
  if (discard || !Object.keys(fresh).length) { resetRec(); if (!discard) toast('움직인 아이콘이 없어서 저장하지 않았어요.'); return; }
  const last = Math.max(...Object.values(fresh).map(v => v[v.length - 1][0]));
  const rec = { dur: Math.max(recDur(), Math.min(elapsed, last + 500)), tracks: { ...recTracks(), ...fresh } };
  if (path === bp()) S.board.rec = rec;
  resetRec();
  await write(() => S.store.set(`${path}/rec`, rec), `녹화를 저장했어요. ▶ 재생으로 확인해 보세요.`);
}
function recPoint(id, x, y, force) {
  if (!R.on) return;
  const it = S.board.items[id]; if (!it || isShape(it)) return;
  const t = Math.round((performance.now() - R.t0) / 10) * 10, arr = R.take[id] || (R.take[id] = []), last = arr[arr.length - 1];
  if (!force && last && t - last[0] < REC_STEP) return;
  if (last && last[0] === t) arr.pop();
  arr.push([t, Math.round(x), Math.round(y)]);
}

const LG = { api: null, enc: [], tab: 'top', kills: [], page: 1, busy: false, last: {} };
const ROLE_KO = { tank: '탱커', heal: '힐러', melee: '근접 딜러', ranged: '원거리 딜러' };
function logApi() { if (!LG.api && window.RAID_LOGS_API) LG.api = makeApi(window.RAID_LOGS_API); return LG.api; }
function logStatus(msg, err) { const el = $('logStatus'); el.textContent = msg || ''; el.classList.toggle('is-err', !!err); }
async function addLogPhase(name, board) {
  const ph = phasesOf(curBoss()), id = S.store.id(), boss = S.boss;
  await write(async () => {
    await S.store.set(`raids/${S.raid}/bosses/${boss}/phases/${id}`, { name: name.slice(0, 20), order: (ph[ph.length - 1]?.order || 0) + 1 });
    await S.store.set(`boards/${boss}/${id}`, board);
  });
  selectBoard(S.raid, boss, id, true);
}
async function loadEncounters() {
  const zone = ZONES[S.raid], sel = $('logEnc');
  if (!zone) { sel.innerHTML = '<option value="">이 레이드는 로그 정보가 없어요</option>'; return; }
  if (LG.encZone !== zone) {
    sel.innerHTML = '<option>불러오는 중…</option>';
    try { LG.enc = await logApi().encounters(zone); LG.encZone = zone; }
    catch (e) { sel.innerHTML = '<option value="">불러오지 못했어요</option>'; logStatus('보스 목록을 불러오지 못했어요: ' + e.message, true); return; }
  }
  let saved = null; try { saved = localStorage.getItem(`raid-log-enc:${S.boss}`); } catch {}
  sel.innerHTML = LG.enc.map(e => `<option value="${e.id}"${String(e.id) === saved ? ' selected' : ''}>${esc(e.name)}</option>`).join('');
}
function encChosen() { const v = Number($('logEnc').value); try { localStorage.setItem(`raid-log-enc:${S.boss}`, v); } catch {} return v; }
function setLogTab(t) {
  LG.tab = t;
  document.querySelectorAll('[data-logtab]').forEach(b => b.classList.toggle('is-on', b.dataset.logtab === t));
  document.querySelectorAll('[data-logpane]').forEach(p => { p.hidden = p.dataset.logpane !== t; });
  $('logEncRow').hidden = t === 'url'; $('logFilter').hidden = t === 'url';
  logStatus('');
}
function teamComp() {
  const c = { tank: 0, heal: 0, melee: 0, ranged: 0 };
  teamList().forEach(m => { if (c[m.role] != null) c[m.role]++; });
  return c.tank + c.heal + c.melee + c.ranged ? c : null;
}
const COMP_KEYS = ['tank', 'heal', 'melee', 'ranged'];
const compSel = r => $(`comp_${r}`);
function compWanted() { const w = {}; COMP_KEYS.forEach(r => { const v = compSel(r).value; if (v !== '') w[r] = Number(v); }); return w; }
function killOk(k) {
  if ($('logNoDeath').checked && k.deaths > 0) return false;
  const w = compWanted();
  for (const r of COMP_KEYS) if (w[r] != null && k.comp[r] !== w[r]) return false;
  return true;
}
async function startPage(enc) {
  const lv = $('logLevel').value;
  if (lv !== 'mid') return 1;
  if (!LG.last[enc]) { logStatus('순위 전체 길이를 확인하는 중…'); LG.last[enc] = await logApi().lastPage(enc); }
  return Math.max(1, Math.ceil(LG.last[enc] / 2));
}
async function fetchKills(enc, want) {
  const metric = $('logLevel').value === 'safe' ? 'execution' : 'speed', out = [];
  const tries0 = Object.keys(compWanted()).length ? 12 : 5;
  for (let tries = 0; tries < tries0 && out.length < want; tries++) {
    const list = await logApi().topKills(enc, LG.page, metric);
    LG.page++;
    out.push(...list.filter(killOk));
    if (!list.more) { LG.done = true; break; }
  }
  return out;
}
async function showKills(more) {
  const enc = encChosen(); if (!enc) return;
  if (!more) { LG.kills = []; LG.done = false; }
  logStatus('킬 기록을 불러오는 중…');
  try {
    if (!more) LG.page = await startPage(enc);
    const list = await fetchKills(enc, 10);
    LG.kills = LG.kills.concat(list);
    $('logKills').innerHTML = LG.kills.map((k, i) => `<li><span class="rank" title="전체 순위">${k.rank}위</span><span class="who"><b>${esc(k.guild || '(길드 없음)')}</b><small>${esc(k.region)} · ${k.size || '?'}인 · 사망 ${k.deaths ?? 0}</small></span><span class="comp">탱${k.comp.tank} 힐${k.comp.heal} 근${k.comp.melee} 원${k.comp.ranged}</span><b class="dur">${fmtDur(k.duration)}</b><button type="button" class="btn" data-logimport="${i}">가져오기</button></li>`).join('') + (!LG.done ? `<li class="more"><button type="button" class="btn ghost" id="logMore">더 보기</button></li>` : '');
    logStatus(LG.kills.length ? '가져오면 이 보스에 새 페이즈로 추가되고, ▶ 재생으로 움직임을 볼 수 있어요.' : '조건에 맞는 킬 기록이 없어요. 구성이나 사망자 조건을 풀어 보세요.');
  } catch (e) { logStatus('불러오지 못했어요: ' + e.message, true); }
}
async function importFight(code, fight, label) {
  if (LG.busy) return; LG.busy = true;
  logStatus('로그를 불러오는 중… 전투가 길면 10초 정도 걸려요.');
  try {
    const log = await logApi().fight(code, fight);
    const tl = buildTimelapse(log, () => S.store.id());
    const dur = fmtDur(tl.rec.dur);
    await addLogPhase(`로그 ${label || log.encName || log.fight.name} ${dur}`, { items: tl.items, rec: tl.rec, tokScale: 80, src: { code, fight }, ...(tl.casts ? { casts: tl.casts } : {}), ...(tl.hp ? { hp: tl.hp } : {}) });
    $('logDlg').close();
    toast(`${log.encName || log.fight.name} 전투(${dur}, ${tl.playerCount}명)를 가져왔어요. ▶ 재생을 눌러 보세요.`);
  } catch (e) { logStatus('가져오지 못했어요: ' + e.message, true); }
  LG.busy = false;
}
async function loadReportFights() {
  const p = parseReportUrl($('logUrl').value);
  if (!p) { logStatus('로그 주소를 확인해 주세요. 예: https://ko.forever.warcraftlogs.com/reports/abcd1234…', true); return; }
  logStatus('전투 목록을 불러오는 중…');
  try {
    const { title, fights } = await logApi().fights(p.code);
    if (!fights.length) { logStatus('이 로그에는 보스 전투가 없어요.', true); return; }
    const pick = p.fight === 'last' ? fights[fights.length - 1].id : p.fight;
    $('logFights').innerHTML = fights.map(f => `<li class="${f.id === pick ? 'is-pick' : ''}"><span class="who"><b>${esc(f.name)}</b><small>${f.kill ? '✅ 킬' : `❌ 실패 ${f.fightPercentage != null ? Math.round(f.fightPercentage / 100) + '%' : ''}`}</small></span><b class="dur">${fmtDur(f.endTime - f.startTime)}</b><button type="button" class="btn" data-logfight="${f.id}" data-code="${p.code}">가져오기</button></li>`).join('');
    logStatus(`${title} · 전투 ${fights.length}개`);
  } catch (e) { logStatus('불러오지 못했어요: ' + e.message, true); }
}
async function makeRecommend() {
  if (LG.busy) return;
  const enc = encChosen(); if (!enc) return;
  const n = Number($('recoN').value) || 5, [from, to] = $('recoWin').value.split('-').map(Number);
  LG.busy = true;
  try {
    logStatus('킬 기록을 찾는 중…');
    LG.page = await startPage(enc); LG.done = false;
    const kills = (await fetchKills(enc, n)).slice(0, n);
    if (!kills.length) throw new Error('조건에 맞는 킬 기록이 없어요.');
    const logs = [];
    for (const [i, k] of kills.entries()) { logStatus(`로그 분석 중… (${i + 1}/${kills.length})`); try { logs.push(await logApi().fight(k.code, k.fight)); } catch {} }
    const R = buildRecommend(logs, { from: from * 1000, to: to ? to * 1000 : Infinity });
    const items = {}; let z = Date.now();
    const add = it => { items[S.store.id()] = { ...it, z: z++ }; };
    if (R.boss) add({ k: 'boss', x: R.boss.x, y: R.boss.y, label: logs[0]?.encName || logs[0]?.fight.name || '보스' });
    for (const role of ['tank', 'heal', 'melee', 'ranged']) { const r = R[role]; if (r) add({ k: 'tok', role, x: r.x, y: r.y, label: ROLE_KO[role] }); }
    const win = $('recoWin').selectedOptions[0].textContent;
    await addLogPhase(`추천 위치 ${logs.length}킬`, { items });
    const w = compWanted(), compTxt = Object.keys(w).length ? ` · 구성 ${COMP_KEYS.map(r => w[r] != null ? `${{ tank: '탱', heal: '힐', melee: '근', ranged: '원' }[r]}${w[r]}` : '').filter(Boolean).join(' ')}` : '';
    const lv = $('logLevel').selectedOptions[0].textContent + compTxt;
    const lines = [`📍 추천 위치 — 워크래프트 로그 ${lv} ${logs.length}킬 기준 (${win})`, '⚠ 참고용 평균 배치라 정확하지 않을 수 있어요.', ...kills.slice(0, logs.length).map(k => `${k.rank}위. ${k.guild || '-'} ${fmtDur(k.duration)} (탱${k.comp.tank} 힐${k.comp.heal} 근${k.comp.melee} 원${k.comp.ranged}, 사망 ${k.deaths ?? 0})`)];
    if (!S.memo) await write(() => S.store.set(`boards/${S.boss}/memo`, lines.join('\n')));
    $('logDlg').close();
    toast(`${logs.length}킬 기준 추천 위치를 새 페이즈로 만들었어요.`);
  } catch (e) { logStatus('만들지 못했어요: ' + e.message, true); }
  LG.busy = false;
}
function bindLogs() {
  if (!window.RAID_LOGS_API) { $('logBtn').remove(); return; }
  $('logBtn').onclick = async () => {
    if (!S.boss) { toast('먼저 보스를 고르세요.'); return; }
    $('logBoss').textContent = curBoss()?.name || '';
    const c = teamComp(); $('compUs').disabled = !c; $('compUs').title = c ? `우리 공대: 탱${c.tank} 힐${c.heal} 근${c.melee} 원${c.ranged}` : '우리 공대 탭에 공대원을 추가하면 쓸 수 있어요';
    $('logDlg').showModal(); setLogTab(LG.tab);
    await loadEncounters();
    if (LG.tab === 'top') showKills();
  };
  $('logClose').onclick = () => $('logDlg').close();
  document.querySelector('.log-tabs').addEventListener('click', e => { const t = e.target.closest('[data-logtab]')?.dataset.logtab; if (t) { setLogTab(t); if (t === 'top') showKills(); } });
  $('logEnc').onchange = () => { if (LG.tab === 'top') showKills(); };
  const maxN = { tank: 5, heal: 8, melee: 15, ranged: 15 };
  COMP_KEYS.forEach(r => { compSel(r).innerHTML = '<option value="">상관없음</option>' + Array.from({ length: maxN[r] + 1 }, (_, i) => `<option value="${i}">${i}명</option>`).join(''); });
  const saveFilter = () => { try { localStorage.setItem('raid-log-filter', JSON.stringify({ lv: $('logLevel').value, nd: $('logNoDeath').checked, comp: compWanted() })); } catch {} };
  ['logLevel', 'logNoDeath', ...COMP_KEYS.map(r => `comp_${r}`)].forEach(id => $(id).addEventListener('change', () => { saveFilter(); if (LG.tab === 'top') showKills(); }));
  $('compUs').onclick = () => { const c = teamComp(); if (!c) { toast('우리 공대 탭에 공대원을 먼저 추가해 주세요.'); return; } COMP_KEYS.forEach(r => { compSel(r).value = String(c[r]); }); saveFilter(); if (LG.tab === 'top') showKills(); };
  $('compAny').onclick = () => { COMP_KEYS.forEach(r => { compSel(r).value = ''; }); saveFilter(); if (LG.tab === 'top') showKills(); };
  try { const f = JSON.parse(localStorage.getItem('raid-log-filter')); if (f) { $('logLevel').value = f.lv || 'mid'; $('logNoDeath').checked = f.nd !== false; COMP_KEYS.forEach(r => { if (f.comp?.[r] != null) compSel(r).value = String(f.comp[r]); }); } } catch {}
  $('logKills').addEventListener('click', e => {
    if (e.target.id === 'logMore') { showKills(true); return; }
    const i = e.target.closest('[data-logimport]')?.dataset.logimport; if (i == null) return;
    const k = LG.kills[i]; importFight(k.code, k.fight, `${(k.guild || '').slice(0, 8)}`);
  });
  $('logUrlGo').onclick = loadReportFights;
  $('logUrl').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); loadReportFights(); } });
  $('logFights').addEventListener('click', e => { const b = e.target.closest('[data-logfight]'); if (b) importFight(b.dataset.code, Number(b.dataset.logfight)); });
  $('recoGo').onclick = makeRecommend;
}


const CL = { key: null, rows: { e: [], a: [] }, idx: { e: -1, a: -1 }, now: { e: [], a: [] }, filter: '' };
const castArr = v => Array.isArray(v) ? v : v ? Object.values(v) : [];
function castData() { const c = S.board?.casts; return c && (castArr(c.e).length || castArr(c.a).length) ? c : null; }
const fmtDmg = n => n >= 10000 ? `${(n / 10000).toFixed(1)}만` : n >= 1000 ? `${(n / 1000).toFixed(1)}천` : String(n);
const ICON_BASE = 'https://assets.rpglogs.com/img/warcraft/abilities/';
function renderCastPanels() {
  const c = castData(), wrap = $('castPanels');
  if (!wrap) return;
  wrap.hidden = !c;
  if (!c) { CL.key = null; renderPatterns(); return; }
  const key = `${S.boss}/${S.phase}/${castArr(c.e).length}/${castArr(c.a).length}/${CL.filter}`;
  if (key === CL.key) return;
  CL.key = key;
  const ab = castArr(c.ab), ac = castArr(c.ac);
  const row = (x, side) => {
    const a = ab[x[1]] || ['?', ''], who = ac[x[2]] || ['?', '', ''];
    let col = side === 'a' ? (CLASSES[who[1]]?.c || ROLES[who[2]]?.c || '#888') : '#B7463A';
    if (who[1] === 'priest' || who[1] === 'rogue') col = '#8A715A';
    const hits = side === 'e' ? castArr(x[3]) : [];
    const hitHtml = hits.length ? `<span class="ch" title="맞은 공대원 ${hits.length}명">🎯${hits.length}</span><div class="cast-hits">${hits.map(h => { const w = ac[h[0]] || ['?', '', '']; let hc = CLASSES[w[1]]?.c || ROLES[w[2]]?.c || '#888'; if (w[1] === 'priest' || w[1] === 'rogue') hc = '#8A715A'; return `<span class="hit"><b style="color:${hc}">${esc(w[0])}</b>${h[1] ? fmtDmg(h[1]) : '디버프'}</span>`; }).join('')}</div>` : '';
    return `<li data-t="${x[0] * 100}" title="${esc(fmtDur(x[0] * 100))} ${esc(who[0])} — ${esc(a[0])}${hits.length ? ` (맞은 사람 ${hits.length}명, 누르면 펼쳐져요)` : ''}"><span class="ct">${fmtDur(x[0] * 100)}</span>${a[1] ? `<img src="${ICON_BASE}${esc(a[1])}" alt="" loading="lazy">` : '<i></i>'}<span class="cn">${esc(a[0])}</span><span class="cw" style="color:${col}">${esc(who[0])}</span>${hitHtml}</li>`;
  };
  const allies = castArr(c.a).filter(x => !CL.filter || String(x[2]) === CL.filter);
  CL.rows.e = castArr(c.e); CL.rows.a = allies;
  $('castListE').innerHTML = CL.rows.e.map(x => row(x, 'e')).join('');
  $('castListA').innerHTML = allies.map(x => row(x, 'a')).join('');
  $('castCountE').textContent = CL.rows.e.length; $('castCountA').textContent = allies.length;
  const sel = $('castWho'), cur = CL.filter;
  sel.innerHTML = '<option value="">아군 전체</option>' + ac.map((w, i) => w[2] !== 'enemy' && castArr(c.a).some(x => x[2] === i) ? `<option value="${i}"${String(i) === cur ? ' selected' : ''}>${esc(w[0])}</option>` : '').join('');
  CL.idx = { e: -2, a: -2 }; CL.now = { e: [], a: [] };
  syncCasts(true);
  renderPatterns();
}
const fmtHp = n => n >= 1000 ? `${(n / 1000).toFixed(2)}k` : String(Math.round(n));
function hpData() { const h = S.board?.hp; const a = Array.isArray(h) ? h : h ? Object.values(h) : []; return a.filter(b => b && b.pts); }
function renderHp() {
  const box = $('hpBars'); if (!box) return;
  const bars = hpData();
  box.hidden = !bars.length;
  const key = `${S.boss}/${S.phase}/${bars.map(b => b.name).join('|')}`;
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.innerHTML = bars.map((b, i) => `<div class="hp-bar" data-i="${i}"><div class="hp-fill"></div><span class="hp-name">${esc(b.name)}</span><b class="hp-pct">100%</b></div><div class="boss-cast" data-bc="${esc(b.name)}" hidden><i></i><span></span></div>`).join('');
  }
  syncHp();
}
function syncHp() {
  const bars = hpData();
  if (bars.length) syncHpBars(bars);
  syncCasting(); syncPop(); syncMembers();
}
function syncHpBars(bars) {
  const t = (R.active ? R.t : 0) / 100, box = $('hpBars');
  bars.forEach((b, i) => {
    const pts = Array.isArray(b.pts) ? b.pts : Object.values(b.pts);
    let lo = 0, hi = pts.length - 1;
    if (t < pts[0][0]) hi = 0; else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][0] <= t) lo = m; else hi = m; } if (pts[hi][0] <= t) lo = hi; }
    const raw = t < pts[0][0] ? (b.max || 1000) : pts[lo][1];
    const v = b.max ? raw / b.max * 100 : raw / 10;
    const el = box.querySelector(`[data-i="${i}"]`); if (!el) return;
    el.querySelector('.hp-fill').style.width = v + '%';
    const pct = (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + '%';
    el.querySelector('.hp-pct').textContent = b.max ? `${fmtHp(raw)} / ${fmtHp(b.max)} · ${pct}` : pct;
    el.classList.toggle('low', v <= 30); el.classList.toggle('dead', v <= 0);
  });
}
function syncCasts(force, jump) {
  if (!castData() || $('castPanels').hidden) return;
  const t = R.active ? R.t : -1;
  for (const side of ['e', 'a']) {
    const rows = CL.rows[side], list = $(side === 'e' ? 'castListE' : 'castListA');
    let lo = -1, hi = rows.length;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m][0] * 100 <= t) lo = m; else hi = m; }
    const kids = list.children;
    const nowList = [];
    for (let i = lo; i >= 0 && rows[i][0] * 100 > t - 2500; i--) nowList.push(i);
    const nowKey = nowList.join(',');
    if (!force && lo === CL.idx[side] && nowKey === CL.now[side].join(',')) continue;
    const prev = CL.idx[side]; CL.idx[side] = lo;
    for (const i of CL.now[side]) if (kids[i]) kids[i].className = i <= lo ? 'past' : '';
    CL.now[side] = nowList;
    if (force || prev < -1) { for (let i = 0; i < kids.length; i++) kids[i].className = i <= lo ? 'past' : ''; }
    else if (lo > prev) { for (let i = Math.max(0, prev + 1); i <= lo; i++) kids[i].className = 'past'; }
    else { for (let i = lo + 1; i <= prev; i++) kids[i].className = ''; }
    for (const i of nowList) kids[i].className = 'past now';
    const jumpHere = jump && jump !== side;
    if (lo >= 0 && (jumpHere || (R.playing && !list.matches(':hover'))) && !list.closest('.cast-panel').classList.contains('collapsed')) {
      const el = kids[lo]; const top = el.offsetTop - list.clientHeight * 0.6;
      if (Math.abs(list.scrollTop - top) > 4) list.scrollTop = top;
    }
  }
}

function activeBegins(t, ally) {
  const c = castData(); if (!c || !R.active) return [];
  const out = [];
  for (const x of castArr(c.b)) { if (x[0] * 100 > t) break; if (x[5] === (ally ? 1 : 0) && t < x[3] * 100) out.push(x); }
  return out;
}
function castRowHtml(x, t, ab, ac) {
  const a = ab[x[1]] || ['?', ''], who = ac[x[2]] || ['?', '', ''];
  let col = CLASSES[who[1]]?.c || ROLES[who[2]]?.c || '#B7463A'; if (who[1] === 'priest' || who[1] === 'rogue') col = '#8A715A';
  const k = Math.max(0, Math.min(1, (t - x[0] * 100) / Math.max(100, (x[3] - x[0]) * 100)));
  const left = Math.max(0, (x[3] * 100 - t) / 1000);
  const cut = !x[4] && k > 0.85;
  return { a, who, col, k, left, cut };
}
function syncCasting() {
  const panel = $('castPanelB'), c = castData();
  const has = !!c && castArr(c.b).some(x => x[5] === 1);
  if (panel) panel.hidden = !has;
  const t = R.t, ab = c ? castArr(c.ab) : [], ac = c ? castArr(c.ac) : [];
  if (has && !panel.classList.contains('collapsed')) {
    const list = activeBegins(t, true);
    $('castCountB').textContent = R.active ? list.length : '';
    $('castListB').innerHTML = !R.active ? '<li class="cast-empty">▶ 재생하면 그 시점에 시전 중인 스킬이 나와요.</li>' : !list.length ? '<li class="cast-empty">지금 시전 중인 아군이 없어요.</li>' : list.map(x => {
      const r = castRowHtml(x, t, ab, ac);
      return `<li class="cb${r.cut ? ' cut' : ''}">${r.a[1] ? `<img src="${ICON_BASE}${esc(r.a[1])}" alt="">` : '<i></i>'}<span class="cn">${esc(r.a[0])}</span><span class="cw" style="color:${r.col}">${esc(r.who[0])}</span><span class="st">${x[4] ? r.left.toFixed(1) + '초' : '중단'}</span><span class="bar"><i style="width:${(r.k * 100).toFixed(0)}%"></i></span></li>`;
    }).join('');
  }
  const box = $('hpBars');
  if (box && !box.hidden) {
    const en = activeBegins(t, false);
    box.querySelectorAll('[data-bc]').forEach(el => {
      const x = en.find(e => (ac[e[2]] || [])[0] === el.dataset.bc) || null;
      el.hidden = !x;
      if (x) { const r = castRowHtml(x, t, ab, ac); el.querySelector('i').style.width = (r.k * 100).toFixed(0) + '%'; el.querySelector('span').textContent = `${r.a[0]}  ${x[4] ? r.left.toFixed(1) + '초' : '중단'}`; }
    });
  }
}
function syncPop() {
  const pop = $('castPop'); if (!pop || pop.hidden) return;
  const c = castData(); if (!c) { pop.hidden = true; return; }
  const ac = castArr(c.ac), ab = castArr(c.ab), idx = Number(pop.dataset.ac), who = ac[idx]; if (!who) { pop.hidden = true; return; }
  const t = R.active ? R.t : 0, now = R.active ? castArr(c.b).find(x => x[2] === idx && x[0] * 100 <= t && t < x[3] * 100) : null;
  document.querySelectorAll('.member-chip').forEach(ch => ch.classList.toggle('is-on', ch.dataset.ac === String(idx)));
  const recent = []; for (const x of castArr(c.a)) { if (x[0] * 100 > t) break; if (x[2] === idx) recent.push(x); }
  let col = CLASSES[who[1]]?.c || ROLES[who[2]]?.c || '#888'; if (who[1] === 'priest' || who[1] === 'rogue') col = '#8A715A';
  let nowHtml = '<div class="now none">지금 시전 중인 스킬이 없어요.</div>';
  if (now) { const r = castRowHtml(now, t, ab, ac); nowHtml = `<div class="now">⏳ <b>${esc(r.a[0])}</b> ${now[4] ? `${r.left.toFixed(1)}초 남음` : '(중단됨)'}<div class="bar"><i style="width:${(r.k * 100).toFixed(0)}%"></i></div></div>`; }
  pop.innerHTML = `<h4><span style="color:${col}">${esc(who[0])}</span><small>${fmtDur(t)} 기준</small></h4>${nowHtml}<ul>${recent.slice(-6).reverse().map(x => { const a = ab[x[1]] || ['?', '']; return `<li><span class="ct">${fmtDur(x[0] * 100)}</span>${a[1] ? `<img src="${ICON_BASE}${esc(a[1])}" alt="">` : ''}<span>${esc(a[0])}</span></li>`; }).join('') || '<li>아직 사용한 스킬이 없어요.</li>'}</ul>`;
}
function memberList() {
  const c = castData(); if (!c) return [];
  const order = { tank: 0, heal: 1, melee: 2, ranged: 3 };
  return castArr(c.ac).map((w, i) => ({ w, i })).filter(m => m.w && m.w[2] !== 'enemy' && m.w[3] && S.board.items?.[m.w[3]]).sort((a, b) => (order[a.w[2]] ?? 9) - (order[b.w[2]] ?? 9) || a.w[0].localeCompare(b.w[0]));
}
function renderMembers() {
  const panel = $('castPanelR'); if (!panel) return;
  const list = memberList();
  panel.hidden = !list.length;
  const key = `${S.boss}/${S.phase}/${list.map(m => m.i).join(',')}`;
  if (panel.dataset.key === key) return;
  panel.dataset.key = key;
  $('castCountR').textContent = list.length || '';
  $('memberGrid').innerHTML = list.map(({ w, i }) => {
    const col = CLASSES[w[1]]?.c || ROLES[w[2]]?.c || '#888';
    const nameCol = w[1] === 'priest' || w[1] === 'rogue' ? '#8A715A' : col;
    return `<button type="button" class="member-chip" data-ac="${i}" title="${esc(w[0])} — 누르면 시전 정보와 위치를 보여줘요"><svg viewBox="-30 -30 60 60" aria-hidden="true">${tokenBody(col, w[2] in ROLES ? w[2] : 'melee')}</svg><b style="color:${nameCol}">${esc(w[0])}</b><span class="busy" title="시전 중"></span></button>`;
  }).join('');
}
function syncMembers() {
  const grid = $('memberGrid'); if (!grid || $('castPanelR').hidden) return;
  const busy = new Set(activeBegins(R.t, true).map(x => String(x[2])));
  grid.querySelectorAll('.member-chip').forEach(ch => ch.classList.toggle('casting', busy.has(ch.dataset.ac)));
}
function focusMember(idx, anchor) {
  const c = castData(); if (!c) return;
  const w = castArr(c.ac)[idx], it = w && S.board.items?.[w[3]]; if (!it) return;
  const p = (R.active && posAt(trackOf(w[3]), R.t)) || [0, it.x, it.y];
  $('overlay').querySelectorAll('.focus-ring').forEach(n => n.remove());
  $('overlay').insertAdjacentHTML('beforeend', `<circle class="focus-ring" cx="${Math.round(p[1])}" cy="${Math.round(p[2])}" r="${Math.round(34 * scaleOf(it))}"/>`);
  const ring = $('overlay').querySelector('.focus-ring'); setTimeout(() => ring?.remove(), 1700);
  const pop = $('castPop'), wr = $('boardWrap').getBoundingClientRect(), ar = anchor.getBoundingClientRect(), pr = anchor.closest('.cast-panel').getBoundingClientRect();
  pop.dataset.ac = idx; pop.hidden = false; syncPop();
  pop.style.left = Math.max(8, pr.left - wr.left - pop.offsetWidth - 8) + 'px';
  pop.style.top = Math.max(8, Math.min(wr.height - pop.offsetHeight - 8, ar.top - wr.top - 10)) + 'px';
}
function bindCastPop() {
  $('memberGrid').addEventListener('click', e => { const ch = e.target.closest('.member-chip'); if (ch) focusMember(Number(ch.dataset.ac), ch); });
  $('castToggleR').onclick = () => { const p = $('castPanelR'), c = p.classList.toggle('collapsed'); try { localStorage.setItem('raid-cast-R', c ? '1' : ''); } catch {} };
  try { if (localStorage.getItem('raid-cast-R') === '1') $('castPanelR').classList.add('collapsed'); } catch {}
  const board = $('board'), pop = $('castPop'), wrap = $('boardWrap');
  board.addEventListener('click', e => {
    if (!R.active || R.on) { pop.hidden = true; return; }
    const id = e.target.closest('[data-id]')?.dataset.id, c = castData();
    if (!id || !c) { pop.hidden = true; return; }
    const idx = castArr(c.ac).findIndex(w => w && w[3] === id);
    if (idx < 0) { pop.hidden = true; return; }
    const wr = wrap.getBoundingClientRect();
    pop.dataset.ac = idx; pop.hidden = false; syncPop();
    const x = Math.min(wr.width - pop.offsetWidth - 8, e.clientX - wr.left + 14), y = Math.min(wr.height - pop.offsetHeight - 8, e.clientY - wr.top + 14);
    pop.style.left = Math.max(8, x) + 'px'; pop.style.top = Math.max(8, y) + 'px';
  });
}

function bindCasts() {
  for (const side of ['E', 'A', 'B']) {
    const panel = $(`castPanel${side}`);
    try { if (localStorage.getItem(`raid-cast-${side}`) === '1') panel.classList.add('collapsed'); } catch {}
    $(`castToggle${side}`).onclick = () => { const c = panel.classList.toggle('collapsed'); try { localStorage.setItem(`raid-cast-${side}`, c ? '1' : ''); } catch {} syncCasting(); };
    if (side === 'B') continue;
    $(`castList${side}`).addEventListener('click', e => {
      const li = e.target.closest('[data-t]');
      if (li && side === 'E') flashPattern(li.querySelector('.cn')?.textContent || '');
      if (li?.querySelector('.cast-hits')) li.setAttribute('aria-expanded', li.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
      if (!li || !recDur()) return;
      R.playing = false; cancelAnimationFrame(R.raf); R.active = true; R.t = Number(li.dataset.t); S.sel = null; renderSelection(); applyFrame(); renderRecBar(); syncCasts(true, side.toLowerCase()); syncHp();
    });
  }
  $('castWho').onchange = e => { CL.filter = e.target.value; renderCastPanels(); };
}

function bindRec() {
  const g = document.createElementNS(NS, 'g'); g.id = 'trails'; $('items').before(g);
  $('recBtn').onclick = () => R.on ? stopRec() : startRec();
  $('playBtn').onclick = () => R.playing ? pauseRec() : playRec();
  $('rewBtn').onclick = () => resetRec();
  $('recSeek').addEventListener('input', e => { if (R.on || !recDur()) return; R.playing = false; cancelAnimationFrame(R.raf); R.active = true; R.t = Number(e.target.value) / 1000 * recDur(); S.sel = null; renderSelection(); applyFrame(); renderRecBar(); syncCasts(true, 'seek'); syncHp(); });
  $('recSpeed').onchange = e => { R.speed = Number(e.target.value) || 1; };
  $('recLoop').onchange = e => { R.loop = e.target.checked; };
  $('recDel').onclick = async () => {
    if (!recDur()) return;
    const sel = S.sel && recTracks()[S.sel] ? S.sel : null, path = bp();
    if (sel) {
      const ok = await ask({ title: '이 아이콘의 녹화 지우기', text: '선택한 아이콘의 움직임만 지워요. 다른 아이콘의 녹화는 그대로예요.', input: false, ok: '지우기' });
      if (!ok) return;
      const left = { ...recTracks() }; delete left[sel];
      resetRec();
      await write(() => S.store.set(`${path}/rec`, Object.keys(left).length ? { dur: recDur(), tracks: left } : null), '녹화를 지웠어요.');
    } else {
      const ok = await ask({ title: '녹화 전체 지우기', text: '이 페이즈의 움직임 녹화를 모두 지워요. 아이콘 하나만 지우려면 그 아이콘을 먼저 누른 뒤 🗑를 누르세요.', input: false, ok: '모두 지우기' });
      if (!ok) return;
      resetRec();
      await write(() => S.store.set(`${path}/rec`, null), '녹화를 지웠어요.');
    }
  };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && R.on) stopRec(); });
}

function sendDrag(id, patch) {
  const now = Date.now();
  clearTimeout(pendingSend);
  const go = () => { lastSend = Date.now(); S.store.update(`${bp()}/items/${id}`, patch).catch(() => {}); };
  if (now - lastSend > 90) go(); else pendingSend = setTimeout(go, 90);
}

const VIEW = { x: 0, y: 0, w: 1600 };
const MAXZ = 5;
function applyView() {
  VIEW.w = Math.max(1600 / MAXZ, Math.min(1600, VIEW.w));
  const h = VIEW.w * 0.625;
  VIEW.x = Math.max(0, Math.min(1600 - VIEW.w, VIEW.x)); VIEW.y = Math.max(0, Math.min(1000 - h, VIEW.y));
  $('board').setAttribute('viewBox', `${VIEW.x.toFixed(1)} ${VIEW.y.toFixed(1)} ${VIEW.w.toFixed(1)} ${h.toFixed(1)}`);
  const z = Math.round(1600 / VIEW.w * 100);
  $('zoomVal').textContent = z + '%';
  $('board').classList.toggle('zoomed', z > 100);
}
function zoomAt(f, cx = VIEW.x + VIEW.w / 2, cy = VIEW.y + VIEW.w * 0.3125) {
  const nw = Math.max(1600 / MAXZ, Math.min(1600, VIEW.w / f)), k = nw / VIEW.w;
  VIEW.x = cx - (cx - VIEW.x) * k; VIEW.y = cy - (cy - VIEW.y) * k; VIEW.w = nw; applyView();
}
function rawPoint(evt) {
  const svg = $('board'), pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y];
}
function startPan(e) {
  $('board').setPointerCapture(e.pointerId);
  S.pan = { sx: e.clientX, sy: e.clientY, x: VIEW.x, y: VIEW.y, ppu: $('board').getScreenCTM().a, moved: false };
  $('board').classList.add('panning');
}
function bindZoom() {
  const board = $('board');
  board.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = rawPoint(e); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), x, y); }, { passive: false });
  board.addEventListener('pointerdown', e => {
    const empty = !e.target.closest('[data-id],[data-handle]');
    if (e.button === 1 || S.space || (e.button === 0 && empty && (!editing() || S.tool === 'select'))) { if (e.button === 1) e.preventDefault(); startPan(e); if (e.button === 1 || S.space || !editing()) e.stopImmediatePropagation(); }
  }, true);
  board.addEventListener('pointermove', e => {
    if (!S.pan) return;
    const dx = e.clientX - S.pan.sx, dy = e.clientY - S.pan.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) S.pan.moved = true;
    if (!S.pan.moved) return;
    VIEW.x = S.pan.x - dx / S.pan.ppu; VIEW.y = S.pan.y - dy / S.pan.ppu; applyView();
    e.stopImmediatePropagation();
  }, true);
  const end = () => { if (S.pan) { S.pan = null; $('board').classList.remove('panning'); } };
  board.addEventListener('pointerup', end); board.addEventListener('pointercancel', end);
  $('zoomIn').onclick = () => zoomAt(1.25);
  $('zoomOut').onclick = () => zoomAt(1 / 1.25);
  $('zoomFit').onclick = () => { VIEW.x = 0; VIEW.y = 0; VIEW.w = 1600; applyView(); };
  window.addEventListener('keydown', e => { if (e.code === 'Space' && !e.target.closest('input,textarea,dialog,select')) { if (!S.space) { S.space = true; board.classList.add('can-pan'); } e.preventDefault(); } });
  window.addEventListener('keyup', e => { if (e.code === 'Space') { S.space = false; board.classList.remove('can-pan'); } });
  applyView();
}

function onBoardDown(e) {
  if (!editing() || !S.boss) return;
  const p = svgPoint(e), target = e.target.closest('[data-id],[data-handle]');
  if (R.active && !R.on) {
    if (target) return;
    if (!S.playHint) { S.playHint = true; toast('재생 중에는 판을 편집할 수 없어요. ⏮를 누르면 원래 배치로 돌아와 편집할 수 있어요.'); }
    return;
  }
  if (R.on) {
    const id = target?.dataset.id, v = id && S.board.items[id];
    if (!v || isShape(v)) return;
    $('board').setPointerCapture(e.pointerId);
    S.drag = { id, mode: 'move', start: p, orig: clone(v), snap: snapshot(), moved: false, rec: true };
    recPoint(id, v.x, v.y, true);
    return;
  }
  $('board').setPointerCapture(e.pointerId);
  if (S.tool === 'select') {
    if (target?.dataset.handle && S.sel) { S.drag = { id: S.sel, mode: 'radius', snap: snapshot() }; return; }
    if (target?.dataset.id) {
      const id = target.dataset.id, v = S.board.items[id];
      S.sel = id; renderSelection();
      S.drag = { id, mode: 'move', start: p, orig: clone(v), snap: snapshot(), moved: false };
    } else { S.selPending = true; }
    return;
  }
  if (S.tool === 'text') return;
  S.drag = { mode: 'draw', tool: S.tool, start: p, pts: [p] };
}

function onBoardMove(e) {
  const d = S.drag; if (!d) return;
  const p = svgPoint(e);
  if (d.mode === 'move') {
    const dx = p[0] - d.start[0], dy = p[1] - d.start[1];
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    const v = S.board.items[d.id]; if (!v) return;
    let patch;
    if (v.k === 'circle' || !isShape(v)) patch = { x: Math.round(d.orig.x + dx), y: Math.round(d.orig.y + dy) };
    else patch = { pts: d.orig.pts.map(q => [Math.round(q[0] + dx), Math.round(q[1] + dy)]) };
    Object.assign(v, patch); d.patch = patch; renderBoard();
    if (d.rec) recPoint(d.id, v.x, v.y); else sendDrag(d.id, patch);
  } else if (d.mode === 'radius') {
    const v = S.board.items[d.id]; v.r = Math.max(15, Math.round(Math.hypot(p[0] - v.x, p[1] - v.y))); d.patch = { r: v.r }; d.moved = true; renderBoard(); sendDrag(d.id, d.patch);
  } else if (d.mode === 'draw') {
    if (d.tool === 'pen') { const l = d.pts[d.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 5) d.pts.push(p); }
    else d.pts = [d.start, p];
    const preview = d.tool === 'circle' ? { k: 'circle', x: d.start[0], y: d.start[1], r: Math.max(5, Math.hypot(p[0] - d.start[0], p[1] - d.start[1])), color: S.color } : { k: d.tool, pts: d.pts, color: S.color };
    const ov = $('overlay'); ov.querySelector('.preview')?.remove();
    ov.insertAdjacentHTML('beforeend', `<g class="preview" opacity=".8">${shapeSVG(preview)}</g>`);
  }
}

async function onBoardUp(e) {
  const d = S.drag; S.drag = null;
  if (S.selPending) { S.selPending = false; if (!S.pan?.moved) { S.sel = null; renderSelection(); } }
  if (!editing() || !S.boss) return;
  const p = svgPoint(e);
  if (S.tool === 'text' && !d) {
    const t = await ask({ title: '글자 넣기', value: '', ok: '넣기' });
    if (t) await addItem({ k: 'text', label: t.slice(0, 40), color: S.color, size: 28 }, p[0], p[1]);
    return;
  }
  if (!d) return;
  if (d.rec) { const v = S.board.items[d.id]; if (v) recPoint(d.id, v.x, v.y, true); return; }
  if (d.mode === 'move' || d.mode === 'radius') {
    clearTimeout(pendingSend);
    if (d.moved && d.patch) { S.undo.push(d.snap); S.redo = []; await write(() => S.store.update(`${bp()}/items/${d.id}`, d.patch)); }
    else if (d.mode === 'move' && S.board.items[d.id]?.k === 'text') await editText(d.id);
  } else if (d.mode === 'draw') {
    $('overlay').querySelector('.preview')?.remove();
    if (d.tool === 'circle') { const r = Math.round(Math.hypot(p[0] - d.start[0], p[1] - d.start[1])); if (r > 10) await addItem({ k: 'circle', r, color: S.color }, Math.round(d.start[0]), Math.round(d.start[1])); }
    else { const pts = d.tool === 'pen' ? d.pts : [d.start, p]; const len = Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]); if (len > 10 || (d.tool === 'pen' && pts.length > 3)) await addItem({ k: d.tool, pts: pts.map(q => q.map(Math.round)), color: S.color }, 0, 0); }
  }
}

async function editText(id) {
  const v = S.board.items[id]; if (!v) return;
  S.dblGuard = Date.now();
  const t = await ask({ title: '글자 고치기', text: '빈칸으로 저장하면 이 글자가 지워져요.', value: v.label || '', ok: '저장' });
  if (t === null) return;
  if (!t.trim()) { await deleteItem(id); return; }
  if (t !== v.label) await patchItem(id, { label: t.slice(0, 40) });
}
async function onBoardDbl(e) {
  if (Date.now() - (S.dblGuard || 0) < 800) return;
  if (!editing()) return;
  const id = e.target.closest('[data-id]')?.dataset.id, v = id && S.board.items[id];
  if (!v || v.k === 'mark' || isShape(v)) return;
  const t = await ask({ title: v.k === 'text' ? '글자 바꾸기' : '이름표', value: v.label || '', ok: '저장' });
  if (t !== null) await patchItem(id, { label: t.slice(0, 40) });
}

function bindPalette() {
  let drag = null;
  $('palette').addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-add]'); if (!b || e.button) return;
    e.preventDefault();
    const ghost = document.createElement('div'); ghost.className = 'ghost-drag'; ghost.innerHTML = b.querySelector('svg').outerHTML;
    drag = { obj: JSON.parse(b.dataset.add), x: e.clientX, y: e.clientY, ghost, moved: false };
  });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { drag.moved = true; document.body.appendChild(drag.ghost); }
    if (drag.moved) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; }
  });
  window.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag; drag = null; d.ghost.remove();
    if (!d.moved) { addItem(d.obj, 800 + Math.round(Math.random() * 120 - 60), 500 + Math.round(Math.random() * 80 - 40)); return; }
    if (insideBoard(e)) { const [x, y] = svgPoint(e); addItem(d.obj, Math.round(x), Math.round(y)); }
  });
}

async function loadImage(file, maxW = 1600, maxH = 1000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, maxW / img.width, maxH / img.height);
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    let q = 0.82, data = c.toDataURL('image/jpeg', q);
    while (data.length > 700000 && q > 0.4) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
    return data;
  } finally { URL.revokeObjectURL(url); }
}

function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function boardsFor(bossId) {
  return new Promise(res => { const u = S.store.sub(`boards/${bossId}`, v => { setTimeout(() => u && u()); res(v || {}); }); });
}

async function reorderBosses(ids) {
  const patch = {};
  ids.forEach((id, i) => { patch[`${id}/order`] = i; if (S.raids?.[S.raid]?.bosses?.[id]) S.raids[S.raid].bosses[id].order = i; });
  renderBosses();
  await write(() => S.store.update(`raids/${S.raid}/bosses`, patch));
}

function bind() {
  $('raidTabs').addEventListener('click', e => { const r = e.target.closest('[data-raid]')?.dataset.raid; if (r) selectBoard(r, undefined, undefined, 'raid'); });
  $('bossList').addEventListener('click', async e => {
    const pick = e.target.closest('[data-pick]')?.dataset.pick, ren = e.target.closest('[data-rename]')?.dataset.rename, del = e.target.closest('[data-delboss]')?.dataset.delboss;
    const mv = e.target.closest('[data-move]');
    if (mv) { const ids = bossesOf(S.raid).map(b => b.id), i = ids.indexOf(mv.dataset.move), k = i + Number(mv.dataset.dir); if (k >= 0 && k < ids.length) { [ids[i], ids[k]] = [ids[k], ids[i]]; await reorderBosses(ids); } return; }
    if (pick) selectBoard(S.raid, pick, undefined, true);
    if (ren) { const b = bossesOf(S.raid).find(x => x.id === ren); const n = await ask({ title: '보스 이름 바꾸기', value: b.name, ok: '저장' }); if (n) await write(() => S.store.set(`raids/${S.raid}/bosses/${ren}/name`, n.slice(0, 30))); }
    if (del) { const b = bossesOf(S.raid).find(x => x.id === del); const ok = await ask({ title: `${b.name} 삭제`, text: '이 보스의 모든 페이즈와 작전이 지워집니다. 되돌릴 수 없어요.', input: false, ok: '삭제' }); if (ok) { await write(async () => { await S.store.remove(`raids/${S.raid}/bosses/${del}`); await S.store.remove(`boards/${del}`); }, '삭제했습니다.'); if (S.boss === del) selectBoard(S.raid); } }
  });
  let dragBoss = null;
  $('bossList').addEventListener('dragstart', e => { const li = e.target.closest('[data-boss]'); if (!li || !editing()) return; dragBoss = li.dataset.boss; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragBoss); });
  $('bossList').addEventListener('dragover', e => {
    if (!dragBoss) return; e.preventDefault();
    const li = e.target.closest('[data-boss]'); document.querySelectorAll('.boss-item.drop-before,.boss-item.drop-after').forEach(n => n.classList.remove('drop-before', 'drop-after'));
    if (!li || li.dataset.boss === dragBoss) return;
    const r = li.getBoundingClientRect(); li.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-before' : 'drop-after');
  });
  $('bossList').addEventListener('drop', async e => {
    if (!dragBoss) return; e.preventDefault();
    const li = e.target.closest('[data-boss]'), from = dragBoss; dragBoss = null;
    if (!li || li.dataset.boss === from) { renderBosses(); return; }
    const after = li.classList.contains('drop-after'), ids = bossesOf(S.raid).map(b => b.id).filter(id => id !== from);
    ids.splice(ids.indexOf(li.dataset.boss) + (after ? 1 : 0), 0, from);
    await reorderBosses(ids);
  });
  $('bossList').addEventListener('dragend', () => { dragBoss = null; renderBosses(); });
  document.querySelector('.pal-tabs').addEventListener('click', e => { const t = e.target.closest('[data-ptab]')?.dataset.ptab; if (t) setPalTab(t); });
  $('teamAdd').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('teamName').value.trim(); if (!name) { $('teamName').focus(); return; }
    const [cls, role, spec] = SPECS[Number($('teamSpec').value)] || SPECS[0];
    const list = teamList(), id = S.store.id();
    await write(() => S.store.set(`raids/_roster/${id}`, { name: name.slice(0, 12), cls, role, spec, order: (list[list.length - 1]?.order || 0) + 1 }));
    $('teamName').value = ''; $('teamName').focus();
  });
  $('palTeam').addEventListener('pointerdown', e => { if (e.target.closest('[data-delmember]')) e.stopPropagation(); }, true);
  $('palTeam').addEventListener('click', async e => {
    const id = e.target.closest('[data-delmember]')?.dataset.delmember; if (!id) return;
    e.stopPropagation();
    const m = teamList().find(x => x.id === id);
    const ok = await ask({ title: `${m?.name || '공대원'} 삭제`, text: '우리 공대 목록에서만 빠지고, 판에 이미 놓은 토큰은 그대로 남아요.', input: false, ok: '삭제' });
    if (ok) await write(() => S.store.remove(`raids/_roster/${id}`));
  });
  $('memoToggle').onclick = () => { const m = $('memo'), c = m.classList.toggle('collapsed'); $('memoToggle').setAttribute('aria-expanded', !c); try { localStorage.setItem('raid-memo-collapsed', c ? '1' : ''); } catch {} };
  const addMemoImgs = async files => {
    const mb = S.boss; if (!mb || !editing()) return;
    const imgs = [...files].filter(f => f.type.startsWith('image/'));
    if (!imgs.length) return;
    if (memoImgList().length + imgs.length > 12) { toast('사진은 보스마다 12장까지 첨부할 수 있어요.'); return; }
    toast('사진을 올리는 중…');
    for (const f of imgs) {
      try { const src = await loadImage(f, 1600, 1600); const id = S.store.id(); await write(() => S.store.set(`boards/${mb}/memoImgs/${id}`, { src, t: Date.now() })); }
      catch { toast('사진을 읽지 못했어요.'); }
    }
    toast('사진을 첨부했어요.');
  };
  $('memoAttach').onclick = () => $('memoFile').click();
  $('memoFile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addMemoImgs(f); };
  $('memoText').addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.some(x => x.type.startsWith('image/'))) { e.preventDefault(); addMemoImgs(f); } });
  $('memoBody').addEventListener('dragover', e => { if (editing() && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('memo').classList.add('drop-on'); } });
  $('memoBody').addEventListener('dragleave', () => $('memo').classList.remove('drop-on'));
  $('memoBody').addEventListener('drop', e => { $('memo').classList.remove('drop-on'); if (!editing() || !e.dataTransfer.files.length) return; e.preventDefault(); addMemoImgs(e.dataTransfer.files); });
  $('memoImgs').addEventListener('click', async e => {
    const v = e.target.closest('[data-viewimg]')?.dataset.viewimg, d = e.target.closest('[data-delimg]')?.dataset.delimg;
    if (v) { const list = memoImgList(); S.viewIdx = list.findIndex(m => m.id === v); showImg(); }
    if (d) { const ok = await ask({ title: '사진 삭제', text: '이 사진을 공략 메모에서 지울까요?', input: false, ok: '삭제' }); if (ok) await write(() => S.store.remove(`boards/${S.boss}/memoImgs/${d}`)); }
  });
  const showImg = () => { const list = memoImgList(); if (!list.length) return; S.viewIdx = (S.viewIdx + list.length) % list.length; $('imgViewImg').src = list[S.viewIdx].src; $('imgViewCount').textContent = list.length > 1 ? `${S.viewIdx + 1} / ${list.length}` : ''; $('imgPrev').hidden = $('imgNext').hidden = list.length < 2; if (!$('imgView').open) $('imgView').showModal(); };
  $('imgPrev').onclick = e => { e.stopPropagation(); S.viewIdx--; showImg(); };
  $('imgNext').onclick = e => { e.stopPropagation(); S.viewIdx++; showImg(); };
  $('imgView').addEventListener('click', e => { if (!e.target.closest('#imgPrev,#imgNext')) $('imgView').close(); });
  $('imgView').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { S.viewIdx--; showImg(); } if (e.key === 'ArrowRight') { S.viewIdx++; showImg(); } });
  $('rolesToggle').onclick = () => { const m = $('roles'), c = m.classList.toggle('collapsed'); $('rolesToggle').setAttribute('aria-expanded', !c); try { localStorage.setItem('raid-roles-collapsed', c ? '' : '0'); } catch {} };
  $('patToggle').onclick = () => { const m = $('patterns'), c = m.classList.toggle('collapsed'); $('patToggle').setAttribute('aria-expanded', !c); try { localStorage.setItem('raid-pat-collapsed', c ? '1' : ''); } catch {} };
  $('patFilter').onclick = e => { const b = e.target.closest('[data-pfilter]'); if (!b) return; P.filter = b.dataset.pfilter; renderPatterns(); };
  $('patPick').onchange = async e => {
    const v = e.target.value, id = S.boss; if (!id) return;
    await write(() => v ? S.store.set(`raids/${S.raid}/bosses/${id}/pattern`, v) : S.store.remove(`raids/${S.raid}/bosses/${id}/pattern`), v === 'none' ? '이 보스의 패턴을 숨겼어요.' : v ? '패턴을 연결했어요.' : '보스 이름으로 자동 연결해요.');
  };
  const roleT = {};
  $('rolesList').addEventListener('input', e => {
    const id = e.target.dataset.roleof; if (!id) return;
    const mb = S.boss, v = e.target.value.slice(0, 80);
    S.roles = { ...S.roles, [id]: v }; $('rolesState').textContent = '저장 중…'; clearTimeout(roleT[id]);
    roleT[id] = setTimeout(async () => { await write(() => S.store.set(`boards/${mb}/roles/${id}`, v.trim() ? v : null)); if (S.rolesBoss === mb) $('rolesState').textContent = '저장됨'; }, 600);
  });
  $('memoText').addEventListener('input', () => {
    const mb = S.boss, v = $('memoText').value.slice(0, 5000); S.memo = v; $('memoView').textContent = v;
    $('memoState').textContent = '저장 중…'; clearTimeout(S.memoT);
    S.memoT = setTimeout(async () => { await write(() => S.store.set(`boards/${mb}/memo`, v || null)); if (S.memoBoss === mb) $('memoState').textContent = '저장됨'; }, 700);
  });
  $('addBoss').addEventListener('click', async () => {
    const n = await ask({ title: '보스 추가', text: `${RAIDS.find(r => r.id === S.raid).name}에 추가할 보스 이름`, ok: '추가' });
    if (!n) return;
    const id = S.store.id(), pid = S.store.id();
    await write(async () => {
      if (!S.raids?.[S.raid]?.name) await S.store.update(`raids/${S.raid}`, { name: RAIDS.find(r => r.id === S.raid).name });
      await S.store.set(`raids/${S.raid}/bosses/${id}`, { name: n.slice(0, 30), order: Date.now(), phases: { [pid]: { name: '1페이즈', order: 0 } } });
    });
    S.raids[S.raid] = S.raids[S.raid] || {}; S.raids[S.raid].bosses = S.raids[S.raid].bosses || {};
    S.raids[S.raid].bosses[id] = { name: n, order: Date.now(), phases: { [pid]: { name: '1페이즈', order: 0 } } };
    selectBoard(S.raid, id, pid, true);
  });
  $('phaseTabs').addEventListener('click', async e => {
    const del = e.target.closest('[data-delphase]')?.dataset.delphase;
    if (del) {
      e.stopPropagation();
      const p = phasesOf(curBoss()).find(x => x.id === del);
      const ok = await ask({ title: `${p.name} 삭제`, text: '이 페이즈의 작전이 지워집니다.', input: false, ok: '삭제' });
      if (ok) { await write(async () => { await S.store.remove(`raids/${S.raid}/bosses/${S.boss}/phases/${del}`); await S.store.remove(`boards/${S.boss}/${del}`); }); selectBoard(S.raid, S.boss, undefined, true); }
      return;
    }
    if (e.target.closest('#addPhase')) {
      const ph = phasesOf(curBoss()), id = S.store.id(), prev = ph[ph.length - 1], boss = S.boss;
      const src = prev ? (prev.id === S.phase ? clone(S.board) : (await boardsFor(boss))[prev.id]) : null;
      const carry = {};
      if (src?.items) carry.items = src.items;
      if (src?.bg) carry.bg = src.bg;
      if (src?.tokScale) carry.tokScale = src.tokScale;
      await write(async () => {
        await S.store.set(`raids/${S.raid}/bosses/${boss}/phases/${id}`, { name: `${ph.length + 1}페이즈`, order: (prev?.order || 0) + 1 });
        if (Object.keys(carry).length) await S.store.set(`boards/${boss}/${id}`, carry);
      });
      selectBoard(S.raid, boss, id, true);
      if (carry.items) toast(`${prev.name}의 아이콘을 그대로 가져왔어요. 필요 없으면 비우기를 누르세요.`);
      return;
    }
    const ph = e.target.closest('[data-phase]')?.dataset.phase;
    if (ph && ph !== S.phase) selectBoard(S.raid, S.boss, ph, true);
  });
  $('phaseTabs').addEventListener('dblclick', async e => {
    const id = e.target.closest('[data-phase]')?.dataset.phase; if (!id || !editing()) return;
    const p = phasesOf(curBoss()).find(x => x.id === id);
    const n = await ask({ title: '페이즈 이름', value: p.name, ok: '저장' });
    if (n) await write(() => S.store.set(`raids/${S.raid}/bosses/${S.boss}/phases/${id}/name`, n.slice(0, 20)));
  });
  $('toolbar').addEventListener('click', e => {
    const t = e.target.closest('[data-tool]')?.dataset.tool, c = e.target.closest('[data-color]')?.dataset.color;
    if (t) setTool(t);
    if (c) { S.color = c; renderPalette(); }
  });
  let sizeT = null;
  $('tokSize').addEventListener('input', e => {
    if (!S.boss || !S.phase) return;
    const v = Number(e.target.value), path = bp(), it = S.sel && S.board.items[S.sel];
    if (it && !isShape(it)) {
      if (!S.sizeDrag || S.sizeDrag.id !== S.sel) S.sizeDrag = { mode: 'item', id: S.sel, snap: snapshot() };
      it.s = v === 100 ? null : v; renderBoard();
      const id = S.sel; clearTimeout(sizeT); sizeT = setTimeout(() => write(() => S.store.update(`${path}/items/${id}`, { s: v === 100 ? null : v })), 150);
      return;
    }
    S.sizeDrag = { mode: 'all' };
    S.board.tokScale = v; renderBoard();
    clearTimeout(sizeT); sizeT = setTimeout(() => write(() => S.store.set(`${path}/tokScale`, v === 100 ? null : v)), 250);
  });
  $('tokSize').addEventListener('change', () => { if (S.sizeDrag?.mode === 'item') { S.undo.push(S.sizeDrag.snap); S.redo = []; } S.sizeDrag = null; });
  $('undoBtn').onclick = () => restore(S.undo, S.redo);
  $('redoBtn').onclick = () => restore(S.redo, S.undo);
  $('delBtn').onclick = () => deleteItem(S.sel);
  $('clearBtn').onclick = async () => {
    if (!S.boss) return;
    const ok = await ask({ title: '이 페이즈 비우기', text: '판 위의 모든 아이콘과 그림을 지웁니다. 실행 취소로 되돌릴 수 있어요.', input: false, ok: '비우기' });
    if (ok) { pushUndo(snapshot()); S.board.items = {}; S.sel = null; renderBoard(); await write(() => S.store.set(`${bp()}/items`, null)); }
  };
  $('bgBtn').onclick = async () => {
    if (!S.boss) return;
    if (S.board?.bg) { const ok = await ask({ title: '배경 지도', text: '지금 배경을 지울까요? 새 이미지로 바꾸려면 "바꾸기"를 누르세요.', input: false, ok: '지우기' }); if (ok) { await write(() => S.store.set(`${bp()}/bg`, null)); return; } }
    $('bgFile').click();
  };
  $('bgFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    toast('배경을 올리는 중…');
    try { const data = await loadImage(f); await write(() => S.store.set(`${bp()}/bg`, data), '배경을 올렸습니다.'); } catch { toast('이미지를 읽지 못했습니다.'); }
  };
  $('dupPhase').onclick = async () => {
    if (!S.boss || !S.phase) return;
    const ph = phasesOf(curBoss()), cur = ph.find(p => p.id === S.phase), id = S.store.id();
    await write(async () => {
      await S.store.set(`raids/${S.raid}/bosses/${S.boss}/phases/${id}`, { name: `${cur.name} 복사`, order: (ph[ph.length - 1]?.order || 0) + 1 });
      await S.store.set(`boards/${S.boss}/${id}`, clone(S.board));
    }, '페이즈를 복사했습니다.');
    selectBoard(S.raid, S.boss, id, true);
  };
  $('exportBtn').onclick = async () => {
    const b = curBoss(); if (!b) { toast('저장할 보스를 고르세요.'); return; }
    const boards = await boardsFor(b.id);
    const data = { app: 'raid-board', v: 1, raid: S.raid, boss: b.name, phases: phasesOf(b).map(p => ({ name: p.name, board: boards[p.id] || {} })) };
    download(`${b.name}-작전.json`, JSON.stringify(data));
  };
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const data = JSON.parse(await f.text()); if (data.app !== 'raid-board' || !Array.isArray(data.phases)) throw 0;
      const id = S.store.id(), phases = {}, boards = {};
      data.phases.forEach((p, i) => { const pid = S.store.id() + i; phases[pid] = { name: String(p.name || `${i + 1}페이즈`).slice(0, 20), order: i }; boards[pid] = p.board || {}; });
      await write(async () => {
        await S.store.set(`raids/${S.raid}/bosses/${id}`, { name: String(data.boss || '불러온 작전').slice(0, 30), order: Date.now(), phases });
        await S.store.set(`boards/${id}`, boards);
      }, '공략을 불러왔습니다.');
      selectBoard(S.raid, id, undefined, true);
    } catch { toast('공략 파일이 아닙니다.'); }
  };
  $('props').addEventListener('input', e => {
    if (e.target.id === 'propSize') { const t = $('tokSize'); t.value = e.target.value; t.dispatchEvent(new Event('input')); e.target.closest('.props').querySelector('.prop-size-val').textContent = e.target.value + '%'; return; } if (e.target.id === 'propLabel' && S.sel) { clearTimeout(bind.lt); const v = e.target.value; bind.lt = setTimeout(() => patchItem(S.sel, { label: v.slice(0, 40) }), 350); } });
  $('props').addEventListener('change', e => { if (e.target.id === 'propSize') $('tokSize').dispatchEvent(new Event('change')); });
  $('props').addEventListener('click', e => {
    const c = e.target.closest('[data-cls]'), r = e.target.closest('[data-role]'), pc = e.target.closest('[data-pcolor]');
    if (c) { const cls = c.dataset.cls || null, v = S.board.items[S.sel]; const patch = { cls }; if (cls && !CLASSES[cls].roles.includes(v.role)) patch.role = CLASSES[cls].roles[0]; patchItem(S.sel, patch); }
    if (r) patchItem(S.sel, { role: r.dataset.role });
    if (pc) patchItem(S.sel, { color: pc.dataset.pcolor });
    if (e.target.id === 'propDel') deleteItem(S.sel);
    if (e.target.id === 'propFront') patchItem(S.sel, { z: Date.now() });
    if (e.target.id === 'propSizeReset') patchItem(S.sel, { s: null });
  });
  const board = $('board');
  board.addEventListener('pointerdown', onBoardDown);
  board.addEventListener('pointermove', onBoardMove);
  board.addEventListener('pointerup', onBoardUp);
  board.addEventListener('dblclick', onBoardDbl);
  $('editBtn').onclick = async () => {
    if (editing()) { S.store.logout(); setEditing(false); toast('보기 모드로 바꿨습니다.'); return; }
    const pw = await ask({ title: '편집하기', text: `${S.roomName || '이 방'}의 편집 비밀번호를 입력하세요.`, type: 'password', ok: '편집 시작' });
    if (!pw) return;
    if (await S.store.login(pw)) { setEditing(true); toast('편집 모드입니다. 고친 내용이 바로 모두에게 보입니다.'); }
    else toast('비밀번호가 맞지 않습니다.');
  };
  window.addEventListener('keydown', e => {
    if (!editing() || e.target.closest('input,textarea,dialog')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); restore(e.shiftKey ? S.redo : S.undo, e.shiftKey ? S.undo : S.redo); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); restore(S.redo, S.undo); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (S.sel) { e.preventDefault(); deleteItem(S.sel); } return; }
    const map = { v: 'select', a: 'arrow', l: 'line', c: 'circle', p: 'pen', t: 'text' }; if (!e.ctrlKey && !e.metaKey && map[e.key.toLowerCase()]) setTool(map[e.key.toLowerCase()]);
    if (e.key === 'Escape') { S.sel = null; renderSelection(); }
  });
}

function setTool(t) {
  S.tool = t; document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('is-on', b.dataset.tool === t));
  $('board').style.cursor = t === 'select' ? '' : t === 'text' ? 'text' : 'crosshair';
}

function recentRooms() { try { return JSON.parse(localStorage.getItem('raid-rooms')) || []; } catch { return []; } }
function rememberRoom(id, name) { try { localStorage.setItem('raid-rooms', JSON.stringify([{ id, name }, ...recentRooms().filter(r => r.id !== id)].slice(0, 6))); } catch {} }
const roomUrl = id => `${location.origin}${location.pathname}?room=${id}`;
const goRoom = id => { location.href = `${location.pathname}?room=${id}`; };

function parseRoom(v) {
  v = String(v || '').trim();
  const m = v.match(/[?&]room=([^&#\s]+)/);
  return decodeURIComponent(m ? m[1] : v).toLowerCase();
}

function showLobby(base, msg) {
  document.body.classList.add('lobby-on');
  $('lobby').hidden = false;
  $('addrPrefix').textContent = '?room=';
  if (msg) $('joinErr').textContent = msg;
  const rec = recentRooms();
  $('recent').innerHTML = rec.length ? '<h3>최근 들어간 방</h3>' + rec.map(r => `<a href="?room=${esc(r.id)}"><span>${esc(r.name || r.id)}</span><small>${esc(r.id)}</small></a>`).join('') : '';
  base.adminRooms().then(R => {
    if (!R) return;
    const rooms = Object.entries(R).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.created || 0) - (a.created || 0));
    $('adminRooms').hidden = false; $('adminRoomCount').textContent = rooms.length;
    $('adminRoomList').innerHTML = rooms.length ? rooms.map(r => `<a href="?room=${encodeURIComponent(r.id)}"><b>${esc(r.name)}</b><span>?room=${esc(r.id)}</span>${r.created ? `<small>${new Date(r.created).toLocaleDateString('ko-KR')} 생성</small>` : ''}</a>`).join('') : '<p class="hint">아직 등록된 방이 없어요.</p>';
  });
  $('joinForm').onsubmit = async e => {
    e.preventDefault();
    const id = parseRoom($('joinId').value);
    if (!ROOM_RE.test(id)) { $('joinErr').textContent = '방 주소는 영문 소문자, 숫자, - 로 된 3~20자예요.'; return; }
    $('joinErr').textContent = '확인 중…';
    if (await base.roomMeta(id)) goRoom(id); else $('joinErr').textContent = '그런 방이 없어요. 주소를 다시 확인해 주세요.';
  };
  $('newId').addEventListener('input', () => { const v = $('newId').value.toLowerCase().replace(/[^a-z0-9-]/g, ''); if (v !== $('newId').value) $('newId').value = v; });
  $('createForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('createErr'), name = $('newName').value.trim(), id = $('newId').value.trim(), pw = $('newPw').value;
    if (!name) { err.textContent = '공대 이름을 적어 주세요.'; $('newName').focus(); return; }
    if (!ROOM_RE.test(id)) { err.textContent = '방 주소는 영문 소문자, 숫자, - 로 된 3~20자예요.'; $('newId').focus(); return; }
    if (pw.length < 4) { err.textContent = '편집 비밀번호는 4자 이상으로 정해 주세요.'; $('newPw').focus(); return; }
    if (pw !== $('newPw2').value) { err.textContent = '비밀번호 확인이 일치하지 않아요.'; $('newPw2').focus(); return; }
    err.textContent = '만드는 중…';
    try { await base.createRoom(id, name.slice(0, 30), pw); rememberRoom(id, name); goRoom(id); }
    catch (ex) { err.textContent = ex.message === 'exists' ? '이미 있는 방 주소예요. 다른 주소를 골라 주세요.' : '방을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.'; }
  };
}

function bindRoomMenu() {
  const pop = $('roomPop'), btn = $('roomBtn');
  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.onclick = async e => {
    e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden));
    if (pop.hidden) return;
    const owner = await S.store.owner(), me = S.store.uid(), admin = S.store.isAdmin();
    S.pwClaim = !owner;
    const can = admin || (editing() && (!owner || owner === me));
    $('pwItem').hidden = !can;
    $('pwNote').hidden = can || !editing();
    $('pwItem').textContent = admin && owner !== me ? '🔑 편집 비밀번호 바꾸기 (관리자)' : '🔑 편집 비밀번호 바꾸기';
  };
  document.addEventListener('click', e => { if (!e.target.closest('.room-menu')) close(); });
  pop.addEventListener('click', async e => {
    const act = e.target.closest('[data-room-act]')?.dataset.roomAct; if (!act) return;
    close();
    if (act === 'copy') { const u = roomUrl(S.store.room); try { await navigator.clipboard.writeText(u); toast('방 링크를 복사했어요. 공대원에게 보내주세요.'); } catch { await ask({ title: '방 링크', value: u, ok: '닫기' }); } }
    if (act === 'leave') location.href = location.pathname;
    if (act === 'import') {
      const L = S.legacy; if (!L) return;
      const n = Object.values(L.raids).reduce((a, r) => a + Object.keys(r?.bosses || {}).length, 0);
      const ok = await ask({ title: '예전 작전판 가져오기', text: `방 기능 전에 만든 보스 ${n}개, 작전, 우리 공대 목록, 메모를 이 방으로 가져와요. 이 방에 이미 있는 내용은 가져온 내용으로 바뀌어요.`, input: false, ok: '가져오기' });
      if (ok) await write(async () => { await S.store.set('raids', L.raids); await S.store.set('boards', L.boards); }, '예전 작전판을 가져왔어요.');
    }
    if (act === 'rename') { const n = await ask({ title: '공대 이름 바꾸기', value: S.roomName, ok: '저장' }); if (n) await write(() => S.store.rename(n.slice(0, 30)), '이름을 바꿨어요.'); }
    if (act === 'password') {
      const p1 = await ask({ title: '편집 비밀번호 바꾸기', text: '바꾸면 다른 편집자들은 새 비밀번호로 다시 들어와야 해요. 4자 이상.', type: 'password', ok: '다음' });
      if (!p1) return; if (p1.length < 4) { toast('4자 이상으로 정해 주세요.'); return; }
      const p2 = await ask({ title: '한 번 더 입력', type: 'password', ok: '바꾸기' });
      if (p2 !== p1) { toast('두 비밀번호가 달라요.'); return; }
      try { await S.store.changePw(p1, S.pwClaim && !S.store.isAdmin()); toast('편집 비밀번호를 바꿨어요.'); if (!editing()) setEditing(true); }
      catch (err) { console.error(err); toast('비밀번호를 바꾸지 못했어요. 방을 만든 사람만 바꿀 수 있어요.'); }
    }
  });
}

async function main() {
  renderDefs(); renderPalette();
  const base = await createStore();
  const room = parseRoom(new URLSearchParams(location.search).get('room'));
  const meta = room && await base.roomMeta(room);
  if (!meta) { showLobby(base, room ? `"${room}" 방을 찾지 못했어요.` : ''); return; }
  S.store = base.room(room); S.roomName = meta.name;
  rememberRoom(room, meta.name);
  base.subMeta(room, m => { if (!m) return; base.indexRoom(room, m); S.roomName = m.name; $('roomName').textContent = m.name; $('roomPopName').textContent = m.name; document.title = `${m.name} — 공대 작전판`; rememberRoom(room, m.name); });
  $('roomPopId').textContent = `방 주소: ${room}`;
  renderAll();
  const right = document.querySelector('.top-right');
  $('modeChip').insertAdjacentHTML('beforebegin', '<label class="mode-chip" id="followWrap" title="공대장이 보고 있는 보스·페이즈로 자동 이동"><input type="checkbox" id="followBox" checked> 공대장 화면 따라가기</label>');
  $('followBox').onchange = e => setFollow(e.target.checked);
  try { S.palTab = localStorage.getItem('raid-pal-tab') || null; if (localStorage.getItem('raid-memo-collapsed')) { $('memo').classList.add('collapsed'); $('memoToggle').setAttribute('aria-expanded', 'false'); } if (localStorage.getItem('raid-roles-collapsed') !== '0') { $('roles').classList.add('collapsed'); $('rolesToggle').setAttribute('aria-expanded', 'false'); } if (localStorage.getItem('raid-pat-collapsed')) { $('patterns').classList.add('collapsed'); $('patToggle').setAttribute('aria-expanded', 'false'); } } catch {}
  const chip = $('modeChip');
  if (S.store.mode === 'test') { chip.textContent = '테스트 모드'; chip.classList.add('is-test'); $('syncNote').textContent = '실시간 저장소가 연결되지 않아 이 브라우저에만 저장됩니다.'; }
  else { chip.textContent = '● 실시간'; $('syncNote').textContent = '고친 내용은 자동으로 저장되고, 이 방을 보는 사람 모두에게 바로 반영됩니다.'; }
  bind(); bindRoomMenu();
  base.legacy().then(L => { S.legacy = L; $('importLegacy').hidden = !L; });
  const [hr, hb, hp] = location.hash.slice(1).split('/');
  let first = true;
  S.store.sub('raids', v => {
    S.raids = v || {};
    if (first) { first = false; renderTeam(); selectBoard(RAIDS.some(r => r.id === hr) ? hr : RAIDS[0].id, hb, hp); return; }
    if (S.boss && !curBoss()) { selectBoard(S.raid); return; }
    if (S.boss && !phasesOf(curBoss()).some(p => p.id === S.phase)) { selectBoard(S.raid, S.boss); return; }
    renderAll(); renderTeam(); renderRoles();
  });
  S.store.sub('live', v => { S.live = v; if (v && S.follow && !editing() && (v.raid !== S.raid || v.boss !== S.boss || v.phase !== S.phase)) selectBoard(v.raid, v.boss, v.phase); });
  if (S.store.isEditor()) setEditing(true);
  bindPalette(); bindZoom(); bindRec(); bindLogs(); bindCasts(); bindCastPop();
  window.addEventListener('hashchange', () => { const [r, b, p] = location.hash.slice(1).split('/'); if (r !== S.raid || b !== S.boss || p !== S.phase) selectBoard(r || RAIDS[0].id, b, p, true); });
}
main();
