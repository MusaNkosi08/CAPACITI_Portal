<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { useSSE, useLive } from '@/composables/useSSE';
import { STREAMS, formatDate, streamLabel } from '@/i18n';
import EmptyState from '@/components/EmptyState.vue';
import Icon from '@/components/Icon.vue';
import Modal from '@/components/Modal.vue';
import Avatar from '@/components/Avatar.vue';
import StagePill from '@/components/StagePill.vue';
import ScorecardCard from '@/components/ScorecardCard.vue';
import ScorecardForm from '../scorecards/ScorecardForm.vue';

const { t } = useI18n();
const toast = useToast();

const candidates = ref([]);
const recent = ref([]);
const certs = ref([]);
const loadError = ref(false);

const FOURTEEN_DAYS = 14 * 86400000;
const awaiting = computed(() =>
  candidates.value.filter((c) => {
    if (c.stage !== 'In Training') return false;
    if (!c.lastScorecardAt) return true;
    return Date.now() - new Date(c.lastScorecardAt.replace(' ', 'T') + 'Z').getTime() > FOURTEEN_DAYS;
  })
);
const scorable = computed(() => candidates.value.filter((c) => c.stage !== 'Completed'));

async function loadCandidates() { candidates.value = (await api('/candidates')).candidates; }
async function loadRecent() { recent.value = (await api('/scorecards?mine=1')).scorecards.slice(0, 8); }
async function loadCerts() { certs.value = (await api('/certificates')).certificates; }

onMounted(async () => {
  try { await Promise.all([loadCandidates(), loadRecent(), loadCerts()]); } catch { loadError.value = true; }
});
useSSE('candidate:updated', () => loadCandidates().catch(() => {}));
useSSE('scorecard:updated', () => { loadRecent().catch(() => {}); loadCandidates().catch(() => {}); });
useSSE('certificates:updated', () => loadCerts().catch(() => {}));
useLive(['user:updated'], () => Promise.all([loadCandidates(), loadRecent(), loadCerts()]));

// Scorecard modal
const scOpen = ref(false);
const scCandidate = ref(null);
function openScore(c) { scCandidate.value = c ? c.id : null; scOpen.value = true; }
function onSaved() { loadRecent(); loadCandidates(); }

// Certificate modal
const certOpen = ref(false);
const editing = ref(null);
const cform = reactive({ stream: STREAMS[0], name: '', issuer: '', mandatory: true });
const cerrors = reactive({});
const cbusy = ref(false);
function openCert(c) {
  editing.value = c || null;
  Object.assign(cform, c ? { stream: c.stream, name: c.name, issuer: c.issuer || '', mandatory: c.mandatory } : { stream: STREAMS[0], name: '', issuer: '', mandatory: true });
  for (const k of Object.keys(cerrors)) delete cerrors[k];
  certOpen.value = true;
}
async function saveCert() {
  for (const k of Object.keys(cerrors)) delete cerrors[k];
  if (cform.name.trim().length < 2) { cerrors.name = t('validation.nameRequired'); return; }
  cbusy.value = true;
  try {
    const body = { ...cform };
    if (editing.value) await api(`/certificates/${editing.value.id}`, { method: 'PATCH', body });
    else await api('/certificates', { method: 'POST', body });
    toast.success(t('tech.certSaved'));
    certOpen.value = false;
    await loadCerts();
  } catch (e) {
    Object.assign(cerrors, e.fields || {});
    if (!Object.keys(e.fields || {}).length) toast.error(errorText(e));
  } finally {
    cbusy.value = false;
  }
}
async function removeCert(c) {
  if (!window.confirm(t('tech.certDeleteConfirm', { name: c.name }))) return;
  try {
    await api(`/certificates/${c.id}`, { method: 'DELETE' });
    toast.success(t('tech.certDeleted'));
    await loadCerts();
  } catch (e) {
    toast.error(errorText(e));
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-display">{{ t('tech.title') }}</h1>
        <p class="mt-1 text-muted">{{ t('tech.subtitle') }}</p>
      </div>
      <button type="button" class="btn-primary" :disabled="!scorable.length" @click="openScore(null)"><Icon name="plus" :size="18" /> {{ t('scorecards.submitTitle') }}</button>
    </header>
    <p v-if="loadError" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ t('app.loadError') }}</p>

    <div class="grid gap-6 lg:grid-cols-5">
      <section class="card card-pad lg:col-span-2" data-tour="awaiting" aria-labelledby="aw-h">
        <h2 id="aw-h" class="section-title">{{ t('tech.awaitingTitle') }}</h2>
        <p class="mt-1 text-small text-muted">{{ t('tech.awaitingHint') }}</p>
        <ul v-if="awaiting.length" class="mt-4 divide-y divide-line">
          <li v-for="c in awaiting" :key="c.id" class="flex items-center gap-3 py-3">
            <Avatar :name="c.name" :src="c.avatar" :size="36" />
            <div class="min-w-0 flex-1">
              <RouterLink :to="`/candidates/${c.id}`" class="font-semibold text-ink no-underline hover:underline">{{ c.name }}</RouterLink>
              <p class="text-tiny text-muted">{{ c.lastScorecardAt ? t('tech.lastScored', { date: formatDate(c.lastScorecardAt) }) : t('tech.neverScored') }}</p>
            </div>
            <button type="button" class="btn-secondary btn-sm" :aria-label="`${t('tech.scoreNow')}: ${c.name}`" @click="openScore(c)">{{ t('tech.scoreNow') }} ›</button>
          </li>
        </ul>
        <EmptyState v-else compact icon="check" :title="t('tech.awaitingEmptyTitle')" :body="t('tech.awaitingEmptyBody')" />
      </section>

      <section class="card card-pad lg:col-span-3" data-tour="recent" aria-labelledby="re-h">
        <h2 id="re-h" class="section-title">{{ t('tech.recentTitle') }}</h2>
        <div v-if="recent.length" class="mt-4 space-y-3">
          <ScorecardCard v-for="s in recent" :key="s.id" :scorecard="s" show-candidate />
        </div>
        <EmptyState v-else compact icon="feed" :title="t('tech.recentEmptyTitle')" :body="t('tech.recentEmptyBody')" />
      </section>
    </div>

    <section class="card card-pad" data-tour="certs" aria-labelledby="ce-h">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ce-h" class="section-title">{{ t('tech.certsTitle') }}</h2>
        <button type="button" class="btn-secondary btn-sm" @click="openCert(null)"><Icon name="plus" :size="16" /> {{ t('tech.certsAdd') }}</button>
      </div>
      <div v-if="certs.length" class="mt-4 overflow-x-auto">
        <table class="table">
          <thead>
            <tr>
              <th scope="col">{{ t('auth.stream') }}</th>
              <th scope="col">{{ t('tech.certName') }}</th>
              <th scope="col">{{ t('tech.certIssuer') }}</th>
              <th scope="col">{{ t('tech.certMandatory') }}</th>
              <th scope="col"><span class="sr-only">{{ t('app.actions') }}</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in certs" :key="c.id">
              <td class="whitespace-nowrap text-muted">{{ streamLabel(c.stream) }}</td>
              <td class="font-medium text-ink">{{ c.name }}</td>
              <td class="text-muted">{{ c.issuer || '—' }}</td>
              <td>
                <span class="pill" :class="c.mandatory ? 'bg-accent-bg text-accent' : 'bg-surface-alt text-muted'">{{ c.mandatory ? t('candidate.mandatory') : t('candidate.optionalCert') }}</span>
              </td>
              <td class="whitespace-nowrap text-right">
                <button type="button" class="icon-btn !h-8 !w-8" :aria-label="`${t('app.edit')}: ${c.name}`" @click="openCert(c)"><Icon name="wrench" :size="16" /></button>
                <button type="button" class="icon-btn !h-8 !w-8" :aria-label="`${t('app.delete')}: ${c.name}`" @click="removeCert(c)"><Icon name="trash" :size="16" /></button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState v-else compact icon="shield" :title="t('tech.certsEmptyTitle')" :body="t('tech.certsEmptyBody')" />
    </section>

    <section v-if="candidates.length" class="card card-pad" aria-labelledby="st-h">
      <h2 id="st-h" class="section-title">{{ t('nav.candidates') }}</h2>
      <ul class="mt-3 flex flex-wrap gap-2">
        <li v-for="c in candidates" :key="c.id">
          <RouterLink :to="`/candidates/${c.id}`" class="flex items-center gap-2 rounded-pill border border-line py-1 pl-1 pr-3 text-small font-medium text-ink no-underline hover:bg-surface-alt">
            <Avatar :name="c.name" :src="c.avatar" :size="24" /> {{ c.name }} <StagePill :stage="c.stage" />
          </RouterLink>
        </li>
      </ul>
    </section>

    <ScorecardForm :open="scOpen" :candidates="scorable" :candidate-id="scCandidate" @close="scOpen = false" @saved="onSaved" />

    <Modal :open="certOpen" :title="editing ? t('tech.certsEdit') : t('tech.certsAdd')" @close="certOpen = false">
      <form class="space-y-4" novalidate @submit.prevent="saveCert">
        <div>
          <label for="c-stream" class="label">{{ t('auth.stream') }}</label>
          <select id="c-stream" v-model="cform.stream" class="input">
            <option v-for="s in STREAMS" :key="s" :value="s">{{ streamLabel(s) }}</option>
          </select>
        </div>
        <div>
          <label for="c-name" class="label">{{ t('tech.certName') }}</label>
          <input id="c-name" v-model="cform.name" class="input" :aria-invalid="!!cerrors.name" :aria-describedby="cerrors.name ? 'c-name-err' : undefined" />
          <p v-if="cerrors.name" id="c-name-err" class="field-error" aria-live="polite">{{ cerrors.name }}</p>
        </div>
        <div>
          <label for="c-issuer" class="label">{{ t('tech.certIssuer') }} <span class="font-normal text-muted">({{ t('app.optional') }})</span></label>
          <input id="c-issuer" v-model="cform.issuer" class="input" />
        </div>
        <label class="flex items-center gap-2 text-small font-medium text-ink">
          <input v-model="cform.mandatory" type="checkbox" class="h-4 w-4 accent-[#D3372E]" /> {{ t('tech.certMandatory') }}
        </label>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn-secondary" @click="certOpen = false">{{ t('app.cancel') }}</button>
          <button type="submit" class="btn-primary" :disabled="cbusy">{{ cbusy ? t('app.saving') : t('app.save') }}</button>
        </div>
      </form>
    </Modal>
  </div>
</template>
