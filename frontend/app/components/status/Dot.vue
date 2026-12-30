<template>
  <span
    class="size-2 shrink-0 rounded-full"
    :class="{
      ok: 'bg-(--sk-ok)',
      bad: 'bg-(--sk-bad)',
      unknown: 'bg-(--sk-ink-subtle)'
    }[state]"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
// Always beside a word that says the same thing.
defineProps<{ state: 'ok' | 'bad' | 'unknown' }>()
</script>
