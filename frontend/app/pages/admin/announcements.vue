<template>
  <div class="max-w-4xl space-y-4">
    <AdminPageBar
      :loading="pending"
      @refresh="() => refresh()"
    >
      올린 공지는 다음 화면 로드부터 모든 사용자에게 표시됩니다. 긴급은 모든 화면에, 안내와 주의는 랜딩 페이지에만 뜹니다.
    </AdminPageBar>

    <!-- New announcement -->
    <section class="dashboard-surface rounded-(--sk-r-card) p-4">
      <h2 class="sk-title">
        새 공지
      </h2>
      <form
        class="mt-2 space-y-2"
        @submit.prevent="onAdd"
      >
        <div class="flex gap-2">
          <USelect
            v-model="draft.level"
            size="sm"
            color="neutral"
            variant="subtle"
            :items="levelOptions"
            class="w-28"
          />
          <UInput
            v-model="draft.title"
            size="sm"
            color="neutral"
            variant="subtle"
            placeholder="제목 (필수)"
            :maxlength="200"
            class="flex-1"
          />
        </div>
        <UTextarea
          v-model="draft.body"
          size="sm"
          color="neutral"
          variant="subtle"
          placeholder="내용"
          :maxlength="2000"
          :rows="3"
          autoresize
          class="w-full"
        />
        <div class="flex flex-wrap items-center gap-3">
          <label class="flex items-center gap-2 sk-meta">
            시작
            <UInput
              v-model="draft.starts_at"
              type="datetime-local"
              size="xs"
              color="neutral"
              variant="subtle"
            />
          </label>
          <label class="flex items-center gap-2 sk-meta">
            종료
            <UInput
              v-model="draft.ends_at"
              type="datetime-local"
              size="xs"
              color="neutral"
              variant="subtle"
            />
          </label>
          <UCheckbox
            v-model="draft.dismissible"
            label="사용자가 닫을 수 있음"
          />
          <UButton
            type="submit"
            size="sm"
            class="ml-auto"
            icon="i-lucide-send"
            :loading="mutating"
            :disabled="!draft.title.trim()"
          >
            올리기
          </UButton>
        </div>
        <p class="sk-meta">
          시작·종료는 비워 두면 제한이 없습니다. 닫은 배너는 그 사용자의 브라우저에서 다시 뜨지 않습니다.
        </p>
      </form>
      <p
        v-if="formError"
        class="mt-2 sk-meta text-(--sk-bad-ink)"
      >
        {{ formError }}
      </p>
    </section>

    <!-- Stored announcements -->
    <section class="dashboard-surface rounded-(--sk-r-card) p-4">
      <h2 class="sk-title">
        등록된 공지
        <span
          v-if="data"
          class="ml-1 sk-meta tabular-nums"
        >
          {{ rows.length }}
        </span>
      </h2>
      <p
        v-if="error"
        class="mt-2 sk-body text-(--sk-bad-ink)"
      >
        공지 목록을 불러오지 못했습니다. 새로고침으로 다시 시도해 주세요.
      </p>
      <AppLoadingState
        v-else-if="!data"
        variant="inline"
        title="공지 목록을 불러오는 중입니다."
      />
      <p
        v-else-if="!rows.length"
        class="mt-2 sk-body"
      >
        등록된 공지가 없습니다.
      </p>
      <ul
        v-else
        class="mt-2 divide-y divide-(--sk-border)"
      >
        <li
          v-for="row in rows"
          :key="row.id"
          class="flex items-start justify-between gap-3 py-2"
        >
          <div class="min-w-0 space-y-0.5">
            <div class="flex items-center gap-2">
              <UBadge
                :color="colorFor(row.level)"
                variant="subtle"
                size="sm"
              >
                {{ levelLabel[row.level] }}
              </UBadge>
              <span class="sk-body font-medium">{{ row.title }}</span>
            </div>
            <p
              v-if="row.body"
              class="sk-meta whitespace-pre-line"
            >
              {{ row.body }}
            </p>
            <p class="sk-meta">
              {{ windowText(row) }} · {{ row.dismissible ? '닫기 가능' : '닫기 불가' }}
            </p>
          </div>
          <AdminConfirmButton
            label="삭제"
            icon="i-lucide-trash-2"
            :title="`'${row.title}' 공지를 삭제할까요?`"
            description="삭제한 공지는 되돌릴 수 없습니다."
            :loading="mutating"
            @confirm="onRemove(row.id)"
          />
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import {
  ANNOUNCEMENTS_CACHE_KEY,
  useAnnouncementsAdminApi,
  type Announcement,
  type AnnouncementDraft,
  type AnnouncementLevel
} from '~/composables/useAnnouncementsApi'

useHead({ title: '배너 공지 | SKEWNONO' })

const { fetchAll, add, remove } = useAnnouncementsAdminApi()

const { data, pending, error, refresh } = useAsyncData<Announcement[]>('admin-announcements', fetchAll)
const rows = computed(() => data.value ?? [])

const levelLabel: Record<AnnouncementLevel, string> = { info: '안내', warning: '주의', critical: '긴급' }
const levelOptions = (Object.keys(levelLabel) as AnnouncementLevel[]).map(value => ({ value, label: levelLabel[value] }))

const emptyDraft = (): AnnouncementDraft => ({ level: 'info', title: '', body: '', dismissible: true, starts_at: '', ends_at: '' })
const draft = ref(emptyDraft())
const mutating = ref(false)
const formError = ref('')

// The admin list and the live banner both change on every write.
const runMutation = async (action: () => Promise<unknown>) => {
  mutating.value = true
  formError.value = ''
  try {
    await action()
    await Promise.all([refresh(), refreshNuxtData(ANNOUNCEMENTS_CACHE_KEY)])
    return true
  } catch (err) {
    const body = (err as { data?: { error?: { message?: string } } }).data
    formError.value = body?.error?.message ?? '요청을 처리하지 못했습니다.'
    return false
  } finally {
    mutating.value = false
  }
}

const onAdd = async () => {
  if (await runMutation(() => add(draft.value))) draft.value = emptyDraft()
}
const onRemove = (id: string) => runMutation(() => remove(id))

const colorFor = (level: AnnouncementLevel) =>
  level === 'critical' ? 'error' : level === 'warning' ? 'warning' : 'info'

// Bounds are naive KST wall-clock strings (datetime-local), shown as typed.
const windowText = (row: Announcement) => {
  const fmt = (v?: string) => v?.replace('T', ' ').slice(0, 16)
  if (!row.starts_at && !row.ends_at) return '기간 제한 없음'
  return `${fmt(row.starts_at) ?? '지금'} ~ ${fmt(row.ends_at) ?? '계속'}`
}
</script>
