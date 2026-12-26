<template>
  <!-- 비교할 장비. 두 대부터 비교가 되므로 해제는 막지 않고, 부족하면 조건 카드가
       알려 줍니다. -->
  <div class="min-w-0">
    <div class="mb-1.5 flex h-6 items-center gap-3">
      <p class="flex items-center gap-1.5 sk-label">
        비교할 장비
        <UIcon
          v-if="pending"
          name="i-lucide-loader-circle"
          class="h-3.5 w-3.5 animate-spin text-(--sk-ink-muted)"
          aria-label="불러오는 중"
        />
      </p>
      <span
        v-if="groups.length"
        class="sk-field-label"
      >{{ tools.length }}대 중 <strong class="font-mono tabular-nums text-(--sk-ink)">{{ selected.length }}</strong>대</span>
      <span
        v-if="groups.length"
        class="flex items-center gap-1"
      >
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-list-checks"
          :disabled="selected.length === tools.length"
          @click="emit('update:selected', fleetIds)"
        >
          전체 선택
        </UButton>
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-eraser"
          :disabled="selected.length === 0"
          @click="emit('update:selected', [])"
        >
          전체 해제
        </UButton>
      </span>
    </div>

    <!-- One dropdown per model code, not a chip per tool. A fab carries up to
         ~18 CD-SEMs; laid out as chips they filled the width of the page. The
         trigger always says "몇 대 중 몇 대" so the collapsed state never hides
         how much is selected. -->
    <div class="flex flex-wrap gap-1.5">
      <USelectMenu
        v-for="group in groups"
        :key="group.model"
        :model-value="pickedIn(group)"
        multiple
        ignore-filter
        :reset-search-term-on-select="false"
        :items="idsIn(group)"
        :search-input="group.tools.length > 6 ? { placeholder: 'eqp_id 검색…' } : false"
        :ui="{ content: MENU_CONTENT, itemTrailingIcon: 'hidden' }"
        color="neutral"
        variant="outline"
        trailing-icon="i-lucide-chevron-down"
        class="w-[148px]"
        :class="triggerClass(group)"
        @update:model-value="applyGroup(group, $event)"
      >
        <template #default>
          <span class="truncate font-semibold">{{ group.model }}</span>
          <span
            class="ml-auto pl-1 font-mono text-[13px] tabular-nums"
            :class="pickedIn(group).length ? 'opacity-80' : 'text-(--sk-ink-subtle)'"
          >{{ pickedIn(group).length }}/{{ group.tools.length }}</span>
        </template>

        <template #item-leading="{ item }">
          <AppSelectCheck :checked="isSelected(item)" />
        </template>

        <!-- Window medians re-centred on all answered tools; the cards below
             re-centre on the visible selection instead. -->
        <template #item-trailing="{ item }">
          <span
            v-if="deviations[item] !== undefined"
            class="ml-auto font-mono text-xs tabular-nums text-(--sk-ink)"
            :title="`consensus 잔차 · ${windowLabel} · 요청한 장비 기준`"
          >{{ formatSignedNm(deviations[item]!) }}</span>
          <span
            v-else-if="isAnswered(item)"
            class="ml-auto sk-signal-badge bg-(--sk-bad-soft) text-(--sk-bad-ink)"
          >측정 없음</span>
        </template>

        <template #content-bottom>
          <div
            class="flex items-center gap-1 border-t border-(--sk-border-soft) p-1"
            @keydown.enter.stop
            @keydown.space.stop
          >
            <UButton
              size="xs"
              color="neutral"
              variant="soft"
              icon="i-lucide-list-checks"
              :disabled="pickedIn(group).length === group.tools.length"
              @click="applyGroup(group, idsIn(group))"
            >
              {{ group.model }} 전체
            </UButton>
            <UButton
              size="xs"
              color="neutral"
              variant="soft"
              icon="i-lucide-eraser"
              :disabled="pickedIn(group).length === 0"
              @click="applyGroup(group, [])"
            >
              해제
            </UButton>
          </div>
        </template>
      </USelectMenu>
    </div>

    <!-- An empty roster is two different facts, and the loading one must not
         read as "this fab has no tools". -->
    <p
      v-if="!groups.length"
      class="sk-field-label"
    >
      {{ pending ? '장비 목록을 불러오는 중입니다.' : '이 FAB 의 장비 목록이 비어 있습니다.' }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { formatSignedNm } from '~/utils/tttmLimits'
import { groupToolsByModel, orderSelection, type ToolGroup } from '~/utils/tttmToolGroups'
import type { ToolRef } from '~/composables/useTttmApi'

/**
 * Which tools are in the comparison: a cell of the 장비간 스큐 condition card.
 *
 * Selection is exactly the listed tools. A fresh user starts with none
 * (2026-09-11): picking a few is easier than clearing the rest.
 */

// NuxtUI pins a menu to its trigger (`w-(--reka-select-trigger-width)` in
// .nuxt/ui/select-menu.ts), and these triggers are 148px — narrower than the
// old rail, because a row of them has to fit across the bar. An eqp_id plus its
// consensus residual does not fit in 148px, so the MENU widens instead of the
// trigger, bounded by the viewport.
const MENU_CONTENT = 'w-auto min-w-full max-w-[min(24rem,calc(100vw-2rem))]'

const props = withDefaults(defineProps<{
  tools: ToolRef[]
  /** Resolved ids actually in play — stale stored ids already dropped. */
  selected: string[]
  /** Fleet-wide consensus deviation per tool, for the dropdown rows. */
  deviations: Record<string, number>
  windowLabel: string
  /** The payload carrying the roster is still in flight — empty is not yet empty. */
  pending?: boolean
  /**
   * The tools the payload actually answered for. A tool outside it has no
   * deviation because it was never REQUESTED (TTTM narrows the request to
   * the picked tools since 2026-08-28), which is not "측정 없음" — so the badge
   * is only drawn inside this set. Omitted = every tool was asked for.
   */
  answered?: string[]
}>(), {
  pending: false,
  answered: undefined
})

const emit = defineEmits<{
  (e: 'update:selected', value: string[]): void
}>()

const fleetIds = computed(() => props.tools.map(t => t.eqp_id))
const groups = computed(() => groupToolsByModel(props.tools))

// Set-backed, and the per-group id lists and picks are computed once per
// selection change rather than per render: `pickedIn` feeds both a
// `:model-value` and a label, so an array rebuilt in the template handed every
// USelectMenu a new identity on each pass and re-rendered the whole menu
// subtree. A fab runs up to 18 tools across ~7 model groups.
const selectedSet = computed(() => new Set(props.selected))
const isSelected = (eqp: string) => selectedSet.value.has(eqp)

const answeredSet = computed(() => props.answered ? new Set(props.answered) : null)
const isAnswered = (eqp: string) => answeredSet.value?.has(eqp) ?? true

const groupIds = computed(() =>
  new Map(groups.value.map(g => [g.model, g.tools.map(t => t.eqp_id)]))
)
const groupPicks = computed(() =>
  new Map(
    groups.value.map(g => [g.model, (groupIds.value.get(g.model) ?? []).filter(isSelected)])
  )
)
const idsIn = (group: ToolGroup<ToolRef>) => groupIds.value.get(group.model) ?? []
const pickedIn = (group: ToolGroup<ToolRef>) => groupPicks.value.get(group.model) ?? []

// Every change funnels through here, in fleet order.
//
// No lower bound. This used to refuse any change that left fewer than two
// tools, which is why 해제 "did not work": on a fab whose tools are one model
// group, or when the other groups held one tool, the click was silently
// dropped. The comparison needs two tools, and the views say so
// ("2대 이상이어야 합니다") in place of results; the control itself stays
// honest and does what was clicked.
const apply = (wanted: Set<string>) =>
  emit('update:selected', orderSelection(fleetIds.value, wanted))

// A group's menu speaks only for its own tools, so the other groups' picks are
// carried across unchanged. Without this the second dropdown would silently
// clear the first one.
const applyGroup = (group: ToolGroup<ToolRef>, picked: unknown) => {
  const kept = new Set(props.selected)
  for (const tool of group.tools) kept.delete(tool.eqp_id)
  for (const eqp of picked as string[]) kept.add(eqp)
  apply(kept)
}

// A group with nothing picked stays outlined; any pick fills it with the brand,
// which is DESIGN.md's FILTER role — these narrow the data on this page rather
// than navigating anywhere.
//
// The `[&_svg]` reach is for the chevron: NuxtUI gives the trailing icon its own
// dimmed colour rather than letting it inherit, so on the terracotta fill it
// renders near-black — legible enough in light mode to miss, and clearly wrong
// in dark. `--sk-brand-fg` does not invert (brand is dark in both themes), so
// one value is right for both.
const triggerClass = (group: ToolGroup<ToolRef>) =>
  pickedIn(group).length
    ? 'bg-(--sk-brand) text-(--sk-brand-fg) ring-(--sk-brand) hover:bg-(--sk-brand)'
    + ' [&_svg]:text-(--sk-brand-fg)'
    : ''
</script>
