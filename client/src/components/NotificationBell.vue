<script setup>
import { computed, ref, useId, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { onClickOutside, onKeyStroke } from '@vueuse/core';
import { useNotificationsStore } from '@/stores/notifications';
import { notificationText, formatDateTime } from '@/i18n';
import Icon from './Icon.vue';
import EmptyState from './EmptyState.vue';

const { t } = useI18n();
const store = useNotificationsStore();
const router = useRouter();
const open = ref(false);
const root = ref(null);
const button = ref(null);
const panelId = useId();
const announcement = ref('');

const ICONS = {
  birthday: 'cake',
  stage_change: 'chevronUp',
  release: 'shield',
  interview: 'briefcase',
  offer_update: 'briefcase',
  scorecard: 'check',
  scorecard_feedback: 'chat',
  feed_post: 'feed',
  event: 'calendar',
  recruiter_pending: 'users',
};

const items = computed(() => store.items.slice(0, 30));

watch(() => store.lastArrived, (n) => {
  if (n) announcement.value = t('notifications.announce', { message: notificationText(n) });
});

onClickOutside(root, () => { open.value = false; });
onKeyStroke('Escape', () => {
  if (open.value) {
    open.value = false;
    button.value && button.value.focus();
  }
});

async function go(n) {
  open.value = false;
  await store.markRead(n.id);
  if (n.link) router.push(n.link);
}
</script>

<template>
  <div ref="root" class="relative" data-tour="bell">
    <button
      ref="button"
      type="button"
      class="icon-btn relative"
      :aria-label="t('notifications.open', { n: store.unread })"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-controls="panelId"
      @click="open = !open"
    >
      <Icon name="bell" />
      <span
        v-if="store.unread"
        class="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-pill bg-cta px-1 text-center text-[11px] font-bold leading-[18px] text-white"
        aria-hidden="true"
      >{{ store.unread > 99 ? '99+' : store.unread }}</span>
    </button>
    <span class="sr-only" aria-live="polite">{{ announcement }}</span>

    <div
      v-show="open"
      :id="panelId"
      class="absolute right-0 top-12 z-[80] w-[min(92vw,380px)] overflow-hidden rounded-card border border-line bg-surface shadow-lift"
      role="region"
      :aria-label="t('notifications.title')"
    >
      <div class="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 class="text-[15px] font-semibold">{{ t('notifications.title') }}</h2>
        <button v-if="store.unread" type="button" class="text-small font-semibold text-accent hover:underline" @click="store.markAllRead()">
          {{ t('notifications.markAllRead') }}
        </button>
      </div>
      <ul v-if="items.length" class="max-h-[60vh] overflow-y-auto">
        <li v-for="n in items" :key="n.id" class="border-b border-line last:border-0">
          <button
            type="button"
            class="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-alt"
            :class="{ 'bg-accent-bg/40': !n.isRead }"
            @click="go(n)"
          >
            <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-bg text-accent">
              <Icon :name="ICONS[n.type] || 'info'" :size="16" />
            </span>
            <span class="flex-1">
              <span class="block text-small text-ink" :class="{ 'font-semibold': !n.isRead }">{{ notificationText(n) }}</span>
              <span class="mt-0.5 block text-tiny text-muted">{{ formatDateTime(n.createdAt) }}</span>
            </span>
            <span v-if="!n.isRead" class="mt-2 h-2 w-2 shrink-0 rounded-full bg-cta" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <EmptyState v-else compact icon="bell" :title="t('notifications.emptyTitle')" :body="t('notifications.emptyBody')" />
    </div>
  </div>
</template>
