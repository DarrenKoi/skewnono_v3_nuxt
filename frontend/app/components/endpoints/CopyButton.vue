<script setup lang="ts">
import { copyTextToClipboard } from '~/utils/tableExport'

// `text` may be a function: the LLM documents are tens of KB each, built when asked for.
const props = withDefaults(defineProps<{
  text: string | (() => string)
  label?: string
  primary?: boolean
}>(), { label: '복사', primary: false })

const toast = useToast()
const copied = ref(false)
let reset: ReturnType<typeof setTimeout> | undefined

const copy = async () => {
  const text = typeof props.text === 'function' ? props.text() : props.text
  if (!(await copyTextToClipboard(text))) {
    toast.add({ title: '복사하지 못했습니다', description: '글을 직접 선택해 복사해 주십시오.', color: 'warning' })
    return
  }
  copied.value = true
  clearTimeout(reset)
  reset = setTimeout(() => {
    copied.value = false
  }, 1500)
}

onBeforeUnmount(() => clearTimeout(reset))
</script>

<template>
  <UButton
    :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
    :label="copied ? '복사했습니다' : label"
    :color="primary ? 'primary' : 'neutral'"
    :variant="primary ? 'solid' : 'outline'"
    :size="primary ? 'md' : 'xs'"
    class="shrink-0"
    @click="copy"
  />
</template>
