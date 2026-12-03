import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '@/composables/useApi';
import { setLocale } from '@/i18n';
import { useThemeStore } from './theme';
import { useNotificationsStore } from './notifications';
import { useChatStore } from './chat';
import { connectSSE, disconnectSSE } from '@/composables/useSSE';
import { getToken, setToken, clearToken } from '@/composables/session';

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null);
  const ready = ref(false);

  const isAuthed = computed(() => !!user.value);
  const role = computed(() => (user.value ? user.value.role : null));

  /** Apply the user's saved language and theme, connect live updates. */
  function hydrate(u, token) {
    if (token) setToken(token);
    user.value = u;
    if (!u) return;
    setLocale(u.language || 'en');
    // A saved choice follows the user across devices; with none, keep the
    // device preference (prefers-color-scheme) and save it.
    const theme = useThemeStore();
    if (u.theme) theme.set(u.theme);
    else api('/users/me', { method: 'PATCH', body: { theme: theme.theme } }).catch(() => {});
    connectSSE();
    useNotificationsStore().fetch().catch(() => {});
  }

  async function fetchMe() {
    // A tab without its own token starts signed out (no shared cookie).
    if (!getToken()) {
      ready.value = true;
      return;
    }
    try {
      const data = await api('/auth/me', { silent401: true });
      hydrate(data.user, data.token);
    } catch {
      user.value = null;
    } finally {
      ready.value = true;
    }
  }

  async function login(email, password) {
    const data = await api('/auth/login', { method: 'POST', body: { email, password }, silent401: true });
    hydrate(data.user, data.token);
    return data.user;
  }

  /**
   * Creates the account and signs straight in. The role comes from the email.
   * Returns { user } or, when recruiter approval is on, { awaitingApproval }.
   */
  async function register(payload) {
    const data = await api('/auth/register', { method: 'POST', body: payload });
    if (data.user) hydrate(data.user, data.token);
    return data;
  }

  /** PATCH /users/me and keep local state in sync. */
  async function update(patch) {
    const data = await api('/users/me', { method: 'PATCH', body: patch });
    user.value = data.user;
    return data.user;
  }

  function clearLocal() {
    user.value = null;
    clearToken();
    disconnectSSE();
    useChatStore().clear();
    useNotificationsStore().reset();
  }

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    clearLocal();
  }

  return { user, ready, isAuthed, role, fetchMe, login, register, update, logout, clearLocal };
});
