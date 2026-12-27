<script setup lang="ts">
import { BOARD_CATEGORIES, boardErrorMessage, useBoardApi, type BoardDraft, type BoardPostDetail } from '~/composables/useBoardApi'

// One form for writing and editing. A stray click outside never throws away what was typed: a
// new post's draft outlives closing the dialog and is cleared once it is posted, and an edit
// closes only by its own buttons. While saving nothing can change, or the text on screen would
// not be the text that was sent.
const props = defineProps<{ post?: BoardPostDetail }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [id: string] }>()

const MAX_TITLE = 100
const MAX_BODY = 5000

const { createPost, updatePost } = useBoardApi()

const empty = (): BoardDraft => ({ category: 'issue', title: '', body: '', images: [] })
const draft = ref(empty())
const isPrivate = ref(false)
const saving = ref(false)
const uploading = ref(false)
const error = ref('')

watch(open, (now) => {
  if (!now) return
  error.value = ''
  if (props.post) {
    const { category, title, body, images } = props.post
    draft.value = { category, title, body, images }
  }
})

const tooLong = computed(() => draft.value.body.length > MAX_BODY)
const canSave = computed(() =>
  draft.value.title.trim() !== '' && draft.value.body.trim() !== '' && !tooLong.value && !uploading.value
)

const save = async () => {
  if (!canSave.value || saving.value) return
  saving.value = true
  error.value = ''
  try {
    const { id } = props.post
      ? await updatePost(props.post.id, draft.value)
      : await createPost({ ...draft.value, private: isPrivate.value })
    if (!props.post) {
      draft.value = empty()
      isPrivate.value = false
    }
    open.value = false
    emit('saved', id)
  } catch (e) {
    error.value = boardErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="post ? '글 수정' : '글쓰기'"
    description="이름과 부서가 글에 표시됩니다."
    :dismissible="!post && !saving"
    :close="{ disabled: saving }"
    :ui="{ content: 'max-w-2xl' }"
  >
    <template #body>
      <form
        id="board-post-form"
        @submit.prevent="save"
      >
        <fieldset
          :disabled="saving"
          class="space-y-4"
        >
          <URadioGroup
            v-model="draft.category"
            legend="분류"
            orientation="horizontal"
            :items="BOARD_CATEGORIES"
          />
          <UFormField
            label="제목"
            required
          >
            <UInput
              v-model="draft.title"
              :maxlength="MAX_TITLE"
              autofocus
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="내용"
            required
            :error="tooLong ? `내용은 ${MAX_BODY}자까지 쓸 수 있습니다.` : undefined"
          >
            <template #hint>
              <span class="font-mono text-xs tabular-nums">{{ draft.body.length }} / {{ MAX_BODY }}</span>
            </template>
            <BoardEditor
              v-model="draft.body"
              v-model:images="draft.images"
              v-model:uploading="uploading"
              :locked="saving"
              :rows="10"
            />
          </UFormField>
          <UCheckbox
            v-if="!post"
            v-model="isPrivate"
            label="비공개로 올리기"
            description="나와 운영자만 봅니다. 올린 뒤에도 바꿀 수 있습니다."
          />
          <p
            v-if="error"
            role="alert"
            class="sk-body text-(--sk-bad-ink)"
          >
            {{ error }}
          </p>
        </fieldset>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          label="취소"
          :disabled="saving"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="board-post-form"
          color="primary"
          :label="post ? '저장' : '올리기'"
          :loading="saving"
          :disabled="!canSave"
        />
      </div>
    </template>
  </UModal>
</template>
