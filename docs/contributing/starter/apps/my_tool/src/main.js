import './style.css'

// SKEWNONO 와 같은 출처이므로 사용자가 고른 테마를 그대로 따릅니다.
if (localStorage.getItem('nuxt-color-mode') === 'dark') document.documentElement.classList.add('dark')

// base 가 /ws/<slug>/ 이므로 API 주소도 같은 슬러그에서 만듭니다.
const slug = import.meta.env.BASE_URL.split('/')[2]

const status = document.getElementById('status')
const table = document.getElementById('items')

// Lucide loader-circle. 아이콘은 CDN 이 아니라 소스에 넣습니다.
const spinner = '<svg class="sk-spin" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>'

function cell(text, className) {
  const td = document.createElement('td')
  td.textContent = text
  if (className) td.className = className
  return td
}

async function load() {
  status.innerHTML = `${spinner} 불러오는 중입니다.`
  table.hidden = true
  try {
    const res = await fetch(`/api/${slug}/items?limit=5`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const { user_id: userId, items } = await res.json()
    document.getElementById('user').textContent = userId
    if (!items.length) {
      status.textContent = '표시할 항목이 없습니다.'
      return
    }
    table.querySelector('tbody').replaceChildren(...items.map((item) => {
      const tr = document.createElement('tr')
      tr.append(cell(item.id, 'num'), cell(item.name))
      return tr
    }))
    status.textContent = ''
    table.hidden = false
  } catch (err) {
    status.textContent = `데이터를 불러오지 못했습니다. (${err.message})`
  }
}

load()
