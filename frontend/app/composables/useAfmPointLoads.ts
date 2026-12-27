import { shallowReactive } from 'vue'
import type { AfmImageType } from '~/composables/useAfmDetailApi'
import type { AfmPointImage } from '~/utils/afmDetail'
import type { ProfileLoad } from '~/utils/afmProfile'

// What 시계열 비교 reads about one point of several measurements, asked for once
// per SPA lifetime and shared by its tabs, which are mounted one at a time. Of a
// profile only what is drawn is kept: a 1D line, or the one section of a 2D scan.
// ponytail: never evicted — a 16384-sample line is ~16k pairs; add an LRU if a
// session walking many points of a 20-measurement group shows up in memory.
const profiles = shallowReactive(new Map<string, ProfileLoad>())
const images = shallowReactive(new Map<string, AfmPointImage[] | 'failed'>())
const inflight = new Set<string>()

export const useAfmPointLoads = (tool: string) => {
  const { fetchProfile, fetchAnalysisImages } = useAfmDetailApi()

  // Answers land under the key that asked, so a late one never stands for the
  // point or the type now open. A failed read is asked again; the rest are kept.
  const once = async <T>(cache: Map<string, T>, key: string, failed: (value: T) => boolean, read: () => Promise<T>) => {
    const known = cache.get(key)
    if (inflight.has(key) || (known !== undefined && !failed(known))) return
    cache.delete(key)
    inflight.add(key)
    try {
      cache.set(key, await read())
    } finally {
      inflight.delete(key)
    }
  }

  const profileKey = (filename: string, point: string) => `${tool}|${filename}|${point}`
  const loadProfile = (filename: string, point: string) => once(
    profiles,
    profileKey(filename, point),
    got => 'skip' in got && got.skip === 'failed',
    () => fetchProfile(tool, filename, point).then(readProfile, error =>
      // The route answers 404 when the measurement has no profile for the point.
      ({ skip: (error as { statusCode?: number } | null)?.statusCode === 404 ? 'none' : 'failed' }))
  )

  const imageKey = (filename: string, type: AfmImageType) => `${tool}|${filename}|images|${type}`
  const loadImages = (filename: string, type: AfmImageType, points: string[]) => once(
    images,
    imageKey(filename, type),
    got => got === 'failed',
    () => fetchAnalysisImages(tool, filename, type).then(({ data }) => pointImages(data, points), () => 'failed' as const)
  )

  return {
    loadProfile,
    loadImages,
    // Undefined until the answer is in.
    profileOf: (filename: string, point: string) => profiles.get(profileKey(filename, point)),
    imagesOf: (filename: string, type: AfmImageType) => images.get(imageKey(filename, type))
  }
}
