<template>
  <UDropdownMenu
    :items="items"
    :content="{ align: 'end' }"
  >
    <UButton
      size="sm"
      color="neutral"
      variant="outline"
      icon="i-lucide-download"
      trailing-icon="i-lucide-chevron-down"
      label="이미지 저장"
      class="shrink-0"
      :loading="saving"
    />
  </UDropdownMenu>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { AfmAnalysisImage } from '~/composables/useAfmDetailApi'

const props = defineProps<{
  image: AfmAnalysisImage
  // `<measurement>-<type>`: what the saved file's name starts with.
  prefix: string
}>()

const toast = useToast()
const saving = ref(false)

// PNG / JPG are drawn from the served image in the browser; 표시본 is the bytes
// as served, named after their own type (SVG from the mock, webp at the office).
type Format = 'served' | 'image/png' | 'image/jpeg'

const redraw = async (source: Blob, type: string): Promise<Blob> => {
  const src = URL.createObjectURL(source)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d')!
    // JPG has no transparency; without a ground it comes out black.
    if (type === 'image/jpeg') {
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.drawImage(img, 0, 0)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('toBlob')), type, 0.95))
  } finally {
    URL.revokeObjectURL(src)
  }
}

const save = async (format: Format) => {
  const { url, name } = props.image
  const stem = `${props.prefix}-${name.replace(/\.\w+$/, '')}`
  saving.value = true
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(String(res.status))
    const served = await res.blob()
    const blob = format === 'served' ? served : await redraw(served, format)
    downloadBlob(`${stem}.${imageExtension(blob.type)}`, blob)
  } catch {
    toast.add({ title: '이미지를 내려받지 못했습니다', icon: 'i-lucide-triangle-alert', color: 'warning' })
  } finally {
    saving.value = false
  }
}

const items = computed<DropdownMenuItem[][]>(() => [
  [
    { label: '화면 표시본', icon: 'i-lucide-file-image', onSelect: () => save('served') },
    { label: 'PNG', icon: 'i-lucide-image', onSelect: () => save('image/png') },
    { label: 'JPG', icon: 'i-lucide-image', onSelect: () => save('image/jpeg') }
  ],
  // The file the tool wrote. The server names the download, so it is a link.
  ...(props.image.original_url
    ? [[{ label: '장비 원본', icon: 'i-lucide-file-down', to: props.image.original_url, external: true, target: '_self' as const }]]
    : [])
])
</script>
