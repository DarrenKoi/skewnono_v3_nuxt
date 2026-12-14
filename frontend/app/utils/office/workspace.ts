export function parseWorkspace(slug: string, json: string, reserved: Set<string>) {
  const path = '/' + slug.replaceAll('_', '-')
  if (!/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(slug) || reserved.has(path)) {
    throw new Error('Invalid or reserved workspace path')
  }
  // Windows editors and PowerShell 5.1 prepend a UTF-8 BOM, which JSON.parse rejects.
  const { category = '작업 공간', label, url } = JSON.parse(json.replace(/^\uFEFF/, ''))
  if (typeof label !== 'string' || !label.trim()) throw new Error('Missing workspace label')
  if (typeof category !== 'string' || !category.trim()) throw new Error('Invalid workspace category')
  const entry = { path, category: category.trim(), label: label.trim() }
  const local = `/ws/${slug}/index.html`
  if (url === local) return { ...entry, target: local }

  if (typeof url !== 'string' || !/^https?:\/\//.test(url)) throw new Error('Invalid workspace URL')
  const target = new URL(url)
  if (target.username || target.password) throw new Error('Unexpected URL credentials')
  return { ...entry, target: target.href }
}

export function workspaceGroups(routes: { path: string, meta: Record<string, unknown> }[]) {
  const groups = new Map<string, { path: string, label: string }[]>()
  for (const { path, meta } of routes) {
    const { workspaceCategory: category, workspaceLabel: label } = meta
    if (typeof category !== 'string' || typeof label !== 'string') continue
    const links = groups.get(category) ?? []
    links.push({ path, label })
    groups.set(category, links)
  }
  return groups
}
