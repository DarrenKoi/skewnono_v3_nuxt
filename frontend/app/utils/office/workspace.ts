/** Drawn when a manifest names no icon, or one the build does not have. */
export const DEFAULT_WORKSPACE_ICON = 'panels-top-left'

export function parseWorkspace(slug: string, json: string, reserved: Set<string>) {
  const path = '/' + slug.replaceAll('_', '-')
  if (!/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(slug) || reserved.has(path)) {
    throw new Error('Invalid or reserved workspace path')
  }
  // Windows editors and PowerShell 5.1 prepend a UTF-8 BOM, which JSON.parse rejects.
  const { category = '작업 공간', label, description, icon, url } = JSON.parse(json.replace(/^\uFEFF/, ''))
  if (typeof label !== 'string' || !label.trim()) throw new Error('Missing workspace label')
  if (typeof category !== 'string' || !category.trim()) throw new Error('Invalid workspace category')
  // Description and icon only decorate the card, so a bad value is dropped and
  // the service still registers.
  const entry = {
    path,
    category: category.trim(),
    label: label.trim(),
    description: typeof description === 'string' ? description.trim() : '',
    icon: typeof icon === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(icon) && !icon.startsWith('i-')
      ? icon
      : DEFAULT_WORKSPACE_ICON
  }
  const local = `/ws/${slug}/index.html`
  if (url === local) return { ...entry, target: local }

  if (typeof url !== 'string' || !/^https?:\/\//.test(url)) throw new Error('Invalid workspace URL')
  const target = new URL(url)
  if (target.username || target.password) throw new Error('Unexpected URL credentials')
  return { ...entry, target: target.href }
}
