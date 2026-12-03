import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '@/composables/useApi';

export const useNotificationsStore = defineStore('notifications', () => {
  const items = ref([]);
  const loaded = ref(false);
  const lastArrived = ref(null); // drives the aria-live announcement

  const unread = computed(() => items.value.filter((n) => !n.isRead).length);

  async function fetch() {
    const data = await api('/notifications');
    items.value = data.notifications;
    loaded.value = true;
  }

  /** Called by the SSE 'notification' event. */
  function receive(n) {
    if (items.value.some((x) => x.id === n.id)) return;
    items.value.unshift(n);
    if (items.value.length > 50) items.value.pop();
    lastArrived.value = n;
  }

  async function markRead(id) {
    const n = items.value.find((x) => x.id === id);
    if (n && !n.isRead) {
      n.isRead = true;
      await api(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => { n.isRead = false; });
    }
  }

  async function markAllRead() {
    items.value.forEach((n) => { n.isRead = true; });
    await api('/notifications/read-all', { method: 'PATCH' });
  }

  function reset() {
    items.value = [];
    loaded.value = false;
    lastArrived.value = null;
  }

  return { items, loaded, unread, lastArrived, fetch, receive, markRead, markAllRead, reset };
});
