<script setup lang="ts">
import { apiGroups } from '~/data/apiCatalog'
import { API_PROMPTS } from '~/data/apiPrompts'
import { apiDoc, guideDoc, lengthLabel, promptDoc } from '~/utils/apiLlmDoc'
import type { ApiSamples } from '~/utils/apiLlmDoc'
import { downloadBlob } from '~/utils/tableExport'

const props = defineProps<{ samples: ApiSamples }>()

const steps = [
  {
    title: '토큰을 발급받아 환경 변수에 저장하기',
    detail: '처음 한 번만 하면 됩니다. 토큰은 코드나 대화창에 적지 않습니다. 방법은 왼쪽 "API Token 사용법"에 있습니다.'
  },
  {
    title: '복사해서 붙여 넣고 시키기',
    detail: 'API 안내문을 붙여 넣고 하려는 일을 말하거나, 자주 시키는 일에서 가까운 것을 골라 〈 〉 안을 원하는 값으로 바꿉니다.'
  },
  {
    title: '받은 코드를 실행하고, 안 되면 오류를 알려 주기',
    detail: '오류가 나면 메시지를 붙여 넣으십시오. 사외 LLM이라면 장비 IP, Lot, recipe 이름은 가립니다. 결과가 0건이면 LLM에게 조건부터 다시 확인하라고 하십시오.'
  }
]

const prompts = computed(() => API_PROMPTS.map((prompt) => {
  const text = promptDoc(prompt, apiGroups, props.samples)
  return { ...prompt, text, length: lengthLabel(text) }
}))

const guide = guideDoc(apiGroups)
const endpointCount = apiGroups.reduce((sum, group) => sum + group.endpoints.length, 0)

const fullDoc = computed(() => apiDoc(apiGroups, props.samples))

const saveDoc = () =>
  downloadBlob('skewnono-api.md', new Blob([fullDoc.value], { type: 'text/markdown;charset=utf-8' }))
</script>

<template>
  <section class="space-y-8">
    <header class="border-b border-(--sk-border) pb-6">
      <h1 class="sk-page-title">
        LLM에게 이렇게 시켜보세요
      </h1>
      <p class="mt-3 max-w-3xl sk-body leading-relaxed">
        코드를 직접 쓰지 않아도 됩니다. 아래 글을 복사해 쓰고 있는 LLM(Claude Code, Codex, 사내 챗봇 등)에 붙여 넣으십시오.
      </p>
    </header>

    <ol class="grid gap-3 lg:grid-cols-3">
      <li
        v-for="(step, index) in steps"
        :key="step.title"
        class="flex gap-3 rounded-(--sk-r-card) border border-(--sk-border) bg-(--sk-surface) p-4"
      >
        <span class="flex size-7 shrink-0 items-center justify-center rounded-(--sk-r-chip) bg-(--sk-ink) text-sm font-semibold text-(--sk-ink-fg)">
          {{ index + 1 }}
        </span>
        <span>
          <span class="block sk-title">{{ step.title }}</span>
          <span class="mt-1 block sk-body leading-relaxed">{{ step.detail }}</span>
        </span>
      </li>
    </ol>

    <div class="flex flex-col gap-4 rounded-(--sk-r-card) border border-(--sk-border) bg-(--sk-surface) p-4 md:flex-row md:items-start md:justify-between">
      <div class="min-w-0 max-w-3xl">
        <h2 class="sk-heading">
          API 안내문
        </h2>
        <p class="mt-1 sk-body leading-relaxed">
          간단한 개요와 API {{ endpointCount }}개의 경로가 들어 있습니다. 명령을 직접 실행하는 LLM(Claude Code, Codex 등)은 이것만 있으면 필요한 API를 스스로 찾아 호출합니다. 아래의 전체 문서 파일도 작업 폴더에 두면 자세한 설명까지 찾아 읽습니다.
        </p>
        <p class="mt-3 sk-meta">
          {{ lengthLabel(guide) }}
        </p>
      </div>
      <EndpointsLlmText
        primary
        title="API 안내문"
        :text="guide"
      />
    </div>

    <h2 class="sk-heading">
      자주 시키는 일
    </h2>
    <div class="grid gap-4 xl:grid-cols-2">
      <article
        v-for="prompt in prompts"
        :key="prompt.title"
        class="flex min-w-0 flex-col rounded-(--sk-r-card) border border-(--sk-border) bg-(--sk-surface) p-4"
      >
        <div class="min-w-0">
          <h3 class="sk-heading">
            {{ prompt.title }}
          </h3>
          <p class="mt-1 sk-body leading-relaxed">
            {{ prompt.result }}
          </p>
        </div>
        <p class="mt-3 flex-1 whitespace-pre-line rounded-(--sk-r-nav) bg-(--sk-muted-surface) p-3 sk-body leading-relaxed">
          {{ prompt.ask }}
        </p>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p class="sk-meta">
            API {{ prompt.endpoints.length }}개의 설명과 규칙 포함 · {{ prompt.length }}
          </p>
          <EndpointsLlmText
            primary
            :title="prompt.title"
            :text="prompt.text"
          />
        </div>
      </article>
    </div>

    <div class="rounded-(--sk-r-card) border border-(--sk-border) bg-(--sk-surface) p-4">
      <h2 class="sk-heading">
        위에 없는 일을 시키려면
      </h2>
      <p class="mt-2 max-w-3xl sk-body leading-relaxed">
        전체 문서에는 모든 API의 인자, 주의할 점, 응답 예시가 있습니다. {{ lengthLabel(fullDoc) }}라 대화창에 붙여 넣기보다 파일로 저장해 작업 폴더에 두고 "skewnono-api.md를 읽고 …를 만들어 주세요"라고 시키는 편이 좋습니다. API 하나로 되는 일은 왼쪽 API 카탈로그에서 endpoint마다 있는 "LLM에게 시키기"를 쓰십시오.
      </p>
      <div class="mt-4 flex flex-wrap gap-2">
        <UButton
          icon="i-lucide-download"
          label="전체 문서 파일로 저장"
          color="neutral"
          variant="outline"
          @click="saveDoc"
        />
        <EndpointsLlmText
          primary
          title="전체 문서"
          label="전체 문서 복사"
          :text="fullDoc"
        />
      </div>
      <p class="mt-4 sk-meta">
        복사되는 글에는 사내 서버 주소와 API 설명, 지어낸 예시 값이 있고 실제 측정 데이터는 없습니다. 사외 LLM을 쓰거나 받은 데이터를 대화창에 넣을 때는 사내 보안 기준을 먼저 확인하십시오.
      </p>
    </div>
  </section>
</template>
