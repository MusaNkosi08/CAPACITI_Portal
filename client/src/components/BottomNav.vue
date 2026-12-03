<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { NAV } from './nav';
import Icon from './Icon.vue';

const { t } = useI18n();
const auth = useAuthStore();
const items = computed(() => (NAV[auth.role] || []).filter((i) => !i.desktopOnly));
</script>

<template>
  <!-- Mobile (<768px) bottom navigation -->
  <nav
    :aria-label="t('nav.mobile')"
    class="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur md:hidden"
    style="padding-bottom: env(safe-area-inset-bottom)"
  >
    <ul class="flex">
      <li v-for="item in items" :key="item.to" class="flex-1">
        <RouterLink
          :to="item.to"
          class="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted no-underline"
          active-class="!text-accent"
        >
          <Icon :name="item.icon" :size="22" />
          <span class="max-w-[72px] truncate">{{ t(item.key) }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
