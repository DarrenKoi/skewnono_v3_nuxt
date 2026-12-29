<script setup lang="ts">
import { apiGroups, authNotes, BASE_URL, examples, tokenSteps } from '~/data/apiCatalog'
import type { ApiEndpoint, ApiGroup } from '~/data/apiCatalog'
import { ENDPOINT_PROMPTS } from '~/data/apiEndpointPrompts'
import samplesJson from '~/data/apiSamples.json'
import { apiDoc, endpointKey, promptDoc, sampleText } from '~/utils/apiLlmDoc'
import type { ApiSamples } from '~/utils/apiLlmDoc'
import { curlExample, methodColor, pythonExample } from '~/utils/apiSnippets'

useHead({
  title: 'API 리스트 | SKEWNONO'
})

const samples = samplesJson as ApiSamples

// Most colleagues have an LLM write the script, so that is the page they land on.
const starters = [
  { key: 'llm', label: 'LLM에게 시키기', icon: 'i-lucide-sparkles' },
  { key: 'tokens', label: 'API Token 사용법', icon: 'i-lucide-key-round' }
]
const activePanel = ref('llm')

// Every panel is long: without this a new one opens halfway down, where the last one was.
const root = useTemplateRef('root')
watch(activePanel, () => root.value?.scrollIntoView(), { flush: 'post' })

const navClass = (key: string) => activePanel.value === key
  ? 'bg-(--sk-ink) text-(--sk-ink-fg)'
  : 'text-(--sk-ink) hover:bg-(--sk-muted-surface)'
const selectedApiGroup = computed<ApiGroup>(() =>
  apiGroups.find(group => group.name === activePanel.value) ?? apiGroups[0]!
)

const requestFor = (endpoint: ApiEndpoint): string => {
  const key = endpointKey(endpoint)
  const prompt = ENDPOINT_PROMPTS[key]!
  return promptDoc({ ask: prompt.ask, endpoints: [key, ...prompt.with ?? []] }, apiGroups, samples)
}
</script>

<template>
  <div
    ref="root"
    class="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8 lg:px-8"
  >
    <div class="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside class="lg:sticky lg:top-0 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
        <nav
          class="space-y-6 border-b border-(--sk-border) pb-5 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6"
          aria-label="Information sections"
        >
          <div>
            <p class="mb-2 sk-label">
              시작하기
            </p>
            <div class="space-y-1">
              <button
                v-for="starter in starters"
                :key="starter.key"
                type="button"
                class="flex w-full items-center gap-2 rounded-(--sk-r-nav) px-3 py-2 text-left text-sm transition-colors duration-200"
                :class="navClass(starter.key)"
                :aria-pressed="activePanel === starter.key"
                @click="activePanel = starter.key"
              >
                <UIcon
                  :name="starter.icon"
                  class="h-4 w-4 shrink-0"
                />
                <span>{{ starter.label }}</span>
              </button>
            </div>
          </div>

          <div>
            <p class="mb-2 sk-label">
              API 카탈로그
            </p>
            <div class="space-y-1">
              <button
                v-for="group in apiGroups"
                :key="group.name"
                type="button"
                class="flex w-full items-center justify-between gap-2 rounded-(--sk-r-nav) px-3 py-2 text-left text-sm transition-colors duration-200"
                :class="navClass(group.name)"
                :aria-pressed="activePanel === group.name"
                @click="activePanel = group.name"
              >
                <span class="flex min-w-0 items-center gap-2">
                  <UIcon
                    :name="group.icon"
                    class="h-4 w-4 shrink-0"
                  />
                  <span class="truncate">{{ group.name }}</span>
                </span>
                <span class="font-mono text-xs tabular-nums">
                  {{ group.endpoints.length }}
                </span>
              </button>
            </div>
          </div>
        </nav>
      </aside>

      <main class="min-w-0">
        <EndpointsLlmPanel
          v-if="activePanel === 'llm'"
          :samples="samples"
        />

        <section
          v-else-if="activePanel === 'tokens'"
          class="space-y-8"
        >
          <header class="border-b border-(--sk-border) pb-6">
            <div class="flex items-center gap-2 text-sm font-semibold text-(--sk-ink-muted)">
              <UIcon
                name="i-lucide-plug"
                class="h-4 w-4"
              />
              <span>Developer API</span>
            </div>
            <div class="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div class="max-w-3xl">
                <h1 class="sk-page-title md:text-4xl">
                  API Token 사용법
                </h1>
                <p class="mt-3 sk-body leading-7 md:text-base">
                  세팅에서 개인 API token을 발급하면 SKEWNONO 화면을 열지 않고도 각자 개발 환경, 분석 노트북, 배치 스크립트에서 필요한 데이터를 직접 가져갈 수 있습니다.
                </p>
              </div>
              <UButton
                to="/settings#api-tokens"
                icon="i-lucide-settings"
                color="neutral"
                variant="outline"
              >
                세팅에서 발급
              </UButton>
            </div>
          </header>

          <section class="grid gap-6 xl:grid-cols-[1fr_1.1fr]">
            <div class="space-y-4">
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-link"
                  class="h-5 w-5 text-(--sk-ink-muted)"
                />
                <h2 class="sk-heading">
                  Base URL
                </h2>
              </div>
              <div class="rounded-(--sk-r-card) border border-(--sk-border) bg-(--sk-surface) p-4">
                <code class="sk-value-num text-base">{{ BASE_URL }}</code>
                <p class="mt-3 sk-body leading-6">
                  모든 endpoint는 이 base URL 뒤에 경로를 붙여 호출합니다. 발급받은 토큰을 Authorization: Bearer 헤더에 넣으면 사내망 어느 개발 환경에서든 동일하게 동작합니다.
                </p>
              </div>
            </div>

            <div class="space-y-4">
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-list-checks"
                  class="h-5 w-5 text-(--sk-ink-muted)"
                />
                <h2 class="sk-heading">
                  발급 순서
                </h2>
              </div>
              <ol class="grid gap-3">
                <li
                  v-for="(step, index) in tokenSteps"
                  :key="step.title"
                  class="flex gap-3 rounded-(--sk-r-card) border border-(--sk-border) bg-(--sk-surface) p-4"
                >
                  <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--sk-r-chip) bg-(--sk-ink) text-sm font-semibold text-(--sk-ink-fg)">
                    {{ index + 1 }}
                  </span>
                  <span>
                    <span class="block sk-title">{{ step.title }}</span>
                    <span class="mt-1 block sk-body leading-6">{{ step.detail }}</span>
                  </span>
                </li>
              </ol>
            </div>
          </section>

          <section class="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
            <div>
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-shield-check"
                  class="h-5 w-5 text-(--sk-ink-muted)"
                />
                <h2 class="sk-heading">
                  토큰 주의사항
                </h2>
              </div>
              <ul class="mt-4 space-y-3 sk-body leading-6">
                <li
                  v-for="note in authNotes"
                  :key="note"
                  class="flex gap-2"
                >
                  <UIcon
                    name="i-lucide-check"
                    class="mt-1 h-4 w-4 shrink-0 text-(--sk-ink)"
                  />
                  <span>{{ note }}</span>
                </li>
              </ul>
            </div>

            <div>
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-terminal"
                  class="h-5 w-5 text-(--sk-ink-muted)"
                />
                <h2 class="sk-heading">
                  호출 예시
                </h2>
              </div>
              <div class="mt-4 grid gap-4">
                <EndpointsCodeBlock
                  v-for="example in examples"
                  :key="example.title"
                  :title="example.title"
                  :code="example.code"
                />
              </div>
            </div>
          </section>
        </section>

        <section
          v-else
          class="space-y-6"
        >
          <header class="border-b border-(--sk-border) pb-6">
            <div class="flex items-center gap-2 text-sm font-semibold text-(--sk-ink-muted)">
              <UIcon
                name="i-lucide-list-tree"
                class="h-4 w-4"
              />
              <span>API 카탈로그</span>
            </div>
            <div class="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div class="max-w-3xl">
                <div class="flex items-center gap-3">
                  <UIcon
                    :name="selectedApiGroup.icon"
                    class="h-7 w-7 text-(--sk-ink-muted)"
                  />
                  <h1 class="sk-page-title md:text-4xl">
                    {{ selectedApiGroup.name }}
                  </h1>
                </div>
                <p class="mt-3 sk-body leading-7 md:text-base">
                  {{ selectedApiGroup.description }}
                </p>
                <p class="mt-2 text-xs text-(--sk-ink-muted)">
                  Python 예시는 'API Token 사용법'의 공통 준비 코드(BASE_URL, HEADERS)를 먼저 실행한 뒤 사용합니다. "LLM에게 시키기"의 요청문에는 이 코드와 규칙이 함께 들어 있습니다.
                </p>
              </div>
              <EndpointsLlmText
                primary
                :title="`${selectedApiGroup.name} 문서`"
                label="그룹 전체 LLM용 복사"
                :text="() => apiDoc([selectedApiGroup], samples)"
              />
            </div>
          </header>

          <section
            v-if="selectedApiGroup.guide"
            class="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]"
          >
            <div class="space-y-4">
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-list-checks"
                  class="h-5 w-5 text-(--sk-ink-muted)"
                />
                <h2 class="sk-heading">
                  받는 순서
                </h2>
              </div>
              <ol class="grid gap-3">
                <li
                  v-for="(step, index) in selectedApiGroup.guide.steps"
                  :key="step.title"
                  class="flex gap-3 rounded-(--sk-r-card) border border-(--sk-border) bg-(--sk-surface) p-4"
                >
                  <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--sk-r-chip) bg-(--sk-ink) text-sm font-semibold text-(--sk-ink-fg)">
                    {{ index + 1 }}
                  </span>
                  <span>
                    <span class="block sk-title">{{ step.title }}</span>
                    <span class="mt-1 block sk-body leading-6">{{ step.detail }}</span>
                  </span>
                </li>
              </ol>
            </div>
            <div class="space-y-4">
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-terminal"
                  class="h-5 w-5 text-(--sk-ink-muted)"
                />
                <h2 class="sk-heading">
                  전체 예시 (Python)
                </h2>
              </div>
              <EndpointsCodeBlock
                title="Python"
                :code="selectedApiGroup.guide.code"
              />
            </div>
          </section>

          <div class="grid gap-4">
            <article
              v-for="endpoint in selectedApiGroup.endpoints"
              :key="`${endpoint.method}:${endpoint.path}`"
              class="rounded-(--sk-r-card) border border-(--sk-border) bg-(--sk-surface) p-4"
            >
              <div class="min-w-0 space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                  <UBadge
                    :label="endpoint.method"
                    :color="methodColor(endpoint.method)"
                    variant="subtle"
                  />
                  <code class="break-all sk-value-num">{{ endpoint.path }}</code>
                </div>
                <p class="sk-body leading-6">
                  {{ endpoint.summary }}
                </p>
              </div>

              <div class="mt-4 rounded-(--sk-r-nav) border border-(--sk-border) p-3">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <h2 class="flex items-center gap-2 sk-title">
                    <UIcon
                      name="i-lucide-sparkles"
                      class="h-4 w-4 shrink-0 text-(--sk-ink-muted)"
                    />
                    LLM에게 시키기
                  </h2>
                  <EndpointsLlmText
                    :title="`${endpoint.method} ${endpoint.path} 요청문`"
                    label="요청문 복사"
                    :text="() => requestFor(endpoint)"
                  />
                </div>
                <p class="mt-2 sk-body leading-relaxed">
                  {{ ENDPOINT_PROMPTS[endpointKey(endpoint)]?.ask }}
                </p>
                <p class="mt-2 sk-meta">
                  〈 〉 안을 원하는 값으로 바꾸십시오. API 설명과 지킬 규칙이 함께 복사됩니다.
                </p>
              </div>

              <dl class="mt-4 grid gap-3">
                <div class="rounded-(--sk-r-nav) bg-(--sk-muted-surface) p-3">
                  <dt class="sk-label">
                    Parameters
                  </dt>
                  <dd class="mt-2">
                    <p
                      v-if="endpoint.args.length === 0"
                      class="sk-body"
                    >
                      없음
                    </p>
                    <ul
                      v-else
                      class="space-y-1.5"
                    >
                      <li
                        v-for="arg in endpoint.args"
                        :key="`${arg.kind}:${arg.name}`"
                        class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm"
                      >
                        <code class="sk-value-num">{{ arg.name }}</code>
                        <span class="rounded-(--sk-r-sidebar) border border-(--sk-border) px-1.5 py-0.5 sk-label">{{ arg.kind }}</span>
                        <span
                          class="text-xs font-semibold"
                          :class="arg.required ? 'text-(--sk-ink)' : 'text-(--sk-ink-muted)'"
                        >{{ arg.required ? 'required' : 'optional' }}</span>
                        <span class="sk-body">{{ arg.note }}</span>
                      </li>
                    </ul>
                  </dd>
                </div>
                <div class="rounded-(--sk-r-nav) bg-(--sk-muted-surface) p-3">
                  <dt class="sk-label">
                    Response
                  </dt>
                  <dd class="mt-1">
                    <code class="break-words sk-value-num">{{ endpoint.response }}</code>
                  </dd>
                </div>
              </dl>

              <ul
                v-if="endpoint.notes"
                class="mt-3 space-y-1.5"
              >
                <li
                  v-for="note in endpoint.notes"
                  :key="note"
                  class="flex gap-2 sk-body leading-relaxed"
                >
                  <UIcon
                    name="i-lucide-info"
                    class="mt-1 h-4 w-4 shrink-0 text-(--sk-ink-muted)"
                  />
                  <span>{{ note }}</span>
                </li>
              </ul>

              <div class="mt-4 grid gap-3">
                <EndpointsCodeBlock
                  title="Python"
                  :code="pythonExample(endpoint)"
                />
                <EndpointsCodeBlock
                  title="curl"
                  :code="curlExample(endpoint)"
                />
                <EndpointsCodeBlock
                  v-if="sampleText(endpoint, samples)"
                  title="응답 예시 (줄인 것이며 값은 지어낸 값)"
                  :code="sampleText(endpoint, samples, 2) ?? ''"
                />
              </div>
            </article>
          </div>
        </section>
      </main>
    </div>
  </div>
</template>
