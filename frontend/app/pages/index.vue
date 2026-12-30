<script setup lang="ts">
import { landingSections, workspaceServices, type LandingSection, type LandingService } from '~/utils/services'
import { countTools } from '~/utils/systemStatus'

definePageMeta({
  layout: 'hub'
})

// The AFM card follows the AFM_ENABLED switch — see useAfmAvailability.ts.
const sections = landingSections(workspaceServices(useRouter().getRoutes()), { afm: useAfmEnabled() })

// Three to a row from the third service on; the first two share the width.
const columns = sections.flatMap(section => section.services).length > 2 ? 'grid-cols-3' : 'grid-cols-2'

// A card with links of its own takes two rows. So does a lone single-link card
// beside one, which would otherwise leave a hole under itself.
const isTall = ({ services }: LandingSection, service: LandingService) =>
  !service.to || (services.some(s => !s.to) && services.filter(s => s.to).length === 1)

const { fabs, setFabs, toolTypeHref } = useNavigation()
// Not awaited: the page stands without the list, and a count shows a dash until it arrives.
const { data: semRows } = useSemList()

const ebeamTools = useToolData().toolTypes.filter(tool => tool.enabled)
const toolCounts = computed(() => countTools(semRows.value, ebeamTools))

// Plain string items: the model is then a string[] of fab names, which is exactly
// what setFabs() takes — no value-key mapping, and the item slots get the name itself.
const fabOptions = computed(() => extractFabNames(semRows.value))

// Multi-select. setFabs canonicalizes (uppercase, deduped, order preserved), and
// fabs[0] stays the primary fab that single-fab consumers read as `fab`.
const selectedFabs = computed<string[]>({
  get: () => [...fabs.value],
  set: value => setFabs(value)
})

const { fabs: afmFabs, afmToolHref } = useAfmToolData()
const afmTools = afmFabs.flatMap(({ fab, tools }) => tools.map(tool => ({ ...tool, fab })))

const LINK = 'flex min-w-0 rounded-(--sk-r-nav) border border-(--sk-border) px-3 text-sm font-medium transition-colors duration-200 hover:bg-(--sk-muted-surface)'
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 px-8 py-8">
    <div class="flex items-center justify-between gap-8">
      <HomeSlogan />
      <HomeStatusCard />
    </div>

    <!-- 전사 반출 금지 고지. 개별 페이지가 아니라 진입점에 두어, 어떤 서비스로
         들어가든 한 번은 읽고 지나가게 합니다. -->
    <p class="flex items-center gap-2 text-[13px] text-(--sk-ink-muted)">
      <UIcon
        name="i-lucide-triangle-alert"
        class="size-4 shrink-0 text-(--sk-warn-ink)"
      />
      <b class="shrink-0 font-bold text-(--sk-ink)">데이터 반출 금지</b>
      스큐노노에서 볼 수 있는 모든 데이터의 사외 반출을 엄격히 금지합니다. 반출 시 담당 MI팀 승인이 필요합니다.
    </p>

    <section
      v-for="section in sections"
      :key="section.title"
      :aria-label="section.title"
    >
      <h2 class="mb-3 flex items-baseline gap-2.5 text-base font-bold">
        {{ section.title }}
        <span class="text-[13px] font-medium tabular-nums text-(--sk-ink-muted)">{{ section.services.length }}</span>
      </h2>
      <div
        class="grid auto-rows-[minmax(88px,auto)] gap-4"
        :class="columns"
      >
        <HomeServiceCard
          v-for="service in section.services"
          :key="service.id"
          :service="service"
          :tall="isTall(section, service)"
        >
          <!-- FAB 선택은 E-Beam 링크에만 쓰이므로 그 카드 안에 있습니다. AFM 장비는 fab 이 정해져 있습니다. -->
          <template
            v-if="service.id === 'ebeam'"
            #aside
          >
            <!-- Checkbox multi-select, same pattern as hardware/CompareToolPicker:
                 leading checkbox, default trailing check hidden. The fab list is short,
                 so the search input is off. -->
            <USelectMenu
              v-model="selectedFabs"
              multiple
              class="w-32 shrink-0"
              color="neutral"
              variant="subtle"
              icon="i-lucide-factory"
              aria-label="FAB 선택"
              placeholder="R3 (기본)"
              :title="selectedFabs.join(', ')"
              :items="fabOptions"
              :search-input="false"
              :ui="{ itemTrailingIcon: 'hidden' }"
            >
              <template #item-leading="{ item }">
                <AppSelectCheck :checked="selectedFabs.includes(item)" />
              </template>
            </USelectMenu>
          </template>

          <nav
            v-if="service.id === 'ebeam'"
            aria-label="E-Beam 장비 계열"
            class="mt-auto grid grid-cols-2 gap-2"
          >
            <NuxtLink
              v-for="tool in toolCounts"
              :key="tool.id"
              :to="toolTypeHref(tool.id)"
              :class="LINK"
              class="h-[46px] items-center justify-between gap-2"
            >
              {{ tool.label }}
              <span class="font-mono text-xs tabular-nums text-(--sk-ink-muted)">{{ semRows.length > 0 ? tool.total : '–' }}</span>
            </NuxtLink>
          </nav>
          <nav
            v-else-if="service.id === 'afm'"
            aria-label="AFM 장비"
            class="mt-auto grid grid-cols-3 gap-2"
          >
            <NuxtLink
              v-for="tool in afmTools"
              :key="tool.id"
              :to="afmToolHref(tool)"
              :class="LINK"
              class="h-[100px] flex-col justify-center gap-0.5"
            >
              {{ tool.label }}
              <span class="font-mono text-xs text-(--sk-ink-muted)">{{ tool.fab }}</span>
            </NuxtLink>
          </nav>
        </HomeServiceCard>
      </div>
    </section>
  </div>
</template>
