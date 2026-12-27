<template>
  <span
    v-if="state === 'ok'"
    class="flex w-11 shrink-0 items-center gap-1.5 text-sm text-(--sk-ink)"
  >
    <span class="size-2 rounded-full bg-(--sk-ok)" />{{ TIP_STATE_LABEL.ok }}
  </span>
  <UBadge
    v-else
    :label="TIP_STATE_LABEL[state]"
    :color="COLOR[state]"
    variant="subtle"
    class="w-11 shrink-0 justify-center"
  />
</template>

<script setup lang="ts">
import { TIP_STATE_LABEL, type TipState } from '~/utils/afmTips'

// A tip's state. 정상 is the quiet one, so the others stand out in a list.
defineProps<{ state: TipState }>()

const COLOR = { bad: 'error', warn: 'warning', hold: 'neutral' } as const
</script>
