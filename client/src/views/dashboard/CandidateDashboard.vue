<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { api, openCv, errorText, fileToDataUrl } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { useSSE, useLive } from '@/composables/useSSE';
import { formatDate, formatDateTime } from '@/i18n';
import StatusBar from '@/components/StatusBar.vue';
import EmptyState from '@/components/EmptyState.vue';
import Icon from '@/components/Icon.vue';
import Modal from '@/components/Modal.vue';
import ScorecardCard from '@/components/ScorecardCard.vue';
import ConfettiCelebration from '@/components/ConfettiCelebration.vue';

const { t } = useI18n();
const auth = useAuthStore();
const toast = useToast();
const viewCv = (id) => openCv(id).catch((e) => toast.error(errorText(e)));
const cid = computed(() => auth.user.candidateId);

const candidate = ref(null);
const projects = ref([]);
const scorecards = ref([]);
const upcoming = ref([]);
const certificates = ref([]);
const loadError = ref(false);
const lastPractice = ref(null);
async function loadPractice() {
  const { sessions } = await api('/practice/sessions');
  lastPractice.value = sessions.find((x) => x.status === 'done') || null;
}
const filter = reactive({ from: '', to: '' });

async function loadCandidate() {
  candidate.value = (await api(`/candidates/${cid.value}`)).candidate;
}
async function loadProjects() {
  projects.value = (await api(`/candidates/${cid.value}/projects`)).projects;
}
async function loadScorecards() {
  const q = new URLSearchParams({ candidateId: cid.value });
  if (filter.from) q.set('from', filter.from);
  if (filter.to) q.set('to', filter.to);
  scorecards.value = (await api(`/scorecards?${q}`)).scorecards;
}
async function loadUpcoming() {
  upcoming.value = (await api('/events?upcoming=1')).events;
}
async function loadCerts() {
  certificates.value = (await api('/certificates')).certificates;
}

onMounted(async () => {
  try {
    await Promise.all([loadCandidate(), loadProjects(), loadScorecards(), loadUpcoming(), loadCerts(), loadPractice()]);
  } catch {
    loadError.value = true;
  }
});
watch(filter, () => loadScorecards().catch(() => {}));

// Live updates from the TDC, Tech Team and recruiters.
useSSE('candidate:updated', (p) => { if (p.id === cid.value) loadCandidate().catch(() => {}); });
useSSE('scorecard:updated', (p) => { if (p.candidateId === cid.value) loadScorecards().catch(() => {}); });
useSSE('interview:scheduled', () => loadUpcoming().catch(() => {}));
useSSE('interview:updated', () => loadUpcoming().catch(() => {}));
useSSE('events:updated', () => loadUpcoming().catch(() => {}));
useSSE('certificates:updated', () => loadCerts().catch(() => {}));
useSSE('practice:updated', () => loadPractice().catch(() => {}));
useLive([], () => Promise.all([loadCandidate(), loadProjects(), loadScorecards(), loadUpcoming(), loadCerts()]));

// ---- CV upload ----
const cvInput = ref(null);
const cvBusy = ref(false);
const cvError = ref('');
async function onCv(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  cvError.value = '';
  if (!file) return;
  if (file.type !== 'application/pdf') { cvError.value = t('errors.cvMustBePdf'); return; }
  if (file.size > 5 * 1024 * 1024) { cvError.value = t('errors.fileTooLargeMb', { mb: 5 }); return; }
  cvBusy.value = true;
  try {
    await api(`/candidates/${cid.value}/cv`, { method: 'POST', body: { file: await fileToDataUrl(file) } });
    toast.success(t('candidate.cvSaved'));
    await loadCandidate();
  } catch (err) {
    cvError.value = errorText(err);
  } finally {
    cvBusy.value = false;
  }
}

// ---- Projects ----
const projectOpen = ref(false);
const pform = reactive({ title: '', description: '', liveUrl: '', repoUrl: '', image: null, imageName: '' });
const perrors = reactive({});
const pbusy = ref(false);
function openProject() {
  Object.assign(pform, { title: '', description: '', liveUrl: '', repoUrl: '', image: null, imageName: '' });
  for (const k of Object.keys(perrors)) delete perrors[k];
  projectOpen.value = true;
}
async function onProjectImage(e) {
  const file = e.target.files && e.target.files[0];
  delete perrors.image;
  if (!file) { pform.image = null; return; }
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { perrors.image = t('errors.imageType'); return; }
  if (file.size > 2 * 1024 * 1024) { perrors.image = t('errors.fileTooLargeMb', { mb: 2 }); return; }
  pform.image = await fileToDataUrl(file);
  pform.imageName = file.name;
}
const urlOk = (u) => !u || /^https?:\/\/\S+$/i.test(u);
async function saveProject() {
  for (const k of Object.keys(perrors)) delete perrors[k];
  if (pform.title.trim().length < 2) perrors.title = t('validation.titleRequired');
  if (!urlOk(pform.liveUrl)) perrors.liveUrl = t('validation.urlInvalid');
  if (!urlOk(pform.repoUrl)) perrors.repoUrl = t('validation.urlInvalid');
  if (Object.keys(perrors).length) return;
  pbusy.value = true;
  try {
    const { project } = await api(`/candidates/${cid.value}/projects`, {
      method: 'POST',
      body: { title: pform.title, description: pform.description, liveUrl: pform.liveUrl || null, repoUrl: pform.repoUrl || null, image: pform.image },
    });
    projects.value.unshift(project);
    projectOpen.value = false;
    toast.success(t('candidate.projectSaved'));
  } catch (e) {
    Object.assign(perrors, e.fields || {});
    if (!Object.keys(e.fields || {}).length) toast.error(errorText(e));
  } finally {
    pbusy.value = false;
  }
}
async function removeProject(p) {
  if (!window.confirm(t('candidate.projectDeleteConfirm'))) return;
  try {
    await api(`/candidates/${cid.value}/projects/${p.id}`, { method: 'DELETE' });
    projects.value = projects.value.filter((x) => x.id !== p.id);
    toast.success(t('candidate.projectDeleted'));
  } catch (e) {
    toast.error(errorText(e));
  }
}

const TYPE_ICON = { interview: 'briefcase', bootcamp: 'flask', upskilling: 'sparkle', cohort_start: 'calendar' };
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-display">{{ t('candidate.greeting', { name: auth.user.name.split(' ')[0] }) }}</h1>
      <p class="mt-1 text-muted">{{ t('candidate.subtitle') }}</p>
    </header>

    <ConfettiCelebration />

    <p v-if="loadError" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ t('app.loadError') }}</p>

    <div v-if="candidate?.releasedToRecruiter" class="flex items-center gap-3 rounded-card bg-capaciti-navy px-4 py-3 text-white" role="status">
      <Icon name="shield" /><p class="text-small font-medium">{{ t('candidate.releasedBanner') }}</p>
    </div>

    <!-- Stand-out tools -->
    <div class="grid gap-4 sm:grid-cols-2">
      <RouterLink to="/cv" data-tour="cv-builder" class="group relative overflow-hidden rounded-card bg-capaciti-navy p-5 text-white no-underline shadow-soft hover:shadow-lift">
        <span class="pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 select-none text-[110px] font-black leading-none text-capaciti-coral/30" aria-hidden="true">›</span>
        <span class="flex h-10 w-10 items-center justify-center rounded-full bg-capaciti-coral-strong" aria-hidden="true"><Icon name="file" /></span>
        <p class="mt-3 text-[17px] font-semibold">{{ t('candidate.cvBuilderTitle') }}</p>
        <p class="mt-1 max-w-xs text-small text-capaciti-muted-dark">{{ t('candidate.cvBuilderBody') }}</p>
        <p class="mt-3 text-small font-semibold text-capaciti-coral-light">{{ t('candidate.cvBuilderCta') }} <span aria-hidden="true">›</span></p>
      </RouterLink>
      <RouterLink to="/practice" data-tour="practice" class="group relative overflow-hidden rounded-card border border-line bg-surface p-5 no-underline shadow-soft hover:shadow-lift">
        <span class="pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 select-none text-[110px] font-black leading-none text-accent/15" aria-hidden="true">›</span>
        <span class="flex h-10 w-10 items-center justify-center rounded-full bg-accent-bg text-accent" aria-hidden="true"><Icon name="mic" /></span>
        <p class="mt-3 text-[17px] font-semibold text-ink">{{ t('candidate.practiceTitle') }}</p>
        <p class="mt-1 max-w-xs text-small text-muted">{{ lastPractice ? t('candidate.practiceLast', { score: lastPractice.overallScore }) : t('candidate.practiceBody') }}</p>
        <p class="mt-3 text-small font-semibold text-accent">{{ t('candidate.practiceCta') }} <span aria-hidden="true">›</span></p>
      </RouterLink>
    </div>

    <div data-tour="status-bar">
      <StatusBar v-if="candidate" :stage="candidate.stage" />
      <div v-else class="card card-pad h-36 animate-pulse" aria-hidden="true" />
    </div>

    <div class="grid gap-6 lg:grid-cols-3">
      <!-- CV -->
      <section class="card card-pad" data-tour="cv" aria-labelledby="cv-h">
        <h2 id="cv-h" class="section-title">{{ t('candidate.cvTitle') }}</h2>
        <div class="mt-4 flex items-center gap-3">
          <span class="flex h-12 w-12 items-center justify-center rounded-ctl" :class="candidate?.hasCv ? 'bg-good/15 text-good' : 'bg-surface-alt text-muted'"><Icon name="file" :size="24" /></span>
          <p class="text-small" :class="candidate?.hasCv ? 'text-ink font-medium' : 'text-muted'">{{ candidate?.hasCv ? t('candidate.cvUploaded') : t('candidate.cvNone') }}</p>
        </div>
        <div class="mt-4 flex flex-wrap gap-2">
          <input ref="cvInput" type="file" accept="application/pdf" class="sr-only" tabindex="-1" aria-hidden="true" @change="onCv" />
          <button type="button" class="btn-primary btn-sm" :disabled="cvBusy" aria-describedby="cv-hint" @click="cvInput.click()">
            <Icon name="upload" :size="16" /> {{ cvBusy ? t('candidate.cvUploading') : candidate?.hasCv ? t('candidate.cvReplace') : t('candidate.cvUpload') }}
          </button>
          <button v-if="candidate?.hasCv" type="button" class="btn-secondary btn-sm" @click="viewCv(cid)">{{ t('candidate.cvView') }}</button>
        </div>
        <p id="cv-hint" class="hint">{{ t('candidate.cvHint') }}</p>
        <p v-if="cvError" class="field-error" role="alert">{{ cvError }}</p>
      </section>

      <!-- Upcoming -->
      <section class="card card-pad lg:col-span-2" aria-labelledby="up-h">
        <h2 id="up-h" class="section-title">{{ t('candidate.upcomingTitle') }}</h2>
        <ul v-if="upcoming.length" class="mt-4 divide-y divide-line">
          <li v-for="e in upcoming" :key="e.id" class="flex items-start gap-3 py-3">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-bg text-accent"><Icon :name="TYPE_ICON[e.type] || 'calendar'" :size="18" /></span>
            <div class="min-w-0 flex-1">
              <p class="font-semibold text-ink">
                {{ e.type === 'interview' ? `${t('interviews.type')} · ${t('interviews.byCompany', { company: e.recruiterName })}` : e.title }}
              </p>
              <p class="text-small text-muted">
                <span class="pill mr-1 bg-surface-alt text-ink">{{ t(`calendar.types.${e.type}`) }}</span>
                {{ e.allDay ? formatDate(e.start) : formatDateTime(e.start) }}<template v-if="e.location"> · {{ e.location }}</template>
              </p>
            </div>
          </li>
        </ul>
        <EmptyState v-else compact icon="calendar" :title="t('candidate.upcomingEmptyTitle')" :body="t('candidate.upcomingEmptyBody')" />
      </section>
    </div>

    <!-- Projects -->
    <section class="card card-pad" data-tour="projects" aria-labelledby="pr-h">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pr-h" class="section-title">{{ t('candidate.projectsTitle') }}</h2>
        <button type="button" class="btn-secondary btn-sm" @click="openProject"><Icon name="plus" :size="16" /> {{ t('candidate.projectsAdd') }}</button>
      </div>
      <ul v-if="projects.length" class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="p in projects" :key="p.id" class="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
          <img v-if="p.image" :src="p.image" :alt="t('candidate.projectImageAlt', { title: p.title })" class="h-36 w-full object-cover" loading="lazy" />
          <div v-else class="flex h-24 items-center justify-center bg-surface-alt text-3xl font-black text-accent/40" aria-hidden="true">‹ ›</div>
          <div class="flex flex-1 flex-col p-4">
            <h3 class="font-semibold text-ink">{{ p.title }}</h3>
            <p v-if="p.description" class="mt-1 line-clamp-3 text-small text-muted">{{ p.description }}</p>
            <div class="mt-auto flex flex-wrap items-center gap-3 pt-3 text-small">
              <a v-if="p.liveUrl" :href="p.liveUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-semibold"><Icon name="link" :size="14" />{{ t('candidate.liveLink') }}</a>
              <a v-if="p.repoUrl" :href="p.repoUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-semibold"><Icon name="code" :size="14" />{{ t('candidate.repoLink') }}</a>
              <button type="button" class="icon-btn ml-auto !h-8 !w-8 text-muted" :aria-label="`${t('app.delete')}: ${p.title}`" @click="removeProject(p)"><Icon name="trash" :size="16" /></button>
            </div>
          </div>
        </li>
      </ul>
      <EmptyState v-else icon="code" :title="t('candidate.projectsEmptyTitle')" :body="t('candidate.projectsEmptyBody')">
        <button type="button" class="btn-primary btn-sm" @click="openProject"><Icon name="plus" :size="16" /> {{ t('candidate.projectsAdd') }}</button>
      </EmptyState>
    </section>

    <div class="grid gap-6 lg:grid-cols-3">
      <!-- Feedback timeline -->
      <section class="card card-pad lg:col-span-2" data-tour="feedback" aria-labelledby="fb-h">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 id="fb-h" class="section-title">{{ t('candidate.feedbackTitle') }}</h2>
          <div class="flex flex-wrap items-end gap-2">
            <div>
              <label for="fb-from" class="label !mb-1 !text-tiny">{{ t('candidate.feedbackFrom') }}</label>
              <input id="fb-from" v-model="filter.from" type="date" class="input !min-h-[34px] !py-1 text-small" />
            </div>
            <div>
              <label for="fb-to" class="label !mb-1 !text-tiny">{{ t('candidate.feedbackTo') }}</label>
              <input id="fb-to" v-model="filter.to" type="date" class="input !min-h-[34px] !py-1 text-small" />
            </div>
            <button v-if="filter.from || filter.to" type="button" class="btn-ghost btn-sm" @click="filter.from = ''; filter.to = ''">{{ t('candidate.feedbackClear') }}</button>
          </div>
        </div>
        <ol v-if="scorecards.length" class="relative mt-5 space-y-4 border-l-2 border-line pl-5">
          <li v-for="s in scorecards" :key="s.id" class="relative">
            <span class="absolute -left-[29px] top-4 flex h-4 w-4 items-center justify-center rounded-full bg-cta text-[10px] font-bold text-white" aria-hidden="true">›</span>
            <ScorecardCard :scorecard="s" />
          </li>
        </ol>
        <EmptyState
          v-else
          icon="check"
          :title="filter.from || filter.to ? t('candidate.feedbackFilteredEmpty') : t('candidate.feedbackEmptyTitle')"
          :body="filter.from || filter.to ? '' : t('candidate.feedbackEmptyBody')"
        />
      </section>

      <!-- Certificates -->
      <section class="card card-pad" aria-labelledby="ce-h">
        <h2 id="ce-h" class="section-title">{{ t('candidate.certificatesTitle') }}</h2>
        <ul v-if="certificates.length" class="chev-list mt-4 space-y-3">
          <li v-for="c in certificates" :key="c.id">
            <p class="font-medium text-ink">{{ c.name }}</p>
            <p class="text-small text-muted">
              <template v-if="c.issuer">{{ c.issuer }} · </template>
              <span :class="c.mandatory ? 'text-accent font-semibold' : ''">{{ c.mandatory ? t('candidate.mandatory') : t('candidate.optionalCert') }}</span>
            </p>
          </li>
        </ul>
        <EmptyState v-else compact icon="shield" :title="t('candidate.certificatesEmpty')" />
      </section>
    </div>

    <!-- Add project modal -->
    <Modal :open="projectOpen" :title="t('candidate.projectsAdd')" @close="projectOpen = false">
      <form class="space-y-4" novalidate @submit.prevent="saveProject">
        <div>
          <label for="p-title" class="label">{{ t('candidate.projectTitle') }}</label>
          <input id="p-title" v-model="pform.title" class="input" :aria-invalid="!!perrors.title" :aria-describedby="perrors.title ? 'p-title-err' : undefined" />
          <p v-if="perrors.title" id="p-title-err" class="field-error" aria-live="polite">{{ perrors.title }}</p>
        </div>
        <div>
          <label for="p-desc" class="label">{{ t('candidate.projectDescription') }} <span class="font-normal text-muted">({{ t('app.optional') }})</span></label>
          <textarea id="p-desc" v-model="pform.description" rows="3" class="input" />
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label for="p-live" class="label">{{ t('candidate.projectLive') }}</label>
            <input id="p-live" v-model.trim="pform.liveUrl" type="url" inputmode="url" placeholder="https://" class="input" :aria-invalid="!!perrors.liveUrl" :aria-describedby="perrors.liveUrl ? 'p-live-err' : undefined" />
            <p v-if="perrors.liveUrl" id="p-live-err" class="field-error" aria-live="polite">{{ perrors.liveUrl }}</p>
          </div>
          <div>
            <label for="p-repo" class="label">{{ t('candidate.projectRepo') }}</label>
            <input id="p-repo" v-model.trim="pform.repoUrl" type="url" inputmode="url" placeholder="https://" class="input" :aria-invalid="!!perrors.repoUrl" :aria-describedby="perrors.repoUrl ? 'p-repo-err' : undefined" />
            <p v-if="perrors.repoUrl" id="p-repo-err" class="field-error" aria-live="polite">{{ perrors.repoUrl }}</p>
          </div>
        </div>
        <div>
          <label for="p-img" class="label">{{ t('candidate.projectImage') }} <span class="font-normal text-muted">({{ t('app.optional') }})</span></label>
          <input id="p-img" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="block w-full text-small text-muted file:mr-3 file:rounded-ctl file:border-0 file:bg-accent-bg file:px-3 file:py-2 file:font-semibold file:text-accent" :aria-describedby="perrors.image ? 'p-img-err' : undefined" @change="onProjectImage" />
          <p v-if="perrors.image" id="p-img-err" class="field-error" aria-live="polite">{{ perrors.image }}</p>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" class="btn-secondary" @click="projectOpen = false">{{ t('app.cancel') }}</button>
          <button type="submit" class="btn-primary" :disabled="pbusy">{{ pbusy ? t('app.saving') : t('app.save') }}</button>
        </div>
      </form>
    </Modal>
  </div>
</template>
