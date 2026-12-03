<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { useNotificationsStore } from '@/stores/notifications';
import { useSSE } from '@/composables/useSSE';
import Sidebar from '@/components/Sidebar.vue';
import TopBar from '@/components/TopBar.vue';
import BottomNav from '@/components/BottomNav.vue';
import ChatWidget from '@/components/ChatWidget.vue';
import TourOverlay from '@/components/TourOverlay.vue';
import Toast from '@/components/Toast.vue';
import DemoControls from '@/components/DemoControls.vue';
import { useConfig } from '@/composables/useConfig';

const { t } = useI18n();
const route = useRoute();
const auth = useAuthStore();
const notifications = useNotificationsStore();

const config = useConfig();
const shell = computed(() => auth.isAuthed && !route.meta.guest);

// Every live notification lands in the bell, whatever page is open.
useSSE('notification', (n) => notifications.receive(n));
// After a reconnect, reload the bell in case notifications arrived meanwhile.
useSSE('resync', () => notifications.fetch().catch(() => {}));
</script>

<template>
  <a href="#main" class="skip-link">{{ t('app.skipToContent') }}</a>

  <div v-if="!auth.ready" class="flex min-h-screen items-center justify-center" role="status">
    <span class="text-muted"><span class="text-accent" aria-hidden="true">› </span>{{ t('app.loading') }}</span>
  </div>

  <div v-else-if="shell" class="flex min-h-screen">
    <Sidebar />
    <div class="flex min-w-0 flex-1 flex-col">
      <TopBar />
      <main id="main" tabindex="-1" class="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8 focus:outline-none" :class="{ 'pb-24 md:pb-8': !config.demoMode }">
        <RouterView />
      </main>
      <DemoControls />
    </div>
    <BottomNav />
    <ChatWidget v-if="auth.role === 'candidate'" />
    <TourOverlay />
  </div>

  <main v-else id="main" tabindex="-1" class="focus:outline-none">
    <RouterView />
  </main>

  <Toast />
</template>
