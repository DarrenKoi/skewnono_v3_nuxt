<script setup lang="ts">
import { boardErrorMessage, useBoardApi } from '~/composables/useBoardApi'
import { httpStatus } from '~/utils/httpError'

const id = String(useRoute().params.id)
const api = useBoardApi()
const toast = useToast()
const { data, error, refresh } = useAsyncData(`board-post-${id}`, () => api.fetchPost(id))

const post = computed(() => data.value?.post)
const comments = computed(() => data.value?.comments ?? [])
const gone = computed(() => httpStatus(error.value) === 404)

const editing = ref(false)
const comment = ref({ body: '', images: [] as string[] })
const uploading = ref(false)
const busy = ref(false)

let left = false
onBeforeUnmount(() => {
  left = true
})

/** Every change goes to the server and the page is read again, worked or not, so what is on
 *  screen is what everyone else would see. Busy until then: a second click in between would
 *  post the same comment twice. */
const change = async (action: () => Promise<unknown>) => {
  if (busy.value) return
  busy.value = true
  try {
    await action()
  } catch (e) {
    toast.add({ title: boardErrorMessage(e), color: 'error' })
  }
  if (!left) await refresh()
  busy.value = false
}

const removePost = () => change(async () => {
  await api.deletePost(id)
  // Not if the reader has already gone to another page while this was under way.
  if (!left) await navigateTo('/board')
  left = true
})
const submitComment = () => change(async () => {
  const { body, images } = comment.value
  await api.addComment(id, { body, images })
  if (comment.value.body === body) comment.value.body = ''
  // Only the ones sent: a picture pasted meanwhile is for the next comment.
  comment.value.images = comment.value.images.filter(i => !images.includes(i))
})

// However the dialog closed: a save that failed because the post is gone leaves the draft
// there to copy, and closing it shows that the post is gone.
watch(editing, (open) => {
  if (!open) refresh()
})

const privateNote = computed(() => {
  if (post.value?.private_by === 'author') return '작성자가 비공개로 둔 글입니다. 작성자와 운영자만 봅니다.'
  if (post.value?.private_by === 'admin') return '운영자가 비공개로 바꾼 글입니다. 작성자와 운영자만 봅니다.'
  return ''
})
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 pb-14 sm:px-12">
    <div class="pt-6">
      <AppBackButton
        to="/board"
        label="게시판"
      />
    </div>

    <AppEmptyState
      v-if="gone"
      class="mt-4"
      title="글을 찾을 수 없습니다."
      description="삭제되었거나 비공개로 바뀐 글입니다."
    />
    <UAlert
      v-else-if="error"
      class="mt-4"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="글을 불러오지 못했습니다."
      :actions="[{ label: '다시 시도', onClick: () => refresh() }]"
    />
    <AppLoadingState
      v-else-if="!data"
      class="mt-4"
      title="글을 불러오는 중입니다."
    />

    <template v-else-if="post">
      <article class="dashboard-surface mt-4 rounded-(--sk-r-card)">
        <header class="border-b border-(--sk-border-soft) px-6 py-5">
          <BoardPostTags :post="post" />
          <h1 class="mt-2 text-[20px] leading-snug font-bold break-words text-(--sk-ink)">
            {{ post.title }}
          </h1>
          <div class="mt-2 flex flex-wrap items-center gap-x-1">
            <BoardByline
              :name="post.author_name"
              :dept="post.author_dept"
              :by-admin="post.by_admin"
              :at="post.created_at"
            />
            <span
              v-if="post.updated_at"
              class="sk-meta"
              :title="formatDateTimeLocal(post.updated_at)"
            >· 수정됨</span>
          </div>
          <p
            v-if="privateNote"
            class="mt-3 flex items-center gap-1.5 sk-meta"
          >
            <UIcon
              name="i-lucide-lock"
              class="h-3.5 w-3.5 flex-none"
            />
            {{ privateNote }}
          </p>
        </header>

        <p class="min-h-24 px-6 py-5 text-[15px] leading-relaxed break-words whitespace-pre-wrap text-(--sk-ink)">
          {{ post.body }}
        </p>
        <BoardPictures
          class="px-6 pb-5"
          size="post"
          :images="post.images"
        />

        <footer class="flex flex-wrap items-center gap-2 border-t border-(--sk-border-soft) px-6 py-3">
          <SkChip
            icon="i-lucide-thumbs-up"
            label="추천"
            :count="post.like_count"
            :active="post.liked"
            :disabled="!data.can_write"
            @click="change(() => api.setLike(id, !post!.liked))"
          />
          <span class="flex-1" />
          <UButton
            v-if="post.can_toggle_private"
            size="xs"
            color="neutral"
            variant="ghost"
            :icon="post.private_by ? 'i-lucide-lock-open' : 'i-lucide-lock'"
            :label="post.private_by ? '공개로 바꾸기' : '비공개로 바꾸기'"
            :disabled="busy"
            @click="change(() => api.setPrivate(id, !post!.private_by))"
          />
          <UButton
            v-if="post.mine"
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-pencil"
            label="수정"
            @click="editing = true"
          />
          <AdminConfirmButton
            v-if="post.can_delete"
            label="삭제"
            icon="i-lucide-trash-2"
            :title="`‘${post.title}’ 글을 삭제할까요?`"
            description="댓글과 추천도 함께 지워지며 되돌릴 수 없습니다."
            :loading="busy"
            @confirm="removePost"
          />
        </footer>
      </article>

      <section class="dashboard-surface mt-4 rounded-(--sk-r-card) px-6 py-5">
        <h2 class="sk-heading">
          댓글 <span class="font-mono text-[15px] text-(--sk-ink-muted) tabular-nums">{{ comments.length }}</span>
        </h2>
        <p
          v-if="!comments.length"
          class="mt-3 sk-body text-(--sk-ink-muted)"
        >
          아직 댓글이 없습니다.
        </p>
        <ul
          v-else
          class="mt-2 divide-y divide-(--sk-border-soft)"
        >
          <li
            v-for="c in comments"
            :key="c.id"
            class="flex items-start gap-3 py-3"
          >
            <div class="min-w-0 flex-1">
              <BoardByline
                :name="c.author_name"
                :dept="c.author_dept"
                :by-admin="c.by_admin"
                :at="c.created_at"
              />
              <p class="mt-1 sk-body leading-relaxed break-words whitespace-pre-wrap">
                {{ c.body }}
              </p>
              <BoardPictures
                class="mt-2"
                size="comment"
                :images="c.images"
              />
            </div>
            <AdminConfirmButton
              v-if="c.can_delete"
              label="삭제"
              :title="`${c.author_name} 님의 댓글을 삭제할까요?`"
              description="되돌릴 수 없습니다."
              :loading="busy"
              @confirm="change(() => api.deleteComment(c.id))"
            />
          </li>
        </ul>

        <form
          v-if="data.can_write"
          class="mt-3 flex items-start gap-2"
          @submit.prevent="submitComment"
        >
          <div class="min-w-0 flex-1">
            <BoardEditor
              v-model="comment.body"
              v-model:images="comment.images"
              v-model:uploading="uploading"
              :rows="2"
              autoresize
              :maxlength="1000"
              placeholder="댓글을 입력해 주세요"
              aria-label="댓글"
            />
          </div>
          <UButton
            type="submit"
            color="primary"
            label="등록"
            :loading="busy"
            :disabled="!comment.body.trim() || uploading"
          />
        </form>
        <p
          v-else
          class="mt-3 sk-meta"
        >
          댓글과 추천은 회사 계정으로 확인된 사용자만 남길 수 있습니다.
        </p>
      </section>

      <BoardPostModal
        v-model:open="editing"
        :post="post"
      />
    </template>
  </div>
</template>
