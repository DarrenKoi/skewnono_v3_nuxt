<template>
  <section
    class="dashboard-surface shrink-0 rounded-(--sk-r-card)"
    aria-label="비교 그룹"
  >
    <!-- What is in the group, in the order 시계열 비교 draws it. -->
    <ol
      v-if="opened && items.length"
      class="grid max-h-56 grid-cols-1 gap-x-8 overflow-y-auto border-b border-(--sk-border-soft) px-4 py-2 lg:grid-cols-2 2xl:grid-cols-3"
    >
      <li
        v-for="(item, i) in ordered"
        :key="item.filename"
        class="flex min-w-0 items-center gap-2.5 py-1"
      >
        <span class="w-5 shrink-0 text-right font-mono text-xs tabular-nums text-(--sk-ink-muted)">{{ i + 1 }}</span>
        <span class="shrink-0 font-mono text-xs tabular-nums text-(--sk-ink-muted)">{{ item.formattedDate.slice(5) || '시각 없음' }}</span>
        <span class="shrink-0 sk-value-num font-semibold">{{ nameOf(item) }}</span>
        <span class="truncate text-xs text-(--sk-ink)">{{ recipeNameOf(item) }}</span>
        <UBadge
          v-if="item.measuredInfo"
          :label="item.measuredInfo"
          color="neutral"
          variant="outline"
          class="shrink-0"
        />
        <UBadge
          v-if="item.notCompleted"
          :label="`미완료 ${item.notCompleted}행`"
          color="error"
          variant="subtle"
          class="shrink-0"
        />
        <span
          v-else-if="item.notCompleted == null"
          class="shrink-0 sk-meta"
        >미완료 기록 없음</span>
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          class="ml-auto shrink-0"
          :aria-label="`${nameOf(item)} ${item.formattedDate} 그룹에서 빼기`"
          @click="cart.removeFromGroup(item.filename)"
        />
      </li>
    </ol>

    <div class="flex min-h-[60px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
      <h2 class="sk-title">
        비교 그룹
      </h2>
      <span class="sk-value-num">{{ items.length }} / {{ AFM_GROUP_MAX }}</span>
      <span class="h-5 w-px bg-(--sk-border)" />
      <template v-if="items.length">
        <ul class="flex min-w-0 items-center gap-1.5 overflow-hidden">
          <li
            v-for="item in ordered.slice(-CHIPS)"
            :key="item.filename"
            class="flex h-7 shrink-0 items-center gap-1.5 rounded-(--sk-r-chip) bg-(--sk-chip-bg) pl-2 pr-1"
          >
            <span class="font-mono text-xs tabular-nums text-(--sk-ink-muted)">{{ item.formattedDate.slice(5, 10) }}</span>
            <span class="sk-value-num">{{ nameOf(item) }}</span>
            <button
              type="button"
              class="flex size-5 items-center justify-center rounded-(--sk-r-sidebar) text-(--sk-ink-muted) hover:bg-(--sk-surface) hover:text-(--sk-ink)"
              :aria-label="`${nameOf(item)} ${item.formattedDate} 그룹에서 빼기`"
              @click="cart.removeFromGroup(item.filename)"
            >
              <UIcon
                name="i-lucide-x"
                class="size-3.5"
              />
            </button>
          </li>
        </ul>
        <UButton
          size="sm"
          color="neutral"
          variant="ghost"
          :trailing-icon="opened ? 'i-lucide-chevron-down' : 'i-lucide-chevron-up'"
          :label="`${items.length > CHIPS ? `외 ${items.length - CHIPS}건 · ` : ''}전체 ${opened ? '접기' : '펼치기'}`"
          :aria-expanded="opened"
          @click="opened = !opened"
        />
        <span class="truncate sk-meta">
          <template v-if="recipes.length > 1"><b class="text-(--sk-warn-ink)">Recipe {{ recipes.length }}종</b> · 추세가 Recipe 마다 나뉩니다</template>
          <template v-else>모두 {{ recipes[0] }}</template>
        </span>
      </template>
      <span
        v-else
        class="sk-meta"
      >표에서 체크한 측정이 여기에 모입니다. 페이지를 넘기거나 조건을 바꿔도 남습니다.</span>

      <div class="ml-auto flex items-center gap-2">
        <!-- Here rather than in a toast, which would cover 함께 보기. -->
        <span
          role="status"
          class="text-xs font-semibold"
          :class="flash.leftOut ? 'text-(--sk-warn-ink)' : 'text-(--sk-ok-ink)'"
        >{{ flash.text }}</span>
        <UPopover
          v-if="groups.length"
          v-model:open="savedOpen"
          :content="{ align: 'end', side: 'top' }"
        >
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-lucide-folder"
            :label="`저장한 그룹 ${groups.length}`"
          />
          <template #content>
            <ul class="max-h-[420px] w-[440px] divide-y divide-(--sk-border-soft) overflow-y-auto">
              <li
                v-for="group in groups"
                :key="group.id"
              >
                <div class="flex items-center gap-2.5 px-4 py-2.5">
                  <div class="min-w-0 flex-1">
                    <p class="truncate sk-title">
                      {{ group.name }}
                    </p>
                    <p class="truncate sk-meta">
                      측정 {{ group.items.length }}건 · {{ formatKoreanDateTime(group.createdAt) }}{{ group.description && ` · ${group.description}` }}
                    </p>
                  </div>
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="outline"
                    label="불러오기"
                    @click="load(group)"
                  />
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-trash-2"
                    :aria-label="`${group.name} 삭제`"
                    @click="cart.removeSavedGroup(group.id)"
                  />
                </div>
                <!-- Loading over a non-empty group would silently drop what is in it. -->
                <div
                  v-if="confirmId === group.id"
                  class="mx-4 mb-3 space-y-2 rounded-(--sk-r-chip) border border-(--sk-warn-border) bg-(--sk-warn-soft) px-3 py-2.5"
                >
                  <p class="text-xs leading-snug text-(--sk-ink)">
                    지금 그룹에 측정 {{ items.length }}건이 있습니다. 이 그룹({{ group.items.length }}건)을 어떻게 불러올까요?
                  </p>
                  <div class="flex gap-1.5">
                    <UButton
                      size="xs"
                      color="primary"
                      label="바꾸기"
                      @click="load(group, 'replace')"
                    />
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="outline"
                      label="합치기"
                      @click="load(group, 'merge')"
                    />
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="ghost"
                      label="취소"
                      @click="confirmId = ''"
                    />
                  </div>
                </div>
              </li>
            </ul>
          </template>
        </UPopover>
        <UPopover
          v-model:open="saving"
          :content="{ align: 'end', side: 'top' }"
        >
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-save"
            label="그룹 저장"
            :disabled="!items.length"
          />
          <template #content>
            <form
              class="w-80 space-y-2 p-4"
              @submit.prevent="confirmSave"
            >
              <p class="sk-label">
                측정 {{ items.length }}건을 이 브라우저에 저장합니다
              </p>
              <UInput
                v-model="groupName"
                placeholder="그룹 이름"
                aria-label="그룹 이름"
                maxlength="50"
                autofocus
                class="w-full"
              />
              <UInput
                v-model="groupDescription"
                placeholder="설명 (선택 사항)"
                aria-label="설명"
                maxlength="200"
                class="w-full"
              />
              <p
                v-if="lost"
                class="text-xs leading-snug text-(--sk-warn-ink)"
              >
                {{ lost }}
              </p>
              <div class="flex justify-end">
                <UButton
                  type="submit"
                  size="sm"
                  color="primary"
                  :label="sameName ? '바꾸기' : '저장'"
                  :disabled="!groupName.trim() || !items.length"
                />
              </div>
            </form>
          </template>
        </UPopover>
        <UButton
          size="sm"
          color="neutral"
          variant="ghost"
          label="비우기"
          :disabled="!items.length"
          @click="cart.clearGroup"
        />
        <UButton
          color="primary"
          icon="i-lucide-line-chart"
          :label="`함께 보기 · ${items.length}건`"
          :disabled="!items.length"
          :to="items.length ? `/afm/${toolId}/see-together` : undefined"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { AfmMeasurement, AfmSavedGroup } from '~/composables/useAfmCart'

// The group being gathered, along the foot of 측정 검색: it stays in sight while
// the table above is paged, sorted and filtered.
const props = defineProps<{
  toolId: string
}>()

// How many fit on the bar beside its buttons.
const CHIPS = 5

const cart = useAfmCart(props.toolId)
const items = cart.groupedData
const groups = cart.savedGroups

// A stored row is as old as the day it was gathered; what the list says now
// comes first, and the stored one stands in for a file that has left it.
const { data: files } = useAfmDetailApi().useAfmFiles(props.toolId.toUpperCase())
const listed = computed(() => new Map(files.value?.map(row => [row.filename, row])))
const ordered = computed(() => sortMeasurements(items.value.map(item => ({ ...item, ...listed.value.get(item.filename) })), 'time', false))
const recipes = computed(() => [...new Set(ordered.value.map(recipeNameOf))])
const nameOf = (item: AfmMeasurement) => `${item.lotId}·${item.slotNumber === '' ? '–' : item.slotNumber}`
const opened = ref(false)

// What the last save or load did; it goes by itself.
const flash = ref({ text: '', leftOut: false })
let timer: ReturnType<typeof setTimeout> | undefined
const say = (text: string, leftOut = false) => {
  flash.value = { text, leftOut }
  clearTimeout(timer)
  timer = setTimeout(() => {
    flash.value = { text: '', leftOut: false }
  }, 6000)
}
onBeforeUnmount(() => clearTimeout(timer))

const saving = ref(false)
const groupName = ref('')
const groupDescription = ref('')
const sameName = computed(() => groups.value.find(group => group.name === groupName.value.trim()))
// Saving can cost a group already kept; the form says which before it does.
const lost = computed(() => sameName.value
  ? `같은 이름의 그룹(측정 ${sameName.value.items.length}건)을 지금 그룹으로 바꿉니다.`
  : groups.value.length >= AFM_SAVED_GROUPS_MAX ? `저장은 ${AFM_SAVED_GROUPS_MAX}개까지라 가장 오래된 '${groups.value.at(-1)!.name}' 그룹이 지워집니다.` : '')
watch(saving, (open) => {
  if (!open) return
  const name = `그룹 ${formatDateTimeLocal(new Date().toISOString())}`
  // Two saved within a minute are two groups.
  let n = 1
  groupName.value = name
  while (sameName.value) groupName.value = `${name} (${++n})`
  groupDescription.value = ''
})
const confirmSave = () => {
  const name = groupName.value.trim()
  if (!name || !items.value.length) return
  cart.saveCurrentGroup(name, groupDescription.value.trim())
  saving.value = false
  say(`'${name}' 저장했습니다`)
}

const savedOpen = ref(false)
const confirmId = ref('')
watch(savedOpen, () => {
  confirmId.value = ''
})
const load = (group: AfmSavedGroup, mode?: 'replace' | 'merge') => {
  if (!mode && items.value.length) {
    confirmId.value = group.id
    return
  }
  const leftOut = cart.loadSavedGroup(group.id, mode === 'merge')
  savedOpen.value = false
  const done = mode === 'replace' ? '바꿨습니다' : mode === 'merge' ? '합쳤습니다' : '불러왔습니다'
  say(`'${group.name}' ${mode === 'replace' ? '그룹으로 ' : ''}${done}${leftOut ? ` · 최대 ${AFM_GROUP_MAX}건이라 ${leftOut}건은 담지 못했습니다` : ''}`, leftOut > 0)
}
</script>
