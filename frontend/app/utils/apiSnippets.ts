// Copy-paste snippet builders for the API reference page.
//
// Pure string formatting over an `ApiEndpoint`, so it lives next to the other
// export/format utils rather than inside the page that renders it.

import type { ApiEndpoint, ApiMethod } from '~/data/apiCatalog'

export const methodColor = (method: ApiMethod): 'primary' | 'success' =>
  method === 'POST' ? 'success' : 'primary'

export const toQueryString = (query?: Record<string, string>): string => {
  if (!query) return ''
  const parts = Object.entries(query).map(([key, value]) => `${key}=${value}`)
  return parts.length ? `?${parts.join('&')}` : ''
}

/** The example as a path on this server, e.g. `/api/cdsem/storage?fab_name=R3`. */
export const exampleUrl = (endpoint: ApiEndpoint): string =>
  `/api${endpoint.example.path}${toQueryString(endpoint.example.query)}`

export const curlExample = (endpoint: ApiEndpoint): string => {
  const url = `$BASE_URL${endpoint.example.path}${toQueryString(endpoint.example.query)}`
  if (endpoint.method === 'POST') {
    return `curl -X POST \\
  -H "Authorization: Bearer $SKEWNONO_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(endpoint.example.body)}' \\
  "${url}"`
  }
  return `curl -H "Authorization: Bearer $SKEWNONO_TOKEN" \\
  "${url}"`
}

export const pythonExample = (endpoint: ApiEndpoint): string => {
  const lines = [
    `resp = requests.${endpoint.method.toLowerCase()}(`,
    `    f"{BASE_URL}${endpoint.example.path}",`,
    '    headers=HEADERS,'
  ]
  if (endpoint.example.query) {
    lines.push(`    params=${JSON.stringify(endpoint.example.query)},`)
  }
  if (endpoint.example.body !== undefined) {
    lines.push(`    json=${JSON.stringify(endpoint.example.body)},`)
  }
  lines.push(
    `    timeout=${endpoint.example.timeout ?? 10},`,
    ')',
    'resp.raise_for_status()',
    endpoint.example.read ?? 'data = resp.json()'
  )
  return lines.join('\n')
}
