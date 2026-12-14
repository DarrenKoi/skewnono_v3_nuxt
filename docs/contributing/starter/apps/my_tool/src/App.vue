<script setup>
import { onMounted, ref } from 'vue'

// base 가 /ws/<slug>/ 이므로 API 주소도 같은 슬러그에서 만듭니다.
const slug = import.meta.env.BASE_URL.split('/')[2]

const userId = ref('-')
const items = ref([])
const state = ref('loading') // loading | ready | empty | error
const error = ref('')

async function load() {
  state.value = 'loading'
  try {
    const res = await fetch(`/api/${slug}/items?limit=5`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = await res.json()
    userId.value = body.user_id
    items.value = body.items
    state.value = body.items.length ? 'ready' : 'empty'
  } catch (err) {
    error.value = err.message
    state.value = 'error'
  }
}

onMounted(load)
</script>

<template>
  <main class="sk-page">
    <header style="display: flex; align-items: center; gap: 12px;">
      <span class="sk-eyebrow">WORKSPACE</span>
      <h1 class="sk-page-title">
        작업 공간 이름
      </h1>
      <a
        class="sk-btn"
        href="/"
        style="margin-left: auto;"
      >SKEWNONO로 돌아가기</a>
    </header>

    <section class="dashboard-surface">
      <p class="sk-meta">
        요청한 사용자 <span class="sk-value-num">{{ userId }}</span>
      </p>

      <p
        v-if="state === 'loading'"
        class="sk-status-line"
        role="status"
      >
        <!-- Lucide loader-circle. 아이콘은 CDN 이 아니라 소스에 넣습니다. -->
        <svg
          class="sk-spin"
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        ><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
        불러오는 중입니다.
      </p>
      <p
        v-else-if="state === 'empty'"
        class="sk-status-line"
        role="status"
      >
        표시할 항목이 없습니다.
      </p>
      <p
        v-else-if="state === 'error'"
        class="sk-status-line"
        role="alert"
      >
        데이터를 불러오지 못했습니다. ({{ error }})
      </p>
      <table
        v-else
        class="sk-table"
      >
        <thead>
          <tr>
            <th style="text-align: right;">
              ID
            </th>
            <th>이름</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="item in items"
            :key="item.id"
          >
            <td class="num">
              {{ item.id }}
            </td>
            <td>{{ item.name }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </main>
</template>
