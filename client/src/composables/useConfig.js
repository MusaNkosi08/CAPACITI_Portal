import { reactive } from 'vue';

// Public server settings, loaded once before the app mounts.
export const config = reactive({
  demoMode: false,
  capacitiDomain: 'capaciti.org.za',
  recruiterApproval: true,
  mailConfigured: false,
  aiConfigured: false,
  loaded: false,
});

export async function loadConfig() {
  try {
    const res = await fetch('/api/config', { credentials: 'same-origin' });
    if (res.ok) Object.assign(config, await res.json());
  } catch { /* keep safe defaults: demo off */ }
  config.loaded = true;
}

export function useConfig() {
  return config;
}
