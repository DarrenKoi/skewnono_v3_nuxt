<template>
  <UPopover :content="{ align: 'end' }">
    <UButton
      size="sm"
      color="neutral"
      variant="ghost"
      icon="i-lucide-history"
      :label="`최근 연 측정 ${items.length}`"
      :disabled="!items.length"
    />
    <template #content="{ close }">
      <div class="w-[460px]">
        <div class="flex items-center justify-between border-b border-(--sk-border) px-4 py-2">
          <h2 class="sk-title">
            최근 연 측정
          </h2>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            label="전체 삭제"
            @click="cart.clearHistory(); close()"
          />
        </div>
        <ul class="max-h-[420px] divide-y divide-(--sk-border-soft) overflow-y-auto">
          <li
            v-for="item in items"
            :key="item.filename"
            class="flex items-center gap-2.5 px-4 py-2.5 transition-colors duration-200 hover:bg-(--sk-muted-surface)"
          >
            <AfmGroupCheck
              :checked="cart.isInGroup(item.filename)"
              :label="`${item.lotId} Slot ${item.slotNumber || '–'} ${recipeNameOf(item)} ${item.formattedDate} 그룹에 담기`"
              :disabled="!groupRoom && !cart.isInGroup(item.filename)"
              @toggle="cart.toggleGroup(item)"
            />
            <AfmMeasurementLine :item="item">
              <span class="sk-meta">
                {{ formatKoreanDateTime(item.viewedAt) }} 조회
              </span>
            </AfmMeasurementLine>
            <UButton
              size="sm"
              color="neutral"
              variant="outline"
              trailing-icon="i-lucide-arrow-up-right"
              label="상세"
              class="shrink-0"
              :to="`/afm/${toolId}/${encodeURIComponent(item.filename)}`"
              @click="cart.addToHistory(item)"
            />
          </li>
        </ul>
      </div>
    </template>
  </UPopover>
</template>

<script setup lang="ts">
const props = defineProps<{
  toolId: string
}>()

const cart = useAfmCart(props.toolId)
const items = cart.viewHistory
const groupRoom = cart.groupRoom
</script>
