<script setup>
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { useSSE, useLive } from '@/composables/useSSE';
import { formatDateTime } from '@/i18n';
import Icon from './Icon.vue';

// TDC only: recruiters who confirmed their email and wait for approval.
const { t } = useI18n();
const toast = useToast();
const list = ref([]);
const busy = ref(0);

async function load() {
  list.value = (await api('/users/recruiters/pending')).recruiters;
}
onMounted(() => load().catch(() => {}));
useSSE('recruiters:pending', () => load().catch(() => {}));
useLive([], load);

async function decide(r, approve) {
  if (!approve && !window.confirm(t('recruiters.declineConfirm', { name: r.name }))) return;
  busy.value = r.id;
  try {
    await api(`/users/${r.id}/${approve ? 'approve' : 'decline'}`, { method: 'POST', body: {} });
    toast.success(t(approve ? 'recruiters.approved' : 'recruiters.declined', { name: r.name }));
    await load();
  } catch (e) {
    toast.error(errorText(e));
  } finally {
    busy.value = 0;
  }
}
</script>

<template>
  <section v-if="list.length" class="card card-pad border-accent/50" aria-labelledby="pr-h">
    <h2 id="pr-h" class="section-title">{{ t('recruiters.title') }}</h2>
    <p class="mt-1 text-small text-muted">{{ t('recruiters.hint') }}</p>
    <ul class="mt-4 divide-y divide-line">
      <li v-for="r in list" :key="r.id" class="flex flex-wrap items-center gap-3 py-3">
        <span class="flex h-9 w-9 items-center justify-center rounded-full bg-accent-bg text-accent" aria-hidden="true"><Icon name="briefcase" :size="18" /></span>
        <div class="min-w-0 flex-1">
          <p class="font-semibold text-ink">{{ r.name }}</p>
          <p class="truncate text-small text-muted"><code>{{ r.email }}</code> · {{ formatDateTime(r.createdAt) }}</p>
        </div>
        <div class="flex gap-2">
          <button type="button" class="btn-primary btn-sm" :disabled="busy === r.id" :aria-label="`${t('recruiters.approve')}: ${r.name}`" @click="decide(r, true)">{{ t('recruiters.approve') }}</button>
          <button type="button" class="btn-ghost btn-sm" :disabled="busy === r.id" :aria-label="`${t('recruiters.decline')}: ${r.name}`" @click="decide(r, false)">{{ t('recruiters.decline') }}</button>
        </div>
      </li>
    </ul>
  </section>
</template>
