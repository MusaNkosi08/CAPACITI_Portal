<script setup>
import { useToast } from '@/composables/useToast';
import Icon from './Icon.vue';

const { items, dismiss } = useToast();
const ICON = { success: 'check', error: 'warning', info: 'info' };
</script>

<template>
  <!-- Polite region for success/info, assertive for errors -->
  <div class="pointer-events-none fixed inset-x-0 bottom-20 z-[110] flex flex-col items-center gap-2 px-3 md:bottom-6 md:items-end md:pr-6" :aria-label="$t('toast.region')">
    <div aria-live="polite" class="flex w-full flex-col items-center gap-2 md:items-end">
      <template v-for="toast in items" :key="toast.id">
        <div
          v-if="toast.type !== 'error'"
          class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-card border border-line bg-surface p-3.5 shadow-lift animate-slide-up"
          role="status"
        >
          <span class="mt-0.5 text-good" :class="{ 'text-accent': toast.type === 'info' }"><Icon :name="ICON[toast.type]" /></span>
          <p class="flex-1 text-small text-ink">{{ toast.text }}</p>
          <button type="button" class="icon-btn !h-7 !w-7" :aria-label="$t('app.dismiss')" @click="dismiss(toast.id)"><Icon name="close" :size="16" /></button>
        </div>
      </template>
    </div>
    <div aria-live="assertive" class="flex w-full flex-col items-center gap-2 md:items-end">
      <template v-for="toast in items" :key="toast.id">
        <div
          v-if="toast.type === 'error'"
          class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-card border-2 border-bad bg-surface p-3.5 shadow-lift animate-slide-up"
          role="alert"
        >
          <span class="mt-0.5 text-bad"><Icon name="warning" /></span>
          <p class="flex-1 text-small text-ink">{{ toast.text }}</p>
          <button type="button" class="icon-btn !h-7 !w-7" :aria-label="$t('app.dismiss')" @click="dismiss(toast.id)"><Icon name="close" :size="16" /></button>
        </div>
      </template>
    </div>
  </div>
</template>
