import type { PendingToolRow } from '~/utils/pendingToolMatrix'
import { joinApiPath } from '~/utils/apiPath'

// Shared cache key, same convention as SEM_LIST_CACHE_KEY in useSemListApi.ts.
const PENDING_TOOLS_CACHE_KEY = 'pending-tools'

/**
 * The roster tools skewnono cannot reach yet.
 *
 * This composable is used only by the roster tab of `/status`, so opening that
 * tab is the user's request to load the full company roster. Fetch on mount,
 * keep the result cached for the session, and expose `execute()` for refresh.
 *
 * Neither the landing page nor the other tabs call it, so looking at the
 * system status does not touch the roster key.
 */
export const usePendingTools = () => {
  const config = useRuntimeConfig()
  const url = joinApiPath(config.public.apiBase, '/sem-list/pending')

  return useAsyncData(
    PENDING_TOOLS_CACHE_KEY,
    () => $fetch<PendingToolRow[]>(url),
    {
      immediate: true,
      default: () => [] as PendingToolRow[],
      getCachedData: payloadCacheOnInitial
    }
  )
}
