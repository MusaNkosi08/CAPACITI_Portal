<script setup>
import { ref, useId } from 'vue';
import { useFocusTrap } from '@/composables/useFocusTrap';
import Icon from './Icon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  wide: { type: Boolean, default: false },
});
const emit = defineEmits(['close']);

const panel = ref(null);
const titleId = useId();
const descId = useId();
useFocusTrap(panel, () => props.open, { onEscape: () => emit('close') });
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-[90] flex items-end justify-center sm:items-center">
      <div class="absolute inset-0 bg-capaciti-navy-deep/60" aria-hidden="true" @click="emit('close')" />
      <div
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        :aria-describedby="description ? descId : undefined"
        tabindex="-1"
        class="relative w-full max-h-[92vh] overflow-y-auto rounded-t-card bg-surface p-5 shadow-lift sm:rounded-card animate-slide-up"
        :class="wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'"
      >
        <div class="mb-4 flex items-start gap-3">
          <div class="flex-1">
            <h2 :id="titleId" class="section-title">{{ title }}</h2>
            <p v-if="description" :id="descId" class="mt-1 text-small text-muted">{{ description }}</p>
          </div>
          <button type="button" class="icon-btn" :aria-label="$t('app.close')" @click="emit('close')"><Icon name="close" /></button>
        </div>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
