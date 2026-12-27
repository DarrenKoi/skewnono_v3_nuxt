/* 시안 공통 도구. 의존성 없음. 화면은 HTML 문자열을 돌려주는 함수이고, data-a="경로:값" 이 상태를 바꿉니다. */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] ?? ''}</svg>`
const chip = (a, label, on, cnt, cls = '') => `<button type="button" class="chip ${cls}" data-a="${a}" aria-pressed="${!!on}">${label}${cnt != null ? `<span class="cnt">${cnt.toLocaleString()}</span>` : ''}</button>`
const tabs = (key, cur, list) => `<div class="tabs" role="tablist">${list.map(([v, l, c]) => `<button type="button" role="tab" data-a="${key}:${v}" aria-selected="${cur === v}">${l}${c != null ? `<span class="cnt">${c}</span>` : ''}</button>`).join('')}</div>`
const sel = (label, value, tip = '') => `<span class="sel" ${tip && `data-tip="${esc(tip)}"`}><span class="lab">${label}</span><b class="b">${value}</b>${ic('chevron-down')}</span>`
const kv = (l, v, cls = '') => `<div class="kv"><span class="lab">${l}</span><span class="m ${cls}">${v}</span></div>`
const note = t => `<div class="note">${ic('info')}<span>${t}</span></div>`
const card = (head, body, foot = '', style = '') => `<section class="card" style="${style}">${head ? `<header>${head}</header>` : ''}${body}${foot ? `<footer>${foot}</footer>` : ''}</section>`
const ck = (a, on, label) => `<button type="button" class="ck" role="checkbox" data-a="${a}" aria-checked="${!!on}" aria-label="${label}">${on ? ic('check') : ''}</button>`
const f2 = v => v == null ? '–' : v.toFixed(2)
const sg = (v, n = 2) => v == null ? '–' : (v < 0 ? '−' : '+') + Math.abs(v).toFixed(n)
const sum = a => a.reduce((x, y) => x + y, 0)
const range = n => Array.from({ length: n }, (_, i) => i)

/* 색: utils/chartPalette.ts 의 SK_SCALE · SK_STATE. 건수는 SK_SEQ 대신 같은 푸른색의 농도를 씁니다.
   SK_SEQ 의 낮은 쪽(종이색)은 다크 모드에서 가장 밝아져 적은 날이 가장 튀어 보입니다. */
const SCALE = ['#5C86AE', '#9BB6CD', '#E4D9C4', '#DB9A6B', '#C75A3C'], heatA = t => `rgba(92,134,174,${(.16 + .66 * Math.max(0, Math.min(1, t))).toFixed(2)})`, SEQ = [heatA(0), heatA(1)], BAD = '#C4453B', WARN = '#C98A2E', MARK = '#5C86AE'
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const ramp = (stops, t) => { t = Math.max(0, Math.min(1, t)) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)), a = rgb(stops[i]), b = rgb(stops[i + 1]); return a.map((v, k) => Math.round(v + (b[k] - v) * (t - i))) }
const col = (t, stops = SCALE) => `rgb(${ramp(stops, t).join()})`

/* 차트 */
const lin = (a, b, c, d) => v => c + (v - a) * (d - c) / ((b - a) || 1)
const ticks = (a, b, n = 4) => { const raw = (b - a) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(k => k * p >= raw) * p, o = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-6; v += s) o.push(+v.toFixed(6)); return o }
const svg = (w, h, body, label = '') => `<svg class="ch" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${body}</svg>`
const line = (x1, y1, x2, y2, c = 'class="gl"') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${c}/>`
const txt = (x, y, s, a = 'start', c = '', more = '') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}" ${more}>${s}</text>`
const path = (pts, y0 = 1) => { let d = '', up = true; for (const [x, y] of pts) { if (y == null || Number.isNaN(y)) { up = true; continue } d += `${up ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`; up = false } return d }
const rect = (x, y, w, h, a = '') => `<rect x="${x.toFixed ? x.toFixed(1) : x}" y="${y.toFixed ? y.toFixed(1) : y}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" ${a}/>`
const yaxis = (y, tk, x0, x1, fmt = String) => tk.map(v => line(x0, y(v), x1, y(v)) + txt(x0 - 8, y(v) + 4, fmt(v), 'end')).join('')
const tip = s => `data-tip="${esc(s)}"`

/* 셸 */
const TABS = [['result', '측정 결과', 'search'], ['tips', '팁 모니터링', 'pen-tool'], ['usage', '가동 현황', 'activity'], ['recipes', 'Recipe 현황', 'list-tree']]
const TOOLS = ['MAP608', 'MAPC01', '5EAP1501'].map((t, i) => `<span class="pill ${i ? '' : 'on'}" ${i ? '' : 'aria-current="page"'}>${t}</span>`).join('')
const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x=".8" y=".8" width="30.4" height="30.4" rx="4.5" fill="none" stroke="var(--sk-ink)" stroke-width="1.6"/><path d="M9 24 18 8" stroke="var(--sk-ink)" stroke-width="3.2"/><path d="M16 24 25 8" stroke="var(--sk-accent)" stroke-width="3.2"/></svg>'
const FRESH = '<span class="meta">목록 조회 <b class="m">12/27 10:30</b> · 원본은 30분마다 적재</span>'
const shell = (tab, title, body) => `<div class="app"><div class="top"><div class="logo">${LOGO}SKEWNONO</div><nav>${TABS.map(([k, l, i]) => `<span class="pill ${k === tab ? 'on' : ''}">${ic(i)}${l}</span>`).join('')}</nav><span class="sp"></span><span class="pill">${ic('info')}App 정보${ic('chevron-down')}</span></div><div class="main">${title}${body}</div></div>`
const title = (name, { back = false, mid = '', right = FRESH } = {}) => `<div class="title">${back ? `<span class="btn gh" style="height:40px;padding:0 4px 8px">${ic('arrow-left')}검색으로</span>` : ''}<div><div class="eb">AFM · PKG</div><h1>${name}</h1></div>${back ? '' : `<div class="r" style="gap:4px">${TOOLS}</div>`}${mid}<span class="sp"></span><div class="r" style="gap:12px">${right}</div></div>`

/* 상태. 같은 탭의 시안끼리는 고른 포인트·측정·팁·날짜를 함께 씁니다. */
const LASTROW = DB.G.at(-1).row
const S = {
  dark: document.documentElement.dataset.theme === 'dark',
  s: { f: 'all', sort: 'when', desc: 1, pg: 0, q: '', grp: DB.G.slice(-6).map(g => g.row.i), rec: 0, days: 30, open: 0, cell: '' },
  d: { p: 27, c: 0, im: 'R', sort: 'p', desc: 0, pin: 0, tf: 'all', v: 'one', np: 0, hs: 'sec', prev: 'R', of: 0 },
  t: { m: 13, c: 0, x: 'seq', base: 0, tab: 'when', bas: 'mean', ord: 'no', fail: 1, pt: 27, box: 0, band: 1, pins: [], pk: 'sec', lev: 0 },
  p: { k: DB.tips.length - 1, only: 0, all: 0, par: '', bd: DB.tips.length - 1 },
  u: { day: 87, win: 30, rk: 'win', pg: 0 },
  r: { r: 0, f: 'all', sort: 'last', desc: 1, q: '', day: 87 }
}

/* 높이 맵과 이미지: 실제 스캔이 아니라 모양을 흉내 낸 그림입니다. */
const hash = (x, y, z) => { let h = Math.imul(x + 11, 374761393) ^ Math.imul(y + 7, 668265263) ^ Math.imul(z + 3, 2147483647); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
const zAt = (g, p, u, v, noise = 1) => { // u, v: 0..1
  const q = DB.G[g].pts[p], hgt = q?.v?.[0] ?? 41, ph = hash(p, g, 1) * .22, x = ((u * 3.4 + ph) % 1 + 1) % 1, e = .055, s = t => 1 / (1 + Math.exp(-t / (e / 4)))
  let z = hgt * (1 - s(x - .3) * (1 - s(x - .72))) + 7 * (u - .5) + 3 * Math.sin(v * 3 + p) + (noise ? (hash(u * 997 | 0, v * 991 | 0, p) - .5) * 4 : 0)
  if (g === 13 && p === 27) { const r = Math.hypot((u - .62) * 1.6, v - .42); z += 34 * Math.exp(-(r * r) / .006) }
  if (q?.st === 'FAILED') z += hash(1, v * 60 | 0, p) > .72 ? 26 * (hash(2, v * 60 | 0, p) - .3) : 0
  return z
}
const GOLD = ['#1b0f08', '#6b3414', '#c07a2b', '#f1cf86', '#fff6dd']
const paint = root => { root.querySelectorAll('.hs').forEach(e => { const c = e.querySelector('[data-cur]'); if (c) e.scrollLeft = c.offsetLeft - (e.clientWidth - c.offsetWidth) / 2 }); root.querySelectorAll('canvas[data-z]').forEach(c => {
  if (c.dataset.done === c.dataset.z) return
  c.dataset.done = c.dataset.z
  const [g, p, kind] = c.dataset.z.split(',').map((v, i) => i < 2 ? +v : v), w = c.width, h = c.height, x = c.getContext('2d'), im = x.createImageData(w, h)
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) {
    const u = i / w, v = j / h; let a
    if (kind === 'H') a = ramp(SCALE, (zAt(g, p, u, v) + 8) / 72)
    else if (kind === 'R') a = ramp(GOLD, (zAt(g, p, u, v) + 8) / 72)
    else if (kind === 'T') { const r = Math.hypot(u - .5, (v - .55) * h / w * 1.3), t = 40 + 150 * Math.exp(-r * r / .012) + 40 * (Math.abs(u - .5) < .16 - v * .1 ? 1 : 0) + hash(i, j, 5) * 22; a = [t, t, t] }
    else { const s = zAt(g, p, u, v, 0) > 22, cr = kind === 'A' && (Math.abs(u - .5) < .012 && Math.abs(v - .5) < .3 || Math.abs(v - .5) < .018 && Math.abs(u - .5) < .2), t = (kind === 'A' ? 96 + 30 * ((u * 9 | 0) % 2 ^ (v * 6 | 0) % 2) : s ? 158 : 92) + hash(i, j, p) * 24; a = cr ? [235, 235, 235] : [t, t, t] }
    im.data[k] = a[0]; im.data[k + 1] = a[1]; im.data[k + 2] = a[2]; im.data[k + 3] = 255
  }
  x.putImageData(im, 0, 0)
}) }
const LASTG = DB.G.length - 1, has = (g, p) => !!DB.G[g].pts[p].v && !(g === LASTG && p === 30) // 프로파일. 0031 은 Result 만 있는 예시입니다
// 이미지는 종류마다 따로 있거나 없습니다. Tip 은 포인트마다, Capture 는 일부에만, Result 는 스캔한 곳에 있습니다.
const KIND = { A: 'Align', T: 'Tip', C: 'Capture', R: 'Result', H: '프로파일' }
const hasIm = (g, p, k) => k === 'A' || k === 'T' ? true : k === 'C' ? p % 3 === 0 : k === 'R' ? !!DB.G[g].pts[p].v && !(g === LASTG && p === 8) : has(g, p) // 0009 는 프로파일만 있는 예시입니다
const cv = (g, p, kind, w, h, style = '') => !hasIm(g, p, kind) ? `<span class="empty" style="height:100%;min-height:0;gap:2px;font-size:12px;background:var(--sk-muted-surface)">${w < 120 ? '' : KIND[kind] + ' '}없음</span>` : `<canvas data-z="${g},${p},${kind}" width="${kind === 'T' ? Math.round(h * 4 / 3) : w}" height="${h}" style="${kind === 'T' ? 'object-fit:contain;' : ''}${style}"></canvas>`
// 높이 맵에서 뽑은 단면: Y 40% 를 가운데로 다섯 줄 평균. 원본 1D 프로파일이 아닙니다.
const CUT = .4, CUTL = '높이 맵 Y 40% 의 다섯 줄 평균'
const lineProf = (g, p, n = 160) => has(g, p) ? range(n).map(i => [i / (n - 1), sum(range(5).map(k => zAt(g, p, i / (n - 1), CUT - .02 + k * .01))) / 5]) : []
