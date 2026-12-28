import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractSignature,
  compareToReference,
  buildAnalysisManifest,
  siteKeysFromRows,
  type SignatureSource
} from './compatibility.ts'
import type { CompatibilitySignature } from './types.ts'

// ---------------------------------------------------------------------------
// Fixture factory — a minimal MsrFileResponse-shaped source. The real mock
// response (MsrFileResponse) structurally satisfies SignatureSource, so these
// hand-crafted plain objects exercise the same extraction path.
// ---------------------------------------------------------------------------
interface Opts {
  recipe?: string
  unit?: string
  layoutHash?: string
  revision?: string
  mags?: number[]
  methods?: string[]
  parameter?: string
  noRecipe?: boolean
  // Layout-defining coordinate context. `chipArray` participates in the layout
  // comparison; `mapOffset` deliberately does not (it varies per run).
  chipArray?: string
  mapOffset?: string
}

const source = (msr: string, opts: Opts = {}): SignatureSource => {
  const parameter = opts.parameter ?? 'CD_TOP'
  const mags = opts.mags ?? [200015, 200015]
  const methods = opts.methods ?? mags.map(() => 'Score')
  return {
    msr,
    exe_detail_info: {
      recipe_name: opts.noRecipe ? undefined : (opts.recipe ?? 'RCP_A'),
      idp_name: opts.noRecipe ? undefined : `/Recipe/${opts.recipe ?? 'RCP_A'}.idp`,
      idw_name: opts.noRecipe ? undefined : `/Recipe/${opts.recipe ?? 'RCP_A'}.idw`,
      wafer_size: '300000000',
      chip_array: opts.chipArray ?? '40,56',
      chip_pitch: '7500000,5357142',
      map_offset: opts.mapOffset ?? '0,0',
      map_origin: '20,28',
      recipe_revision: opts.revision,
      site_layout_hash: opts.layoutHash
    },
    parameters: [{ parameter, unit: opts.unit ?? 'nm' }],
    rows: mags.map((m, i) => ({
      parameter,
      meas_method: methods[i] ?? 'Score',
      object_type: 'MP',
      meas_kind: 'Multi Point',
      meas_condition_mag: m,
      meas_condition_vac: 800,
      meas_condition_pixel: '512,512'
    }))
  }
}

/** A source whose rows carry site identity — the columns siteKeysFromRows reads.
 *  Sites are `[chip_number, mp_number]` pairs; everything else mirrors `source`,
 *  whose rows deliberately omit them (a trimmed row must stay legal). */
const sited = (
  msr: string,
  sites: readonly (readonly [string, number])[],
  opts: Opts = {}
): SignatureSource => ({
  ...source(msr, opts),
  rows: sites.map(([die, mp]) => ({
    parameter: opts.parameter ?? 'CD_TOP',
    meas_method: 'Score',
    object_type: 'MP',
    meas_kind: 'Multi Point',
    meas_condition_mag: 200015,
    meas_condition_vac: 800,
    meas_condition_pixel: '512,512',
    chip_number: die,
    mp_number: mp
  }))
})

// ---------------------------------------------------------------------------
// extractSignature — known vs unknown-safe fields
// ---------------------------------------------------------------------------
test('extractSignature marks recipe identity + unit KNOWN and revision/layout UNKNOWN', () => {
  const sig = extractSignature(source('msr-1', { recipe: 'RCP_A', unit: 'nm' }), 'CD_TOP')
  assert.equal(sig.recipe.state, 'known')
  assert.equal(sig.unit.state, 'known')
  if (sig.unit.state === 'known') assert.equal(sig.unit.value, 'nm')
  // Absent from the Phase-1 mock → never fabricated.
  assert.equal(sig.recipeRevision.state, 'unknown')
  assert.equal(sig.siteLayoutHash.state, 'unknown')
})

test('extractSignature keeps a present layout hash KNOWN (office-provided path)', () => {
  const sig = extractSignature(source('msr-1', { layoutHash: 'L1' }), 'CD_TOP')
  assert.equal(sig.siteLayoutHash.state, 'known')
  if (sig.siteLayoutHash.state === 'known') assert.equal(sig.siteLayoutHash.value, 'L1')
})

test('extractSignature reduces a per-row-varying field to single / mixed / unknown', () => {
  const single = extractSignature(source('m', { mags: [200015, 200015] }), 'CD_TOP')
  assert.equal(single.mag.state, 'single')

  const mixed = extractSignature(source('m', { mags: [200015, 250030] }), 'CD_TOP')
  assert.equal(mixed.mag.state, 'mixed')

  // 0 is the empty-row sentinel — dropped, leaving no real value → unknown.
  const empty = extractSignature(source('m', { mags: [0, 0] }), 'CD_TOP')
  assert.equal(empty.mag.state, 'unknown')
})

test('extractSignature flags missing recipe identity as unknown (drives metadata-missing)', () => {
  const sig = extractSignature(source('m', { noRecipe: true }), 'CD_TOP')
  assert.equal(sig.recipe.state, 'unknown')
})

// ---------------------------------------------------------------------------
// compareToReference — exclusion reason codes
// ---------------------------------------------------------------------------
const sig = (msr: string, opts: Opts = {}): CompatibilitySignature =>
  extractSignature(source(msr, opts), opts.parameter ?? 'CD_TOP')

test('compatible signatures produce no exclusion reasons', () => {
  const ref = sig('ref', { recipe: 'RCP_A', unit: 'nm' })
  assert.deepEqual(compareToReference(ref, sig('c', { recipe: 'RCP_A', unit: 'nm' })), [])
})

test('recipe / unit / method / layout conflicts each get a distinct reason code', () => {
  const ref = sig('ref', { recipe: 'RCP_A', unit: 'nm', layoutHash: 'L1', methods: ['Score', 'Score'] })
  assert.deepEqual(
    compareToReference(ref, sig('c', { recipe: 'RCP_B', unit: 'nm', layoutHash: 'L1', methods: ['Score', 'Score'] })),
    ['recipe-mismatch']
  )
  assert.deepEqual(
    compareToReference(ref, sig('c', { recipe: 'RCP_A', unit: 'um', layoutHash: 'L1', methods: ['Score', 'Score'] })),
    ['unit-mismatch']
  )
  assert.deepEqual(
    compareToReference(ref, sig('c', { recipe: 'RCP_A', unit: 'nm', layoutHash: 'L1', methods: ['Edge', 'Edge'] })),
    ['method-mismatch']
  )
  assert.deepEqual(
    compareToReference(ref, sig('c', { recipe: 'RCP_A', unit: 'nm', layoutHash: 'L2', methods: ['Score', 'Score'] })),
    ['layout-mismatch']
  )
})

test('unknown never conflicts with unknown — two unknown layouts are NOT a layout-mismatch', () => {
  const ref = sig('ref', { recipe: 'RCP_A', unit: 'nm' }) // layout unknown
  const cand = sig('c', { recipe: 'RCP_A', unit: 'nm' }) // layout unknown
  assert.equal(compareToReference(ref, cand).includes('layout-mismatch'), false)
})

test('a mixed acquisition field on either side never raises method-mismatch (no fabricated single value)', () => {
  const ref = sig('ref', { recipe: 'RCP_A', unit: 'nm', methods: ['Score', 'Edge'] }) // mixed
  const cand = sig('c', { recipe: 'RCP_A', unit: 'nm', methods: ['Width', 'Width'] }) // single, different
  assert.equal(compareToReference(ref, cand).includes('method-mismatch'), false)
})

test('missing recipe identity yields metadata-missing', () => {
  const ref = sig('ref', { recipe: 'RCP_A', unit: 'nm' })
  assert.deepEqual(compareToReference(ref, sig('c', { noRecipe: true, unit: 'nm' })), ['metadata-missing'])
})

// ---------------------------------------------------------------------------
// buildAnalysisManifest — the 12 / 10 / 8 / 2 acceptance example
// ---------------------------------------------------------------------------
test('buildAnalysisManifest reproduces 12 selected · 10 loaded · 8 compatible · 2 excluded', () => {
  const focus = 'msr-0'
  const loaded: SignatureSource[] = [
    source('msr-0', { recipe: 'RCP_A', unit: 'nm' }), // focus
    source('msr-1', { recipe: 'RCP_A', unit: 'nm' }),
    source('msr-2', { recipe: 'RCP_A', unit: 'nm' }),
    source('msr-3', { recipe: 'RCP_A', unit: 'nm' }),
    source('msr-4', { recipe: 'RCP_A', unit: 'nm' }),
    source('msr-5', { recipe: 'RCP_A', unit: 'nm' }),
    source('msr-6', { recipe: 'RCP_A', unit: 'nm' }),
    source('msr-7', { recipe: 'RCP_A', unit: 'nm' }),
    source('msr-8', { recipe: 'RCP_B', unit: 'nm' }), // recipe-mismatch
    source('msr-9', { recipe: 'RCP_A', unit: 'um' }) // unit-mismatch
  ]
  // 12 selected, only 10 came back loaded (msr-10, msr-11 failed to load).
  const requestedMsrs = [...loaded.map(f => f.msr), 'msr-10', 'msr-11']

  const manifest = buildAnalysisManifest(focus, loaded, 'CD_TOP', { requestedMsrs })

  assert.deepEqual(manifest.counts, { selected: 12, loaded: 10, compatible: 8, excluded: 2 })
  assert.equal(manifest.included.length, 8)
  assert.ok(manifest.included.includes('msr-0'))

  const reasonsByMsr = new Map(manifest.excluded.map(e => [e.msr, e.reasons]))
  assert.deepEqual(reasonsByMsr.get('msr-8'), ['recipe-mismatch'])
  assert.deepEqual(reasonsByMsr.get('msr-9'), ['unit-mismatch'])
  assert.equal(manifest.scope, 'set')
})

// ---------------------------------------------------------------------------
// Layout/coordinate-dependent readiness — ready / unavailable / limited
// ---------------------------------------------------------------------------
test('same known layout across the set → multi-MSR readiness is ready', () => {
  const files = [
    source('a', { recipe: 'RCP_A', unit: 'nm', layoutHash: 'L1' }),
    source('b', { recipe: 'RCP_A', unit: 'nm', layoutHash: 'L1' })
  ]
  const m = buildAnalysisManifest('a', files, 'CD_TOP')
  assert.equal(m.readiness.multiMsrDelta.status, 'ready')
  assert.equal(m.readiness.siteVariability.status, 'ready')
  assert.equal(m.readiness.sameSiteGallery.status, 'ready')
})

test('unknown layout (the Phase-1 mock reality) → readiness is unavailable', () => {
  const files = [
    source('a', { recipe: 'RCP_A', unit: 'nm' }),
    source('b', { recipe: 'RCP_A', unit: 'nm' })
  ]
  const m = buildAnalysisManifest('a', files, 'CD_TOP')
  assert.equal(m.readiness.multiMsrDelta.status, 'unavailable')
  assert.equal(m.readiness.sameSiteGallery.status, 'unavailable')
})

test('partial site overlap → limited with common-coverage in the reasons', () => {
  const files = [
    source('a', { recipe: 'RCP_A', unit: 'nm' }),
    source('b', { recipe: 'RCP_A', unit: 'nm' })
  ]
  const siteKeys = new Map<string, ReadonlySet<string>>([
    ['a', new Set(['s1', 's2', 's3'])],
    ['b', new Set(['s2', 's3', 's4'])]
  ])
  const m = buildAnalysisManifest('a', files, 'CD_TOP', { siteKeys })
  assert.equal(m.readiness.siteVariability.status, 'limited')
  assert.ok(m.readiness.siteVariability.reasons.some(r => r.includes('common-coverage')))
  assert.ok(m.readiness.siteVariability.reasons.some(r => r.includes('2')))
})

// ---------------------------------------------------------------------------
// siteKeysFromRows — the home-side stand-in for the office site_layout_hash
// ---------------------------------------------------------------------------
test('siteKeysFromRows builds die#mp keys per MSR', () => {
  const keys = siteKeysFromRows([sited('a', [['1,1', 0], ['-5,0', 3]])], 'CD_TOP')
  assert.deepEqual([...(keys.get('a') ?? [])].sort(), ['-5,0#3', '1,1#0'])
})

// mp_number < 0 is the metadata-only point whose cd_value is None. Counting it
// would claim coverage at a site where nothing was measured.
test('siteKeysFromRows drops points that carry metadata but no measurement', () => {
  const keys = siteKeysFromRows([sited('a', [['1,1', 0], ['2,2', -1]])], 'CD_TOP')
  assert.deepEqual([...(keys.get('a') ?? [])], ['1,1#0'])
})

// Coverage is per-parameter: a point measured only for another parameter is not
// coverage for this one.
test('siteKeysFromRows scopes coverage to the requested parameter', () => {
  const src = sited('a', [['1,1', 0]], { parameter: 'CD_TOP' })
  src.rows = [
    ...(src.rows ?? []),
    { parameter: 'CD_BOTTOM', chip_number: '9,9', mp_number: 1 }
  ]
  assert.deepEqual([...(siteKeysFromRows([src], 'CD_TOP').get('a') ?? [])], ['1,1#0'])
})

// Mirrors extractSignature's fallback: an unmatched parameter label must not
// silently read as "this MSR measured nothing".
test('siteKeysFromRows falls back to all rows when no row matches the parameter', () => {
  const keys = siteKeysFromRows([sited('a', [['1,1', 0]], { parameter: 'CD_TOP' })], 'NOPE')
  assert.deepEqual([...(keys.get('a') ?? [])], ['1,1#0'])
})

test('siteKeysFromRows yields an empty set for rows with no chip_number', () => {
  const keys = siteKeysFromRows([source('a')], 'CD_TOP')
  assert.equal(keys.get('a')?.size, 0)
})

// End-to-end: rows in, readiness out, with no office layout hash anywhere. This
// is the path the home app actually runs.
test('rows alone drive coverage readiness with no layout hash present', () => {
  const files = [
    sited('a', [['1,1', 0], ['2,2', 1], ['3,3', 2]], { recipe: 'RCP_A', unit: 'nm' }),
    sited('b', [['2,2', 1], ['3,3', 2], ['4,4', 3]], { recipe: 'RCP_A', unit: 'nm' })
  ]
  const m = buildAnalysisManifest('a', files, 'CD_TOP', {
    siteKeys: siteKeysFromRows(files, 'CD_TOP')
  })
  assert.equal(m.readiness.siteVariability.status, 'limited')
  assert.ok(m.readiness.siteVariability.reasons.some(r => r === 'common-coverage:2'))
})

// ---------------------------------------------------------------------------
// Coverage readiness — the full-overlap case and the coordinate guard
// ---------------------------------------------------------------------------

// The regression: identical coverage is the BEST case, and the old range check
// (`common > 0 && common < all`) dropped it into the same bucket as no overlap.
test('identical site coverage → ready, not unavailable', () => {
  const sites = [['1,1', 0], ['2,2', 1]] as const
  const files = [
    sited('a', sites, { recipe: 'RCP_A', unit: 'nm' }),
    sited('b', sites, { recipe: 'RCP_A', unit: 'nm' })
  ]
  const m = buildAnalysisManifest('a', files, 'CD_TOP', {
    siteKeys: siteKeysFromRows(files, 'CD_TOP')
  })
  assert.equal(m.readiness.sameSiteGallery.status, 'ready')
  assert.deepEqual(m.readiness.sameSiteGallery.reasons, ['common-coverage:2'])
})

// A die index means nothing without the map it indexes into: same chip_number,
// different array → different physical site.
test('a known coordinate conflict blocks coverage readiness', () => {
  const sites = [['1,1', 0], ['2,2', 1]] as const
  const files = [
    sited('a', sites, { recipe: 'RCP_A', unit: 'nm', chipArray: '40,56' }),
    sited('b', sites, { recipe: 'RCP_A', unit: 'nm', chipArray: '44,60' })
  ]
  const m = buildAnalysisManifest('a', files, 'CD_TOP', {
    siteKeys: siteKeysFromRows(files, 'CD_TOP')
  })
  assert.equal(m.readiness.sameSiteGallery.status, 'unavailable')
  assert.deepEqual(m.readiness.sameSiteGallery.reasons, ['layout-mismatch'])
})

// map_offset is per-run align correction, excluded from the office's own
// site_layout_hash. Treating it as layout-defining would split one layout into
// one-per-run and make coverage readiness permanently unavailable.
test('a differing map_offset alone does NOT block coverage readiness', () => {
  const sites = [['1,1', 0], ['2,2', 1]] as const
  const files = [
    sited('a', sites, { recipe: 'RCP_A', unit: 'nm', mapOffset: '0,0' }),
    sited('b', sites, { recipe: 'RCP_A', unit: 'nm', mapOffset: '120000,-98000' })
  ]
  const m = buildAnalysisManifest('a', files, 'CD_TOP', {
    siteKeys: siteKeysFromRows(files, 'CD_TOP')
  })
  assert.equal(m.readiness.sameSiteGallery.status, 'ready')
})

test('a single-MSR scope leaves multi-MSR readiness unavailable', () => {
  const m = buildAnalysisManifest('a', [source('a', { recipe: 'RCP_A', unit: 'nm', layoutHash: 'L1' })], 'CD_TOP')
  assert.equal(m.scope, 'single')
  assert.equal(m.readiness.multiMsrDelta.status, 'unavailable')
})

// ── image-only runs ─────────────────────────────────────────────────────────

const imageOnly = (msr: string, recipe?: string): SignatureSource =>
  ({ ...source(msr, { recipe }), parameters: [], image_only: true })

test('an image-only run is excluded from a set, and says why', () => {
  const m = buildAnalysisManifest('a', [source('a'), source('b'), imageOnly('i')], 'CD_TOP')
  assert.deepEqual(m.included, ['a', 'b'])
  assert.deepEqual(m.excluded, [{ msr: 'i', reasons: ['image-only'] }])
})

test('an image-only focus is excluded too, and is not what the others are compared with', () => {
  const m = buildAnalysisManifest('i', [imageOnly('i', 'RCP_IMG'), source('a'), source('b')], 'CD_TOP')
  assert.deepEqual(m.included, ['a', 'b'])
  assert.deepEqual(m.excluded.map(e => e.msr), ['i'])
  assert.deepEqual(buildAnalysisManifest('i', [imageOnly('i')], '').included, [])
})

test('image_only false or absent leaves a measurement where it was', () => {
  const m = buildAnalysisManifest('a', [source('a'), { ...source('b'), image_only: false }, { ...source('c'), image_only: null }], 'CD_TOP')
  assert.deepEqual(m.included, ['a', 'b', 'c'])
})
