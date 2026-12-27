<template>
  <div class="flex min-h-[640px] flex-col gap-3 lg:h-full">
    <EbeamMetaBar
      flat
      :eyebrow="fab ? `AFM · ${fab}` : 'AFM'"
      title="AFM 측정 검색"
      :stats="stats"
      cadence="목록은 30분마다 갱신 · 3개월 보존"
    >
      <template #toggle>
        <nav
          class="flex flex-wrap gap-1"
          aria-label="AFM 장비"
        >
          <SkNavPill
            v-for="tool in fabs.flatMap(group => group.tools)"
            :key="tool.id"
            size="sm"
            :to="afmToolHref(tool)"
            :active="tool.id === toolId"
            :label="tool.label"
          />
        </nav>
      </template>
    </EbeamMetaBar>

    <AfmSearchTable :tool-id="toolId" />
    <AfmGroupDock :tool-id="toolId" />
  </div>
</template>

<script setup lang="ts">
// `key` remounts the page per tool, so the route params are read once.
definePageMeta({
  key: route => route.path
})

const toolId = String(useRoute().params.tool ?? '')
const { fabs, afmToolHref } = useAfmToolData()
const fab = fabs.find(group => group.tools.some(tool => tool.id === toolId))?.fab

// The table's own fetch, by its shared key.
const { data: files } = useAfmDetailApi().useAfmFiles(toolId.toUpperCase())
const stats = computed(() => files.value
  ? [
      { key: 'count', label: '측정', value: `${files.value.length.toLocaleString()}건` },
      { key: 'last', label: '마지막 측정', value: sortMeasurements(files.value, 'time', true)[0]?.formattedDate.slice(0, 16) || '–' }
    ]
  : [])
</script>
