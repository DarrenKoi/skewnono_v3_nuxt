<script setup lang="ts">
import { BOARD_CATEGORIES, useBoardApi, type BoardCategory } from '~/composables/useBoardApi'

// 게시판: what users want fixed and what they want to share. The server decides which posts
// this caller may see; the whole visible list comes in one answer, so search and sort run here.
// ponytail: no paging. Page on the server once the list passes a few thousand posts.
const { fetchPosts } = useBoardApi()
const { data, error, refresh } = useAsyncData('board-posts', fetchPosts)

// useState, so coming back from a post finds the list as it was left.
const view = useState('board-view', () => ({
  category: null as BoardCategory | null,
  privateOnly: false,
  sort: 'recent',
  query: ''
}))

const posts = computed(() => data.value?.posts ?? [])
const privateCount = computed(() => posts.value.filter(p => p.private_by).length)
const countOf = (category: BoardCategory) => posts.value.filter(p => p.category === category).length

const rows = computed(() => {
  const { category, privateOnly, sort, query } = view.value
  const needle = query.trim().toLowerCase()
  const shown = posts.value.filter(p =>
    (!category || p.category === category)
    && (!privateOnly || p.private_by)
    && `${p.title}\n${p.body}\n${p.author_name}`.toLowerCase().includes(needle)
  )
  // The list arrives newest first and the sort is stable, so ties stay newest first.
  return sort === 'liked' ? shown.sort((a, b) => b.like_count - a.like_count) : shown
})

const resetFilters = () => {
  view.value = { ...view.value, category: null, privateOnly: false, query: '' }
}

const writing = ref(false)
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 pb-14 sm:px-12">
    <div class="flex flex-wrap items-end justify-between gap-6 pt-6">
      <div class="min-w-0">
        <h1 class="sk-page-title">
          게시판
        </h1>
        <p class="mt-2 sk-body text-(--sk-ink-muted)">
          불편한 점이나 건의, 함께 알면 좋은 정보를 올려 주세요.
        </p>
      </div>
      <UButton
        v-if="data?.can_write"
        color="primary"
        icon="i-lucide-pencil"
        label="글쓰기"
        @click="writing = true"
      />
    </div>

    <p
      v-if="data && !data.can_write"
      class="mt-4 sk-meta"
    >
      글·댓글·추천은 회사 계정으로 확인된 사용자만 남길 수 있습니다. 지금은 읽기만 할 수 있습니다.
    </p>

    <AppLoadingState
      v-if="!data && !error"
      class="mt-5"
      title="글을 불러오는 중입니다."
    />
    <UAlert
      v-else-if="error"
      class="mt-5"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="글을 불러오지 못했습니다."
      :actions="[{ label: '다시 시도', onClick: () => refresh() }]"
    />
    <AppEmptyState
      v-else-if="posts.length === 0"
      class="mt-5"
      title="아직 올라온 글이 없습니다."
    />

    <template v-else>
      <div class="mt-5 flex flex-wrap items-center gap-2">
        <UInput
          v-model="view.query"
          type="search"
          icon="i-lucide-search"
          placeholder="제목·내용·작성자 검색"
          aria-label="제목·내용·작성자 검색"
          class="w-[260px] flex-none"
        />
        <div
          role="group"
          aria-label="분류 필터"
          class="flex gap-1"
        >
          <SkChip
            label="전체"
            :count="posts.length"
            :active="view.category === null"
            @click="view.category = null"
          />
          <SkChip
            v-for="c in BOARD_CATEGORIES"
            :key="c.value"
            :label="c.label"
            :count="countOf(c.value)"
            :active="view.category === c.value"
            @click="view.category = c.value"
          />
        </div>
        <SkChip
          v-if="privateCount > 0 || view.privateOnly"
          label="비공개만"
          icon="i-lucide-lock"
          :count="privateCount"
          :active="view.privateOnly"
          @click="view.privateOnly = !view.privateOnly"
        />
        <span class="flex-1" />
        <SkSegmentedToggle
          v-model="view.sort"
          label="정렬"
          :items="[{ label: '최신순', value: 'recent' }, { label: '추천순', value: 'liked' }]"
        />
      </div>

      <ul
        v-if="rows.length"
        class="dashboard-surface mt-3 divide-y divide-(--sk-border-soft) overflow-hidden rounded-(--sk-r-card)"
      >
        <li
          v-for="post in rows"
          :key="post.id"
        >
          <NuxtLink
            :to="`/board/${post.id}`"
            :aria-labelledby="`board-title-${post.id}`"
            class="flex items-center gap-5 px-5 py-3.5 transition-colors duration-200 hover:bg-(--sk-muted-surface)"
          >
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-2">
                <BoardPostTags :post="post" />
                <span
                  :id="`board-title-${post.id}`"
                  class="truncate text-[15px] font-medium text-(--sk-ink)"
                >{{ post.title }}</span>
              </span>
              <span class="mt-1 block truncate sk-body text-(--sk-ink-muted)">{{ post.body }}</span>
              <BoardByline
                class="mt-1"
                :name="post.author_name"
                :dept="post.author_dept"
                :by-admin="post.by_admin"
                :at="post.created_at"
              />
            </span>
            <span
              class="board-count"
              :class="post.liked ? 'text-(--sk-brand-ink)' : 'text-(--sk-ink-muted)'"
            >
              <UIcon
                name="i-lucide-thumbs-up"
                class="h-4 w-4"
              />
              <span class="sr-only">추천</span>{{ post.like_count }}
            </span>
            <span class="board-count text-(--sk-ink-muted)">
              <UIcon
                name="i-lucide-message-circle"
                class="h-4 w-4"
              />
              <span class="sr-only">댓글</span>{{ post.comment_count }}
            </span>
          </NuxtLink>
        </li>
      </ul>
      <div
        v-else
        class="dashboard-surface mt-3 rounded-(--sk-r-card) px-4 py-14 text-center"
      >
        <p class="sk-body text-(--sk-ink-muted)">
          조건에 맞는 글이 없습니다.
        </p>
        <UButton
          class="mt-3"
          color="neutral"
          variant="outline"
          size="sm"
          label="필터 지우기"
          @click="resetFilters"
        />
      </div>
    </template>

    <BoardPostModal
      v-model:open="writing"
      @saved="id => navigateTo(`/board/${id}`)"
    />
  </div>
</template>

<style scoped>
.board-count {
  display: inline-flex;
  width: 44px;
  flex: none;
  align-items: center;
  gap: 5px;
  font-family: var(--font-mono);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
</style>
