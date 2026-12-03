<script setup>
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { LOCALES, setLocale } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import Icon from './Icon.vue';

defineProps({ showLabel: { type: Boolean, default: false } });

const { t, locale } = useI18n();
const auth = useAuthStore();
const id = useId();

const current = computed({
  get: () => locale.value,
  set: (value) => {
    setLocale(value); // instant, no reload
    if (auth.isAuthed) auth.update({ language: value }).catch(() => {});
  },
});
</script>

<template>
  <div class="flex items-center gap-1.5">
    <label :for="id" :class="showLabel ? 'label !mb-0' : 'sr-only'">{{ t('language.label') }}</label>
    <span v-if="!showLabel" class="hidden text-muted sm:inline" aria-hidden="true"><Icon name="globe" :size="18" /></span>
    <select
      :id="id"
      v-model="current"
      class="rounded-ctl border border-line bg-surface px-2 py-1.5 text-small font-medium text-ink"
    >
      <option v-for="l in LOCALES" :key="l" :value="l" :lang="l">{{ t(`language.${l}`) }}</option>
    </select>
  </div>
</template>
