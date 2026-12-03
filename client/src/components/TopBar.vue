<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { roleLabel } from '@/i18n';
import ThemeToggle from './ThemeToggle.vue';
import LanguageSwitcher from './LanguageSwitcher.vue';
import NotificationBell from './NotificationBell.vue';
import Avatar from './Avatar.vue';
import LogoMark from './LogoMark.vue';

const { t } = useI18n();
const auth = useAuthStore();
const route = useRoute();
const pageTitle = computed(() => (route.meta.titleKey ? t(route.meta.titleKey) : ''));
</script>

<template>
  <header class="sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-line bg-surface/95 px-3 backdrop-blur md:px-6">
    <RouterLink to="/dashboard" class="md:hidden no-underline" :aria-label="t('app.name')"><LogoMark compact /></RouterLink>
    <p class="hidden truncate text-[15px] font-semibold text-ink md:block">{{ pageTitle }}</p>
    <div class="ml-auto flex items-center gap-1 sm:gap-2">
      <LanguageSwitcher />
      <ThemeToggle />
      <NotificationBell />
      <RouterLink
        to="/profile"
        class="ml-1 flex items-center gap-2 rounded-pill py-1 pl-1 pr-1 no-underline hover:bg-surface-alt sm:pr-3"
        :aria-label="t('nav.profile')"
      >
        <Avatar :name="auth.user?.name || ''" :src="auth.user?.avatar" :size="34" />
        <span class="hidden flex-col leading-tight sm:flex">
          <span class="text-small font-semibold text-ink">{{ auth.user?.name }}</span>
          <span class="text-tiny text-muted">{{ roleLabel(auth.user?.role) }}</span>
        </span>
      </RouterLink>
    </div>
  </header>
</template>
