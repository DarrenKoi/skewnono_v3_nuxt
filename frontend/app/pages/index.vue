<script setup lang="ts">
import { workspaceGroups } from '~/utils/office/workspace'

definePageMeta({
  layout: 'hub'
})

const categories = workspaceGroups(useRouter().getRoutes())
const { toolTypes } = useToolData()
// The AFM card follows the AFM_ENABLED switch — see useAfmAvailability.ts.
const afmEnabled = useAfmEnabled()
const { fabs, setFabs, toolTypeHref } = useNavigation()

const { data: semRows } = await useSemList()
const { data: healthData, error: healthError } = useBackendHealth()

// Plain string items: the model is then a string[] of fab names, which is exactly
// what setFabs() takes — no value-key mapping, and the item slots get the name itself.
const fabOptions = computed(() => extractFabNames(semRows.value ?? []))

// Multi-select. setFabs canonicalizes (uppercase, deduped, order preserved), and
// fabs[0] stays the primary fab that single-fab consumers read as `fab`.
const selectedFabs = computed<string[]>({
  get: () => [...fabs.value],
  set: value => setFabs(value)
})

const rowsByToolType = computed(() => {
  const groups = new Map<string, typeof semRows.value>()
  for (const tool of toolTypes) {
    groups.set(tool.id, [])
  }

  for (const row of semRows.value ?? []) {
    const toolType = classifyToolType(row.eqp_model_cd)
    if (!toolType) continue
    groups.get(toolType)?.push(row)
  }

  return groups
})

const ebeamTools = computed(() => {
  return toolTypes.map(tool => ({
    ...tool,
    count: rowsByToolType.value.get(tool.id)?.length ?? tool.count
  }))
})

// Not awaited: the landing page must not wait on AFM. A catalog tool counts
// when the server lists it, so a failed read shows 0 of them.
const { fabs: afmFabs } = useAfmToolData()
const { data: afmTools, status: afmToolsStatus } = useAfmDetailApi().useAfmTools()

const systemStatus = computed(() => {
  const statuses: { id: string, label: string, online: number, total: number, hint?: string }[] = ebeamTools.value
    .filter(tool => tool.enabled)
    .map((tool) => {
      const rows = rowsByToolType.value.get(tool.id) ?? []

      return {
        id: tool.id as string,
        label: tool.label,
        online: rows.filter(row => row.available === 'On').length,
        total: rows.length
      }
    })

  // Left out while the answer is on its way, so it never flashes 0/3.
  if (afmEnabled && afmToolsStatus.value !== 'pending' && afmToolsStatus.value !== 'idle') {
    const readable = new Set((afmTools.value ?? []).map(tool => tool.id.toLowerCase()))
    const catalog = afmFabs.flatMap(fab => fab.tools)
    statuses.push({
      id: 'afm',
      // Not the e-beam rows' 가동 대수: this counts tools whose data can be read.
      label: 'AFM',
      hint: '가동 대수가 아니라 데이터를 조회할 수 있는 AFM 장비 수입니다.',
      online: catalog.filter(tool => readable.has(tool.id)).length,
      total: catalog.length
    })
  }

  return statuses
})
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-6">
    <section class="dashboard-surface rounded-3xl p-6 md:p-8">
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div>
          <HomeSlogan />
          <p class="sk-meta mt-3">
            측정 데이터 검색, 분석, 상태 확인을 한 곳에서 — <span class="font-medium text-(--sk-ink-muted)">Metrology Workspace</span>
          </p>
          <div class="mt-5 flex items-center gap-2.5">
            <label
              for="landing-fab-select"
              class="shrink-0 text-xs font-semibold uppercase tracking-[0.14em] text-(--sk-ink-muted)"
            >
              FAB 선택
            </label>
            <!-- Checkbox multi-select, same pattern as hardware/CompareToolPicker:
                 leading checkbox, default trailing check hidden. The fab list is short,
                 so the search input is off. -->
            <USelectMenu
              id="landing-fab-select"
              v-model="selectedFabs"
              multiple
              class="w-48"
              size="md"
              color="neutral"
              variant="subtle"
              icon="i-lucide-factory"
              placeholder="R3 (기본)"
              :items="fabOptions"
              :search-input="false"
              :ui="{ itemTrailingIcon: 'hidden' }"
            >
              <template #item-leading="{ item }">
                <AppSelectCheck :checked="selectedFabs.includes(item)" />
              </template>
            </USelectMenu>
          </div>
        </div>
        <!-- 상태 카드와 반출 고지를 같은 폭의 한 쌍으로 묶어 오른쪽에 둡니다.
             카드 높이는 grid 가 맞춰 주므로 각 카드는 stretch 만 하면 됩니다. -->
        <div class="grid gap-4 sm:grid-cols-2 lg:w-[600px] lg:shrink-0">
          <HomeBackendHealthCard
            :services="healthData?.services ?? []"
            :error="!!healthError"
          />
          <!-- 전사 반출 금지 고지. 개별 페이지가 아니라 진입점에 두어, 어떤 탭으로
               들어가든 한 번은 읽고 지나가게 합니다. -->
          <!-- BackendHealthCard 의 카드 · 제목 · 구분선 스타일을 그대로 따릅니다. -->
          <div
            class="flex flex-col gap-2 rounded-xl border border-(--sk-border) bg-(--sk-muted-surface) px-3.5 py-3"
          >
            <div class="flex items-center gap-1.5 border-b border-(--sk-border-soft) pb-1.5">
              <UIcon
                name="i-lucide-triangle-alert"
                class="size-3.5 shrink-0 text-(--sk-warn-ink)"
              />
              <span class="text-xs font-bold uppercase tracking-[0.2em] text-(--sk-ink-subtle)">데이터 반출 금지</span>
            </div>
            <p class="sk-meta flex flex-1 flex-col items-center justify-center gap-1 text-center leading-relaxed">
              <span>스큐노노에서 볼 수 있는 모든 데이터의 사외 반출을 엄격히 금지합니다.</span>
              <span>반출 시 담당 MI팀 승인이 필요합니다.</span>
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Category Cards -->
    <div
      class="grid gap-6"
      :class="afmEnabled || categories.size ? 'md:grid-cols-2' : 'md:grid-cols-1'"
    >
      <!-- E-Beam Metrology Card -->
      <UCard
        class="dashboard-surface rounded-3xl"
        :ui="{
          body: 'p-6'
        }"
      >
        <div class="flex items-start justify-between mb-4">
          <h2 class="text-xl font-semibold">
            E-Beam Metrology
          </h2>
          <UIcon
            name="i-lucide-microscope"
            class="w-6 h-6 text-zinc-700 dark:text-zinc-300"
          />
        </div>

        <nav class="space-y-2">
          <template
            v-for="tool in ebeamTools"
            :key="tool.id"
          >
            <NuxtLink
              v-if="tool.enabled"
              :to="toolTypeHref(tool.id)"
              class="flex items-center justify-between p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors group"
            >
              <span class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-arrow-right"
                  class="w-4 h-4 text-(--sk-ink-muted) group-hover:text-zinc-800 dark:group-hover:text-zinc-200 transition-colors"
                />
                <span class="font-medium">
                  {{ tool.label }}
                </span>
              </span>
              <UBadge
                :label="String(tool.count)"
                color="neutral"
                variant="subtle"
              />
            </NuxtLink>
            <div
              v-else
              :aria-disabled="true"
              class="flex items-center justify-between p-3 rounded-xl text-(--sk-ink-muted) cursor-not-allowed"
            >
              <span class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-construction"
                  class="w-4 h-4"
                />
                <span class="font-medium">
                  {{ tool.label }}
                </span>
              </span>
              <span class="flex items-center gap-1.5">
                <UBadge
                  :label="String(tool.count)"
                  color="neutral"
                  variant="subtle"
                />
                <UBadge
                  label="개발 예정"
                  color="neutral"
                  variant="soft"
                />
              </span>
            </div>
          </template>
        </nav>
      </UCard>

      <!-- AFM Metrology Card -->
      <UCard
        v-if="afmEnabled"
        class="dashboard-surface rounded-3xl"
        :ui="{
          body: 'p-6'
        }"
      >
        <div class="flex items-start justify-between mb-4">
          <h2 class="text-xl font-semibold">
            AFM Metrology
          </h2>
          <UIcon
            name="i-lucide-activity"
            class="w-6 h-6 text-zinc-700 dark:text-zinc-300"
          />
        </div>

        <AfmToolList />
      </UCard>

      <UCard
        v-for="[category, links] in categories"
        :key="category"
        class="dashboard-surface rounded-3xl min-w-0"
        :ui="{ body: 'p-6' }"
      >
        <div class="flex items-start justify-between gap-2 mb-4">
          <h2 class="text-xl font-semibold wrap-anywhere">
            {{ category }}
          </h2>
          <UIcon
            name="i-lucide-panels-top-left"
            class="w-6 h-6 shrink-0 text-zinc-700 dark:text-zinc-300"
          />
        </div>
        <nav
          :aria-label="category"
          class="space-y-2"
        >
          <NuxtLink
            v-for="link in links"
            :key="link.path"
            :to="link.path"
            class="flex items-center gap-2 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors"
          >
            <UIcon
              name="i-lucide-arrow-right"
              class="w-4 h-4 shrink-0 text-(--sk-ink-muted)"
            />
            <span class="font-medium wrap-anywhere">{{ link.label }}</span>
          </NuxtLink>
        </nav>
      </UCard>
    </div>

    <!-- System Status -->
    <h3 class="sk-heading">
      System Status
    </h3>
    <UCard class="dashboard-surface rounded-3xl">
      <div class="flex flex-wrap gap-6">
        <div
          v-for="status in systemStatus"
          :key="status.id"
          class="flex items-center gap-2"
        >
          <span class="w-2 h-2 rounded-full bg-zinc-900 dark:bg-zinc-100" />
          <span class="text-sm">
            <span class="font-medium">{{ status.label }}:</span>
            <span class="text-zinc-600 dark:text-zinc-400"> {{ status.online }}/{{ status.total }}</span>
          </span>
          <SkInfoTip
            v-if="status.hint"
            :label="status.label"
            :text="status.hint"
          />
        </div>
      </div>
    </UCard>
    <div class="flex justify-end">
      <UButton
        to="/tool-roster"
        color="neutral"
        variant="outline"
        icon="i-lucide-network"
        trailing-icon="i-lucide-arrow-right"
        label="미연결 장비 보기"
      />
    </div>
  </div>
</template>
