<script setup lang="ts">
import type { ChatMessage, FeedbackInput } from '~/composables/useChatApi'
import { renderChatMarkdown } from '~/utils/chatMarkdown'
import { copyTextToClipboard } from '~/utils/tableExport'
import { formatRelativeTime } from '~/utils/relativeTime'

const props = defineProps<{
  message: ChatMessage
  feedbackLoading?: boolean
}>()
const emit = defineEmits<{
  feedback: [messageId: string, input: FeedbackInput | null]
  // A suggested next question was picked; the page prefills the composer so
  // the user can edit before sending, same path as the empty-state examples.
  followUp: [text: string]
}>()

const isUser = computed(() => props.message.role === 'user')
const isAssistant = computed(() => props.message.role === 'assistant')
const html = computed(() => renderChatMarkdown(props.message.content))

const meta = computed(() => {
  const m = props.message
  const bits: string[] = []
  if (m.latency_ms != null) bits.push(`${(m.latency_ms / 1000).toFixed(1)}초`)
  const tokens = (m.prompt_tokens ?? 0) + (m.completion_tokens ?? 0)
  if (tokens) bits.push(`${tokens} 토큰`)
  return bits
})
const time = computed(() =>
  props.message.created_at ? formatRelativeTime(props.message.created_at) : ''
)

const copied = ref(false)
// copyTextToClipboard, not navigator.clipboard: the Clipboard API is
// secure-context only and production is served over plain http://, where
// `navigator.clipboard` is undefined. The util carries the execCommand
// fallback. On the rare remaining failure we stay silent — the message text
// is right there on screen to select by hand.
const copy = async () => {
  if (!(await copyTextToClipboard(props.message.content))) return
  copied.value = true
  setTimeout(() => (copied.value = false), 1400)
}

const submitFeedback = (input: FeedbackInput) => {
  emit('feedback', props.message.id, input)
}

const removeFeedback = () => {
  emit('feedback', props.message.id, null)
}
</script>

<template>
  <!-- User turn: quiet, right-aligned -->
  <div
    v-if="isUser"
    class="flex justify-end"
  >
    <div class="sk-chat-bubble-user">
      {{ message.content }}
    </div>
  </div>

  <!-- Assistant turn: the signature lane — avatar, name, prose, meta rail -->
  <div
    v-else
    class="sk-chat-assistant group flex gap-3"
  >
    <div
      class="sk-chat-avatar"
      aria-hidden="true"
    >
      <UIcon name="i-lucide-sparkles" />
    </div>
    <div class="min-w-0 flex-1">
      <div class="mb-1 flex items-center gap-2">
        <span class="sk-chat-author">어시스턴트</span>
        <span
          v-if="time"
          class="sk-chat-time"
        >{{ time }}</span>
      </div>
      <!-- content is HTML-escaped inside renderChatMarkdown (see its tests) -->
      <!-- eslint-disable vue/no-v-html -->
      <div
        class="sk-chat-prose"
        v-html="html"
      />
      <!-- eslint-enable vue/no-v-html -->
      <!-- Data attachments sit between the prose and the citations: the text
           says what was found, the tables and charts show it, the sources say
           where the prose came from. -->
      <ChatAttachment
        v-for="(attachment, index) in message.attachments ?? []"
        :key="index"
        :attachment="attachment"
      />
      <ChatSources
        v-if="isAssistant"
        :sources="message.sources"
      />
      <!-- What retrieval actually searched for. Shown only when the RAG
           changed the question, so a direct-mode turn stays as it was. -->
      <p
        v-if="isAssistant && message.rewrite"
        class="sk-chat-rewrite"
      >
        <span class="sk-chat-rewrite-label">검색 질의</span>
        {{ message.rewrite }}
      </p>
      <div
        v-if="isAssistant && message.follow_ups.length"
        class="sk-chat-followups"
        aria-label="이어서 물어볼 질문"
      >
        <button
          v-for="text in message.follow_ups"
          :key="text"
          type="button"
          class="sk-chat-followup"
          @click="emit('followUp', text)"
        >
          {{ text }}
        </button>
      </div>
      <div class="sk-chat-metarail">
        <span
          v-for="bit in meta"
          :key="bit"
          class="sk-chat-metachip"
        >{{ bit }}</span>
        <ChatFeedbackControls
          v-if="isAssistant"
          :feedback="message.feedback"
          :loading="feedbackLoading"
          @submit="submitFeedback"
          @remove="removeFeedback"
        />
        <UButton
          :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
          :label="copied ? '복사됨' : '복사'"
          color="neutral"
          variant="ghost"
          size="xs"
          class="sk-chat-copy"
          @click="copy"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.sk-chat-bubble-user {
  max-width: 78%;
  padding: 0.5rem 0.875rem;
  border-radius: 1rem 1rem 0.25rem 1rem;
  background: var(--sk-brand);
  color: var(--sk-brand-fg);
  font-size: 0.9375rem;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

.sk-chat-avatar {
  flex-shrink: 0;
  width: 1.875rem;
  height: 1.875rem;
  display: grid;
  place-items: center;
  border-radius: 0.5rem;
  background: var(--sk-accent-soft);
  color: var(--sk-brand-ink);
  font-size: 1rem;
}

.sk-chat-author {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--sk-ink);
}

.sk-chat-time {
  font-size: 0.75rem;
  color: var(--sk-ink-subtle);
}

.sk-chat-prose {
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--sk-ink);
  word-break: break-word;
}

.sk-chat-prose :deep(a) {
  color: var(--sk-brand-ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sk-chat-prose :deep(.sk-chat-code-inline) {
  padding: 0.05rem 0.3rem;
  border-radius: 0.3rem;
  background: var(--sk-muted-surface);
  border: 1px solid var(--sk-border-soft);
  font-family: var(--font-mono);
  font-size: 0.85em;
}

.sk-chat-prose :deep(.sk-chat-code-block) {
  margin: 0.5rem 0;
  padding: 0.75rem 0.875rem;
  border-radius: var(--sk-r-card, 0.625rem);
  background: var(--sk-muted-surface);
  border: 1px solid var(--sk-border-soft);
  overflow-x: auto;
}

.sk-chat-prose :deep(.sk-chat-code-block code) {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--sk-ink);
  white-space: pre;
}

/* Report blocks (2026-09-19): headings, lists and pipe tables from the model.
   Sized to sit inside a 0.9375rem prose lane, not to compete with the page. */
.sk-chat-prose :deep(.sk-chat-h) {
  margin: 0.875rem 0 0.375rem;
  font-weight: 600;
  line-height: 1.35;
  color: var(--sk-ink);
}

.sk-chat-prose :deep(h2.sk-chat-h) { font-size: 1.0625rem; }
.sk-chat-prose :deep(h3.sk-chat-h) { font-size: 1rem; }
.sk-chat-prose :deep(h4.sk-chat-h) { font-size: 0.9375rem; color: var(--sk-ink-muted); }
.sk-chat-prose :deep(.sk-chat-h:first-child) { margin-top: 0; }

.sk-chat-prose :deep(.sk-chat-list) {
  margin: 0.375rem 0;
  padding-left: 1.375rem;
}

.sk-chat-prose :deep(ul.sk-chat-list) { list-style: disc; }
.sk-chat-prose :deep(ol.sk-chat-list) { list-style: decimal; }
.sk-chat-prose :deep(.sk-chat-list li) { margin: 0.125rem 0; }

.sk-chat-prose :deep(.sk-chat-table-wrap) {
  margin: 0.5rem 0;
  overflow-x: auto;
  border: 1px solid var(--sk-border-soft);
  border-radius: var(--sk-r-card, 0.625rem);
}

.sk-chat-prose :deep(.sk-chat-table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8125rem;
}

.sk-chat-prose :deep(.sk-chat-table th),
.sk-chat-prose :deep(.sk-chat-table td) {
  padding: 0.3rem 0.625rem;
  border-bottom: 1px solid var(--sk-border-soft);
  text-align: left;
  white-space: nowrap;
}

.sk-chat-prose :deep(.sk-chat-table th) {
  background: var(--sk-muted-surface);
  font-weight: 600;
  color: var(--sk-ink-muted);
}

.sk-chat-prose :deep(.sk-chat-table tr:last-child td) { border-bottom: none; }

.sk-chat-rewrite {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--sk-ink-muted);
  word-break: break-word;
}

.sk-chat-rewrite-label {
  margin-right: 0.375rem;
  padding: 0.05rem 0.375rem;
  border-radius: 0.25rem;
  background: var(--sk-chip-bg);
  color: var(--sk-chip-text);
  font-weight: 500;
}

/* Same chip as the empty-state examples in ChatThread: one visual for
   "a question you can send", wherever it appears. */
.sk-chat-followups {
  margin-top: 0.625rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.sk-chat-followup {
  padding: 0.375rem 0.75rem;
  border-radius: 999px;
  border: 1px solid var(--sk-border);
  background: var(--sk-surface);
  color: var(--sk-ink-muted);
  font-size: 0.75rem;
  line-height: 1.4;
  text-align: left;
  transition: border-color 0.12s ease, color 0.12s ease, background 0.12s ease;
}

.sk-chat-followup:hover {
  border-color: var(--sk-accent-border);
  color: var(--sk-ink);
  background: var(--sk-accent-tint);
}

.sk-chat-followup:focus-visible {
  outline: 2px solid var(--sk-focus-ring);
  outline-offset: 2px;
}

.sk-chat-metarail {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.375rem;
  min-height: 1.25rem;
}

.sk-chat-metachip {
  font-size: 0.6875rem;
  color: var(--sk-ink-subtle);
  letter-spacing: 0.01em;
}

.sk-chat-copy {
  opacity: 0;
  transition: opacity 0.12s ease;
}

.sk-chat-assistant:hover .sk-chat-copy,
.sk-chat-copy:focus-visible {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .sk-chat-copy,
  .sk-chat-followup {
    transition: none;
  }
}
</style>
