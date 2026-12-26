<template>
  <!-- A destructive action that asks first, naming what is about to go. -->
  <UModal
    v-model:open="open"
    :title="title"
    :description="description"
  >
    <UButton
      class="shrink-0"
      size="xs"
      color="error"
      variant="soft"
      :icon="icon"
      :label="label"
      :aria-label="title"
      :loading="loading"
    />
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          label="취소"
          @click="open = false"
        />
        <UButton
          color="error"
          :label="label"
          @click="confirm"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
defineProps<{
  label: string
  /** The question, with the target's own name in it. */
  title: string
  /** What happens to whom once it is confirmed. */
  description: string
  icon?: string
  loading?: boolean
}>()
const emit = defineEmits<{ confirm: [] }>()

const open = ref(false)
const confirm = () => {
  open.value = false
  emit('confirm')
}
</script>
