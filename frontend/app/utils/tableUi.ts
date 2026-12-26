/**
 * The UTable slot classes the ebeam analytics tables share.
 *
 * Bound by the Recipe 현황 tables: the ranking table, and the fleet table and
 * equipment compare of recipe-tat and fail-issue. H/W 관리's MDC tables take it too.
 *
 * The zinc in `tr` is deliberate and sanctioned: DESIGN.md keeps zinc for
 * table hovers and the empty-state message, and nowhere else.
 *
 * NOT the same preset as `recipeTableUi` (utils/recipeView.ts), which the
 * recipe-search tables use. That one still carries the pre-sweep header
 * (a zinc header band). Do not
 * merge them without deciding which header the recipe-search tables should
 * have — that is a design decision, not a refactor.
 *
 * Sizes and colors are utilities, not `.sk-value` / `.sk-label`: the theme's own
 * `text-sm text-highlighted` would win over a role class.
 */
export const analyticsTableUi = {
  tr: 'transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50',
  td: 'py-1.5 px-3 text-[12px] whitespace-nowrap overflow-hidden text-ellipsis tabular-nums text-(--sk-ink)',
  th: 'py-2 px-3 text-[11px] text-(--sk-ink-muted)'
} as const

/**
 * Cells of the tool tables (장비 리스트, 스토리지, PPID 미접속), passed as `:ui`.
 * UTable reads only `tr` from its table-level `:meta`, so `td` / `th` classes put
 * there do nothing.
 */
export const toolTableUi = {
  td: 'py-1.5 px-3 text-xs text-(--sk-ink)',
  th: 'py-2 px-3 text-[11px] text-(--sk-ink-muted)'
} as const

/** Column `meta` for a number: right-aligned mono under a right-aligned header. */
export const NUMBER_COLUMN = {
  class: { th: 'text-right', td: 'text-right font-mono tabular-nums' }
} as const
