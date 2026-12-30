import { useNavigationStore } from '~/stores/navigation'
import { isHeaderInfoPath } from '~/utils/headerNav'
import { TOOL_TYPES, type ToolType } from '~/utils/toolType'

// Whether the current route sits inside a tool's world: an /ebeam page, or one of the
// top-level pages the header menus lead to — those keep the remembered tool so the feature
// tabs can offer a way back. Everything else (the landing hub, /afm,
// /status, /identify) is outside it, because no CD-SEM/HV-SEM tool has been chosen.
//
// NavFeatureTabs draws the per-feature tabs wherever this is true. NavLabMenu is narrower: it
// asks useScopedToolType below, because 실험실 is offered for CD-SEM only.
export const useToolScopedRoute = () => {
  const route = useRoute()
  const isEbeamRoute = useEbeamRoute()
  return computed(() => isEbeamRoute.value || isHeaderInfoPath(route.path))
}

// Which tool that world belongs to: the one in the URL, or on a header page the remembered
// one. Null outside a tool's world. The tabs' links and the 실험실 trigger both read it.
export const useScopedToolType = () => {
  const route = useRoute()
  const store = useNavigationStore()
  return computed<ToolType | null>(() => {
    const [, category, toolType] = route.path.split('/')
    if (category === 'ebeam') return TOOL_TYPES.find(type => type === toolType) ?? null
    return isHeaderInfoPath(route.path) ? store.toolType.value : null
  })
}
