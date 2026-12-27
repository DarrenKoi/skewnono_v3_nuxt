<script setup lang="ts">
// The one-line header that opens a page: eyebrow + title, a toggle, stats and
// data freshness. The title is intentionally stable ("장비 상태"): it does not
// rename itself per sub-tab, the toggle owns that distinction.
//
// `flat` is the current shape (no card, the tabs' underline sits on the title
// line, stats read as `label value`). Pages move to it one at a time; the card
// shape goes away with the last of them.

export type MetaBarStatTone = 'ok' | 'bad' | 'warn' | 'accent' | 'neutral'

export type MetaBarStat = {
  key: string
  value: string | number
  label: string
  tone?: MetaBarStatTone
}

withDefaults(defineProps<{
  eyebrow?: string
  title: string
  subtitle?: string
  cadence?: string
  asOf?: string
  stats?: MetaBarStat[]
  flat?: boolean
}>(), {
  eyebrow: '',
  subtitle: '',
  cadence: '',
  asOf: '',
  stats: () => [],
  flat: false
})

const toneTextClass = (tone: MetaBarStatTone = 'neutral') => ({
  ok: 'text-(--sk-ok-ink)',
  bad: 'text-(--sk-bad-ink)',
  warn: 'text-(--sk-warn-ink)',
  accent: 'text-(--sk-brand-ink)',
  neutral: 'text-(--sk-ink)'
}[tone])
</script>

<template>
  <header
    v-if="flat"
    class="flex min-h-[52px] shrink-0 flex-wrap items-end gap-x-7 border-b border-(--sk-border) lg:-mt-4"
  >
    <!-- lg:-mt-4 above halves the layout's 32px top padding for pages on this shape. -->
    <div class="flex items-center gap-3 pb-2">
      <slot name="leading" />
      <div>
        <p
          v-if="eyebrow"
          class="sk-eyebrow"
        >
          {{ eyebrow }}
        </p>
        <h1 class="text-xl font-bold leading-tight tracking-tight text-(--sk-ink)">
          {{ title }}
        </h1>
      </div>
    </div>

    <!-- -mb-px puts the active tab's underline on the title line itself. Pills
         have no underline to put there: they stand clear of it, level with the title. -->
    <div
      v-if="$slots.toggle"
      class="-mb-px has-[.sk-nav-pill]:mb-2"
    >
      <slot name="toggle" />
    </div>

    <div class="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1 pb-2">
      <span
        v-for="stat in stats"
        :key="stat.key"
        class="whitespace-nowrap sk-meta"
      >{{ stat.label }} <b
        class="font-mono text-[13px] font-semibold tabular-nums"
        :class="toneTextClass(stat.tone)"
      >{{ stat.value }}</b></span>
      <span
        v-if="asOf || cadence"
        class="whitespace-nowrap sk-meta"
      ><template v-if="asOf">데이터 기준 <b class="font-mono font-medium tabular-nums text-(--sk-ink)">{{ asOf }}</b></template>{{ asOf && cadence ? ' · ' : '' }}{{ cadence }}</span>
      <slot name="actions" />
    </div>
  </header>

  <div
    v-else
    class="dashboard-surface flex flex-wrap items-stretch gap-y-1.5 rounded-[var(--sk-r-card)] p-1.5"
  >
    <!-- LEFT cluster — leading action + title pod + toggle, locked together -->
    <div class="flex shrink-0 items-stretch">
      <!-- Leading is opt-in: sub-pages entered from a parent page put their
           돌아가기 button here, so back navigation reads left-to-right ahead of the
           title (the same shape as /tool-roster and Recipe 상세 nav) instead of
           sitting in the far-right #actions cluster. -->
      <template v-if="$slots.leading">
        <div class="flex items-center pl-1.5">
          <slot name="leading" />
        </div>

        <div class="my-2 mx-1.5 w-px bg-(--sk-border-soft)" />
      </template>

      <div
        class="flex flex-col justify-center py-1.5 pr-4"
        :class="{ 'pl-3': !$slots.leading }"
      >
        <p
          v-if="eyebrow"
          class="sk-eyebrow"
        >
          {{ eyebrow }}
        </p>
        <h1 class="text-lg font-extrabold leading-tight tracking-tight text-(--sk-ink)">
          {{ title }}
        </h1>
      </div>

      <!-- Toggle is opt-in: pages without a page-level toggle (Recipe 검색, H/W
           관리) omit the slot and the divider collapses with it. 장비 상태 pages
           pass EbeamEquipmentStatusSubTabs explicitly. -->
      <template v-if="$slots.toggle">
        <div class="my-2 mx-1 w-px bg-(--sk-border-soft)" />

        <div class="flex items-center px-1">
          <slot name="toggle" />
        </div>
      </template>
    </div>

    <!-- MIDDLE — subtitle fills the dead space between the toggle and the stats.
         As the flex-1 element it also pushes the right cluster to the edge; on
         narrow viewports it hides and the right cluster's ml-auto keeps stats right. -->
    <p
      v-if="subtitle"
      :title="subtitle"
      class="hidden min-w-0 flex-1 items-center truncate px-4 sk-meta md:flex"
    >
      {{ subtitle }}
    </p>

    <!-- RIGHT cluster — stats + freshness, hugs the right edge -->
    <div class="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 pr-1">
      <div
        v-if="stats.length"
        class="inline-flex items-stretch"
      >
        <div
          v-for="(stat, index) in stats"
          :key="stat.key"
          class="flex flex-col justify-center border-r border-(--sk-border-soft) px-4 py-0.5"
          :class="{ 'border-l': index === 0 }"
        >
          <span
            class="text-2xl font-bold leading-[1.05] tracking-[-0.02em] tabular-nums"
            :class="toneTextClass(stat.tone)"
          >{{ stat.value }}</span>
          <!-- 11px micro-label: a caption naming the number, never a value. -->
          <span class="mt-0.5 sk-meta font-semibold">
            {{ stat.label }}
          </span>
        </div>
      </div>

      <EbeamDataFreshness
        v-if="cadence || asOf"
        :as-of="asOf"
        :cadence="cadence"
      />

      <slot name="actions" />
    </div>
  </div>
</template>
