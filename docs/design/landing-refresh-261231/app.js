/* 뷰어: 탭, 바꿔 보기, 누르면 가는 주소 */
{
const $ = (s, r = document) => r.querySelector(s)
let view = 'sum', last = ''
const letter = k => k.length === 1 ? k.toUpperCase() + '. ' : ''
const fit = () => { const st = $('#stage'); if (st) { const c = st.firstElementChild, k = Math.min(1, st.clientWidth / 1920); c.style.transform = `scale(${k})`; st.style.height = c.offsetHeight * k + 'px' } document.querySelectorAll('.gal .th').forEach(t => { if (t.firstElementChild) { const k = t.clientWidth / 1300; t.firstElementChild.style.transform = `translateX(${-310 * k}px) scale(${k})` } }) }
const press = (key, list) => list.map(([v, l]) => `<button type="button" data-a="${key}:${v}" aria-pressed="${String(S[key]) === String(v)}">${l}</button>`).join('')
const table = (head, rows) => `<div class="tw"><table class="s"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r.pick ? 'pick' : ''}">${(r.c ?? r).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`

/* 요약 */
const sum = () => `<div class="doc"><div>
  <h2>추천: A 서비스 카드에 C 의 고정한 바로 가기 한 줄을 더하고, 상태는 한 줄 요약과 상태 페이지로 합칩니다</h2>
  <p>Codex 와 따로 검토했고 1순위 A, 2순위 C 로 의견이 같았습니다. 아래 그림을 누르면 1920×1080 크기로 열리고, 서비스 수와 장애 상황을 바꿔 볼 수 있습니다.</p>
  <div class="gal">${Object.entries(V).map(([k, v]) => `<a href="#${k}"><div class="th" inert>${v[2]()}</div><b>${letter(k)}${v[0]}</b>${k === 'a' ? ' <span class="tag warn">추천</span>' : ''}<br><span class="mut">${v[1]}</span></a>`).join('')}</div>
  <h2>물어보신 세 가지</h2>
  ${table(['질문', '답'], [
    ['1. 새 항목은 어떤 UI 로 추가하나', '서비스 하나가 카드 하나입니다. <b>계측</b>(E-Beam, AFM, Thickness)과 <b>운영 도구</b>(Foup Manager, File Manager) 두 묶음으로 나눕니다. 담당자는 등록 파일에 이름, 설명, 아이콘, 묶음, 주소만 적고 화면은 건드리지 않습니다. <a href="#add">서비스 추가</a> 탭에서 직접 적어 볼 수 있습니다.'],
    ['2. 두 가지 상태를 어떻게 합치나', '<b>둘 다 합니다.</b> 랜딩에는 한 줄(저장소 판정, E-Beam 연결 대수, AFM 조회 대수)만 두고, 누르면 펼쳐집니다. 자세한 것은 <a href="#status">시스템 상태 페이지</a> 하나로 모으고 지금의 미연결 장비 화면도 그 안의 탭이 됩니다. 장비 몇 대가 끊긴 것은 서비스 장애가 아니므로 경고색을 쓰지 않습니다.'],
    ['3. 기존 카드를 어떻게 줄이나', '카드 규격을 둘로 정합니다. 장비를 고르는 서비스는 192px, 링크 하나인 서비스는 88px 입니다. E-Beam 은 네 계열을 2×2 로 접고 FAB 선택을 카드 안으로 가져옵니다. 셋째 서비스가 들어올 때 2열에서 3열로 한 번 바뀌고, 그 뒤로는 E-Beam 과 AFM 의 크기와 자리가 그대로입니다.']])}
  <h2>시안 비교</h2>
  ${table(['시안', '화면 높이 2 / 5 / 12개', 'CD-SEM Recipe 검색까지', '새 서비스까지', '새로 필요한 것'], MEASURE)}
  <p class="mut" style="margin-top:10px">높이는 이 시안을 브라우저에서 잰 값이고, 1080px 까지가 첫 화면입니다. 지금 앱은 클릭 두 번입니다.</p>
  <h2>정해 주시면 되는 것</h2>
  ${table(['결정', '추천'], [
    ['어느 시안으로 만들까요', 'A. 고정한 바로 가기는 A 를 써 본 뒤 붙여도 늦지 않습니다'],
    ['묶음 이름', '계측, 운영 도구. 담당자가 새 묶음을 마음대로 만들지 않게 두 개로 시작합니다'],
    ['미연결 장비 화면', '시스템 상태 페이지의 탭으로 옮기고 옛 주소는 그 탭으로 보냅니다']])}
</div></div>`

/* 서비스 추가 */
const ICO = ['package', 'folder-open', 'layers', 'scan-line', 'ruler', 'calendar', 'archive', 'book-open', 'file-text', 'gauge', 'boxes', 'wrench']
const mine = () => ({ id: 'my_tool', name: S.reg.name || '이름', icon: S.reg.icon, grp: S.reg.grp, desc: S.reg.desc || '한 줄 설명', own: '담당 팀', how: '통합형' })
const json = () => JSON.stringify({ category: S.reg.grp, label: S.reg.name, description: S.reg.desc, icon: S.reg.icon, url: '/ws/my_tool/index.html' }, null, 2)
const forms = () => { const s = mine(); return [['A. 서비스 카드', `<div style="width:394px;max-width:100%;display:grid;grid-auto-rows:88px">${cardA(s)}</div>`], ['B. 목록표의 한 행', `<div class="card scr"><table class="tb"><tbody>${rowB(s)}</tbody></table></div>`], ['C. 타일', `<div style="width:192px">${tileC(s)}</div>`], ['D. 왼쪽 목록의 한 줄', `<div class="card rail" style="width:280px">${railD(s)}</div>`]].map(([l, h]) => `<div class="ex" inert><span class="lab">${l}</span>${h}</div>`).join('') }
const add = () => `<div class="doc"><div>
  <h2>서비스 하나를 추가하는 일은 등록 파일 하나입니다</h2>
  <p>왼쪽을 고치면 등록 파일과 각 시안에서의 모습이 함께 바뀝니다. 지금은 <code>category</code>, <code>label</code>, <code>url</code> 세 개만 읽습니다. <code>description</code> 과 <code>icon</code> 은 새 랜딩과 함께 추가할 항목입니다.</p>
  <div class="reg"><div>
    <label for="r-grp">묶음 (category)<select id="r-grp" data-r="grp">${[ME, OP].map(g => `<option ${g === S.reg.grp ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
    <label for="r-name">이름 (label)<input id="r-name" data-r="name" maxlength="28" value="${esc(S.reg.name)}"></label>
    <label for="r-desc">한 줄 설명 (description)<input id="r-desc" data-r="desc" maxlength="40" value="${esc(S.reg.desc)}"></label>
    <label for="r-icon">아이콘 (icon)<select id="r-icon" data-r="icon">${ICO.map(i => `<option ${i === S.reg.icon ? 'selected' : ''}>${i}</option>`).join('')}</select></label>
    <span class="lab">apps/my_tool/workspace.json</span><pre id="r-json">${esc(json())}</pre>
  </div><div id="r-forms">${forms()}</div></div>
  <h2>담당자가 만드는 것과 SKEWNONO 가 해 주는 것</h2>
  ${table(['담당자', 'SKEWNONO'], [['<code>apps/&lt;slug&gt;/workspace.json</code>', '카드, 주소(<code>foup_manager</code> 는 <code>/foup-manager</code>), 기존 화면과의 이름 충돌 검사'], ['<code>apps/&lt;slug&gt;/src/</code> 화면', '빌드 결과를 함께 배포'], ['<code>backend/contrib/&lt;slug&gt;/</code> API (필요할 때만)', '자동 등록, 사용자 확인, 요청 제한, 오류 응답']])}
  <p class="mut" style="margin-top:10px">파일 구조와 절차는 저장소의 <code>docs/contributing/template-structure.md</code> 에 있습니다.</p>
</div></div>`

const mock = () => { const v = V[view], body = v ? v[2]() : `<img src="current/landing-${S.dark ? 'dark' : 'light'}.webp" alt="현재 랜딩 페이지" width="1920" height="1080">`
  return `<div class="vhead"><h1>${v ? letter(view) + v[0] : '현재 랜딩 페이지'}</h1><p>${v ? v[1] : '상태가 두 곳에 나뉘어 있고, 장비 수가 카드와 System Status 에 두 번 나옵니다. 새 묶음이 생길 때마다 같은 크기의 큰 카드가 한 장 붙습니다.'}</p></div>
  ${v ? `<div class="vset">${view === 'status' ? '' : `<div>서비스 수 ${press('n', [[2, '지금 2개'], [5, '곧 5개'], [12, '나중 12개']])}</div>`}<div>상황 ${press('st', [['ok', '정상'], ['os', '측정 이력 저장소 끊김'], ['hv', 'HV-SEM 전체 끊김'], ['unk', '확인 실패']])}</div>${view === 'a' ? `<div>고정한 바로 가기 ${press('pin', [[0, '숨김'], [1, '보임']])}</div>` : ''}</div>` : ''}
  <div class="stage" id="stage">${body}</div>
  ${v ? `<div class="vgo" aria-live="polite"><span>누르면 가는 곳</span><span id="go">${last ? `<code>${esc(last)}</code>` : '시안의 카드나 링크를 눌러 보세요'}</span></div><div class="vnotes">${['먼저 답하는 질문', '좋아지는 것', '조심할 것', '구현'].map((h, i) => `<div><h2>${h}</h2><ul>${v[3][i].map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div>` : ''}` }

const draw = () => {
  document.documentElement.classList.toggle('dark', S.dark)
  $('#vtheme').textContent = S.dark ? '라이트로 보기' : '다크로 보기'
  $('#vtabs').innerHTML = [['sum', '요약'], ['now', '현재'], ...Object.entries(V).map(([k, v]) => [k, letter(k) + v[0]]), ['add', '서비스 추가']].map(([k, l]) => `<a href="#${k}" ${k === view ? 'aria-current="page"' : ''}>${l}</a>`).join('')
  const act = document.activeElement?.id, pos = document.activeElement?.selectionStart
  $('#view').innerHTML = view === 'sum' ? sum() : view === 'add' ? add() : mock()
  if (act === 'q' && $('#q')) { $('#q').focus({ preventScroll: true }); $('#q').setSelectionRange(pos, pos) }
  fit()
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-a], [data-go], [data-hash]')
  if (!t) { if (S.pop && !e.target.closest('.pop')) { S.pop = ''; draw() } return }
  if (t.dataset.hash) { S.pop = ''; location.hash = t.dataset.hash; return }
  if (t.dataset.go) { last = t.dataset.go; const g = $('#go'); if (g) g.innerHTML = `<code>${esc(last)}</code>`; return }
  const [k, v] = t.dataset.a.split(':')
  if (k === 'pop') S.pop = S.pop === v ? '' : v
  else if (k === 'fab') S.fabs = !S.fabs.includes(v) ? [...S.fabs, v] : S.fabs.length > 1 ? S.fabs.filter(f => f !== v) : S.fabs // 하나는 남깁니다
  else { S[k] = ['n', 'pin'].includes(k) ? +v : v; if (k !== 'tab') S.pop = ''; if (k === 'n' && !svcs().some(s => s.id === S.sel)) S.sel = 'ebeam' }
  const key = t.dataset.a; draw(); $(`[data-a="${key}"]`)?.focus({ preventScroll: true })
})
let ime = false
const typed = t => { if (t.dataset.i) { S[t.dataset.i] = t.value; draw() } else if (t.dataset.r) { S.reg[t.dataset.r] = t.value; $('#r-json').textContent = json(); $('#r-forms').innerHTML = forms() } }
document.addEventListener('compositionstart', () => { ime = true })
document.addEventListener('compositionend', e => { ime = false; typed(e.target) })
document.addEventListener('input', e => { if (!ime) typed(e.target) })
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.pop) { S.pop = ''; draw() } })
$('#vtheme').addEventListener('click', () => { S.dark = !S.dark; draw() })
addEventListener('resize', fit)
const route = () => { const h = location.hash.slice(1); view = V[h] || ['now', 'add'].includes(h) ? h : 'sum'; S.pop = ''; last = ''; draw(); scrollTo(0, 0) }
addEventListener('hashchange', route); document.fonts?.ready.then(fit)
S.dark = document.documentElement.dataset.theme === 'dark'
route()
}
