<template>
  <div class="max-w-4xl space-y-4">
    <AdminPageBar
      :loading="pending"
      @refresh="reload"
    >
      X-사번 차단 규칙과 예외 허용 목록, FTP 접속 개인 승인을 관리합니다.
    </AdminPageBar>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="차단 예외 목록을 불러오지 못했습니다."
      :description="loadError"
      :actions="[{ label: '다시 시도', onClick: () => refresh() }]"
    />

    <!-- Rule summary -->
    <section class="dashboard-surface flex items-start gap-3 rounded-(--sk-r-card) p-4">
      <UIcon
        name="i-lucide-info"
        class="mt-0.5 shrink-0 text-(--sk-ink-muted)"
      />
      <p class="sk-body leading-6">
        사번이
        <UBadge
          color="error"
          variant="subtle"
          size="sm"
        >
          {{ overview?.rule.blocked_prefix ?? 'X' }}
        </UBadge>
        로 시작하는 사용자는 기본적으로 모든 데이터 접근이 차단됩니다.
        아래 예외 목록에 등록된 사번만 정상적으로 이용할 수 있습니다.
      </p>
    </section>

    <!-- Add exception -->
    <section class="dashboard-surface rounded-(--sk-r-card) p-4">
      <h2 class="sk-title">
        예외 추가
      </h2>
      <form
        class="mt-2 flex gap-2"
        @submit.prevent="onAdd"
      >
        <UInput
          v-model="newId"
          size="sm"
          color="neutral"
          variant="subtle"
          icon="i-lucide-user-plus"
          placeholder="X로 시작하는 사번 (예: X123456)"
          class="w-64"
        />
        <UButton
          type="submit"
          size="sm"
          :loading="mutating"
          :disabled="!newId.trim()"
        >
          허용
        </UButton>
      </form>
      <p
        v-if="formError"
        class="mt-2 sk-meta text-(--sk-bad-ink)"
      >
        {{ formError }}
      </p>
    </section>

    <!-- Only from an answer: before one, "0" and "없습니다" would be a claim. -->
    <AppLoadingState
      v-if="pending && !overview"
      title="차단 예외 목록을 불러오는 중입니다."
    />
    <template v-if="overview">
      <!-- Exception list -->
      <section class="dashboard-surface rounded-(--sk-r-card) p-4">
        <h2 class="sk-title">
          허용된 사번
          <span class="ml-1 sk-meta tabular-nums">
            {{ exceptions.length }}
          </span>
        </h2>
        <p
          v-if="!exceptions.length"
          class="mt-2 sk-body"
        >
          아직 허용된 예외가 없습니다.
        </p>
        <ul
          v-else
          class="mt-2 divide-y divide-(--sk-border)"
        >
          <li
            v-for="row in exceptions"
            :key="row.user_id"
            class="flex items-center justify-between gap-3 py-2"
          >
            <div class="flex items-baseline gap-3">
              <span class="sk-value-num">
                {{ row.user_id }}
              </span>
              <span class="sk-meta">
                허용일 {{ formatTime(row.granted_at) }}
              </span>
            </div>
            <AdminConfirmButton
              label="제거"
              icon="i-lucide-user-minus"
              :title="`${row.user_id} 예외를 제거할까요?`"
              description="관리자가 아니면 이 사번의 모든 데이터 접근이 바로 차단됩니다."
              :loading="mutating"
              @confirm="onRemove(row.user_id)"
            />
          </li>
        </ul>
      </section>

      <!-- Recently denied -->
      <section class="dashboard-surface rounded-(--sk-r-card) p-4">
        <h2 class="sk-title">
          최근 차단된 접근 시도
          <span class="ml-1 sk-meta tabular-nums">
            {{ denied.length }}
          </span>
        </h2>
        <p class="mt-1 sk-meta">
          서버 재시작 전까지의 최근 50건입니다. "허용"을 누르면 바로 예외 목록에 추가됩니다.
        </p>
        <p
          v-if="!denied.length"
          class="mt-2 sk-body"
        >
          기록된 차단 시도가 없습니다.
        </p>
        <ul
          v-else
          class="mt-2 divide-y divide-(--sk-border)"
        >
          <li
            v-for="row in denied"
            :key="row.user_id"
            class="flex items-center justify-between gap-3 py-2"
          >
            <div class="flex items-baseline gap-3">
              <span class="sk-value-num">
                {{ row.user_id }}
              </span>
              <span class="sk-meta">
                마지막 시도 {{ formatTime(row.last_denied_at) }}
              </span>
            </div>
            <UButton
              size="xs"
              color="success"
              variant="soft"
              icon="i-lucide-user-check"
              :loading="mutating"
              @click="onAllow(row.user_id)"
            >
              허용
            </UButton>
          </li>
        </ul>
      </section>
    </template>

    <AdminToolFilesGrants />
  </div>
</template>

<script setup lang="ts">
import {
  useAccessControlApi,
  type AccessOverview
} from '~/composables/useAccessControlApi'
import { formatKoreanDateTime } from '~/utils/dateTime'
import { operationalDataErrorMessage } from '~/utils/operationalDataError'
import { TOOL_FILES_ADMIN_KEY } from '~/composables/useToolFilesApi'

useHead({ title: '접근 권한 | SKEWNONO' })

const { fetchOverview, addException, removeException } = useAccessControlApi()

const {
  data: overview,
  pending,
  error,
  refresh
} = useAsyncData<AccessOverview>('admin-access-overview', fetchOverview)

const loadError = computed(() =>
  error.value ? operationalDataErrorMessage(error.value, '잠시 후 다시 시도해 주세요.') : null
)

const exceptions = computed(() => overview.value?.exceptions ?? [])
const denied = computed(() => overview.value?.denied ?? [])

const newId = ref('')
const mutating = ref(false)
const formError = ref('')

const reload = () => Promise.all([refresh(), refreshNuxtData(TOOL_FILES_ADMIN_KEY)])

const runMutation = async (action: () => Promise<unknown>) => {
  mutating.value = true
  formError.value = ''
  try {
    await action()
    await refresh()
    return true
  } catch (err) {
    const data = (err as { data?: { error?: { message?: string } } }).data
    formError.value = data?.error?.message ?? '요청을 처리하지 못했습니다.'
    return false
  } finally {
    mutating.value = false
  }
}

const onAdd = async () => {
  const id = newId.value.trim()
  if (!id) return
  if (await runMutation(() => addException(id))) newId.value = ''
}

const onAllow = (userId: string) => runMutation(() => addException(userId))

const onRemove = (userId: string) => runMutation(() => removeException(userId))

const formatTime = (value: string | null) => formatKoreanDateTime(value)
</script>
