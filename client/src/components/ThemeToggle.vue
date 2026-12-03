<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useThemeStore } from '@/stores/theme';
import { useAuthStore } from '@/stores/auth';
import Icon from './Icon.vue';

const { t } = useI18n();
const theme = useThemeStore();
const auth = useAuthStore();
const announcement = ref('');

const isDark = computed(() => theme.theme === 'dark');

async function toggle() {
  const next = isDark.value ? 'light' : 'dark';
  theme.set(next);
  announcement.value = t(next === 'dark' ? 'theme.nowDark' : 'theme.nowLight');
  if (auth.isAuthed) auth.update({ theme: next }).catch(() => {});
}
</script>

<template>
  <button
    type="button"
    class="icon-btn"
    data-tour="theme"
    :aria-pressed="isDark ? 'true' : 'false'"
    :aria-label="isDark ? t('theme.toLight') : t('theme.toDark')"
    :title="isDark ? t('theme.toLight') : t('theme.toDark')"
    @click="toggle"
  >
    <Icon :name="isDark ? 'sun' : 'moon'" />
  </button>
  <span class="sr-only" aria-live="polite">{{ announcement }}</span>
</template>
