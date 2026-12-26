/* SKEWNONO UI 개선 시안 뷰어. 의존성 없음. 화면마다 render() 가 HTML 문자열을 돌려주고,
   data-a="동작:값" 을 한 곳에서 받아 상태를 바꾼 뒤 다시 그립니다. */
{
const $ = (s, r = document) => r.querySelector(s)
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] ?? ''}</svg>`
const on = (b, k = 'pressed') => `aria-${k}="${!!b}"`
const btn = (a, label, pressed, cls = 'chip', extra = '') => `<button type="button" class="${cls}" data-a="${a}" ${on(pressed)} ${extra}>${label}</button>`
const tabs = (key, cur, list) => `<div class="tabs" role="tablist">${list.map(t => typeof t === 'string' ? `<span class="g">${t}</span>` : `<button type="button" role="tab" data-a="${key}:${t[0]}" ${on(cur === t[0], 'selected')} tabindex="${cur === t[0] ? 0 : -1}">${t[2] ? ic(t[2]) : ''}${t[1]}${t[3] != null ? ` <span class="cnt">${t[3]}</span>` : ''}</button>`).join('')}</div>`
const empty = (icon, head, body, act = '') => `<div class="empty" style="height:100%">${ic(icon)}<b>${head}</b><span>${body}</span>${act}</div>`
const dur = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = Math.round(s % 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(x).padStart(2, '0')}s` }
const ago = s => s < 30 ? '방금' : s < 60 ? `${s}초 전` : `${Math.floor(s / 60)}분 전`
const sum = a => a.reduce((x, y) => x + y, 0)

/* ── 공통 셸 ─────────────────────────────────────────────────── */
const NAV = [['tools', '장비 상태', 'layout-dashboard'], ['recipe', 'Recipe 현황', 'timer'], ['', 'Recipe 검색', 'search'], ['hw', 'H/W 관리', 'cpu'], ['', '디바이스 통계', 'bar-chart-3'], ['', '스큐보아', 'telescope']]
const FABS = 'R3 R4 M16A M16B M16C M15A M15B M15C M14A M14B M14C M11A M11B M11C M10A M10B M10C'.split(' ')
const shell = (active, inner, style = '') => `<div class="app">
  <div class="top">
    <div class="logo"><svg viewBox="0 0 32 32" aria-hidden="true"><rect x=".8" y=".8" width="30.4" height="30.4" rx="4.5" fill="none" stroke="var(--sk-ink)" stroke-width="1.6"/><path d="M9 24 18 8" stroke="var(--sk-ink)" stroke-width="3.2"/><path d="M16 24 25 8" stroke="var(--sk-accent)" stroke-width="3.2"/></svg>SKEWNONO</div>
    <nav>${NAV.map(([k, l, i]) => `<span class="pill ${k && k === active ? 'on' : ''}">${ic(i)}${l}</span>`).join('')}</nav>
    <span class="sp"></span>
    <nav><span class="pill ${active === 'lab' ? 'on' : ''}">${ic('flask-conical')}실험실${ic('chevron-down')}</span><span class="pill">${ic('info')}App 정보${ic('chevron-down')}</span></nav>
  </div>
  <div class="shell">
    <div class="side"><span>${ic('panel-left-open')}</span><hr><span class="on">CD</span><span>HV</span><span>VS</span><span>PR</span><hr>${FABS.map((f, i) => `<span class="${i ? '' : 'on'}">${f}</span>`).join('')}</div>
    <div class="main" style="${style}">${inner}</div>
  </div></div>`
const title = (name, mid, right = '') => `<div class="title"><div><div class="eb">CD-SEM · R3</div><h1>${name}</h1></div>${mid}<span class="sp"></span>${right}</div>`

/* ── 상태 ────────────────────────────────────────────────────── */
const MODELS = [...new Set(TOOLS.map(t => t[1]))].sort()
const S = {
  view: 'base', mode: 'new', dark: document.documentElement.dataset.theme === 'dark',
  al: { st: 'base', kind: 'all', scope: '' },
  tt: { st: 'result', open: false, tol: 5, weeks: 2, off: [], par: [], tab: 'map', pick: -1, asked: { weeks: 2, off: [] }, recipe: true, narrow: false },
  rc: { st: 'base', sort: 4, q: '', as: 'table', tab: 'tat', by: 'all' },
  hw: { st: 'base', model: 'CG6300', eqp: 'ECDX172', svc: 'fdc', key: 0, weeks: 2, scope: 'tool' },
  iv: { st: 'off2', model: '', q: '', only: false, sort: 0 }
}

const S0 = structuredClone(S)

/* ── 라이브 알람 ─────────────────────────────────────────────── */
const scopesOf = src => {
  const g = (key, other, label) => {
    const m = {}
    src.forEach(a => { if (a[key]) (m[a[key]] ??= []).push(a) })
    return [label, key, Object.entries(m).filter(([, r]) => new Set(r.map(a => a[other])).size > 1).sort((a, b) => b[1].length - a[1].length)]
  }
  return [g(5, 3, '한 recipe · 여러 장비'), g(3, 5, '한 장비 · 여러 recipe'), g(8, 3, '한 lot · 여러 장비')]
}
const LAST = '16:08:30'
const alarm = () => {
  const s = S.al, dead = s.st === 'dead', none = s.st === 'none'
  const src = none ? [] : dead ? ALARMS.filter(a => a[1] <= LAST) : ALARMS, when = a => dead ? a[1].slice(0, 5) : ago(a[0])
  const [k, v] = s.scope ? [+s.scope.split('|')[0], s.scope.split('|')[1]] : []
  const rows = src.filter(a => (s.kind === 'all' || a[2] === s.kind) && (!s.scope || a[k] === v))
  const n = x => src.filter(a => a[2] === x).length
  const feed = dead ? `<span class="tag bad">수신 중단</span><span class="fresh">마지막 수신 <b class="m">${LAST}</b> · 9분 전</span>` : `<span class="tag ok">수신 중</span><span class="fresh"><b>방금</b> 갱신 · 15초 주기</span>`
  return shell('lab', title('라이브 알람', `<div class="row">${btn('al.kind:all', `전체 <span class="cnt">${src.length}</span>`, s.kind === 'all')}${btn('al.kind:align', `Align Fail <span class="cnt">${n('align')}</span>`, s.kind === 'align')}${btn('al.kind:meas', `측정 실패 <span class="cnt">${n('meas')}</span>`, s.kind === 'meas')}${s.scope ? `<button type="button" class="btn" data-a="al.scope:">${esc(v)} 만 보는 중 ${ic('x')}</button>` : ''}</div>`, `<div class="row">${feed}</div>`)
  + (dead ? `<div class="ann" style="border-color:var(--sk-bad-border);background:var(--sk-bad-soft);flex:none"><span style="color:var(--sk-bad-ink);display:grid">${ic('triangle-alert')}</span><span>알람 수신이 9분째 끊겨 있습니다. 아래 목록은 ${LAST} 까지의 기록이며, 새 알람이 없다는 뜻이 아닙니다.</span></div>` : '')
  + `<div style="flex:1;display:grid;grid-template-columns:minmax(0,1fr) 372px;gap:12px;min-height:0">
    <div class="card scroll">${rows.length ? `<div class="al h"><span>발생</span><span>유형</span><span>장비</span><span>Recipe</span><span>알람</span><span>Lot · FOUP</span><span>등급</span><span></span></div>` + rows.map((a, i) => `<div class="al ${!dead && a[0] < 30 ? 'new' : ''}" ${i ? '' : 'data-first'}>
      <span class="m" title="${a[1]}">${when(a)}</span><span class="tag ${a[2] === 'align' ? 'bad' : 'warn'}">${a[2] === 'align' ? 'Align' : '측정'}</span><span class="id">${a[3]}</span>
      <span class="m">${a[5] ? esc(a[5]) : '<span class="mut" style="font-family:var(--font-sans)">recipe 정보 없음</span>'}</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span class="m">${a[6]}</span> ${esc(a[7])}</span>
      <span class="m">${a[8]}<br><span class="mut" style="font-size:12px">${a[9]}</span></span><span>${a[10]}<br><span class="mut" style="font-size:12px">${a[11]}</span></span>
      <span>${a[2] === 'align' && a[5] ? `<button type="button" class="btn">${ic('image')}정렬 이미지</button>` : ''}</span></div>`).join('') : src.length ? empty('search', '조건에 맞는 알람이 없습니다.', '다른 유형을 고르거나 전체로 돌아가세요.', '<button type="button" class="btn" data-a="al.kind:all">전체 보기</button>') : empty('check', '최근 20분 동안 알람이 없습니다.', '새 알람이 오면 이 자리에 바로 나타납니다.')}</div>
    <div class="card scroll"><header><h2>사건 범위</h2><span class="mut" style="font-size:12px">${dead ? LAST + ' 까지의 기록' : '최근 20분 전체 기준'}</span></header><div style="display:grid;gap:8px;padding:12px 14px">
      ${none ? '<span class="mut">묶을 알람이 없습니다.</span>' : scopesOf(src).map(([label, key, list]) => `<div class="row" style="justify-content:space-between;margin-top:4px"><span class="lab">${label}</span>${list.length ? '' : '<span class="mut" style="font-size:12px">해당 없음</span>'}</div>` + list.map(([id, r]) => {
        const c = [...new Set(r.map(a => a[key === 3 ? 5 : 3]))].length, val = `${key}|${id}`
        return `<button type="button" class="sc" data-a="al.scope:${s.scope === val ? '' : val}" ${on(s.scope === val)}><span class="row" style="justify-content:space-between"><b>${esc(id)}</b><span class="m">${r.length}건</span></span><span style="font-size:12px" class="mut">${key === 3 ? 'recipe' : '장비'} ${c} · Align ${r.filter(a => a[2] === 'align').length} · 측정 ${r.filter(a => a[2] === 'meas').length} · 마지막 ${when(r[0])}</span></button>`
      }).join('')).join('')}
      <p class="mut" style="margin:6px 0 0;font-size:12px">recipe 가 없는 알람 ${src.filter(a => !a[5]).length}건은 recipe 묶음에서 뺐습니다. 관측된 범위이며 원인을 뜻하지 않습니다.</p></div></div>
  </div>`)
}

/* ── 장비간 스큐 ─────────────────────────────────────────────── */
const limit = (tol, cd) => tol / 100 * cd / 15
const clique = (ids, tol, pars) => {
  const ok = (a, b) => pars.every(p => { const x = TTTM.vals[a][p], y = TTTM.vals[b][p]; return x != null && y != null && Math.abs(x - y) <= limit(tol, TTTM.params[p][1]) })
  let best = []
  const go = (cur, rest) => {
    if (cur.length + rest.length <= best.length) return
    if (!rest.length) { best = cur; return }
    const [h, ...t] = rest
    go([...cur, h], t.filter(x => ok(h, x))); go(cur, t)
  }
  go([], ids.filter(i => pars.every(p => TTTM.vals[i][p] != null)))
  return best
}
const skewState = () => {
  const s = S.tt, ids = TTTM.tools.map((_, i) => i).filter(i => !s.asked.off.includes(TTTM.tools[i][1]))
  const full = ids.length === TTTM.tools.length && !s.par.length
  const pars = s.par.length ? s.par : TTTM.params.map((_, i) => i)
  let g = full ? TTTM.groups[s.tol] : [clique(ids, s.tol, pars)]
  if (g[0].length < 2) g = [[]]
  return { ids, group: g[0], weak: full ? g[1] ?? null : null, weakNm: g[2], pars }
}
const skewMap = ({ ids, group }) => {
  const W = S.tt.narrow ? 800 : 980, H = S.tt.open ? 640 : 752, pts = TTTM.pts.filter(p => ids.includes(p[0]))
  const xs = pts.map(p => p[1]), ys = pts.map(p => p[2]), pad = S.tt.narrow ? 30 : 70
  const k = Math.min((W - 2 * pad) / (Math.max(...xs) - Math.min(...xs) || 1), (H - 2 * pad) / (Math.max(...ys) - Math.min(...ys) || 1) * 1)
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2
  const X = x => W / 2 + (x - cx) * k, Y = y => H / 2 - (y - cy) * k
  const step = [.05, .1, .2, .5].find(v => v * k > 70) ?? 1, grid = []
  for (let i = -20; i <= 20; i++) { const x = X(i * step), y = Y(i * step); if (x > 0 && x < W) grid.push(`<path d="M${x} 0V${H}"/>`); if (y > 0 && y < H) grid.push(`<path d="M0 ${y}H${W}"/>`) }
  const gp = pts.filter(p => group.includes(p[0])), mx = gp.length ? X(sum(gp.map(p => p[1])) / gp.length) : 0, my = gp.length ? Y(sum(gp.map(p => p[2])) / gp.length) : 0
  /* 이름표는 겹치면 아래로 밀고 점과 선으로 잇습니다 */
  const used = gp.length ? [[mx - 12, my - 12, 24, 24]] : [], lab = pts.slice().sort((a, b) => Y(a[2]) - Y(b[2])).map(p => {
    const x = X(p[1]), y = Y(p[2]), left = x > W - 110
    let best = null
    for (const [dx, dy] of [[13, 4], [-75, 4], [-31, -15], [-31, 25], [16, -14], [16, 22], [-78, -14], [-78, 22], [24, -32], [24, 40], [-86, -32], [-86, 40], [30, -50], [30, 58], [-92, -50], [-92, 58], [-31, -68], [-31, 76]]) {
      const b = [x + dx, y + dy - 12, 62, 15]
      if (b[0] < 4 || b[0] + 62 > W - 4 || b[1] < 4 || b[1] > H - 18) continue
      if (used.some(u => b[0] < u[0] + u[2] + 3 && b[0] + b[2] + 3 > u[0] && b[1] < u[1] + u[3] && b[1] + b[3] > u[1])) continue
      if (pts.some(q => { const qx = X(q[1]), qy = Y(q[2]); return qx > b[0] - 9 && qx < b[0] + 71 && qy > b[1] - 8 && qy < b[1] + 23 })) continue
      best = [b, dx, dy]; break
    }
    if (!best) return ''
    used.push(best[0]); const far = Math.abs(best[2]) > 26
    return `${far ? `<path d="M${x} ${y}L${best[0][0] + 31} ${best[0][1] + (best[2] < 0 ? 15 : 2)}" stroke="var(--sk-ink-subtle)" stroke-width="1"/>` : ''}<text x="${best[0][0]}" y="${best[0][1] + 12}" font-size="12.5" font-family="var(--font-mono)" fill="var(--sk-ink)" font-weight="${S.tt.pick === p[0] ? 700 : 500}">${TTTM.tools[p[0]][0]}</text>`
  }).join('')
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="display:block" role="img" aria-label="장비 그룹 배치도"><rect width="${W}" height="${H}" fill="none" data-a="tt.pick:-1"/><g stroke="var(--sk-border-soft)" fill="none">${grid.join('')}</g>
    ${gp.length ? `<path d="M${mx - 9} ${my}h18M${mx} ${my - 9}v18" stroke="var(--sk-ink)" stroke-width="2"/>` : ''}
    ${pts.map(p => { const g = group.includes(p[0]), t = TTTM.tools[p[0]]; return `<g data-a="tt.pick:${S.tt.pick === p[0] ? -1 : p[0]}" style="cursor:pointer" data-tip="${t[0]} · ${t[1]}\n${g ? '추천 그룹에 들어감' : '추천 그룹에서 빠짐'}\n누르면 튜닝 목표를 봅니다"><circle cx="${X(p[1])}" cy="${Y(p[2])}" r="17" fill="transparent"/><circle cx="${X(p[1])}" cy="${Y(p[2])}" r="${S.tt.pick === p[0] ? 10 : 8}" fill="${g ? 'var(--mark)' : 'var(--sk-surface)'}" stroke="${S.tt.pick === p[0] ? 'var(--sk-ink)' : g ? 'var(--sk-surface)' : '#C4453B'}" stroke-width="${S.tt.pick === p[0] || !g ? 2.5 : 2}"/></g>` }).join('')}${lab}</svg>`
}
const skewMatrix = ({ ids, group }) => {
  const order = [...ids].sort((a, b) => group.includes(b) - group.includes(a) || a - b), lim = limit(S.tt.tol, TTTM.cell.cd)
  const col = v => v == null ? 'var(--sk-muted-surface)' : v > 2 * lim ? '#C75A3C' : v > lim ? '#DB9A6B' : v > lim / 2 ? '#E4D9C4' : '#F0EADC'
  return `<div class="scroll" style="padding:12px 16px 16px"><table class="mx" style="border-collapse:collapse;width:100%;table-layout:fixed"><tr><th style="width:88px"></th>${order.map(i => `<th title="${TTTM.tools[i][0]}">${TTTM.tools[i][0]}</th>`).join('')}</tr>${order.map(r => `<tr><th style="text-align:left">${TTTM.tools[r][0]}</th>${order.map(c => { const v = TTTM.cell.v[r][c]; return r === c ? '<td style="background:var(--sk-muted-surface)"></td>' : `<td style="background:${col(v)}" data-tip="${TTTM.tools[r][0]} ↔ ${TTTM.tools[c][0]}\n${v == null ? '측정 없음' : v.toFixed(3) + ' nm · 허용 ' + lim.toFixed(3) + ' nm'}">${v == null ? '–' : (v * 1000).toFixed(0)}</td>` }).join('')}</tr>`).join('')}</table><p class="mut" style="margin:10px 0 0;font-size:13px">단위 pm. ${group.length ? `추천 그룹 ${group.length}대를 앞에 모았습니다.` : '추천 그룹이 없어 원래 순서로 둡니다.'} 주황은 허용 오차 초과, 진한 주황은 2배 초과입니다. 셀 ${TTTM.cells[0].join(' · ')} nm.</p></div>`
}
const s_pick = (ids, n) => S.tt.pick >= 0 && ids.includes(S.tt.pick) ? S.tt.pick : ids.reduce((a, b) => Math.abs(TREND.v[b][n] ?? 0) > Math.abs(TREND.v[a][n] ?? 0) ? b : a)
const skewTrend = ({ ids }) => {
  const W = S.tt.narrow ? 1400 : 1700, H = 740, L = 60, all = ids.flatMap(i => TREND.v[i]).filter(v => v != null), m = Math.max(...all.map(Math.abs)) * 1.1
  const X = d => L + 30 + d * (W - L - 60) / (TREND.dates.length - 1), Y = v => H / 2 - 14 - v / m * (H / 2 - 34)
  const t = [-1, -.5, 0, .5, 1].map(f => f * m / 1.1)
  return `<div style="padding:12px 16px"><svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block" role="img" aria-label="장비별 일별 skew">${t.map(v => `<path d="M${L} ${Y(v)}H${W}" stroke="var(--sk-border${v ? '-soft' : ''})"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="13" font-family="var(--font-mono)" fill="var(--sk-ink-muted)">${v.toFixed(3)}</text>`).join('')}${TREND.dates.map((d, i) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="13" font-family="var(--font-mono)" fill="var(--sk-ink-muted)">${d}</text>`).join('')}${ids.slice().sort((a, b) => (a === S.tt.pick) - (b === S.tt.pick)).map(i => TREND.v[i].map((v, d) => v == null ? '' : `<circle cx="${X(d) + (i % 9 - 4) * 5}" cy="${Y(v)}" r="${i === S.tt.pick ? 7 : 5}" fill="${i === S.tt.pick ? 'var(--sk-ink)' : 'var(--mark)'}" fill-opacity="${i === S.tt.pick ? 1 : .6}" data-a="tt.pick:${i}" style="cursor:pointer" data-tip="${TTTM.tools[i][0]} · ${TREND.dates[d]}\n${v.toFixed(3)} nm"/>`).join('')).join('')}${(() => { const n = TREND.dates.length - 1, i = s_pick(ids, n); return `<text x="${X(n) + (i % 9 - 4) * 5 - 12}" y="${Y(TREND.v[i][n]) + 5}" text-anchor="end" font-size="14" font-weight="600" font-family="var(--font-mono)" fill="var(--sk-ink)">${TTTM.tools[i][0]}</text>` })()}</svg><p class="mut" style="margin:4px 0 0;font-size:13px">점 하나가 장비 한 대의 하루 skew(nm)입니다. 점을 누르면 그 장비만 진하게 표시합니다.${S.tt.asked.weeks === 2 ? '' : ` <b class="up">시안에는 2주치만 있어 ${S.tt.asked.weeks}주를 골라도 같은 값을 보여 줍니다.</b>`}</p></div>`
}
const ttStale = () => { const s = S.tt; return s.st === 'result' && (!s.recipe || s.weeks !== s.asked.weeks || s.off.join() !== s.asked.off.join()) }
const skew = () => {
  const s = S.tt, editing = s.st === 'ask' || s.open, nTools = TTTM.tools.filter(t => !s.off.includes(t[1])).length
  const miss = [!s.recipe && 'recipe 를 고르세요', nTools < 2 && '장비를 2대 이상 고르세요'].filter(Boolean)
  const stale = ttStale()
  const ttModels = [...new Set(TTTM.tools.map(t => t[1]))].sort()
  const q = skewState(), pick = s.pick >= 0 && q.ids.includes(s.pick) ? s.pick : -1
  const cond = editing ? `<div class="card" style="flex:none"><div class="cond">
      <div><span class="lab">Recipe</span><button type="button" class="inp" data-a="tt.recipe:${s.recipe ? '' : 1}" style="height:36px;width:100%">${ic('search')}<span class="m" style="flex:1;text-align:left;color:var(--sk-ink)">${s.recipe ? 'AEI/AEI_OVERLAY_041' : 'recipe 선택'}</span>${ic('chevron-down')}</button></div>
      <div><span class="row"><span class="lab">비교할 장비</span><span class="m" style="font-size:13px">${nTools} / ${TTTM.tools.length}대</span><button type="button" class="link" style="height:24px" data-a="tt.all:1">전체 선택</button><button type="button" class="link" style="height:24px" data-a="tt.all:0">전체 해제</button></span><span class="row" style="gap:6px;flex-wrap:wrap">${ttModels.map(m => { const n = TTTM.tools.filter(t => t[1] === m).length; return btn('tt.model:' + m, `${m} <span class="cnt">${s.off.includes(m) ? 0 : n}/${n}</span>`, !s.off.includes(m)) }).join('')}</span></div>
      <div><span class="lab">수집 기간</span><span class="row">${[1, 2, 3, 4].map(w => btn('tt.weeks:' + w, w + '주', s.weeks === w)).join('')}<button type="button" class="btn pri" style="margin-left:12px" data-a="tt.ask:1" ${miss.length ? 'disabled' : ''}>${ic('database')}데이터 요청</button></span></div>
    </div>${miss.length || stale ? `<div class="row" style="padding:8px 18px;border-top:1px solid var(--sk-border-soft);font-size:13px;gap:18px${stale ? ';background:var(--sk-warn-soft);border-radius:0 0 13px 13px' : ''}">${stale ? '<span><b>조건이 바뀌었습니다.</b> 아래는 이전 조건의 결과이며, 데이터 요청을 누르면 새로 계산합니다.</span>' : ''}${miss.length ? `<span class="up">${miss.join(' · ')}</span>` : ''}</div>` : ''}</div>`
    : `<div class="card row" style="flex:none;padding:7px 8px 7px 16px"><span class="m" style="font-weight:600;font-size:15px">AEI/AEI_OVERLAY_041</span><span class="mut">장비 ${q.ids.length}대 · 최근 ${s.asked.weeks}주 · 14:30 조회</span><button type="button" class="btn" data-a="tt.open:1">${ic('sliders-horizontal')}조건 바꾸기</button><span class="sp"></span><span class="lab">파라미터</span>${btn('tt.par:all', '전체', !s.par.length)}${TTTM.params.map((p, i) => btn('tt.par:' + i, p[0], s.par.includes(i))).join('')}</div>`
  if (s.st === 'ask') return shell('lab', title('장비간 스큐 관리', '') + cond + `<div class="card" style="flex:1" data-first>${empty('database', '데이터를 요청하면 결과가 여기에 나타납니다.', '추천 그룹, 배치도, 장비쌍 행렬, 추세를 한 번의 요청으로 계산합니다.')}</div>`, S.tt.narrow ? 'max-width:1500px;margin:0 auto' : '')
  const cent = p => { const v = q.group.map(i => TTTM.vals[i][p]).filter(x => x != null); return sum(v) / (v.length || 1) }
  const out = q.ids.filter(i => !q.group.includes(i))
  return shell('lab', title('장비간 스큐 관리', tabs('tt.tab', s.tab, [['map', '추천 그룹 · 배치도'], ['matrix', '장비쌍 행렬'], ['trend', '추세']]), `<span class="fresh">데이터 기준 <b class="m">2026-05-31 14:30</b></span>`) + cond
  + (s.tab === 'map' ? `<div style="flex:1;display:grid;grid-template-columns:${s.narrow ? 830 : 1010}px minmax(0,1fr);gap:12px;min-height:0">
    <div class="card" style="display:flex;flex-direction:column" data-first><header><h2>장비 그룹 배치도</h2><span class="sp"></span><label class="lab" for="tol">허용 오차</label><input id="tol" type="range" min="1" max="20" value="${s.tol}" data-i="tt.tol" style="width:230px"><span class="m" style="font-weight:600;width:170px;text-align:right;white-space:nowrap" data-part="tt-v">${(s.tol / 100).toFixed(3)} nm · ${(s.tol / 15).toFixed(2)}×</span></header>
      <div style="padding:0 14px" data-part="tt-map">${skewMap(q)}</div>
      <div class="row" style="padding:8px 16px 12px;font-size:13px;gap:18px;flex-wrap:wrap;margin-top:auto"><span class="row" style="gap:6px"><svg width="14" height="14"><circle cx="7" cy="7" r="6" fill="var(--mark)"/></svg>추천 그룹</span><span class="row" style="gap:6px"><svg width="14" height="14"><circle cx="7" cy="7" r="5" fill="none" stroke="#C4453B" stroke-width="2.5"/></svg>그룹에서 빠짐</span><span class="row" style="gap:6px"><svg width="14" height="14"><path d="M1 7h12M7 1v12" stroke="var(--sk-ink)" stroke-width="2"/></svg>그룹 중심</span><span class="mut">PCA · PC1 ${(88)}% · PC2 9%</span>${q.ids.includes(17) ? '<span class="mut">HCDX733 은 CD_TOP 값이 없어 배치하지 않았습니다.</span>' : ''}${S.tt.par.length ? '<span class="mut">배치는 전체 파라미터 기준입니다.</span>' : ''}</div></div>
    <div style="display:grid;grid-template-rows:auto minmax(0,1fr);gap:12px;min-height:0" data-part="tt-side">
      <div class="card" style="padding:16px 20px 18px"><div class="row" style="align-items:baseline">${q.group.length ? `<strong style="font-size:38px;line-height:1.1;letter-spacing:-.02em">${q.group.length}대</strong><span>서로 허용 오차 안에서 맞는 장비</span>${stale ? '<span class="sp"></span><span class="tag warn">이전 조건의 결과</span>' : ''}` : '<strong style="font-size:20px">서로 맞는 장비 그룹이 없습니다.</strong>'}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 14px">${q.group.map(i => btn('tt.pick:' + (pick === i ? -1 : i), `<span class="m">${TTTM.tools[i][0]}</span>`, pick === i, 'chip ink', 'style="height:28px;color:' + (pick === i ? '' : 'var(--sk-ink)') + '"')).join('')}</div>
        ${out.length ? `<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:14px"><span class="lab">빠진 장비</span>${out.map(i => `<button type="button" class="tag bad m" style="height:28px" data-a="tt.pick:${pick === i ? -1 : i}">${TTTM.tools[i][0]}</button>`).join('')}</div>` : ''}
        <div class="row" style="gap:28px;border-top:1px solid var(--sk-border-soft);padding-top:12px">${q.weak != null ? `<span><span class="lab">가장 먼 장비쌍</span><br><span class="m">${q.weakNm.toFixed(3)} nm · ${q.weak.toFixed(2)}×</span></span>` : ''}${q.group.length ? '<span><span class="lab">신뢰도</span><br>보통 · 예측값 포함</span>' : '<span class="mut">허용 오차를 넓히거나 장비를 더 고르세요.</span>'}</div></div>
      <div class="card scroll"><header><h2>튜닝 목표</h2>${pick >= 0 ? `<span class="m" style="font-weight:700;font-size:16px">${TTTM.tools[pick][0]}</span><span class="mut">${TTTM.tools[pick][1]}</span><span class="sp"></span><button type="button" class="link" data-a="tt.pick:-1">선택 해제</button>` : ''}</header>
      ${!q.group.length ? empty('crosshair', '추천 그룹이 없어 옮길 양을 계산할 수 없습니다.', '허용 오차를 넓히거나 장비를 더 고르면 목표가 나옵니다.') : pick < 0 ? empty('crosshair', '배치도에서 장비를 누르세요.', '그룹 중심까지 파라미터별로 얼마나 옮겨야 하는지 보여 줍니다.') : `<table class="t"><thead><tr><th>파라미터</th><th class="n">CD (nm)</th><th class="n">지금 잔차</th><th class="n">그룹 중심까지 옮길 양 (nm)</th></tr></thead><tbody>${TTTM.params.map((p, i) => { const v = TTTM.vals[pick][i], d = v == null ? null : cent(i) - v; return `<tr><td class="m">${p[0]}</td><td class="n">${p[1].toFixed(1)}</td><td class="n">${v == null ? '–' : (v > 0 ? '+' : '') + v.toFixed(3)}</td><td class="n" style="font-weight:700;font-size:14px">${d == null ? '측정 없음' : (d > 0 ? '+' : '') + d.toFixed(3)}</td></tr>` }).join('')}</tbody></table>`}</div>
    </div></div>` : `<div class="card scroll" style="flex:1" data-first>${s.tab === 'matrix' ? skewMatrix(q) : skewTrend(q)}</div>`), S.tt.narrow ? 'max-width:1500px;margin:0 auto' : '')
}

/* ── Recipe 현황 ─────────────────────────────────────────────── */
const recipe = () => {
  const s = S.rc, total = sum(TAT.map(r => r[4])), key = s.sort
  const rows = (s.st === 'none' ? [] : TAT).filter(r => r[0].toLowerCase().includes(s.q.toLowerCase())).sort((a, b) => b[key] - a[key])
  const max = Math.max(...TAT.map(r => r[key])), W = 1050, H = 152, dm = Math.max(...DAYS.map(d => d[2])), bw = (W - 56) / DAYS.length
  const fmt = v => key === 2 ? v + '회' : dur(v)
  const th = (k, l) => `<th class="n"><button type="button" data-a="rc.sort:${k}" data-on="${key === k}">${l}${ic(key === k ? 'arrow-down-wide-narrow' : 'arrow-up-down')}</button></th>`
  const cell = (r, k) => key === k ? `<td style="width:560px"><div class="row" style="gap:10px"><div style="flex:1"><div class="bar" style="width:${Math.max(r[k] / max * 100, .6)}%"></div></div><b class="m" style="width:78px;text-align:right;font-weight:600">${fmt(r[k])}</b></div></td>` : `<td class="n">${k === 2 ? r[k] : dur(r[k])}</td>`
  let cum = 0
  const none = s.st === 'none', other = s.tab !== 'tat' || s.by !== 'all'
  const tools = `<div class="inp" style="width:230px">${ic('search')}<input id="rcq" data-i="rc.q" value="${esc(s.q)}" placeholder="recipe 이름, class" aria-label="recipe 검색"></div>${btn('rc.as:table', '표', s.as === 'table', 'chip ink')}${btn('rc.as:chart', '막대 차트', s.as === 'chart', 'chip ink')}<button type="button" class="btn">${ic('download')}Excel 다운로드</button>`
  const chart = `<div style="padding:14px 20px;display:grid;gap:5px">${rows.slice(0, 20).map(r => `<div class="row" style="gap:12px;height:25px" data-tip="${r[0]}\n${fmt(r[key])}"><span class="m" style="width:210px;text-align:right;font-size:13px">${r[0]}</span><div style="flex:1"><div class="bar" style="height:16px;width:${r[key] / max * 100}%"></div></div><span class="m" style="width:80px;font-size:13px">${fmt(r[key])}</span></div>`).join('')}</div>`
  return shell('recipe', title('Recipe 현황', tabs('rc.tab', s.tab, [['tat', 'Recipe TAT', 'timer'], ['align', 'Align Fail', 'crosshair'], ['meas', 'Meas Fail', 'image-off']]), `<span class="fresh">데이터 기준 <b class="m">2026-12-24</b> · 1시간 주기</span>`)
  + `<div class="row" style="flex:none">${btn('rc.by:all', '전체', s.by === 'all', 'chip ink')}${btn('rc.by:dev', '디바이스별', s.by === 'dev', 'chip ink')}${btn('rc.by:eqp', '장비별', s.by === 'eqp', 'chip ink')}<span style="width:10px"></span><button type="button" class="btn">${ic('calendar')}<span class="m">12/10 – 12/24</span></button><span class="mut" style="font-size:13px">비교 기준: 직전 같은 기간</span></div>
  ${other ? `<div class="card" style="flex:1">${empty('inbox', '이 시안은 Recipe TAT 의 전체 보기만 채웠습니다.', '다른 보기도 같은 틀을 씁니다.', '<button type="button" class="btn" data-a="rc.home:1">전체 보기로</button>')}</div>` : `<div style="display:grid;grid-template-columns:640px minmax(0,1fr);gap:12px;flex:none">
    <div class="card kpi">${(none ? [['총 TAT', '–', '기록 없음', ''], ['평균 측정 시간', '–', '기록 없음', ''], ['실행', '0회', '', ''], ['Recipe', '0개', '', '']] : [['총 TAT', '15h 39m', '−19.5%', 'down'], ['평균 측정 시간', '8m 06s', '−16.7%', 'down'], ['실행', '116회', '−3.3%', ''], ['Recipe', '35개', '+6.1%', '']]).map(k => `<div><span class="lab">${k[0]}</span><strong>${k[1]}</strong><span class="m ${k[3] || 'mut'}" style="font-size:13px">${k[2]}</span></div>`).join('')}</div>
    <div class="card"><header style="min-height:38px;border:0"><h2>일별 총 TAT</h2>${none ? '' : '<span class="mut" style="font-size:12px">막대를 가리키면 실행 수도 보입니다</span>'}</header>${none ? '<div style="height:150px">' + empty('inbox', '이 기간에 측정이 없습니다.', '') + '</div>' : ''}<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:${none ? 'none' : 'block'}" role="img" aria-label="일별 총 TAT">${[0, .5, 1, 1.5].map(h => `<path d="M50 ${H - 22 - h * 3600 / dm * (H - 44)}H${W - 8}" stroke="var(--sk-border${h ? '-soft' : ''})"/><text x="45" y="${H - 18 - h * 3600 / dm * (H - 44)}" text-anchor="end" font-size="12" font-family="var(--font-mono)" fill="var(--sk-ink-muted)">${h ? (h * 60 >= 60 ? Math.floor(h) + 'h' : '') + (h % 1 ? '30m' : '') : '0'}</text>`).join('')}${DAYS.map((d, i) => { const h = d[2] / dm * (H - 44), x = 50 + i * bw, w = bw - 14; return `<g data-tip="${d[0]}\n총 TAT ${dur(d[2])}\n실행 ${d[1]}회"><rect x="${x}" y="0" width="${bw}" height="${H - 22}" fill="transparent"/><path d="M${x + 6} ${H - 22}v${-(h - 4)}q0 -4 4 -4h${w - 8}q4 0 4 4v${h - 4}z" fill="var(--mark)"/></g><text x="${x + 6 + w / 2}" y="${H - 5}" text-anchor="middle" font-size="12.5" font-family="var(--font-mono)" fill="var(--sk-ink-muted)">${d[0]}</text>` }).join('')}</svg></div>
  </div>
  <div class="card" style="flex:1;display:flex;flex-direction:column"><header><h2>Recipe 순위</h2><span class="row" data-part="rc-n"><span class="cnt">${rows.length} / ${none ? 0 : TAT.length}</span>${s.as === 'chart' && rows.length ? `<span class="mut">${{ 2: '측정 수', 3: '평균 측정 시간', 4: '총 TAT' }[key]} 상위 ${Math.min(20, rows.length)}개</span>` : ''}</span><span class="sp"></span>${tools}</header><div class="scroll" style="flex:1" data-part="rc-t">${none ? empty('inbox', '이 기간에 실행된 recipe 가 없습니다.', '기간을 바꿔 보세요.') : !rows.length ? empty('search', '조건에 맞는 recipe 가 없습니다.', `"${esc(s.q)}" 로 찾은 결과가 없습니다.`, '<button type="button" class="btn" data-a="rc.q:">검색어 지우기</button>') : s.as === 'chart' ? chart : `<table class="t"><thead><tr><th style="width:48px">#</th><th>Recipe</th>${th(4, '총 TAT')}<th class="n">비중</th><th class="n">누적</th>${th(2, '측정 수')}${th(3, '평균')}<th style="width:176px"></th></tr></thead><tbody>${rows.map((r, i) => { cum += r[4]; return `<tr ${i ? '' : 'data-first'}><td class="m mut">${i + 1}</td><td class="m" style="font-weight:500">${r[0]}</td>${cell(r, 4)}<td class="n">${(r[4] / total * 100).toFixed(1)}%</td><td class="n mut">${key === 4 && !s.q ? (cum / total * 100).toFixed(0) + '%' : '–'}</td>${cell(r, 2)}${cell(r, 3)}<td><span class="row" style="gap:2px;justify-content:flex-end">${[['file-search', '열어보기'], ['network', '횡전개'], ['history', '측정이력'], ['telescope', '스큐보아']].map(a => `<button type="button" class="link" aria-label="${r[0]} ${a[1]}" data-tip="${a[1]}">${ic(a[0])}</button>`).join('')}</span></td></tr>` }).join('')}</tbody></table>`}</div></div>`}`)
}

/* ── H/W 관리 ────────────────────────────────────────────────── */
const FDC = [['12-20 19:06', 'C', 1, [-7.3, -5.7, -4.4, -1.0], 6.3, 11.2], ['12-20 19:03', 'B', 1, [-9.0, -8.2, -6.6, -6.4], 2.6, 7.8], ['12-20 19:00', 'A', 1, [-6.4, -6.2, -5.4, -3.9], 2.5, 9.0], ['12-15 19:06', 'C', 1, [-5.4, -3.9, -3.6, -1.6], 3.8, 4.2], ['12-15 19:03', 'B', 0, [-10.3, -3.4, 2.4, 10.0], 20.3, 3.2], ['12-15 19:00', 'A', 1, [-0.6, 2.2, 2.9, 3.2], 3.8, 1.0], ['12-10 19:06', 'C', 1, [-7.0, -6.1, -3.2, -3.0], 4.0, null], ['12-10 19:03', 'B', 1, [-5.3, -0.8, 1.0, 1.6], 6.9, null], ['12-10 19:00', 'A', 1, [-4.2, 1.0, 1.1, 1.8], 6.0, null]]
const hw = () => {
  const s = S.hw, none = s.st === 'none', load = s.st === 'load', uniq = TOOLS.filter((t, i) => TOOLS.findIndex(x => x[0] === t[0]) === i), list = uniq.filter(t => t[1] === s.model), t = list.find(x => x[0] === s.eqp) ?? list[0], shown = load ? TOOLS.find(x => x[0] === 'ECDX172') : t
  const svc = [['fdc', 'FDC'], ['sharp', 'Sharpness'], ['bm', 'BM/PM'], ['bsm', 'BSM'], ['reso', 'Reso Center'], ['mdc', 'MDC'], ['sce', 'SCE']], own = shown?.[0] === 'ECDX172' && s.weeks === 2, has = own && s.svc === 'fdc' && !s.key && s.scope !== 'fab', n = v => own ? v : null
  return shell('hw', title('H/W 관리', none ? '' : tabs('hw.svc', s.svc, ['매일', ...svc.slice(0, 2), '분기', ...svc.slice(2)]), `<span class="fresh">장비 <b class="m">${uniq.length} / ${uniq.length}</b> ON · 4시간 주기</span>`)
  + `<div class="card" style="flex:none;padding:12px 16px;display:grid;gap:10px"><div class="row" style="gap:6px"><span class="lab" style="width:44px">모델</span>${MODELS.map(m => btn('hw.model:' + m, `${m} <span class="cnt">${uniq.filter(x => x[1] === m).length}</span>`, !none && s.model === m)).join('')}<span class="sp"></span><div class="inp" style="width:220px">${ic('search')}<input placeholder="장비 ID, IP" aria-label="장비 검색" id="hwq"></div></div>
    <div class="row" style="gap:6px"><span class="lab" style="width:44px">장비</span>${none ? '<span class="mut">모델을 고르면 장비가 나타납니다.</span>' : list.map(x => btn('hw.eqp:' + x[0], `<span class="m">${x[0]}</span>`, x === t, 'chip ink')).join('')}</div></div>`
  + (none ? `<div class="card" style="flex:1" data-first>${empty('cpu', '모델을 선택하세요.', '첫 장비의 H/W 상태가 바로 열립니다.')}</div>` : `<div class="card" style="flex:1;display:flex;flex-direction:column"><header style="min-height:56px"><span class="m" style="font-size:19px;font-weight:700">${shown[0]}</span><span class="mut">${shown[1]} · R3 · <span class="m">${shown[3]}</span> · ${shown[4]}</span>${load ? `<span class="row mut">${ic('loader-circle', 'spin')}${t[0]} 로 바꾸는 중입니다.</span>` : ''}<span class="sp"></span><span class="lab">기간</span>${[2, 3, 4].map(w => btn('hw.weeks:' + w, w + '주', s.weeks === w)).join('')}<button type="button" class="btn">${ic('calendar')}<span class="m">${{ 2: '12/10', 3: '12/03', 4: '11/26' }[s.weeks]} – 12/24</span></button></header>
    ${s.svc !== 'fdc' ? '' : `<div class="row" style="padding:0 16px;border-bottom:1px solid var(--sk-border-soft)">${tabs('hw.key', s.key, [[0, 'ContactpinConductionInfo', '', n(9)], [1, 'LaserPower', '', n(15)], [2, 'SPMVoltages', '', n(30)], [3, 'TemperatureEChuck', '', n('5,568')]])}<span class="sp"></span>${btn('hw.scope:fab', '같은 fab 전체와 비교', s.scope === 'fab', 'chip ink')}</div>`}
    <div class="scroll" style="flex:1">${!has ? empty('inbox', '이 시안에는 ECDX172 의 2주치 ContactpinConductionInfo 만 있습니다.', '다른 장비, 기간, 탭도 같은 틀을 씁니다.', '<button type="button" class="btn" data-a="st:base">채운 화면으로</button>') : `<table class="t"><thead><tr><th>측정 시각</th><th>Ch</th><th>판정</th><th class="n">값 1</th><th class="n">값 2</th><th class="n">값 3</th><th class="n">값 4</th><th class="n">범위 (max−min)</th><th class="n">카운터 증가율 (/일)</th><th></th></tr></thead><tbody>${FDC.map((r, i) => `<tr class="${r[2] ? '' : 'warnrow'}" ${i ? '' : 'data-first'}><td class="m">${r[0]}</td><td class="m">${r[1]}</td><td>${r[2] ? 'Conduction' : '<span class="tag warn">UnstableConduction</span>'}</td>${r[3].map(v => `<td class="n">${v.toFixed(1)}</td>`).join('')}<td class="n" style="font-weight:${r[2] ? 500 : 700}">${r[4].toFixed(1)}</td><td class="n">${r[5] == null ? '–' : r[5].toFixed(1)}</td><td style="text-align:right"><button type="button" class="link">앞뒤 30분 recipe ${ic('chevron-right')}</button></td></tr>`).join('')}</tbody></table>`}</div></div>`))
}

/* ── 장비 리스트 ─────────────────────────────────────────────── */
const OFF = ['ECXDX382', 'HCDX293']
const tools = () => {
  const s = S.iv, off = t => s.st !== 'ok' && OFF.includes(t[0])
  const all = [...TOOLS].sort((a, b) => off(b) - off(a) || (s.sort ? a[s.sort].localeCompare(b[s.sort]) : a[0].localeCompare(b[0])))
  const hit = (t, m, o) => (!m || t[1] === m) && (!o || off(t)) && t.join(' ').toLowerCase().includes(s.q.toLowerCase())
  const rows = all.filter(t => hit(t, s.model, s.only)), nOff = all.filter(t => hit(t, s.model, true)).length, nM = m => all.filter(t => hit(t, m, s.only)).length
  const th = (k, l) => `<th><button type="button" data-a="iv.sort:${k}" data-on="${s.sort === k}">${l}${ic('arrow-up-down')}</button></th>`
  return shell('tools', title('장비 상태', tabs('iv.tab', 'list', [['list', '장비 리스트'], ['sto', '스토리지'], ['ftp', 'FTP 접속']]), `<span class="fresh">1시간 주기</span>`)
  + `<div class="row" style="gap:6px;flex:none"><span class="row" style="gap:6px" data-part="iv-c">${btn('iv.model:', `전체 <span class="cnt">${nM('')}</span>`, !s.model)}${MODELS.map(m => btn('iv.model:' + m, `${m} <span class="cnt">${nM(m)}</span>`, s.model === m)).join('')}<span style="width:14px"></span>${btn('iv.only:' + (s.only ? '' : 1), `Offline 만 <span class="cnt">${nOff}</span>`, s.only)}</span><span class="sp"></span><div class="inp" style="width:260px">${ic('search')}<input id="ivq" data-i="iv.q" value="${esc(s.q)}" placeholder="장비 ID, 모델, IP" aria-label="장비 검색"></div><button type="button" class="btn" aria-label="표 복사" data-tip="표 복사">${ic('clipboard')}</button><button type="button" class="btn">${ic('download')}Excel 다운로드</button></div>
  <div class="card scroll" style="flex:1" data-part="iv-t">${rows.length ? `<table class="t"><thead><tr>${th(0, '장비 ID')}<th>상태</th>${th(1, '모델')}<th>Vendor</th><th>Fab</th>${th(3, 'IP')}${th(4, 'Version')}<th style="width:230px"></th></tr></thead><tbody>${rows.map((t, i) => `<tr class="${off(t) ? 'badrow' : ''}" ${i ? '' : 'data-first'}><td class="m" style="font-weight:600;font-size:14px">${t[0]}</td><td>${off(t) ? '<span class="tag bad">Offline</span>' : `<span class="row" style="gap:7px"><svg width="8" height="8"><circle cx="4" cy="4" r="4" fill="var(--sk-ok)"/></svg>Available</span>`}</td><td class="m">${t[1]}</td><td>${t[2]}</td><td class="m">R3</td><td style="width:230px"><span class="row" style="gap:4px"><span class="m" style="width:118px">${t[3]}</span><button type="button" class="link" aria-label="${t[3]} 복사" data-tip="IP 복사">${ic('copy')}</button></span></td><td class="m">${t[4]}</td><td><span class="row" style="gap:4px;justify-content:flex-end"><button type="button" class="link">H/W 상태 ${ic('chevron-right')}</button><button type="button" class="link">스큐보아 ${ic('chevron-right')}</button></span></td></tr>`).join('')}</tbody></table>` : empty('search', '조건에 맞는 장비가 없습니다.', s.only && !s.q ? '이 조건에는 Offline 장비가 없습니다.' : '검색어나 모델 조건을 바꿔 보세요.', '<button type="button" class="btn" data-a="iv.reset:1">조건 초기화</button>')}</div>`)
}

/* ── 공통 기반 ───────────────────────────────────────────────── */
const lum = c => { const f = c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2] }
const cx2 = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
const rgb = v => { cx2.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(v).trim() || v; cx2.fillRect(0, 0, 1, 1); return [...cx2.getImageData(0, 0, 1, 1).data].slice(0, 3) }
const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + .05) / (y + .05) }
const probe = v => { const e = document.createElement('i'); e.style.color = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c }
const rt = (a, b) => { const r = ratio(probe(a), probe(b)); return `<span class="m ${r < 4.5 ? 'up' : 'down'}" style="font-weight:600">${r.toFixed(2)}${r < 4.5 ? ' 미달' : ''}</span>` }
const base = () => {
  const tag = (k, l, ink) => `<span class="tag" style="background:var(--sk-${k}-soft);border-color:var(--sk-${k}-border);color:var(${ink})">${l}</span>`
  const colr = suf => `<div class="pal">${[['ok', '수신 중'], ['warn', '측정 실패'], ['bad', 'Align Fail']].map(([k, l]) => { const v = `--sk-${k}${suf}`; return `${tag(k, l, v)}<span>배지 ${rt(v, `--sk-${k}-soft`)}</span><span style="color:var(${v});font-weight:700;font-size:16px" class="m">88%</span><span>카드 위 ${rt(v, '--sk-surface')}</span>` }).join('')}<span style="color:var(${suf ? '--new-subtle' : '--sk-ink-subtle'})">마지막 요청 14:30</span><span></span><span></span><span>카드 위 ${rt(suf ? '--new-subtle' : '--sk-ink-subtle', '--sk-surface')}</span></div>`
  const row = n => `<div class="row" style="padding:0 8px;height:41px;border-bottom:1px solid var(--sk-border-soft);gap:14px;min-width:620px"><span style="display:inline-block;width:${n ? 18 : 16}px;height:${n ? 18 : 16}px;border-radius:5px;border:${n ? '1.5px solid var(--sk-ink-muted)' : '1px solid var(--sk-border)'}"></span><b class="m" style="width:96px;font-size:13px">5KP240395</b><span class="m" style="flex:1;font-size:13px">EDGE/EDGE_PROFILE_042</span><span class="m" style="font-size:13px">ECDX109</span>${n ? `<button type="button" class="link">열기 ${ic('chevron-right')}</button>` : `<span style="color:var(--sk-ink-subtle)">${ic('arrow-right')}</span>`}</div>`
  const LIST = [['tools', '장비 리스트', '19행 중 12행만 보입니다. 선언해 둔 좁은 행 간격이 적용되지 않습니다.', '319px', 'S', '1'], ['alarm', '라이브 알람', '첫 알람이 화면 아래쪽에서 시작합니다.', '615px', 'S', '2'], ['recipe', 'Recipe 현황', '메타 바가 두 겹이고 막대 차트와 표가 같은 값을 두 번 보여 줍니다.', '857px', 'M', '3'], ['hw', 'H/W 관리', '검은 선택 표시가 8개라 지금 위치를 읽기 어렵습니다.', '704px', 'M', '4'], ['skew', '장비간 스큐', '조건 카드 넷이 첫 화면을 다 씁니다. 폭을 먼저 정해야 합니다.', '1023px', 'M', '5']]
  return `<div class="doc">
  <section><h2>화면별 제안과 권장 순서</h2><p>숫자는 1920×1080 에서 첫 결과가 시작하는 높이입니다. 공지 띠를 닫은 상태로 쟀고, 띠가 떠 있으면 지금은 88px 씩 더 내려갑니다.</p><div class="tw"><table class="s"><thead><tr><th>순서</th><th>화면</th><th>지금 문제</th><th>지금</th><th>제안</th><th>규모</th></tr></thead><tbody>${LIST.map(r => `<tr><td class="m">${r[5]}</td><td><a href="#${r[0]}"><b>${r[1]}</b></a></td><td>${r[2]}</td><td class="m">${r[3]}</td><td class="m"><b data-m="${r[0]}">…</b></td><td>${r[4]}</td></tr>`).join('')}<tr><td class="m">0</td><td><b>이 페이지의 공통 기반</b></td><td>아래 항목들입니다. 모든 화면에 한 번에 적용됩니다.</td><td></td><td></td><td>S</td></tr></tbody></table></div><p style="margin:12px 0 0">규모 S 는 컴포넌트 몇 개, M 은 화면 하나의 재배치입니다. 백엔드 변경은 어느 화면에도 없습니다.</p></section>
  <section><h2>상태 색을 글자로 쓸 때는 진한 색을 따로 둡니다</h2><p>지금은 배지의 테두리·점·글자가 모두 같은 색입니다. 글자는 대비 4.5 가 필요한데 라이트 모드에서 못 미칩니다. 글자 전용 토큰 세 개를 추가하고 보조 글자색 하나를 진하게 합니다. 숫자는 이 페이지에서 계산한 값이며, 위의 다크 버튼을 누르면 다크 값으로 바뀝니다.</p><div class="ba"><div><h3>지금</h3>${colr('')}</div><div><h3>제안 — --sk-ok-ink · --sk-warn-ink · --sk-bad-ink</h3>${colr('-ink')}</div></div></section>
  <section><h2>정할 것: 선택 칩의 테라코타를 조금 진하게 할지</h2><p>선택한 칩의 글자도 4.5 에 못 미칩니다. 칩 배경만 한 단계 진하게 하면 넘지만 브랜드 색이 달라 보일 수 있어, 화면 시안에는 넣지 않고 여기에만 견줘 둡니다.</p><div class="ba">${[['지금', ''], ['대안', S.dark ? '#C4422D' : '#B54F33']].map(([l, bg]) => `<div><h3>${l}</h3><div class="row" style="gap:8px"><span class="chip" aria-pressed="true" style="${bg ? `background:${bg};border-color:${bg}` : ''}">CG6300 <span class="cnt">7</span></span><span class="chip" aria-pressed="true" style="${bg ? `background:${bg};border-color:${bg}` : ''}">2주</span><span class="chip">3주</span><span style="margin-left:12px">글자 대비 ${bg ? `<span class="m down" style="font-weight:600">${ratio(probe('--sk-brand-fg'), bg).toFixed(2)}</span>` : rt('--sk-brand-fg', '--sk-brand')}</span></div></div>`).join('')}</div></section>
  <section><h2>공지는 한 줄, 글자는 잉크로</h2><p>공지 띠가 모든 화면에서 88px 을 차지하고, 노란 바탕에 노란 글자라 정작 내용이 읽히지 않습니다. 경고색은 아이콘과 테두리에만 둡니다. 본문이 길면 두 줄까지 늘어나며 말줄임하지 않습니다.</p><div class="ba"><div><h3>지금 (88px)</h3><div style="background:#f6ebd0;border:1px solid #f3dca6;border-radius:8px;padding:12px 40px;text-align:center;color:#e8a90c;font-size:14px"><b style="font-weight:500">API 변경 — 틀린 요청은 이제 400 으로 거절합니다</b><br>토큰으로 API 를 호출하는 스크립트가 있다면 확인해 주세요.</div></div><div><h3>제안 (36px)</h3><div class="ann">${ic('triangle-alert')}<b style="white-space:nowrap">API 변경 — 틀린 요청은 이제 400 으로 거절합니다</b><span class="mut" style="flex:1">토큰으로 호출하는 스크립트를 확인해 주세요.</span><button type="button" class="link">자세히</button><button type="button" class="link" aria-label="공지 닫기">${ic('x')}</button></div></div></div></section>
  <section><h2>선택 표시는 세 가지만 씁니다</h2><p>지금은 같은 "보기 바꾸기" 가 검은 알약, 흰 분할 버튼, 이어 붙인 검은 버튼으로 화면마다 다릅니다. 검정은 지금 있는 곳과 고른 대상에만 쓰고, 같은 자리의 내용을 바꾸는 탭은 밑줄로, 데이터를 좁히는 선택은 테라코타로 나눕니다.</p><div class="ba"><div><h3>지금 — 보기 바꾸기 한 가지에 모양 셋</h3><div class="row" style="gap:18px;flex-wrap:wrap"><span class="pill on" style="box-shadow:none">전체 요약</span><span style="display:inline-flex;background:#f1f1f2;border-radius:8px;padding:4px"><span style="background:#fff;color:#18181b;border-radius:6px;padding:6px 14px;box-shadow:0 1px 2px rgba(0,0,0,.12);font-weight:600">Recipe TAT</span><span style="padding:6px 14px;color:#5b5550">Align Fail</span></span><span style="display:inline-flex;border:1px solid var(--sk-border);border-radius:10px;overflow:hidden"><span style="background:var(--sk-ink);color:var(--sk-ink-fg);padding:6px 14px;font-weight:600">FDC</span><span style="padding:6px 14px">Sharpness</span></span></div></div><div><h3>제안 — 뜻마다 모양 하나</h3><div class="row" style="gap:26px;flex-wrap:wrap"><span class="row"><span class="pill on">H/W 관리</span><span class="mut">지금 있는 곳 · 고른 대상</span></span><span class="row">${tabs('x', 1, [[1, 'FDC'], [2, 'Sharpness']])}<span class="mut">내용 바꾸기</span></span><span class="row">${btn('x:1', '2주', true)}${btn('x:1', '3주', false)}<span class="mut">데이터 좁히기</span></span></div></div></div></section>
  <section><h2>헤더를 셸 폭으로 넓힙니다</h2><p>e-beam 과 AFM 화면은 본문이 화면 폭을 다 쓰는데 헤더만 1280px 가운데에 모여 있어, 로고와 메뉴가 어느 열에도 맞지 않습니다. 이 셸을 쓰는 화면에서만 헤더를 셸 폭으로 넓힙니다. 랜딩처럼 1280px 인 페이지는 지금 그대로입니다.</p><div class="ba">${[['지금', 345, 1560], ['제안', 24, 1888]].map(([l, a, b]) => `<div><h3>${l}</h3><svg viewBox="0 0 1920 250" width="100%" style="display:block" role="img" aria-label="${l} 헤더 정렬"><rect width="1920" height="250" fill="var(--sk-canvas)"/><rect x="${a}" y="26" width="160" height="42" rx="8" fill="var(--sk-ink)"/><rect x="${l === '지금' ? 618 : 212}" y="26" width="668" height="42" rx="8" fill="var(--sk-border)"/><rect x="${b - 232}" y="26" width="232" height="42" rx="8" fill="var(--sk-border)"/><path d="M0 92H1920" stroke="var(--sk-border)" stroke-width="3"/><rect x="20" y="116" width="64" height="134" rx="12" fill="var(--sk-surface)" stroke="var(--sk-border)" stroke-width="3"/><rect x="${l === '지금' ? 132 : 112}" y="116" width="${l === '지금' ? 1694 : 1776}" height="134" rx="12" fill="var(--sk-surface)" stroke="var(--sk-border)" stroke-width="3"/><path d="M${a} 0V250M${b} 0V250" stroke="var(--sk-brand)" stroke-width="4"/></svg></div>`).join('')}</div></section>
  <section><h2>고르는 칸과 여는 칸이 보이게</h2><p>스큐보아 검색 결과는 체크박스와 화살표가 배경과 거의 같은 밝기입니다. 6,456건에서 여러 건을 담는 화면이므로, 체크 테두리를 진하게 하고 화살표에는 이름을 붙입니다.</p><div class="ba"><div><h3>지금</h3>${row(0)}${row(0)}</div><div><h3>제안</h3>${row(1)}${row(1)}</div></div></section>
  <section><h2>그대로 두는 것</h2><p style="margin:0">종이색 바탕, 잉크와 테라코타, 글꼴, 반경 6 / 8 / 10 / 14 는 바꾸지 않습니다. 왼쪽 fab 막대도 유지합니다. 장비 요약 허브나 홈 브리핑처럼 여러 기능을 묶는 화면은 2026-10-05 에 유지보수 문제로 만들지 않기로 했으므로 제안하지 않습니다.</p></section></div>`
}

/* ── 화면 목록 ───────────────────────────────────────────────── */
const V = {
  base: { tab: '요약 · 공통 기반', h: '데이터보다 조작부가 먼저 보이는 문제를 고칩니다', p: '정체성은 그대로 두고 화면 위쪽에 쌓인 조작부를 줄이는 시안입니다. 화면 다섯 개는 위의 이름을 눌러 보고, 현재 / 제안 버튼으로 비교하세요. 값은 홈 mock 데이터입니다.', r: base },
  alarm: { tab: '라이브 알람', img: 'live-alarm', r: alarm, key: 'al', before: 615, what: '첫 알람', h: '알람 17건이 스크롤 없이 한 화면에 들어옵니다', p: '사건 범위를 오른쪽으로 옮기고 알람 한 건을 세 줄에서 한 줄로 줄였습니다. 범위를 누르면 그 알람만 남습니다.',
    more: a => [['보이는 알람', '4건', vis(a, '.al:not(.h)') + '건']],
    st: [['base', '기본'], ['none', '알람 0건'], ['dead', '수신 중단']],
    n: [['바뀐 점', ['사건 범위 세 열을 오른쪽 372px 레일로 옮겼습니다. 비어 있는 묶음은 한 줄로 접힙니다.', '유형 선택은 데이터를 좁히는 것이므로 테라코타 칩으로 바꾸고, 같은 숫자를 다시 보여 주던 상단 통계 세 칸을 뺐습니다.', '0건과 수신 중단을 다른 화면으로 나눴습니다. 중단이면 마지막 수신 시각을 남깁니다.']],
      ['주의할 점', ['유형과 범위는 한 번에 하나만 걸립니다. 둘을 겹치면 묶음에는 건수가 있는데 목록은 비는 경우가 생깁니다.', '지금 "측정 실패만" 에서 같은 장비 · recipe 를 묶어 보여 주는 기능은 그대로 두어야 합니다. 시안에는 그리지 않았습니다.', 'STEP 과 이벤트, 상태는 목록에서 뺐습니다. 자주 보는 값이면 되돌려야 합니다.']],
      ['구현 범위', ['<code>LiveAlarmView.vue</code>, <code>live-alarm/AlarmRow.vue</code>, 사건 범위 카드', '백엔드 변경 없음']]] },
  skew: { tab: '장비간 스큐', img: 'tttm', r: skew, key: 'tt', before: 1023, what: '첫 결과', h: '조건을 접어 추천 그룹과 배치도를 첫 화면에 올립니다', p: '카드 네 장이던 조건을 한 장으로 합치고, 결과가 오면 한 줄 요약으로 접습니다. 허용 오차를 움직이고 점을 눌러 보세요. 값은 앱의 mock 응답입니다.',
    more: () => [['첫 화면의 결과 카드', '1개 일부', '3개']],
    st: [['result', '결과'], ['ask', '요청 전'], ['stale', '조건을 바꾼 뒤']],
    n: [['바뀐 점', ['recipe, 장비, 기간, 요청 버튼이 한 줄에 있고, 빠진 조건은 바로 아래에 적힙니다.', '파라미터는 결과가 와야 고를 수 있으므로 접히지 않고 요약 줄에 남습니다.', '검은 토글 네 개 대신 탭 세 개를 씁니다. 배치도에서 빠진 장비는 채움이 아니라 빈 원이라 색만으로 구분하지 않습니다.']],
      ['주의할 점', ['지금은 네 분석을 한 페이지에 모두 펼칠 수 있습니다. 탭으로 바꾸면 행렬과 배치도를 동시에 볼 수 없습니다.', '조건을 바꾸고 다시 요청하지 않으면 이전 결과를 그대로 두고 "이전 조건의 결과" 라고 적습니다. 흐리게 만들면 글자가 읽히지 않습니다.', '이 페이지는 1440px 로 합의된 폭인데 시안은 셸 전체 폭을 씁니다. 위의 "1440px 로 보기" 를 누르면 합의된 폭에서도 배치도와 튜닝 표가 잘리지 않습니다.']],
      ['구현 범위', ['<code>LabView.vue</code> 재배치, <code>ScopeBar</code> · <code>ToolGroupBar</code> · <code>RequestBar</code> 를 한 카드로', '<code>LabPanelPicker</code> 는 탭으로 교체', '셸 전체 폭으로 정하면 <code>pages/ebeam/cd-sem/[fab]/tttm.vue</code> 의 폭 제한과 DESIGN.md 의 폭 표도 함께 고칩니다.', '백엔드 변경 없음', '시안의 한계: 기본 조건의 그룹은 앱의 <code>groupFromCells</code> 로 미리 계산했고, 장비나 파라미터를 좁히면 간이 계산을 씁니다. 배치도 좌표, 행렬, 2주치 추세는 고정된 예시입니다.']]] },
  recipe: { tab: 'Recipe 현황', img: 'recipe-status', r: recipe, key: 'rc', before: 857, what: '표 첫 행', h: '막대 차트를 표 안으로 넣어 순위를 한 번만 읽게 합니다', p: 'Top 20 막대와 아래 표는 같은 데이터입니다. 정렬한 열에 막대를 그려 하나로 합치고, 원래 차트는 버튼 하나로 볼 수 있게 남겼습니다.',
    more: a => [['보이는 recipe', '6행', vis(a, 'tbody tr') + '행']],
    st: [['base', '기본'], ['none', '실행 0건']],
    n: [['바뀐 점', ['두 겹이던 제목 줄을 하나로 줄이고, 표 머리의 작은 글자였던 KPI 네 개를 위로 올렸습니다.', '막대 길이는 검색과 관계없이 전체 최댓값에 고정됩니다. 결과를 좁혀도 막대가 늘어나지 않습니다.', '일별 추이는 곡선 대신 막대입니다. 하루 단위 합계라 날과 날 사이에 값이 없기 때문입니다. 겹치던 날짜는 12/10 형식으로 줄였습니다.', '영어였던 차트 제목과 표 머리를 한국어로 바꿨습니다.']],
      ['주의할 점', ['지금 차트의 Bottom N 과 이미지 저장은 "막대 차트" 보기에 그대로 남겨야 합니다. 시안에는 Top 20 만 그렸습니다.', 'KPI 는 기간 전체, 표의 건수는 검색 결과입니다.']],
      ['구현 범위', ['<code>RecipeStatusView.vue</code>, <code>RecipeTatView.vue</code>, 순위 표', 'Align Fail · Meas Fail 도 같은 틀을 쓰므로 함께 바꾸는 편이 낫습니다.', '백엔드 변경 없음']]] },
  hw: { tab: 'H/W 관리', img: 'hardware', r: hw, key: 'hw', before: 704, what: '표 첫 행', h: '검은 선택 표시를 4개로 줄이고 장비 ID 를 결과 머리에 둡니다', p: '장비, 서비스, 항목, 기간이 모두 같은 검은 버튼이라 무엇을 보고 있는지 읽기 어려웠습니다. 뜻에 따라 모양을 나눴습니다.',
    more: a => [['검은 채움', '8개', blacks(a) + '개']],
    st: [['base', '기본'], ['load', '장비 바꾸는 중'], ['none', '모델 고르기 전']],
    n: [['바뀐 점', ['서비스와 FDC 항목은 밑줄 탭, 기간은 테라코타 칩, 장비는 검은 칩입니다.', '선택한 장비 ID 가 표 바로 위에 크게 붙습니다.', '정상 판정은 평범한 글자로 두고 이상 행만 강조합니다. 이어 붙인 값 네 개는 열로 나눠 자릿수를 맞췄습니다.']],
      ['주의할 점', ['장비를 바꾸는 동안에는 이전 장비의 이름과 값을 함께 두고, 바꾸는 중이라고 적습니다. 새 이름 아래에 옛 값이 보이면 안 됩니다.', '모델을 먼저 고르는 순서는 2026-08-25 결정대로 유지합니다. 여러 모델을 함께 고르는 동작은 시안에서 생략했습니다.']],
      ['구현 범위', ['<code>HardwareView.vue</code> 선택 띠와 서비스 줄, <code>hardware/FdcPanel.vue</code>', '판정은 지금처럼 네 가지로 구분해야 합니다. Conduction 은 평범한 글자, UnstableConduction 은 노랑, NotConduction 은 빨강, 모르는 값은 회색입니다. 시안 데이터에는 앞의 두 가지만 있습니다.', '백엔드 변경 없음']]] },
  tools: { tab: '장비 리스트', img: 'inventory', r: tools, key: 'iv', before: 319, what: '표 첫 행', h: 'R3 장비 목록 19행이 한 화면에 모두 들어옵니다', p: '행 높이를 57px 에서 36px 로 줄이고, 정상은 조용하게 두고 이상은 위로 올렸습니다. Offline 두 대는 모양을 보여 주려고 시안에서 바꾼 값입니다.',
    more: a => [['보이는 행', '12행', vis(a, 'tbody tr') + '행']],
    st: [['off2', 'Offline 2대 (예시)'], ['ok', '모두 정상'], ['none', '검색 결과 없음']],
    n: [['바뀐 점', ['모델 선택 상자를 칩으로 바꿔 한 번에 고르고 대수도 함께 보입니다.', 'Offline 장비가 항상 맨 위에 오고 행 전체가 옅게 물듭니다.', 'H/W 상태와 스큐보아 링크를 오른쪽 끝에 모아, ID 에서 모델로 바로 읽힙니다.']],
      ['주의할 점', ['모델이 많은 fab 에서 칩이 두 줄이 되면 지금의 선택 상자를 유지하는 편이 낫습니다.', 'VeritySEM · Provision 의 "—" 는 점검 대상이 아니라는 뜻이라 Offline 으로 세면 안 됩니다.']],
      ['구현 범위', ['<code>ToolInventoryView.vue</code>, <code>StorageView.vue</code>', '행 높이는 버그에 가깝습니다. 두 표 모두 셀의 좁은 여백(<code>py-1.5</code>)을 이미 선언했는데, <code>UTable</code> 은 <code>:meta</code> 에서 행 클래스만 읽어서 기본 여백 16px 로 그려집니다. 셀 클래스를 <code>:ui</code> 로 옮기면 계산상 약 37px 이 됩니다.', '백엔드 변경 없음']]] }
}
const inStage = e => { const a = e.closest('.app').getBoundingClientRect(), r = e.getBoundingClientRect(), k = a.width / 1920; return { top: (r.top - a.top) / k, bottom: (r.bottom - a.top) / k } }
const vis = (root, sel) => [...root.querySelectorAll(sel)].filter(e => { const p = e.closest('.scroll'); return inStage(e).bottom <= (p ? inStage(p).bottom : 1080) + 1 }).length
const blacks = root => root.querySelectorAll('.pill.on, .side .on, .chip.ink[aria-pressed=true]').length

/* ── 그리기 ──────────────────────────────────────────────────── */
const fit = () => { const st = $('.stage'); if (!st) return; const full = document.fullscreenElement === st, k = full ? Math.min(innerWidth / 1920, innerHeight / 1080) : Math.min(1, st.clientWidth / 1920); const c = st.firstElementChild; c.style.transform = `scale(${k})`; c.style.transformOrigin = full ? 'center' : '0 0'; c.style.flex = 'none'; st.style.height = full ? '' : 1080 * k + 'px' }
const measured = {}
/* 수치는 언제나 각 화면의 기본 상태에서 잽니다. 사용자가 눌러 좁힌 상태를 재면 비교가 틀어집니다. */
const measureAll = () => {
  const keep = structuredClone(S), host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:-9999px;top:0;width:1920px'
  document.body.append(host); Object.assign(S, structuredClone(S0))
  try { for (const k of ['alarm', 'skew', 'recipe', 'hw', 'tools']) { host.innerHTML = V[k].r(); const a = $('.app', host); measured[k] = { top: Math.round(inStage($('[data-first]', a)).top), more: V[k].more(a) } } } finally { host.remove(); Object.assign(S, keep) }
}
const stNow = () => S.view === 'skew' ? (S.tt.st === 'ask' ? 'ask' : ttStale() ? 'stale' : 'result') : S.view === 'tools' && S.iv.q === 'ZZ' ? 'none' : S[V[S.view].key].st
const syncSt = () => document.querySelectorAll('.vstates [data-a^="st:"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.a === 'st:' + stNow()))
const draw = () => {
  if (!measured.alarm) measureAll()
  const v = V[S.view], act = document.activeElement, id = act?.id, sel = act?.selectionStart, scr = [...document.querySelectorAll('.app .scroll')].map(e => e.scrollTop)
  document.documentElement.classList.toggle('dark', S.dark)
  $('#vtabs').innerHTML = Object.entries(V).map(([k, x]) => `<a href="#${k}" ${k === S.view ? 'aria-current="page"' : ''}>${x.tab}</a>`).join('')
  $('#vtheme').textContent = S.dark ? '라이트로 보기' : '다크로 보기'
  document.querySelectorAll('#vmode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === S.mode))
  $('#vmode').style.display = $('#vfull').style.display = v.img ? '' : 'none'
  const now = S.mode === 'now' && v.img
  if (!v.img) {
    $('#view').innerHTML = `<div class="vhead"><div><h1>${v.h}</h1><p>${v.p}</p></div></div>${v.r()}`
    document.querySelectorAll('[data-m]').forEach(e => { e.textContent = measured[e.dataset.m].top + 'px' })
    return
  }
  const old = $('#stage')
  const keepStage = document.fullscreenElement === old && old && !now
  if (keepStage) { old.innerHTML = v.r(); fit(); syncSt(); return }
  $('#view').innerHTML = `<div class="vhead"><div><h1>${v.h}</h1><p>${v.p}</p></div><div class="vmet" id="vmet"></div></div>
    <div class="vstates">${now ? '지금 앱의 화면입니다. 공지 띠를 닫고 라이트 모드에서 찍었습니다.' : `상태 ${v.st.map(([k, l]) => `<button type="button" data-a="st:${k}" ${on(k === stNow())}>${l}</button>`).join('')}${S.view === 'skew' ? `<span style="margin-left:16px">폭</span> <button type="button" data-a="tt.narrow:1" ${on(S.tt.narrow)}>1440px 로 보기</button>` : ''}`}</div>
    <div class="stage" id="stage">${now ? `<img src="current/${v.img}.webp" alt="현재 ${v.tab} 화면" width="1920" height="1080">` : v.r()}</div>
    <div class="vnotes">${v.n.map(([h, l]) => `<div><h2>${h}</h2><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div>`
  fit()
  document.querySelectorAll('.app .scroll').forEach((e, i) => { if (scr[i]) e.scrollTop = scr[i] })
  if (id) { const e = document.getElementById(id); e?.focus({ preventScroll: true }); if (sel != null && e?.setSelectionRange && e.type !== 'range') e.setSelectionRange(sel, sel) }
  const m = [[v.what + ' 위치', v.before + 'px', measured[S.view].top + 'px'], ...measured[S.view].more]
  $('#vmet').innerHTML = m.map(([l, a, b]) => `<div><small>${l} (기본 상태)</small><s>${a}</s> → <strong>${b}</strong></div>`).join('')
}
/* 입력 중에는 입력 요소를 살려 두고 data-part 로 표시한 곳만 바꿉니다. 끌던 손잡이나 한글 조합이 끊기지 않습니다. */
const patch = () => { const t = document.createElement('template'); t.innerHTML = V[S.view].r(); document.querySelectorAll('#stage [data-part]').forEach(e => { const n = t.content.querySelector(`[data-part="${e.dataset.part}"]`); if (n) e.innerHTML = n.innerHTML }); syncSt() }
const ACT = {
  'al.scope': v => { S.al.scope = v; S.al.kind = 'all' },
  'al.kind': v => { S.al.kind = v; S.al.scope = '' },
  'tt.pick': v => { S.tt.pick = +v }, 'tt.weeks': v => { S.tt.weeks = +v }, 'tt.recipe': v => { S.tt.recipe = !!v },
  'tt.narrow': () => { S.tt.narrow = !S.tt.narrow },
  'tt.open': () => { S.tt.open = true },
  'tt.model': v => { const o = S.tt.off; S.tt.off = o.includes(v) ? o.filter(x => x !== v) : [...o, v].sort() },
  'tt.all': v => { S.tt.off = +v ? [] : [...new Set(TTTM.tools.map(t => t[1]))].sort() },
  'tt.ask': () => { Object.assign(S.tt, { st: 'result', open: false, pick: -1, asked: { weeks: S.tt.weeks, off: [...S.tt.off] } }) },
  'tt.par': v => { const p = S.tt.par; S.tt.par = v === 'all' ? [] : p.includes(+v) ? p.filter(x => x !== +v) : [...p, +v]; if (S.tt.par.length === TTTM.params.length) S.tt.par = [] },
  'rc.home': () => { S.rc.tab = 'tat'; S.rc.by = 'all' }, 'rc.sort': v => { S.rc.sort = +v }, 'hw.key': v => { S.hw.key = +v }, 'hw.weeks': v => { S.hw.weeks = +v },
  'hw.model': v => { S.hw.model = v; S.hw.eqp = ''; S.hw.st = 'base' }, 'hw.eqp': v => { S.hw.eqp = v; S.hw.st = 'base' }, 'hw.scope': v => { S.hw.scope = S.hw.scope === v ? 'tool' : v },
  'iv.sort': v => { S.iv.sort = +v }, 'iv.reset': () => { S.iv = { ...S.iv, model: '', q: '', only: false } },
  st: v => {
    if (S.view === 'skew') { const ask = v === 'ask'; Object.assign(S.tt, { st: ask ? 'ask' : 'result', open: v === 'stale', tol: 5, weeks: v === 'stale' ? 4 : 2, off: [], par: [], pick: -1, recipe: !ask, tab: 'map', asked: { weeks: 2, off: [] } }); return }
    if (S.view === 'tools' && v === 'none') { Object.assign(S.iv, { q: 'ZZ', model: '', only: false }); return }
    const k = V[S.view].key; S[k].st = v
    if (k === 'al') S.al.scope = '', S.al.kind = 'all'
    if (k === 'hw') { Object.assign(S.hw, { svc: 'fdc', key: 0, weeks: 2, scope: 'tool' }); S.hw.model = 'CG6300'; S.hw.eqp = v === 'load' ? 'ECXDX630' : 'ECDX172' }
    if (k === 'iv') Object.assign(S.iv, { q: '', model: '', only: false })
  }
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-a]'); if (!t || t.disabled) return
  const [k, ...r] = t.dataset.a.split(':'), v = r.join(':')
  if (ACT[k]) ACT[k](v); else if (k.includes('.')) { const [o, p] = k.split('.'); if (p === 'tab' && o === 'iv') return; S[o][p] = p === 'only' ? !!v : v } else return
  draw()
})
document.addEventListener('input', e => { const k = e.target.dataset.i; if (!k) return; const [o, p] = k.split('.'); S[o][p] = p === 'tol' ? +e.target.value : e.target.value; patch() })
document.addEventListener('keydown', e => {
  if (e.target.role !== 'tab' && e.target.getAttribute?.('role') !== 'tab') return
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return
  const list = [...e.target.parentElement.querySelectorAll('[role=tab]')], a = list[(list.indexOf(e.target) + d + list.length) % list.length].dataset.a
  document.querySelector(`[data-a="${a}"]`).click(); document.querySelector(`[role=tab][data-a="${a}"]`)?.focus()
})
const tip = $('#tip')
document.addEventListener('pointermove', e => { const t = e.target.closest?.('[data-tip]'); if (!t) { tip.style.display = 'none'; return } tip.textContent = t.dataset.tip; tip.style.display = 'block'; tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.min(e.clientY + 16, innerHeight - tip.offsetHeight - 8) + 'px' })
$('#vmode').addEventListener('click', e => { const m = e.target.dataset.mode; if (m) { S.mode = m; draw() } })
$('#vtheme').addEventListener('click', () => { S.dark = !S.dark; draw() })
$('#vfull').addEventListener('click', () => { $('#stage')?.requestFullscreen?.().catch(() => {}) })
document.addEventListener('fullscreenchange', fit); addEventListener('resize', fit)
const route = () => { S.view = V[location.hash.slice(1)] ? location.hash.slice(1) : 'base'; draw(); scrollTo(0, 0) }
addEventListener('hashchange', route)
document.fonts?.ready.then(() => { measureAll(); draw() })
route()
}
