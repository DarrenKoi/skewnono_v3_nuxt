<template>
  <component
    :is="service.to ? NuxtLink : 'section'"
    :to="service.to"
    class="dashboard-surface group flex min-w-0 flex-col rounded-(--sk-r-card) px-[18px]"
    :class="[
      tall ? 'row-span-2 gap-3.5 py-4' : 'justify-center py-3',
      service.to && 'transition-colors duration-200 hover:bg-(--sk-muted-surface)'
    ]"
  >
    <div class="flex items-center gap-3">
      <span class="grid size-[38px] shrink-0 place-items-center rounded-(--sk-r-nav) border border-(--sk-border) bg-(--sk-muted-surface)">
        <UIcon
          :name="`i-lucide-${service.icon}`"
          class="size-[19px]"
        />
      </span>
      <div class="min-w-0 flex-1">
        <h3
          class="truncate text-base font-semibold"
          :title="service.label"
        >
          {{ service.label }}
        </h3>
        <p
          v-if="service.description"
          class="truncate text-[13px] text-(--sk-ink-muted)"
          :title="service.description"
        >
          {{ service.description }}
        </p>
      </div>
      <slot name="aside" />
      <UIcon
        v-if="service.to && !tall"
        :name="arrow"
        class="size-4 shrink-0 text-(--sk-ink-subtle) transition-colors duration-200 group-hover:text-(--sk-ink)"
      />
    </div>

    <!-- A service with one destination, standing beside taller cards, says so in their row. -->
    <span
      v-if="service.to && tall"
      class="mt-auto flex h-[46px] items-center justify-between rounded-(--sk-r-nav) border border-(--sk-border) px-3 text-sm font-medium"
    >
      열기
      <UIcon
        :name="arrow"
        class="size-4 text-(--sk-ink-subtle) transition-colors duration-200 group-hover:text-(--sk-ink)"
      />
    </span>
    <slot />
  </component>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import type { LandingService } from '~/utils/services'

const props = defineProps<{
  service: LandingService
  /** Two grid rows instead of one. */
  tall?: boolean
}>()

const arrow = computed(() => props.service.external ? 'i-lucide-arrow-up-right' : 'i-lucide-arrow-right')
</script>
