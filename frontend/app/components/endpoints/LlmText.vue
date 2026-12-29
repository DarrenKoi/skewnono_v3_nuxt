<script setup lang="ts">
import { lengthLabel } from '~/utils/apiLlmDoc'

// A text meant for an LLM: copy it, or read exactly what would be copied.
const props = withDefaults(defineProps<{
  title: string
  text: string | (() => string)
  label?: string
  primary?: boolean
}>(), { label: '복사', primary: false })

const open = ref(false)
// Built on opening: a group page holds a dozen of these, tens of KB each.
const shown = computed(() => {
  if (!open.value) return ''
  return typeof props.text === 'function' ? props.text() : props.text
})
</script>

<template>
  <div class="flex shrink-0 flex-wrap gap-2">
    <EndpointsCopyButton
      :primary="primary"
      :label="label"
      :text="text"
      :aria-label="`${title} ${label}`"
    />
    <UButton
      icon="i-lucide-eye"
      label="내용 보기"
      color="neutral"
      variant="outline"
      :size="primary ? 'md' : 'xs'"
      :aria-label="`${title} 내용 보기`"
      @click="open = true"
    />
    <USlideover
      v-model:open="open"
      :title="title"
      :description="`복사되는 글 전체입니다. ${lengthLabel(shown)}`"
      :ui="{ content: 'max-w-3xl' }"
    >
      <template #body>
        <pre
          tabindex="0"
          class="whitespace-pre-wrap break-words text-xs leading-5 text-(--sk-ink)"
        >{{ shown }}</pre>
      </template>
      <template #footer>
        <EndpointsCopyButton
          primary
          :label="label"
          :text="text"
        />
      </template>
    </USlideover>
  </div>
</template>
