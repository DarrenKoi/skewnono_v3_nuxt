import { joinApiPath } from '~/utils/apiPath'
import type { FamilyActivity, FamilyParam, FamilyRecipeStatus, FamilyStep, FamilyToolType } from '~/utils/familyStatistics'
import { toolSlug } from '~/utils/toolType'

// Tables A–D of the rule-less families: /api/<tool_slug>/device-statistics/*.
export const useFamilyStatisticsApi = (toolType: FamilyToolType) => {
  const base = useRuntimeConfig().public.apiBase
  const path = (table: string) => joinApiPath(base, `/${toolSlug(toolType)}/device-statistics/${table}`)

  return {
    fetchSteps: () => $fetch<FamilyStep[]>(path('steps')),
    fetchRecipeStatus: () => $fetch<FamilyRecipeStatus[]>(path('recipe-status')),
    fetchActivity: () => $fetch<FamilyActivity[]>(path('activity')),
    // 표 B is tens of thousands of rows in full, so the route serves one recipe.
    fetchParams: (recipeId: string) => $fetch<FamilyParam[]>(path('params'), { query: { recipe_id: recipeId } })
  }
}
