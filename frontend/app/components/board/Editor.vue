<script setup lang="ts">
import { boardErrorMessage, useBoardApi } from '~/composables/useBoardApi'
import { toBoardImage } from '~/utils/boardImage'

// The text box of a post or a comment, and the pictures that go with it. A picture is sent as
// soon as it is pasted, dropped or picked, so what fails, fails here and not when the text is
// posted. One that is never posted is dropped by the server after a week.
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  /** While the text is being posted: a picture added now would not be in it. */
  locked?: boolean
}>()

const MAX_IMAGES = 5

const body = defineModel<string>({ required: true })
const images = defineModel<string[]>('images', { required: true })
/** True while a picture is on its way: posting now would leave it out. */
const uploading = defineModel<boolean>('uploading', { default: false })

const { addImage, imageUrl } = useBoardApi()
const error = ref('')
const dragging = ref(false)
const picker = ref<HTMLInputElement | null>(null)

let closed = false
const addOne = async (file: File) => {
  if (closed) return
  if (images.value.length >= MAX_IMAGES) {
    error.value = `사진은 ${MAX_IMAGES}장까지 넣을 수 있습니다.`
    return
  }
  let data: string
  try {
    data = await toBoardImage(file)
  } catch {
    error.value = '사진을 읽지 못했습니다. PNG나 JPEG 파일인지 확인해 주세요.'
    return
  }
  if (closed) return
  try {
    const { id } = await addImage(data)
    images.value = [...images.value, id]
    // The parent hands the new list back on the next tick; the next picture adds to that one.
    await nextTick()
  } catch (e) {
    error.value = boardErrorMessage(e)
  }
}

// One at a time, so pictures keep the order they came in and none overwrites another's place.
let queue = Promise.resolve()
let waiting = 0
const addFiles = (files: Iterable<File>) => {
  if (props.locked) return
  error.value = ''
  for (const file of files) {
    waiting += 1
    uploading.value = true
    queue = queue.then(() => addOne(file)).then(() => {
      waiting -= 1
      if (waiting === 0) uploading.value = false
    })
  }
}
const isPicture = (file: File) => file.type.startsWith('image/')

const onPaste = (event: ClipboardEvent) => {
  const { files, types } = event.clipboardData!
  const pictures = [...files].filter(isPicture)
  // Cells copied from Excel come as text AND a picture of the cells; the text is what was meant.
  const isRichText = types.includes('text/plain') && types.includes('text/html')
  if (!pictures.length || isRichText) return
  event.preventDefault()
  addFiles(pictures)
}

const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false
const onDrop = (event: DragEvent) => {
  dragging.value = false
  if (hasFiles(event)) addFiles([...event.dataTransfer!.files].filter(isPicture))
}

const onPick = (event: Event) => {
  const input = event.target as HTMLInputElement
  addFiles([...(input.files ?? [])])
  input.value = ''
}

// A file dropped beside the box makes the browser leave the page to show it, and the text
// typed so far goes with the page.
const keepPage = (event: DragEvent) => {
  if (hasFiles(event)) event.preventDefault()
}
onMounted(() => {
  window.addEventListener('dragover', keepPage)
  window.addEventListener('drop', keepPage)
})
onBeforeUnmount(() => {
  closed = true
  uploading.value = false
  window.removeEventListener('dragover', keepPage)
  window.removeEventListener('drop', keepPage)
})
</script>

<template>
  <div
    class="rounded-(--sk-r-nav)"
    :class="dragging ? 'outline-2 outline-offset-2 outline-(--sk-brand) outline-dashed' : ''"
    @paste="onPaste"
    @dragover="dragging = hasFiles($event)"
    @dragleave="dragging = false"
    @drop="onDrop"
  >
    <UTextarea
      v-bind="$attrs"
      v-model="body"
      class="w-full"
    />
    <ul
      v-if="images.length"
      class="mt-2 flex flex-wrap gap-2"
    >
      <li
        v-for="(id, index) in images"
        :key="id"
        class="relative"
      >
        <img
          :src="imageUrl(id)"
          :alt="`넣은 사진 ${index + 1}`"
          class="h-20 w-20 rounded-(--sk-r-chip) border border-(--sk-border) object-cover"
        >
        <UButton
          size="xs"
          color="neutral"
          variant="solid"
          icon="i-lucide-x"
          class="absolute top-1 right-1 rounded-(--sk-r-sidebar) p-0.5"
          :aria-label="`사진 ${index + 1} 빼기`"
          @click="images = images.filter(i => i !== id)"
        />
      </li>
    </ul>
    <div class="mt-1.5 flex flex-wrap items-center gap-2">
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-image-plus"
        label="사진 추가"
        :loading="uploading"
        @click="picker?.click()"
      />
      <input
        ref="picker"
        type="file"
        accept="image/*"
        multiple
        class="hidden"
        @change="onPick"
      >
      <span class="sk-meta">캡처한 화면을 붙여 넣거나 사진을 끌어다 놓아도 됩니다. {{ MAX_IMAGES }}장까지 넣을 수 있습니다.</span>
    </div>
    <p
      v-if="error"
      role="alert"
      class="mt-1 sk-meta text-(--sk-bad-ink)"
    >
      {{ error }}
    </p>
  </div>
</template>
