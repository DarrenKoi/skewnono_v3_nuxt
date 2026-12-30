<template>
  <!-- Two lines, as tall as the slogan it stands beside: the stores' verdict over the tool counts. -->
  <UPopover :content="{ align: 'end' }">
    <button
      type="button"
      class="dashboard-surface flex min-h-[88px] w-[340px] shrink-0 flex-col self-stretch rounded-(--sk-r-card) px-4 text-left text-sm transition-colors duration-200"
      :class="summary.state === 'bad' ? 'border-(--sk-bad-border)! bg-(--sk-bad-soft)!' : 'hover:bg-(--sk-muted-surface)'"
    >
      <span class="sr-only">시스템 상태 자세히 보기:</span>
      <span class="flex flex-1 items-center gap-2">
        <StatusDot :state="summary.state" />
        <b class="font-semibold">{{ summary.text }}</b>
        <UBadge
          v-if="emptied.length > 0"
          color="warning"
          variant="subtle"
          :label="emptied.length > 1 ? `계열 ${emptied.length}개 0대` : `${emptied[0]!.label} 0대`"
        />
        <UIcon
          name="i-lucide-chevron-down"
          class="ml-auto size-4 text-(--sk-ink-muted)"
        />
      </span>
      <span
        class="flex flex-1 items-center gap-5 border-t whitespace-nowrap"
        :class="summary.state === 'bad' ? 'border-(--sk-bad-border)' : 'border-(--sk-border-soft)'"
      >
        <span><span class="text-(--sk-ink-muted)">E-Beam 연결</span> <b class="font-mono font-semibold tabular-nums">{{ formatToolCount(ebeam) }}</b></span>
        <span v-if="useAfmEnabled()"><span class="text-(--sk-ink-muted)">AFM 조회</span> <b class="font-mono font-semibold tabular-nums">{{ formatToolCount(afm) }}</b></span>
      </span>
    </button>

    <template #content>
      <div class="grid w-[440px] gap-1 p-4 text-[13px]">
        <h2 class="sk-label">
          데이터 저장소
        </h2>
        <p
          v-if="stores.length === 0"
          class="flex min-h-[30px] items-center text-(--sk-ink-muted)"
        >
          {{ summary.text }}
        </p>
        <div
          v-for="store in stores"
          :key="store.id"
          class="flex min-h-[30px] items-center gap-2"
        >
          <StatusDot :state="store.status === 'up' ? 'ok' : 'bad'" />
          <b class="w-24 font-semibold">{{ STORE_INFO[store.id]?.label ?? store.label }}</b>
          <span class="flex-1 text-(--sk-ink-muted)">{{ store.label }}</span>
          <span class="font-mono text-xs tabular-nums text-(--sk-ink-muted)">{{ store.latency_ms == null ? '–' : `${store.latency_ms} ms` }}</span>
          <span class="w-14 text-right">{{ store.status === 'up' ? '정상' : '점검 필요' }}</span>
        </div>

        <h2 class="mt-2 sk-label">
          장비 연결 (전체 FAB)
        </h2>
        <div
          v-for="(family, index) in families"
          :key="family.id"
          class="flex min-h-[30px] items-center gap-3"
        >
          <b class="w-24 font-semibold">{{ family.label }}</b>
          <StatusCountBar
            class="flex-1"
            :count="counts?.[index]"
          />
          <span class="w-14 text-right font-mono tabular-nums">{{ formatToolCount(counts?.[index]) }}</span>
        </div>
        <div
          v-if="useAfmEnabled()"
          class="flex min-h-[30px] items-center gap-3"
        >
          <b class="w-24 font-semibold">AFM</b>
          <span class="flex-1 text-(--sk-ink-muted)">데이터를 조회할 수 있는 장비</span>
          <span class="w-14 text-right font-mono tabular-nums">{{ formatToolCount(afm) }}</span>
        </div>

        <UButton
          to="/status"
          color="neutral"
          variant="outline"
          trailing-icon="i-lucide-arrow-right"
          label="시스템 상태 보기"
          class="mt-2 justify-center"
        />
      </div>
    </template>
  </UPopover>
</template>

<script setup lang="ts">
import { STORE_INFO } from '~/utils/systemStatus'

const { stores, summary, families, counts, ebeam, emptied, afm } = useSystemStatus()
</script>
