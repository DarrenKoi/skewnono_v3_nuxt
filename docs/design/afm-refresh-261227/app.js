/* 뷰어: 화면 탭, 시안 고르기, 상태 바꾸기 */
{
const $ = (s, r = document) => r.querySelector(s)
let view = 'audit', vr = 'now'
const fit = () => { const st = $('#stage'); if (!st) return; const full = document.fullscreenElement === st, k = full ? Math.min(innerWidth / 1920, innerHeight / 1080) : Math.min(1, st.clientWidth / 1920), c = st.firstElementChild; c.style.transform = `scale(${k})`; c.style.transformOrigin = full ? 'center' : '0 0'; c.style.flex = 'none'; st.style.height = full ? '' : 1080 * k + 'px' }
const fitThumbs = () => document.querySelectorAll('.gal .th').forEach(t => { const a = t.firstElementChild; if (a) a.style.transform = `scale(${t.clientWidth / 1920})` })
const audit = () => `<div class="doc"><div>
  <h2>점검 결과: 상세와 시계열은 다시 짜고, 나머지는 고쳐 쓰면 됩니다</h2>
  <p>여섯 화면을 1920×1080 에서 열어 <b>사용자가 얻으려는 답이 몇 번째 화면에서 나오는지</b>를 기준으로 봤습니다. Codex 가 따로 점검한 판정도 같았습니다. 데이터와 계산은 충분합니다. 문제는 함께 봐야 할 것이 떨어져 있고, 이미 받은 값(미완료, 무효)을 보여 주지 않는 데 있습니다.</p>
  <div class="tw"><table class="s"><thead><tr><th>화면</th><th>사용자가 하려는 일</th><th>판정</th><th>근거</th><th>추천 시안</th></tr></thead><tbody>${AUDIT.map(([k, q, v, l]) => `<tr><td><a href="#${k}">${V[k].tab}</a></td><td style="width:210px">${q}</td><td><span class="tag ${v[0] === '전' ? 'bad' : v[0] === '부' ? 'warn' : 'ok'}">${v}</span></td><td><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></td><td style="width:190px"><a href="#${k}-${V[k].pick}">${V[k].pick.toUpperCase()}. ${V[k].o[V[k].pick][0]}</a></td></tr>`).join('')}</tbody></table></div>
  <h2>모든 화면에 함께 적용할 것</h2><div class="tw"><table class="s"><tbody>${COMMON.map(([a, b]) => `<tr><td style="width:200px"><b>${a}</b></td><td>${b}</td></tr>`).join('')}</tbody></table></div>
  <h2>시안 20개</h2><p>그림을 누르면 1920×1080 크기로 열립니다. 점, 칸, 행, 칩을 직접 눌러 볼 수 있습니다. 화면 속 측정 1,484건은 사무실 규모에 맞춘 <b>가상 데이터</b>이고 스캔과 이미지는 모양만 흉내 낸 그림입니다.</p>
  ${Object.entries(V).map(([k, v]) => `<h2 style="font-size:16px">${v.tab}</h2><div class="gal">${Object.entries(v.o).map(([i, o]) => `<a href="#${k}-${i}"><div class="th" inert data-th="${k}-${i}"></div><span><b>${i.toUpperCase()}. ${o[0]}</b>${v.pick === i ? ' <span class="tag warn">추천</span>' : ''}<br><span class="mut">${o[1]}</span></span></a>`).join('')}</div>`).join('')}
  <h2>추천하는 순서</h2><p>측정 상세 A → 시계열 비교 D → 측정 검색 A → 팁 모니터링 A → 가동 현황 A → Recipe 현황 A. 앞의 둘이 지금 가장 많이 스크롤하는 화면입니다. 화면마다 따로 적용할 수 있고 백엔드 계약은 바뀌지 않습니다. 목록 변환(<code>toMeasurement</code>)과 높이 맵 단면은 프런트엔드에서 새로 만듭니다.</p>
</div></div>`
const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); const [k, i] = e.target.dataset.th.split('-'); e.target.innerHTML = V[k].o[i][2]().replace(/ id="[sr]q"/g, ''); paint(e.target); fitThumbs() }), { rootMargin: '300px' })
const draw = () => {
  document.documentElement.classList.toggle('dark', S.dark)
  $('#vtabs').innerHTML = [['audit', '점검 결과'], ...Object.entries(V).map(([k, v]) => [k, v.tab])].map(([k, l]) => `<a href="#${k}" ${k === view ? 'aria-current="page"' : ''}>${l}</a>`).join('')
  $('#vtheme').textContent = S.dark ? '라이트로 보기' : '다크로 보기'; $('#vfull').style.display = view === 'audit' ? 'none' : ''
  if (view === 'audit') { $('#view').innerHTML = audit(); document.querySelectorAll('[data-th]').forEach(t => io.observe(t)); return }
  const v = V[view], o = v.o[vr], body = o ? o[2]() : `<img class="now" src="current/${v.img}.webp" alt="현재 ${v.tab} 화면" width="1920" height="1080">`, st = $('#stage')
  if (st && st.dataset.k === view + vr) { // 같은 화면이면 본체만 바꿔 스크롤과 입력을 지킵니다
    const act = document.activeElement, id = act?.id, pos = act?.selectionStart, scr = [...st.querySelectorAll('.scroll')].map(e => e.scrollTop)
    st.innerHTML = body; st.querySelectorAll('.scroll').forEach((e, i) => { if (scr[i]) e.scrollTop = scr[i] })
    if (id && st.querySelector('#' + id)) { const e = $('#' + id); e.focus({ preventScroll: true }); e.setSelectionRange(pos, pos) }
  } else {
    $('#view').innerHTML = `<div class="vhead"><h1>${v.h}</h1></div><nav class="vpick" aria-label="시안"><a href="#${view}" ${o ? '' : 'aria-current="page"'}><b>현재</b><span>지금 앱의 첫 화면</span></a>${Object.entries(v.o).map(([i, x]) => `<a href="#${view}-${i}" ${i === vr ? 'aria-current="page"' : ''}><b>${i.toUpperCase()}. ${x[0]}${v.pick === i ? '<em>추천</em>' : ''}</b><span>${x[1]}</span></a>`).join('')}</nav>${o?.[7] ? `<div class="vdemo"><span>바꿔 보기</span>${o[7].map(([a, l]) => `<button type="button" data-a="${a}">${l}</button>`).join('')}</div>` : ''}
      <div class="stage" id="stage" data-k="${view + vr}">${body}</div>
      <div class="vnotes">${(o ? [['먼저 답하는 질문', o[3]], ['좋아지는 것', o[4]], ['잃거나 조심할 것', o[5]], ['구현', o[6]]] : [['지금 화면에서 걸리는 것', AUDIT.find(a => a[0] === view)[3]]]).map(([h, l]) => `<div><h2>${h}</h2><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div>`
  }
  paint($('#stage')); fit()
}
const num = v => v !== '' && !Number.isNaN(+v) ? +v : v
const ACT = {
  grp: v => { if (v === 'none') { S.s.grp = []; return } const i = +v, g = S.s.grp; S.s.grp = g.includes(i) ? g.filter(x => x !== i) : g.length < 20 ? [...g, i] : g },
  grponly: v => { S.s.grp = S.s.grp.filter(i => DB.rows[i].r === +v) },
  grpadd: v => { if (v) S.s.grp = [...new Set([...S.s.grp, ...v.split('.').map(Number)])].slice(0, 20) },
  's.reset': () => Object.assign(S.s, { f: 'all', q: '', days: 90, pg: 0 }),
  's.f': v => Object.assign(S.s, { f: v, pg: 0, cell: '' }), 's.days': v => Object.assign(S.s, { days: +v, pg: 0 }),
  't.m': v => { if (vr !== 'd' || S.t.tab !== 'duo' || +v !== S.t.base) S.t.m = +v }, 't.base': v => { if (+v !== S.t.m) S.t.base = +v },
  pin: v => { const i = +v; S.t.pins = v === 'none' ? [] : S.t.pins.includes(i) ? S.t.pins.filter(x => x !== i) : [...S.t.pins, i] },
  'p.k': v => Object.assign(S.p, { k: +v, par: '', all: 0 }), 'p.only': v => { S.p.only = +v }, 'p.last': () => Object.assign(S.p, { k: DB.tips.length - 1, only: 0, par: '', all: 0 }),
  // Align 은 측정 공통입니다. 포인트를 고르거나 포인트별 보기로 가면 앞에 보던 종류로 돌아옵니다.
  'd.im': v => { if (v === 'A' && vr === 'a') { if (S.d.im !== 'A') S.d.prev = S.d.im; S.d.v = 'one' } S.d.im = v },
  'd.v': v => { if (v !== 'one' && S.d.im === 'A') S.d.im = S.d.prev; S.d.v = v }, 'd.p': v => { if (S.d.im === 'A' && vr === 'a') S.d.im = S.d.prev; S.d.p = +v },
  'u.pg': v => { S.u.pg = +v; S.u.day = DB.DAYS - 1 - v * 21 },
  mx: v => { const [m, p] = v.split('.').map(Number); S.t.m = m; S.t.pt = p }, rc: v => { const [r, d] = v.split('.').map(Number); S.r.r = r; S.r.day = d }
}
document.addEventListener('click', e => {
  const t = e.target.closest('#stage [data-a], .vdemo [data-a]'); if (!t || t.disabled) return
  const a = t.dataset.a, i = a.indexOf(':'); if (i < 0) return
  const k = a.slice(0, i), v = a.slice(i + 1)
  if (k.startsWith('sort.')) { const s = S[k.slice(5)]; s.desc = s.sort === v ? +!s.desc : 1; s.sort = v; if ('pg' in s) s.pg = 0 } else if (ACT[k]) ACT[k](v); else { const [o, p] = k.split('.'); S[o][p] = num(v) }
  draw()
})
let busy = false
document.addEventListener('compositionstart', () => { busy = true })
const typed = t => { const [o, p] = t.dataset.i.split('.'); S[o][p] = t.value; if (o === 's') S.s.pg = 0; draw() }
document.addEventListener('compositionend', e => { busy = false; if (e.target.dataset?.i) typed(e.target) })
document.addEventListener('input', e => { if (e.target.dataset.i && !busy) typed(e.target) })
document.addEventListener('keydown', e => {
  const free = view === 'detail' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input'), onTab = e.target.getAttribute?.('role') === 'tab'
  if (free && !onTab && vr !== 'now' && !(vr === 'a' && S.d.im === 'A') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { S.d.p = (S.d.p + (e.key === 'ArrowLeft' ? 35 : 1)) % 36; draw(); e.preventDefault(); return }
  if (free && vr === 'a' && /^[1-4]$/.test(e.key)) { ACT['d.im'](IMS[e.key - 1][0]); draw(); return }
  if (e.target.getAttribute?.('role') !== 'tab') return
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return
  const l = [...e.target.parentElement.querySelectorAll('[role=tab]')], a = l[(l.indexOf(e.target) + d + l.length) % l.length].dataset.a
  $(`#stage [data-a="${a}"]`).click(); $(`#stage [role=tab][data-a="${a}"]`)?.focus()
})
const tp = $('#tip')
document.addEventListener('pointermove', e => { const t = e.target.closest?.('[data-tip]'); if (!t) { tp.style.display = 'none'; return } tp.textContent = t.dataset.tip; tp.style.display = 'block'; tp.style.left = Math.min(e.clientX + 14, innerWidth - tp.offsetWidth - 8) + 'px'; tp.style.top = Math.min(e.clientY + 16, innerHeight - tp.offsetHeight - 8) + 'px' })
$('#vtheme').addEventListener('click', () => { S.dark = !S.dark; draw() })
$('#vfull').addEventListener('click', () => { $('#stage')?.requestFullscreen?.().catch(() => {}) })
document.addEventListener('fullscreenchange', fit); addEventListener('resize', () => { fit(); fitThumbs() })
const route = () => { const [a, b] = location.hash.slice(1).split('-'); view = V[a] ? a : 'audit'; vr = V[a]?.o[b] ? b : 'now'; if (view === 'detail' && vr === 'a' && S.d.im === 'A') S.d.v = 'one'; tp.style.display = 'none'; draw(); scrollTo(0, 0) }
addEventListener('hashchange', route)
route()
}
