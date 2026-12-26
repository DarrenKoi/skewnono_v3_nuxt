<script setup lang="ts">
import { formatElapsed, KIND_LABEL } from '~/utils/liveAlarm'
import type { LiveAlarmEvent } from '~/utils/liveAlarm'
import type { ToolType } from '~/utils/toolType'

const props = defineProps<{
  event: LiveAlarmEvent
  serverOffsetMs: number
  isNew: boolean
  toolSlug: string
  fabSegment: string
  fabBadge?: string
}>()

const elapsed = computed(() =>
  formatElapsed(Date.now() + props.serverOffsetMs - props.event.occurred_epoch * 1000)
)

// Checking the recipe is the natural next action after seeing the alarm.
// recipe_id, not ppid: the two always carry the same value (office-confirmed
// 2026-08-03), so the tiebreak is that recipe-search indexes this spelling.
const recipeLink = computed(() =>
  props.event.recipe_id
    ? `/ebeam/${props.toolSlug}/${props.fabSegment}/recipe-search?q=${encodeURIComponent(props.event.recipe_id)}`
    : null
)

// AL_TYPE is free text from the tool. Only 'warning' gets its own tone; an
// unrecognized value renders as itself rather than being dropped, since a
// value we have not seen before is exactly what we want surfaced.
const isWarning = computed(() => props.event.al_type.toLowerCase() === 'warning')

// Align reference images are worth a click, not a column. The board is a dense
// 20-minute list and most rows are never opened, so the fetch — an FTP session
// to a tool that is already failing to align — waits for someone to ask.
const alignImagesOpen = ref(false)
const canShowAlignImages = computed(
  () => props.event.kind === 'align' && Boolean(props.event.recipe_id)
)

// Blank fields drop out: every field is always present as "" (contracts.py), so
// absence is a value, not a missing key.
const joined = (...values: string[]) => values.filter(Boolean).join(' · ')
</script>

<template>
  <!-- One alarm is one table row; the second line of a cell is the context that
       places the first. -->
  <tr
    class="h-11 border-b border-(--sk-border-soft) transition-colors duration-1000"
    :class="{ 'bg-(--sk-accent-tint)': isNew }"
  >
    <td>
      <p class="sk-value">
        {{ elapsed }}
      </p>
      <p class="font-mono tabular-nums sk-meta">
        {{ event.occurred_at.slice(11, 19) }}
      </p>
    </td>
    <td>
      <UBadge
        :color="event.kind === 'align' ? 'error' : 'warning'"
        variant="subtle"
      >
        {{ KIND_LABEL[event.kind] }}
      </UBadge>
    </td>
    <td>
      <p class="flex items-center gap-1.5">
        <span class="sk-value-num text-sm font-semibold">{{ event.eqp_id }}</span>
        <span
          v-if="fabBadge"
          class="sk-fab-badge"
        >{{ fabBadge }}</span>
      </p>
      <p class="font-mono sk-meta">
        {{ event.alarm_modelname }}
      </p>
    </td>
    <td>
      <NuxtLink
        v-if="recipeLink"
        :to="recipeLink"
        :title="event.recipe_id"
        class="block truncate sk-value-num text-[13px] underline decoration-(--sk-ink-subtle) underline-offset-2 hover:decoration-(--sk-ink)"
      >
        {{ event.recipe_id }}
      </NuxtLink>
      <span
        v-else
        class="sk-meta"
      >recipe 정보 없음</span>
    </td>
    <!-- AL_TEXT is the tool's own words for what failed. Two alids share the
         'meas' badge, so this line is what tells them apart, and it carries
         the alid so an unfamiliar message can be looked up. -->
    <td>
      <p
        class="truncate sk-value"
        :title="event.alarm_name"
      >
        <span class="font-mono">{{ event.alid }}</span> {{ event.alarm_name }}
      </p>
      <p class="truncate sk-meta">
        {{ joined(event.operation_desc || event.step_id, event.meseventname, event.eq_stat) }}
      </p>
    </td>
    <td>
      <p class="sk-value-num">
        {{ event.lot_id || '—' }}
      </p>
      <p class="font-mono sk-meta">
        {{ event.cassette_id }}
      </p>
    </td>
    <td>
      <p
        class="sk-value"
        :class="{ 'text-(--sk-warn-ink)': isWarning }"
      >
        {{ event.al_type || '—' }}
      </p>
      <p class="sk-meta">
        {{ event.lot_type_cd }}
      </p>
    </td>
    <td class="text-right">
      <UButton
        v-if="canShowAlignImages"
        icon="i-lucide-image"
        color="neutral"
        variant="outline"
        size="xs"
        @click="alignImagesOpen = true"
      >
        정렬 이미지
      </UButton>
      <!-- The event's own fab, never `fabSegment` — that one is "r3,r4" once
           more than one fab is selected. align-images takes ONE fab_name: the
           office side builds a per-fab Redis key from it and term-matches it in
           meas_hist, so a joined segment resolves to nothing. -->
      <LiveAlarmAlignImagesModal
        v-if="canShowAlignImages"
        v-model:open="alignImagesOpen"
        :tool-type="(toolSlug as ToolType)"
        :fab="event.fab_name"
        :recipe-id="event.recipe_id"
        :eqp-id="event.eqp_id"
      />
    </td>
  </tr>
</template>
