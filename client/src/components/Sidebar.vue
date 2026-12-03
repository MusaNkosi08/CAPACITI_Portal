<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { useToast } from '@/composables/useToast';
import { roleLabel, streamLabel } from '@/i18n';
import { NAV } from './nav';
import Icon from './Icon.vue';
import LogoMark from './LogoMark.vue';

const { t } = useI18n();
const auth = useAuthStore();
const router = useRouter();
const toast = useToast();
const items = computed(() => NAV[auth.role] || []);

async function logout() {
  await auth.logout();
  toast.info(t('auth.loggedOut'));
  router.push('/login');
}
</script>

<template>
  <!-- Tablet: icon rail. Desktop (1280px+): full sidebar. -->
  <aside class="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface md:flex md:w-[76px] xl:w-64">
    <RouterLink to="/dashboard" class="flex h-16 items-center px-5 no-underline xl:px-6" :aria-label="t('app.name')">
      <span class="xl:hidden"><LogoMark compact /></span>
      <span class="hidden xl:inline"><LogoMark /></span>
    </RouterLink>
    <div class="hidden px-6 pb-3 xl:block">
      <span class="pill bg-accent-bg text-accent">{{ roleLabel(auth.role) }}</span>
      <p v-if="auth.user?.stream" class="mt-1.5 text-tiny text-muted">{{ streamLabel(auth.user.stream) }}</p>
    </div>
    <nav :aria-label="t('nav.main')" class="flex-1 px-3">
      <ul class="space-y-1">
        <li v-for="item in items" :key="item.to">
          <RouterLink
            :to="item.to"
            class="group flex items-center justify-center gap-3 rounded-ctl px-3 py-2.5 text-[15px] font-medium text-muted no-underline hover:bg-surface-alt hover:text-ink xl:justify-start"
            active-class="!bg-accent-bg !text-accent"
            :title="t(item.key)"
          >
            <Icon :name="item.icon" />
            <span class="sr-only xl:not-sr-only">{{ t(item.key) }}</span>
            <span class="ml-auto hidden text-accent opacity-0 group-[.router-link-active]:opacity-100 xl:inline" aria-hidden="true">›</span>
          </RouterLink>
        </li>
      </ul>
    </nav>
    <div class="border-t border-line p-3">
      <button
        type="button"
        class="flex w-full items-center justify-center gap-3 rounded-ctl px-3 py-2.5 text-[15px] font-medium text-muted hover:bg-surface-alt hover:text-ink xl:justify-start"
        :title="t('nav.logout')"
        @click="logout"
      >
        <Icon name="logout" />
        <span class="sr-only xl:not-sr-only">{{ t('nav.logout') }}</span>
      </button>
    </div>
  </aside>
</template>
