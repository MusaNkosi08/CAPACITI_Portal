<script setup>
import { computed } from 'vue';

const props = defineProps({
  name: { type: String, default: '' },
  src: { type: String, default: null },
  size: { type: Number, default: 40 },
  decorative: { type: Boolean, default: true },
});

const initials = computed(() =>
  props.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?'
);
</script>

<template>
  <img
    v-if="src"
    :src="src"
    :alt="decorative ? '' : name"
    :width="size"
    :height="size"
    class="rounded-full object-cover shrink-0 border border-line"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
  <span
    v-else
    class="inline-flex items-center justify-center rounded-full bg-cta text-white font-semibold shrink-0 select-none"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.38)}px` }"
    :aria-hidden="decorative ? 'true' : undefined"
    :role="decorative ? undefined : 'img'"
    :aria-label="decorative ? undefined : name"
  >{{ initials }}</span>
</template>
