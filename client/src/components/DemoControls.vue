<script setup>
import { ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import Icon from './Icon.vue';
import { useConfig } from '@/composables/useConfig';

const { t } = useI18n();
const auth = useAuthStore();
const config = useConfig();
const toast = useToast();
const candidateId = ref('');
const busy = ref(false);
const inputId = useId();
const hintId = useId();

/** Recruiter: ask the API for any candidate id. Unreleased ones 404. */
async function tryUnreleased() {
  const id = Number(candidateId.value);
  if (!Number.isInteger(id) || id < 1) return;
  busy.value = true;
  try {
    await api(`/candidates/${id}`);
    toast.success(t('demo.visibleResult', { id }));
  } catch (e) {
    if (e.status === 404) toast.error(t('demo.unreleasedResult', { id }));
    else toast.error(errorText(e));
  } finally {
    busy.value = false;
  }
}

async function runBirthdays() {
  busy.value = true;
  try {
    const { celebrated } = await api('/demo/birthdays', { method: 'POST' });
    toast.success(t('demo.birthdaysRan', { n: celebrated }));
  } catch (e) {
    toast.error(errorText(e));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <footer v-if="config.demoMode" class="mx-auto w-full max-w-7xl px-4 pb-24 pt-2 md:px-8 md:pb-8">
    <details class="rounded-card border border-dashed border-line bg-surface px-4 py-2 text-small">
      <summary class="flex cursor-pointer items-center gap-2 py-1 font-semibold text-muted">
        <Icon name="wrench" :size="16" /> {{ t('demo.title') }}
      </summary>
      <p class="mt-1 text-muted">{{ t('demo.hint') }}</p>

      <form v-if="auth.role === 'recruiter'" class="mt-3 flex flex-wrap items-end gap-2" @submit.prevent="tryUnreleased">
        <div>
          <label :for="inputId" class="label">{{ t('demo.tryUnreleased') }}</label>
          <input :id="inputId" v-model="candidateId" type="number" min="1" inputmode="numeric" class="input w-40" :placeholder="t('demo.candidateId')" :aria-describedby="hintId" />
          <p :id="hintId" class="hint">{{ t('demo.candidateIdHint') }}</p>
        </div>
        <button type="submit" class="btn-secondary mb-6" :disabled="busy || !candidateId"><Icon name="lock" :size="16" /> {{ t('demo.try') }}</button>
      </form>

      <div v-else-if="auth.role === 'tdc'" class="mt-3 pb-2">
        <button type="button" class="btn-secondary btn-sm" :disabled="busy" @click="runBirthdays"><Icon name="cake" :size="16" /> {{ t('demo.runBirthdays') }}</button>
      </div>

      <p v-else class="mt-2 pb-2 text-muted">{{ t('demo.noControls') }}</p>
    </details>
  </footer>
</template>
