/* AFM 시안용 가상 데이터. 실측이 아닙니다. 사무실 규모(하루 약 16건, 3개월)에 맞춰 매번 같은 값을 만듭니다.
   필드는 목록 응답(backend/afm/contracts.py AfmMeasurementRow)과 상세 응답에 있는 것만 씁니다. */
const DB = (() => {
  let s = 261227
  const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
  const pick = a => a[Math.floor(rnd() * a.length)]
  const med = a => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (b[(n - 1) >> 1] + b[n >> 1]) / 2 : 0 }
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0
  const sd = a => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)) : 0 }

  const DAYS = 90, T0 = Date.UTC(2026, 8, 29)
  const day = d => { const t = new Date(T0 + d * 864e5); return { m: t.getUTCMonth() + 1, d: t.getUTCDate(), w: t.getUTCDay(), md: `${String(t.getUTCMonth() + 1).padStart(2, '0')}/${String(t.getUTCDate()).padStart(2, '0')}` } }
  const hm = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.floor(n % 60)).padStart(2, '0')}`

  // 이름 · 포인트 수 · 파일(P 프로파일, R Result, A Align, T Tip) · 빈도 · 쓰인 기간(일) · 미완료가 나는 비율
  const RECIPES = [
    ['BSOXCMP_CORRELATION_36PT', 36, 'PRAT', 9, 0, 89, .20], ['PAD_HEIGHT_3PAD', 5, 'P', 10, 0, 89, .04], ['VED_BS_TOP01', 10, 'PR', 8, 0, 89, .10],
    ['FSOXCMP_DISHING_9PT', 9, 'RT', 8, 0, 89, .07], ['ETCH_TRIM', 13, 'RA', 7, 0, 89, .30], ['RL1A_LPCCMP_CMPWEAK2', 17, 'PR', 6, 0, 89, .14],
    ['CMP_POST', 9, 'PRT', 6, 0, 55, .06], ['RX1A_M0A_COT_X_PDG', 21, 'RA', 5, 0, 89, .22], ['VM_GTFILLOX_5PT_R1', 5, 'RA', 5, 0, 89, .08],
    ['RQQA_PFH_MONF (1)', 5, 'PR', 4, 0, 89, .03], ['ROUGHNESS_SCAN', 5, 'PR', 4, 0, 86, .11], ['RL1C_L1_XDEC_5MM_LINE', 3, 'P', 4, 28, 89, .05],
    ['NECKING_SLIM_12PT', 12, 'PR', 4, 48, 89, .38], ['STI_STEP_9PT', 9, 'PR', 3, 0, 49, .09], ['RQQA_REPEAT_4SITE', 4, 'R', 3, 0, 89, .02],
    ['Fi-Tapping TEST', 1, 'PA', 3, 18, 89, .12], ['CU_DISH_13PT', 13, 'PR', 3, 0, 78, .12], ['WID_SCAN_33PT', 33, 'PRAT', 2, 0, 89, .18],
    ['W_RECESS_CHK', 7, 'P', 2, 63, 89, .45], ['zeroscan 5point pm', 5, '', 1.6, 0, 40, 0], ['xy scanner opm', 1, '', 1.4, 0, 89, 0]
  ].map(([name, pts, files, w, from, to, fail], i) => ({ i, name, pts, files, w, from, to, fail }))
  const ONCE = [['OXIDE_TRIAL_A', 5, 'P', 33], ['HM_STEP_DOE2', 9, 'PR', 71]]
  ONCE.forEach(([name, pts, files, at]) => RECIPES.push({ i: RECIPES.length, name, pts, files, w: 0, at, from: at, to: at, fail: .5 }))

  const rows = [], A = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  const newLot = () => pick(['T7HQR', 'TT032', 'CRAP1', 'T3HQR']) + pick(A.slice(10)) + pick(A)
  for (let d = 0; d < DAYS; d++) {
    if (d === 25 || d === 58) continue
    const busy = (d > 33 && d < 38 ? .45 : 1) * ([0, 6].includes(day(d).w) ? .8 : 1.1)
    let t = rnd() * 90
    const end = d === DAYS - 1 ? 615 : 1435
    while (t < end) {
      const on = RECIPES.filter(r => r.w && d >= r.from && d <= r.to)
      let x = rnd() * on.reduce((a, r) => a + r.w, 0), r = on[0]
      for (const c of on) { x -= c.w; if (x <= 0) { r = c; break } }
      const once = RECIPES.find(c => c.at === d && !c.done); if (once) { once.done = true; r = once }
      const again = rnd() < .16 && rows.slice(-70).filter(q => q.r === r.i && q.slot)
      const lot = again?.length ? pick(again).lot : newLot()
      const slots = again?.length ? [rows.findLast(q => q.lot === lot).slot] : [...new Set(Array.from({ length: once ? 1 : 1 + Math.floor(rnd() * 3.7) }, () => 1 + Math.floor(rnd() * 25)))].sort((a, b) => a - b)
      const sess = t, noStart = rnd() < .05
      for (const slot of slots) {
        if (t >= end) break
        const bad = rnd() < r.fail, nc = bad ? 1 + Math.floor(rnd() * Math.min(4, r.pts * .3)) : 0
        rows.push({ i: rows.length, d, t: noStart ? sess : t, noStart, r: r.i, lot, slot: rnd() < .012 ? null : slot, pts: r.pts, nc: Math.min(nc, r.pts), inv: rnd() < .1 ? 1 + Math.floor(rnd() * 2) : 0, none: rnd() < .03 })
        t += 5 + r.pts * .45 + rnd() * 9
      }
      t += -Math.log(1 - rnd()) * 128 / busy + (t > 60 && t < 330 ? 70 : 8)
    }
  }
  rows.sort((a, b) => a.d - b.d || a.t - b.t).forEach((r, i) => { r.i = i })
  // 위치 수(point_count)는 실제로 스캔한 수입니다. 반복 측정은 4 Site × 14, 중단되면 작아지고, 프로파일도 Result 도 없는 Recipe 는 null 입니다.
  rows.forEach(r => {
    const c = RECIPES[r.r]
    r.fl = 'D' + [...c.files].filter((_, k) => (r.i * 7 + k * 3) % (k ? 23 : 41)).join('')
    if (!c.files) r.pts = null; else if (/REPEAT/.test(c.name)) r.pts = 56; else if (r.nc && r.r && r.i % 5 === 0) r.pts = Math.max(1, Math.round(r.pts * .6))
  })
  rows.forEach(r => { r.when = `${day(r.d).md} ${hm(r.t)}`; r.name = RECIPES[r.r].name; if (r.none) { r.nc = r.inv = null } })

  // 팁: 한 팁을 다 쓰고 다음 팁으로. Mileage 는 팁 하나의 누적값입니다.
  const TYPES = [['DT-NCHR_CM', 70, 0], ['MCNT-150', 36.4, .55], ['NT-DT50-NCHR', 52, 0], ['MCNT-500', 36.8, .6]]
  const tips = []
  for (let k = 0, i = 0; i < rows.length; k++) {
    const [type, w0, jit] = TYPES[[0, 1, 3, 0, 2, 1, 1, 3, 0, 1, 2, 3, 0, 1, 1][k % 15]]
    const life = Math.min(rows.length - i, Math.round(62 + rnd() * 96)), seat = `TC${10 + Math.floor(rnd() * 80)}/${1 + Math.floor(rnd() * 2)}/${1 + Math.floor(rnd() * 16)}`
    const tip = { k, type, seat, name: `${type} · ${seat}`, rows: [], base: jit ? w0 + (rnd() - .5) * 2.4 : w0 }
    let mil = 2400 + rnd() * 1500
    for (const r of rows.slice(i, i + life)) {
      const age = tip.rows.length / life
      r.tip = k; r.mil = Math.round(mil += (r.pts ?? 5) * 300 + rnd() * 900)
      r.wid = rnd() < .04 ? null : +(tip.base + (jit ? gauss() * jit : 0)).toFixed(1)
      r.app = r.none ? null : +(1.88 + gauss() * .13 + ([5, 11].includes(k) && age > .9 ? .62 * rnd() + .2 : 0)).toFixed(2)
      tip.rows.push(r)
    }
    tips.push(tip); i += life
  }
  // 마지막 팁의 최근 측정에 벗어난 값 두 건을 둡니다 (팁 화면이 보여 줄 상태).
  { const l = tips.at(-1).rows; l.at(-2).app = 2.71; l.at(-4).app = 2.58; l.at(-1).app = 1.92; l.at(-3).app = 1.84; l.at(-5).app = 1.97; [1, 2, 3, 4, 5].forEach(n => { l.at(-n).wid ??= +tips.at(-1).base.toFixed(1) }) }
  // 판정: utils/afmTips.ts 와 같은 규칙. 종류의 중앙값 ± 3σ(MAD), MCNT 의 폭만 팁마다.
  const lim = v => { if (v.length < 5) return null; const m = med(v), q = med(v.map(x => Math.abs(x - m))) * 1.4826 || sd(v); return [Math.max(0, m - 3 * q), m + 3 * q] }
  const out = (v, l) => v != null && l && (v < l[0] - 1e-9 || v > l[1] + 1e-9)
  const val = f => a => a.map(r => r[f]).filter(v => v != null)
  for (const [type] of TYPES) {
    const own = tips.filter(t => t.type === type), all = own.flatMap(t => t.rows), app = lim(val('app')(all)), nc = lim(val('nc')(all)), wid = lim(val('wid')(all))
    for (const t of own) {
      t.lim = { app, nc, wid: /MCNT/.test(type) ? lim(val('wid')(t.rows)) : wid }
      t.rows.forEach(r => { r.out = ['wid', 'app', 'nc'].filter(f => out(r[f], t.lim[f])) })
      const last = t.rows.slice(-5); t.recent = last.filter(r => r.out.length).length
      t.why = ['app', 'wid', 'nc'].filter(f => last.some(r => r.out.includes(f))); t.state = ![app, nc, t.lim.wid].some(Boolean) ? 'hold' : t.recent > 1 ? 'bad' : t.recent ? 'warn' : 'ok'
    }
  }

  // 측정 상세와 시계열: BSOXCMP 의 최근 14건. 6 × 6 Site, 중심부터 번호.
  const POS = []; for (let y = -3; y < 3; y++) for (let x = -3; x < 3; x++) POS.push([x, y])
  POS.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2 || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]))
  const PT = POS.map(([x, y], p) => ({ p, no: String(p + 1).padStart(4, '0'), x, y, bias: gauss() * .35 + ([23, 34].includes(p) ? 1.5 : 0) }))
  const grp = rows.filter(r => r.r === 0 && !r.none).slice(-14)
  const cut = grp.findIndex((r, i) => i && r.tip !== grp[i - 1].tip && i > 5)
  const G = grp.map((r, k) => {
    // 시계열은 Info 의 Start Time 을 씁니다. 목록의 세션 시각이 겹친 건은 여기서 풉니다.
    if (k && r.d === grp[k - 1].d && r.t <= grp[k - 1].t) { r.t = grp[k - 1].t + 27; r.noStart = false; r.when = `${day(r.d).md} ${hm(r.t)}` }
    const last = k === grp.length - 1, level = 41.2 + Math.sin(k * .9) * .35 + gauss() * .3 + (k >= (cut > 0 ? cut : 9) ? 2.1 : 0) + (k === 4 ? 4.4 : 0)
    if (last) { r.nc = 2; r.inv = 1 }
    const failed = last ? [30, 17] : [...new Set(Array.from({ length: r.nc }, () => Math.floor(rnd() * 36)))], inv = last ? [11] : Array.from({ length: r.inv }, () => Math.floor(rnd() * 36))
    const pts = PT.map(q => {
      const b = level + .13 * (q.x ** 2 + q.y ** 2) + q.bias + gauss() * .42 + (last && q.p === 27 ? 3.3 : 0), st = failed.includes(q.p) ? 'FAILED' : 'COMPLETED'
      return { p: q.p, st, valid: !inv.includes(q.p), v: st === 'FAILED' && q.p % 2 ? null : [+b.toFixed(2), +(b + 20.1 + gauss() * .5).toFixed(2)], app: 1 + Math.floor(rnd() * 3) }
    })
    r.pts = pts.filter(q => q.v).length; r.fl = 'DPRAT'
    const good = pts.filter(q => q.st === 'COMPLETED' && q.valid)
    const st = [0, 1].map(c => { const v = good.map(q => q.v[c]); return { mean: mean(v), sd: sd(v), min: Math.min(...v), max: Math.max(...v) } })
    return { k, row: r, pts, st, good: good.length, dur: k % 5 === 3 ? null : 420 + Math.round(rnd() * 160) }
  })
  return { rows, RECIPES, tips, TYPES, PT, G, ITEMS: ['Bottom_H (nm)', 'Top_H (nm)'], DAYS, day, hm, med, mean, sd, rsd: v => med(v.map(x => Math.abs(x - med(v)))) * 1.4826 || sd(v), lim }
})()
