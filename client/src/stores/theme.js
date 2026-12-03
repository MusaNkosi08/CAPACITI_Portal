import { defineStore } from 'pinia';
import { ref } from 'vue';

const KEY = 'capaciti.theme';

function systemTheme() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const useThemeStore = defineStore('theme', () => {
  const theme = ref('light');

  function apply(t) {
    theme.value = t === 'dark' ? 'dark' : 'light';
    document.documentElement.classList.toggle('dark', theme.value === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.value === 'dark' ? '#1B2240' : '#FFFFFF');
  }

  /** First visit respects prefers-color-scheme; after that, localStorage. */
  function init() {
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch { /* ignore */ }
    apply(saved || systemTheme());
  }

  function set(t) {
    apply(t);
    try { localStorage.setItem(KEY, theme.value); } catch { /* ignore */ }
  }

  return { theme, init, set, apply };
});
