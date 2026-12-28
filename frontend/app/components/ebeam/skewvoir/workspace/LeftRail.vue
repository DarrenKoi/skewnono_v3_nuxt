<template>
  <aside class="flex w-60 shrink-0 flex-col gap-5 overflow-y-auto border-r border-(--sk-border) bg-(--sk-surface) px-3 py-4">
    <!-- View modes — the back-to-search escape hatch sits directly above them and
         is the only saturated control here, so it never reads as a view mode. -->
    <section>
      <UButton
        block
        variant="solid"
        icon="i-lucide-arrow-left"
        label="검색으로"
        size="sm"
        class="mb-3 justify-start bg-(--sk-accent) font-semibold text-white shadow-sm ring-1 ring-(--sk-accent-border) hover:bg-(--sk-accent) hover:brightness-110 focus-visible:outline-(--sk-accent)"
        @click="ws.goSearch()"
      />
      <p class="mb-2 px-1 sk-eyebrow">
        WORKSPACE
      </p>
      <ul class="space-y-1">
        <li
          v-for="mode in ws.viewModes"
          :key="mode.kind"
        >
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-(--sk-r-nav) px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :disabled="!canShow(mode.kind)"
            :aria-disabled="!canShow(mode.kind)"
            :title="canShow(mode.kind) ? undefined : '이미지 전용 실행이라 CD 화면이 없습니다.'"
            :class="mode.kind === analysis.shownKind.value
              ? 'bg-(--sk-ink) text-(--sk-ink-fg)'
              : 'text-zinc-600 hover:bg-zinc-500/10 dark:text-zinc-300'"
            @click="ws.openView(mode.kind)"
          >
            <span
              class="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border"
              :class="mode.kind === analysis.shownKind.value
                ? 'border-(--sk-ink-fg)/40 bg-(--sk-ink-fg)/15'
                : 'border-zinc-300 dark:border-zinc-600'"
            >
              <UIcon
                v-if="mode.kind === analysis.shownKind.value"
                name="i-lucide-check"
                class="h-3 w-3"
              />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[12.5px] font-semibold">{{ mode.label }}</span>
              <span
                class="block truncate text-xs"
                :class="mode.kind === analysis.shownKind.value ? 'text-(--sk-ink-fg)/70' : 'text-(--sk-ink-muted)'"
              >{{ mode.sub }}</span>
            </span>
            <UKbd
              :value="String(mode.index)"
              size="sm"
              :class="mode.kind === analysis.shownKind.value ? 'opacity-80' : 'opacity-60'"
            />
          </button>
        </li>
      </ul>
    </section>

    <!-- CURRENT SELECTION — scope, the active parameter, counts, and the member
         list. Every measurement is rendered through the SAME two-line shape
         (lot over `eqp · time`), focus included, so the rail states an msr's
         identity exactly one way; the old `Focus` row restated it as a raw msr
         id that the 240px rail truncated to `20260509_EDGE_PROFILE_…`.

         Which views let you click a member is `canSwitchFocus` below, and the
         reasoning is at `rendersFocusAlone` (utils/skewvoirAnalysis/curatedSet.ts).

         Enlarge (⤢) opens the full-detail modal; 분석 준비 상태 opens the readiness modal. -->
    <section
      v-if="ws.selection.value"
      class="space-y-2 border-t border-(--sk-border-soft) pt-4"
    >
      <p class="mb-2 px-1 sk-eyebrow">
        SELECTION
      </p>
      <div class="flex items-center justify-between gap-2 px-1">
        <span
          class="inline-flex items-center gap-1 rounded-(--sk-r-chip) px-1.5 py-0.5 text-xs font-semibold"
          :class="isSet
            ? 'bg-(--sk-accent-soft) text-(--sk-brand-ink)'
            : 'bg-(--sk-chip-bg) text-(--sk-ink-muted)'"
        >
          <UIcon
            :name="isSet ? 'i-lucide-layers' : 'i-lucide-focus'"
            class="h-3 w-3"
          />
          {{ isSet ? '세트 비교' : '단일 측정' }}
        </span>
        <UButton
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-maximize-2"
          aria-label="상세 보기"
          @click="detailOpen = true"
        />
      </div>

      <!-- The one fact here that is NOT per-measurement: which parameter every
           chart below is following. Lot and eq moved into the member rows. -->
      <div class="flex items-baseline justify-between gap-2 px-1 text-[12px]">
        <span class="sk-label">Param</span>
        <span class="truncate font-mono text-(--sk-ink)">{{ analysis.activeParamLabel.value }}</span>
      </div>

      <!-- Compact counts. 호환 goes to an em dash — and drops the OK colour for
           the neutral chip — when nothing was counted, because the manifest
           derives the count from the files that loaded and the focus loads on
           its own path: with no set files it compares the focus against itself
           and reports 호환 1 beside a nine-row member list.
           isSetCompatibilityKnown owns that line and names the two situations
           it covers (a cold set load, and the Dashboard permanently).

           제외 needs no such gate: it is already hidden at 0, and 0 is exactly
           what an uncounted set yields, so it stays silent rather than
           claiming nothing was excluded. -->
      <div class="flex flex-wrap items-center gap-1 px-1">
        <span
          class="rounded-(--sk-r-chip) px-1.5 py-0.5 font-mono text-xs"
          :class="compatibilityKnown
            ? 'bg-(--sk-ok-soft) text-(--sk-ok-ink)'
            : 'bg-(--sk-chip-bg) text-(--sk-ink-muted)'"
          :title="compatibilityKnown ? undefined : '세트 파일을 불러온 뒤 계산됩니다.'"
        >호환 {{ compatibilityKnown ? counts.compatible : '—' }}</span>
        <span
          v-if="counts.excluded > 0"
          class="rounded-(--sk-r-chip) bg-(--sk-bad-soft) px-1.5 py-0.5 font-mono text-xs text-(--sk-bad-ink)"
        >제외 {{ counts.excluded }}</span>
        <span
          v-if="analysis.setOverflowCount.value > 0"
          class="rounded-(--sk-r-chip) bg-(--sk-warn-soft) px-1.5 py-0.5 font-mono text-xs text-(--sk-warn-ink)"
          :title="`세트는 최대 ${TREND_LIMIT}건입니다. 고른 순서의 뒤쪽 ${analysis.setOverflowCount.value}건은 분석에 들어가지 않았습니다.`"
        >상한 초과 {{ analysis.setOverflowCount.value }}</span>
      </div>

      <!-- Load failures, here rather than per view: the rail is on screen in
           every view, and most views fall to an empty state on a failed fetch
           with no way to ask again. -->
      <div
        v-if="analysis.focusError.value || analysis.setError.value"
        class="flex items-center justify-between gap-2 rounded-(--sk-r-chip) bg-(--sk-bad-soft) px-2 py-1.5 text-xs text-(--sk-bad-ink)"
      >
        <span>{{ analysis.focusError.value ? '측정을 불러오지 못했습니다.' : '세트 일부를 불러오지 못했습니다.' }}</span>
        <UButton
          color="neutral"
          variant="soft"
          size="xs"
          icon="i-lucide-rotate-cw"
          label="다시 시도"
          @click="analysis.focusError.value ? analysis.retryFocus() : analysis.retrySet()"
        />
      </div>

      <!-- Member list. One markup shape, two behaviours: `rowTag` swaps the row
           between a focus button and a plain div, so the two variants cannot
           drift apart in type, spacing or truncation. What differs is the
           interaction and the focus highlight that comes with it — an inert
           list marks nothing, because a set assembled to be read TOGETHER
           should not nominate one of its members. -->
      <div class="flex items-center justify-between gap-2 px-1">
        <span class="sk-meta">{{ isSet ? `비교 세트 · ${members.length}` : '측정' }}</span>
        <button
          v-if="canSwitchFocus"
          type="button"
          class="text-xs text-(--sk-ink-muted) transition-colors hover:text-(--sk-ink)"
          @click="deselectToFocus"
        >
          선택 해제
        </button>
      </div>
      <ul class="space-y-1">
        <li
          v-for="member in members"
          :key="member.msr"
          class="relative"
        >
          <component
            :is="rowTag"
            v-bind="rowAttrs(member)"
            class="flex w-full min-w-0 flex-col gap-0.5 rounded-(--sk-r-nav) px-2 py-1.5 text-left transition-colors"
            :class="rowClass(member)"
            :title="member.msr"
          >
            <!-- Both lines are DATA (a lot id, an equipment id, a capture
                 time), so both sit at the 12px floor DESIGN.md sets for a
                 value; the 11px tier is for chrome that names things. Weight
                 and colour carry the hierarchy between them instead. -->
            <span
              class="flex min-w-0 items-center gap-1.5"
              :class="isSet ? 'pr-11' : ''"
            >
              <span
                class="min-w-0 truncate font-mono text-[12px] font-semibold"
                :class="member.pressed ? '' : 'text-(--sk-ink)'"
              >{{ member.lot }}</span>
              <!-- DESIGN.md `category-tag`: a tag naming which peer group a row
                   belongs to, no verdict attached. Shaped after its named
                   reference, `ebeam/rules/MemoryChip.vue` — 6px radius, the
                   sanctioned neutral triple. NEUTRAL for every fab, never a
                   hue per value: with 17 fabs this is the ">= 3 values get no
                   colour encoding" case, so the four characters do the telling
                   apart and the tag is only a container. -->
              <span
                v-if="member.fab"
                class="shrink-0 rounded-[var(--sk-r-sidebar)] border px-1.5 font-mono text-xs"
                :class="member.pressed
                  ? 'border-transparent bg-black/16 text-(--sk-brand-fg)'
                  : 'border-(--sk-border) bg-(--sk-muted-surface) text-(--sk-ink-muted)'"
              >{{ member.fab }}</span>
            </span>
            <span
              v-if="member.sub"
              class="min-w-0 truncate font-mono text-[12px]"
              :class="{ 'text-(--sk-ink-muted)': !member.pressed }"
            >{{ member.sub }}</span>
          </component>
          <!-- S7 — role assignment, so terracotta `sk-chip`. A sibling of the
               row, not a child: the row is itself a button on focus-only views.
               Pinned over the lot line (which pads to make room) so the
               `eqp · time` line keeps its full 240px-rail width. -->
          <SkChip
            v-if="isSet"
            size="sm"
            class="absolute top-1 right-1 px-1.5! py-0!"
            label="기준"
            :active="member.base"
            :title="member.base ? '기준에서 빼기' : '기준으로 지정 — 나머지 측정이 대상이 됩니다'"
            @click="toggleBaseline(member.msr)"
          />
        </li>
      </ul>
      <p
        v-if="isSet && ws.baseline.value.length"
        class="px-1 sk-meta"
      >
        기준 {{ ws.baseline.value.length }} · 대상 {{ members.length - ws.baseline.value.length }} — 이 세트 안에서 손으로 나눈 기준입니다. Time-Series 와 위치 비교에 반영됩니다.
      </p>

      <!-- Readiness modal opener -->
      <UButton
        block
        color="neutral"
        variant="soft"
        size="xs"
        class="justify-start"
        icon="i-lucide-list-checks"
        :label="`분석 준비 상태${counts.excluded > 0 ? ` · 제외 ${counts.excluded}` : ''}`"
        @click="emit('openReadiness')"
      />
    </section>

    <!-- Full-detail enlarge modal -->
    <EbeamSkewvoirWorkspaceSelectionDetailModal
      v-if="ws.selection.value"
      v-model:open="detailOpen"
      :ws="ws"
      :analysis="analysis"
    />

    <!-- Thresholds — the rail rule: they change what every verdict means, on
         측정 개요 as much as on Time-Series, so they live here, not in a lens. -->
    <EbeamSkewvoirWorkspaceAnomalyThresholds
      v-if="ws.selection.value"
      :model-value="ws.anomalyCfg.value"
      class="border-t border-(--sk-border) pt-4"
      @update:model-value="ws.setAnomalyCfg($event)"
    />

    <!-- Actions — separated from the selection above by its own bordered section -->
    <section
      v-if="ws.selection.value"
      class="border-t border-(--sk-border) pt-4"
    >
      <p class="mb-2 px-1 sk-eyebrow">
        ACTIONS
      </p>
      <div class="space-y-1.5">
        <UButton
          v-for="action in actions"
          :key="action.label"
          block
          color="neutral"
          variant="ghost"
          size="sm"
          class="justify-start"
          :icon="action.icon"
          :label="action.label"
          :disabled="action.disabled"
          :title="action.title"
          @click="action.onClick()"
        />
      </div>
    </section>

    <!-- S8 검토 영수증. The memo is session-only: it rides into the file and is
         stored nowhere. -->
    <UModal
      v-model:open="receiptOpen"
      title="검토 영수증"
      description="지금 화면의 비교 대상·설정·수치를 Excel 파일로 남깁니다."
    >
      <template #body>
        <div class="flex flex-col gap-3">
          <UFormField label="메모">
            <UTextarea
              v-model="receiptMemo"
              placeholder="이 검토에서 본 것을 적어 두세요 (선택 · 저장되지 않고 파일에만 들어갑니다)"
              :rows="4"
              class="w-full"
            />
          </UFormField>
          <p class="sk-meta">
            {{ RECEIPT_CAUTION }}
          </p>
          <div class="flex justify-end">
            <UButton
              color="primary"
              icon="i-lucide-download"
              label="내려받기"
              :loading="receiptBusy"
              :disabled="!receiptOk"
              @click="downloadReceipt"
            />
          </div>
        </div>
      </template>
    </UModal>
  </aside>
</template>

<script setup lang="ts">
import type { SkewvoirViewKind, SkewvoirWorkspace } from '~/composables/useSkewvoirWorkspace'
import type { SkewvoirAnalysis } from '~/composables/useSkewvoirAnalysis'
import { copyTextToClipboard, downloadBlob, filenameFromDisposition } from '~/utils/tableExport'
import { formatRecipeTimestamp, recipeDetailId, recipeDetailRoute } from '~/utils/recipeView'
import { TREND_LIMIT, isSetCompatibilityKnown, rendersFocusAlone, shownView } from '~/utils/skewvoirAnalysis/curatedSet'
import { formatSelectionSummary } from '~/utils/skewvoirAnalysis/summary'
import { RECEIPT_CAUTION, buildReviewReceipt, receiptFilename, receiptReady, receiptSheets } from '~/utils/skewvoirAnalysis/receipt'
import { downloadWorkbook } from '~/utils/xlsx'
import { SEM_TOOL_TYPES } from '~/utils/toolType'

const props = defineProps<{ ws: SkewvoirWorkspace, analysis: SkewvoirAnalysis }>()

const emit = defineEmits<{ openReadiness: [] }>()

const detailOpen = ref(false)

// A comparison set (scope=set with 2+ members) vs. a single measurement. It
// picks the section headings and the scope chip; the member ROWS render the
// same either way, because parseMsrList falls the `msrs` list back to the lone
// focus `msr`, so a single measurement is just a set of one.
const isSet = computed(() => props.analysis.scope.value === 'set' && props.analysis.msrList.value.length >= 2)

// Whether a member row may be clicked to move the focus. Two conditions, and
// both are about there being a choice to make: a view that draws ONE
// measurement and so needs to be told which (rendersFocusAlone owns that list
// and the reasoning behind it), and a SET — with one measurement there is
// nothing to switch to, and a lone row rendered as a permanently-pressed
// toggle offers a choice that isn't.
const canSwitchFocus = computed(() =>
  rendersFocusAlone(props.analysis.shownKind.value) && isSet.value
)

// An image-only run has no CD, so a view that would draw it is not offered.
const canShow = (kind: SkewvoirViewKind): boolean =>
  shownView(kind, props.analysis.scope.value, props.analysis.imageOnlyRun.value) === kind

const counts = computed(() => props.analysis.manifest.value.counts)

// Whether `counts.compatible` may be shown as a number. Reads setFiles rather
// than a pending flag on purpose — see isSetCompatibilityKnown.
const compatibilityKnown = computed(() => isSetCompatibilityKnown({
  members: props.analysis.msrList.value.length,
  loaded: props.analysis.setFiles.value.size
}))

interface RailMember {
  msr: string
  lot: string
  sub: string
  /** Empty unless the set actually spans fabs — see `namesFab` in `members`. */
  fab: string
  /** Drawn as the active row. Folded in here rather than left as a bare
   *  `active` flag because every consumer wants it AND-ed with canSwitchFocus:
   *  an inert list highlights nothing, so there is no second reading. */
  pressed: boolean
  /** In the hand-picked baseline group (URL `base`). */
  base: boolean
}

// One shape for every measurement in the rail: `lot` over `eqp · time`.
//
// The meas_hist row is the source. A DEEP-LINKED msr may have no row (the
// analysis route loads a file by msr alone, deliberately, so a shared link
// works before/without its history) — for the focus we then fall back to the
// identity the URL itself carries, which is exactly what those `lot`/`eq`/`cap`
// params exist for. With neither, the raw msr id stands in: unreadable at 240px
// but honest, and the `title` carries it in full for a hover.
//
// The URL fallback is built ONCE above the loop: it can only ever apply to the
// focus row, so deriving it per member was 30 evaluations of a string that has
// at most one consumer. It goes through formatRecipeTimestamp for the same
// reason msrLabel does — `cap` is a raw ISO stamp copied out of the meas_hist
// row, so without it a deep-linked row reads `ECDX285 · 2026-05-09T12:00:00Z`
// directly beneath siblings reading `ECDX285 · 2026-05-09 12:00`.
const members = computed<RailMember[]>(() => {
  const rows = props.analysis.rowByMsr.value
  const sel = props.ws.selection.value
  const focus = props.analysis.focusMsr.value
  const clickable = canSwitchFocus.value
  const msrs = props.analysis.msrList.value
  const cap = sel?.capturedAt && sel.capturedAt !== '—' ? formatRecipeTimestamp(sel.capturedAt) : ''
  const urlSub = [sel?.eq, cap].filter(Boolean).join(' · ')

  // A set CAN span fabs — the search is fab-filterable but does not have to be,
  // and comparing one recipe across fabs is a real reading. That matters here
  // because the recipe is a different copy in each fab, so a cross-fab set is
  // comparing measurements taken under settings that may genuinely differ.
  // Named only when it actually varies: at 240px the prefix costs the sub-line
  // its minutes, and a single-fab set has nothing to disambiguate.
  const fabs = new Set(msrs.map(msr => rows.get(msr)?.fab_name).filter(Boolean))
  const namesFab = fabs.size > 1
  const base = new Set(props.ws.baseline.value)

  return msrs.map((msr) => {
    const row = rows.get(msr)
    const isUrlFocus = sel?.msr === msr
    return {
      msr,
      lot: row?.lot_id || (isUrlFocus ? sel.lot : '') || msr,
      // msrLabel already reads `eqp · time` off the row; it returns the bare
      // msr id when there is no row, which would restate the line above it.
      sub: row ? props.analysis.msrLabel(msr) : (isUrlFocus ? urlSub : ''),
      // Beside the lot, NOT prepended to `sub`: at 240px `eqp · time` already
      // fills that line, and a fab prefix there truncates away the very
      // timestamp a Time-Series comparison is read by. The lot line has room.
      fab: namesFab && row ? row.fab_name : '',
      pressed: clickable && msr === focus,
      base: base.has(msr)
    }
  })
})

// The row's tag and its behavioural attributes, assembled together rather than
// re-branching on canSwitchFocus at each binding site. Mirrors sk/NavPill.vue's
// `resolvedTag` + `rootAttrs`, and for the same reason: nothing structurally
// stops a `:is` from drifting out of step with a separately-guarded `:type` or
// `@click`, so adding one attribute later means finding every guard. Here it is
// one object.
const rowTag = computed(() => (canSwitchFocus.value ? 'button' : 'div'))

const rowAttrs = (member: RailMember): Record<string, unknown> =>
  canSwitchFocus.value
    ? {
        'type': 'button',
        'aria-pressed': member.pressed,
        'onClick': () => props.analysis.setFocusedMsr(member.msr)
      }
    : {}

// State-only classes; the row's geometry stays at the call site.
const rowClass = (member: RailMember): string => {
  if (member.pressed) return 'bg-(--sk-brand) text-(--sk-brand-fg)'
  return canSwitchFocus.value ? 'hover:bg-(--sk-chip-bg)' : ''
}

const toggleBaseline = (msr: string) => {
  const base = props.ws.baseline.value
  props.ws.setBaseline(base.includes(msr) ? base.filter(id => id !== msr) : [...base, msr])
}

// 선택 해제 — empty the set down to the focused MSR. Offered only where the
// focus is meaningful (a set on a focus-only view); the ⤢ modal's 세트 편집 is
// the general editor, and can add as well as remove.
const deselectToFocus = () => {
  const focus = props.analysis.focusMsr.value
  if (focus) props.ws.setMsrs([focus])
}

const toast = useToast()
const router = useRouter()

// The "Recipe 열어 보기" target for the focus measurement, in the existing
// recipe-detail page — or null when the measurement cannot address it yet.
//
// Every field comes off the meas_hist focus ROW, never off `selection`. The
// selection's `recipe` is the BARE display half (`ADI_CD_BIAS_001`) — the
// landing page actively strips the class prefix off recent entries — while the
// detail screens are addressed by the class-qualified `full_name`. Handing over
// the bare half is a 502 at the office AND at home, surfacing as
// "Recipe 내용을 불러오지 못했습니다." on the page that just opened.
// `recipeDetailId` (utils/recipeView.ts) owns that rule and its reasoning.
//
// The route is fab-scoped and the analysis route is not, so the fab comes off
// the same row. No row — meas_hist still loading, or a deep-linked msr it has
// no row for — DISABLES the button rather than dropping the click silently.
//
// The fab is not decoration: the same recipe name is a DIFFERENT recipe per
// fab (each fab's tools hold their own .idp, and the office adapter locates it
// per fab), so the button names the copy it is about to open rather than
// letting the reader assume there is only one.
const focusFab = computed(() => props.analysis.focusRow.value?.fab_name ?? '')

const recipeTarget = computed(() => {
  const row = props.analysis.focusRow.value
  if (!row || !focusFab.value) return null
  return recipeDetailRoute(props.ws.toolType, focusFab.value, 'open', recipeDetailId(row), 'redis', focusFab.value)
})

const openRecipe = () => {
  if (!recipeTarget.value) return
  window.open(router.resolve(recipeTarget.value).href, '_blank', 'noopener')
}

// The FAILURE toast is the copy-it-yourself fallback, so it has to carry the
// whole text — and msr ids like `20260509_ADI_CD_BIAS_ABC123_STD_00001_
// KPB266344_ECDX285` offer the browser no break opportunity, so without
// break-all the toast runs them past its right edge and silently clips the
// middle. Same treatment as the msr id in ReadinessModal.
const copyToastUi = { description: 'break-all' }

// copyTextToClipboard, not navigator.clipboard: the Clipboard API is
// secure-context only and production is served over plain http://, where
// `navigator.clipboard` is undefined. The util carries the execCommand
// fallback that keeps this working there.
//
// The SUCCESS toast deliberately does NOT echo what was copied. It used to, and
// with a comparison set that meant a wall of text — the summary plus a URL
// carrying every msr id in full — covering the charts the engineer had just
// come back to read. A confirmation only has to confirm; the text is already on
// the clipboard, which is where it was wanted.
const copyToClipboard = async (text: string, okTitle: string) => {
  if (await copyTextToClipboard(text)) {
    toast.add({ title: okTitle, icon: 'i-lucide-clipboard-check', color: 'success' })
  } else {
    toast.add({ title: '복사하지 못했습니다', description: text, icon: 'i-lucide-triangle-alert', color: 'warning', ui: copyToastUi })
  }
}

const route = useRoute()
const { createShortLink } = useShortLink()

// A `/s/<code>` link when the shortener answers, the full URL when it does not.
// Never a failure: the user asked for a link, and the long one still works.
const linkToShare = async () => (await createShortLink(route.fullPath)) ?? props.ws.shareUrl()

const share = async () => copyToClipboard(await linkToShare(), '링크가 복사되었습니다')

// Selection facts as paste-ready text (messenger / report hand-off). The link
// rides along shortened for the same reason it does in `share` — in a set the
// URL was by far the longest line of the summary. The count is in the title
// because it is the one fact the (now bodyless) toast cannot otherwise convey:
// that the summary describes the FOCUS msr, out of several selected.
const copySummary = async () => {
  const sel = props.ws.selection.value
  if (!sel) return
  copyToClipboard(
    formatSelectionSummary(sel, props.analysis.activeParamLabel.value, await linkToShare()),
    isSet.value
      ? `요약이 복사되었습니다 · 세트 ${members.value.length}개 중 focus`
      : '요약이 복사되었습니다'
  )
}

// The MinIO originals behind this measurement: the raw .MSR text the tool
// wrote, and the post-processed pickle every analysis on this page is built
// from. Always the FOCUS msr, never the whole set — a set download would be a
// server-side zip of hundreds of megabytes, and the label says which one it is
// so there is nothing to mistake.
//
// Fetched rather than linked. A plain <a download> would navigate the SPA away
// on any non-200 (an expired pickle answers 410), taking the workspace state
// with it; a fetch lets the failure be a toast and leaves the page standing.
const downloading = ref('')

const downloadArtifact = async (kind: 'raw' | 'pkl') => {
  const msr = props.ws.selection.value?.msr
  if (!msr || downloading.value) return

  downloading.value = kind
  try {
    const response = await fetch(`/api/msr-file/download?msr=${encodeURIComponent(msr)}&kind=${kind}`)
    if (!response.ok) {
      // The backend tells expiry (410) apart from a missing file (404) on
      // purpose — pickles are deleted at 61 days as a matter of routine, and
      // "보존 기간이 지났습니다" is a different thing to tell someone than
      // "없습니다". Its message is already Korean, so show it.
      const detail = await response.json().catch(() => null)
      toast.add({
        title: '파일을 받지 못했습니다',
        description: detail?.error ?? `서버가 ${response.status} 를 반환했습니다.`,
        icon: 'i-lucide-triangle-alert',
        color: 'warning'
      })
      return
    }
    const served = filenameFromDisposition(response.headers.get('Content-Disposition'))
    downloadBlob(served ?? `${msr}.${kind === 'raw' ? 'MSR' : 'pkl'}`, await response.blob())
  } catch {
    toast.add({ title: '파일을 받지 못했습니다', description: '네트워크 오류로 다운로드가 중단되었습니다.', icon: 'i-lucide-triangle-alert', color: 'warning' })
  } finally {
    downloading.value = ''
  }
}

// S8 검토 영수증 — the numbers on screen as a file, because the link stops
// reproducing once the pickles age out. receipt.ts owns what goes in it; this
// only hands over the state and reports a failed write.
const receiptOpen = ref(false)
const receiptMemo = ref('')
const receiptBusy = ref(false)
// Home data: the receipt says the relations in it are the generator's.
const { isMock } = useDataMode('msr_file')

const receiptOk = computed(() => receiptReady({
  scope: props.analysis.scope.value,
  focusLoaded: !!props.analysis.focusFile.value,
  setResolved: props.analysis.setRows.value.length,
  setLoaded: props.analysis.setFiles.value.size,
  setPending: props.analysis.setPending.value,
  setError: props.analysis.setError.value,
  loadedKey: props.analysis.setFilesKey.value,
  wantedKey: props.analysis.setKey.value
}))

const downloadReceipt = async () => {
  const sel = props.ws.selection.value
  // Re-checked here: the set can change or fail while the modal is open.
  if (!sel || receiptBusy.value || !receiptOk.value) return
  const a = props.analysis
  const receipt = buildReviewReceipt({
    generatedAt: new Date(),
    toolLabel: props.ws.toolLabel,
    scope: a.scope.value,
    selection: sel,
    parameter: a.activeParam.value,
    parameterLabel: a.activeParamLabel.value,
    unit: a.activeUnit.value,
    msrList: a.msrList.value,
    rowByMsr: a.rowByMsr.value,
    focusFile: a.focusFile.value,
    setFiles: a.setFiles.value,
    excluded: a.manifest.value.excluded,
    baselineGroups: a.baselineGroups.value,
    siteDeltaReady: a.siteDeltaReady.value,
    anomalyCfg: a.anomalyCfg.value,
    radialModel: a.radialModel.value,
    waferGeo: a.waferGeo.value,
    tsBaseline: props.ws.tsBaseline.value,
    toolSkew: a.toolSkew.value,
    featureRows: a.featureRows.value,
    featureRegistry: a.featureRegistry.value,
    acrossAxes: { x: a.acrossX.value, y: a.acrossY.value },
    demoData: isMock.value,
    shareUrl: props.ws.shareUrl(),
    memo: receiptMemo.value
  })
  receiptBusy.value = true
  try {
    await downloadWorkbook(receiptFilename(receipt), receiptSheets(receipt))
    receiptOpen.value = false
  } catch {
    // exceljs is a dynamic import: a redeploy under an open tab 404s the chunk.
    toast.add({ ...EXCEL_DOWNLOAD_FAILED })
  } finally {
    receiptBusy.value = false
  }
}

// Per-table Excel export lives on the data table, not here. Annotation (per-MSR
// triage notes) is tracked in .scratch/skewvoir-annotation/ — no UI until it works.
const actions = computed<{ label: string, icon: string, disabled: boolean, title?: string, onClick: () => void }[]>(() => [
  { label: '요약 복사', icon: 'i-lucide-clipboard-list', disabled: false, onClick: copySummary },
  {
    label: '검토 영수증',
    icon: 'i-lucide-receipt-text',
    disabled: !receiptOk.value,
    title: receiptOk.value
      ? undefined
      : (props.analysis.scope.value === 'set'
          ? '세트 전체를 불러온 화면에서 받을 수 있습니다. 측정 개요는 focus 측정만 불러옵니다.'
          : '측정을 불러온 뒤 받을 수 있습니다.'),
    onClick: () => { receiptOpen.value = true }
  },
  // The recipe-open page exists for the Hitachi families only; the AMAT
  // recipe tabs are recipe_usage views with no single-recipe route.
  ...((SEM_TOOL_TYPES as readonly string[]).includes(props.ws.toolType)
    ? [{
        label: focusFab.value ? `Recipe 열어보기 · ${focusFab.value}` : 'Recipe 열어보기',
        icon: 'i-lucide-file-search',
        disabled: !recipeTarget.value,
        onClick: openRecipe
      }]
    : []),
  { label: 'Share', icon: 'i-lucide-share-2', disabled: false, onClick: share },
  {
    label: 'MSR 원본 받기',
    icon: 'i-lucide-file-down',
    disabled: downloading.value !== '',
    onClick: () => downloadArtifact('raw')
  },
  {
    label: 'Pickle 받기',
    icon: 'i-lucide-file-archive',
    disabled: downloading.value !== '',
    onClick: () => downloadArtifact('pkl')
  }
])
</script>
