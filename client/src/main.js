import { createApp, watch } from 'vue';
import { createPinia } from 'pinia';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './assets/tokens.css';

import App from './App.vue';
import { router } from './router';
import { i18n } from './i18n';
import { useThemeStore } from './stores/theme';
import { useAuthStore } from './stores/auth';
import { setUnauthorizedHandler } from './composables/useApi';
import { loadConfig } from './composables/useConfig';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(i18n);
app.use(router);

useThemeStore().init();
document.documentElement.setAttribute('lang', i18n.global.locale.value);

// Document title follows the route and the language.
const updateTitle = () => {
  const key = router.currentRoute.value.meta.titleKey;
  const t = i18n.global.t;
  document.title = key ? `${t(key)} · ${t('app.shortName')}` : t('app.name');
};
router.afterEach(updateTitle);
watch(i18n.global.locale, updateTitle);

// An expired session anywhere sends the user back to login.
setUnauthorizedHandler(() => {
  const auth = useAuthStore();
  if (auth.isAuthed) {
    auth.clearLocal();
    router.push({ name: 'login' });
  }
});

loadConfig().finally(() => app.mount('#app'));
