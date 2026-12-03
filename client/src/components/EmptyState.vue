<script setup>
import Icon from './Icon.vue';

defineProps({
  title: { type: String, required: true },
  body: { type: String, default: '' },
  icon: { type: String, default: 'sparkle' },
  compact: { type: Boolean, default: false },
});
</script>

<template>
  <div class="flex flex-col items-center text-center" :class="compact ? 'py-6 px-3' : 'py-10 px-6'">
    <div class="relative mb-4 flex items-center justify-center" aria-hidden="true">
      <span class="absolute -left-7 text-2xl font-bold text-accent/50">‹</span>
      <span class="flex h-14 w-14 items-center justify-center rounded-full bg-accent-bg text-accent">
        <Icon :name="icon" :size="26" />
      </span>
      <span class="absolute -right-7 text-2xl font-bold text-accent/50">›</span>
    </div>
    <p class="font-semibold text-ink">{{ title }}</p>
    <p v-if="body" class="mt-1 max-w-sm text-small text-muted">{{ body }}</p>
    <div v-if="$slots.default" class="mt-4"><slot /></div>
  </div>
</template>
