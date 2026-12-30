/** The services the landing page lists, one card each.
 *
 *  E-Beam and AFM are built in. Every other service is registered by its
 *  apps/<slug>/workspace.json, which nuxt.config.ts turns into a route whose
 *  meta lands here, so adding a service never edits the landing page. */
export interface LandingService {
  id: string
  /** The heading it stands under: the manifest's `category`. */
  section: string
  label: string
  description: string
  icon: string
  /** Absent on a built-in service, whose card holds several links of its own. */
  to?: string
  /** Opens on another team's server rather than in this deployment. */
  external?: boolean
}

export interface LandingSection {
  title: string
  services: LandingService[]
}

const METROLOGY = '계측'
// Sections in page order. A category not named here follows them as its own section.
const SECTION_ORDER = [METROLOGY, '운영 도구']

const BUILT_IN: LandingService[] = [
  { id: 'ebeam', section: METROLOGY, label: 'E-Beam Metrology', description: 'CD 측정, Recipe, 장비', icon: 'microscope' },
  { id: 'afm', section: METROLOGY, label: 'AFM Metrology', description: '높이 측정과 팁, 가동 현황', icon: 'activity' }
]

/** The services among the app's routes: those a manifest registered. */
export const workspaceServices = (
  routes: readonly { path: string, meta: Record<string, unknown> }[]
): LandingService[] => routes.flatMap(({ path, meta }) =>
  typeof meta.workspaceCategory === 'string' && typeof meta.workspaceLabel === 'string'
    ? [{
        id: path,
        section: meta.workspaceCategory,
        label: meta.workspaceLabel,
        description: String(meta.workspaceDescription ?? ''),
        icon: String(meta.workspaceIcon),
        to: path,
        external: /^https?:/.test(String(meta.workspaceTarget))
      }]
    : []
)

export const landingSections = (
  registered: readonly LandingService[],
  { afm = true } = {}
): LandingSection[] => {
  const all = [...BUILT_IN.filter(service => afm || service.id !== 'afm'), ...registered]
  const titles = new Set([...SECTION_ORDER, ...all.map(service => service.section)])
  return [...titles]
    .map(title => ({ title, services: all.filter(service => service.section === title) }))
    .filter(({ services }) => services.length > 0)
}
