<script setup>
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { api, openCv, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { useSSE, useLive } from '@/composables/useSSE';
import { STAGES, stageLabel, streamLabel, formatDateTime, offerLabel } from '@/i18n';
import Avatar from '@/components/Avatar.vue';
import StagePill from '@/components/StagePill.vue';
import StatusBar from '@/components/StatusBar.vue';
import EmptyState from '@/components/EmptyState.vue';
import Icon from '@/components/Icon.vue';
import ScorecardCard from '@/components/ScorecardCard.vue';
import ReleaseDialog from '@/components/ReleaseDialog.vue';
import ScorecardForm from '../scorecards/ScorecardForm.vue';
import InterviewScheduler from '../interviews/InterviewScheduler.vue';
import { useConfig } from '@/composables/useConfig';

const props = defineProps({ id: { type: String, required: true } });
const { t } = useI18n();
const auth = useAuthStore();
const config = useConfig();
const toast = useToast();
const viewCv = (id) => openCv(id).catch((e) => toast.error(errorText(e)));

const cid = computed(() => Number(props.id));
const candidate = ref(null);
const notFound = ref(false);
const projects = ref([]);
const scorecards = ref([]);
const audit = ref([]);
const interviews = ref([]);
const practice = ref(null);

const isTdc = computed(() => auth.role === 'tdc');
const isTech = computed(() => auth.role === 'tech_team');
const isRecruiter = computed(() => auth.role === 'recruiter');

async function loadCandidate() {
  try {
    candidate.value = (await api(`/candidates/${cid.value}`)).candidate;
    notFound.value = false;
  } catch (e) {
    if (e.status === 404) { notFound.value = true; candidate.value = null; } else throw e;
  }
}
async function loadRest() {
  if (!candidate.value) return;
  const jobs = [
    api(`/candidates/${cid.value}/projects`).then((d) => { projects.value = d.projects; }),
    api(`/scorecards?candidateId=${cid.value}`).then((d) => { scorecards.value = d.scorecards; }),
  ];
  if (isTdc.value) jobs.push(api(`/candidates/${cid.value}/audit`).then((d) => { audit.value = d.audit; }));
  if (isTdc.value || isRecruiter.value) jobs.push(api(`/interviews?candidateId=${cid.value}`).then((d) => { interviews.value = d.interviews; }));
  if (isTdc.value || isTech.value) jobs.push(loadPractice());
  await Promise.all(jobs);
}
async function loadPractice() {
  practice.value = (await api(`/practice/summary/${cid.value}`)).summary;
}
async function loadAll() {
  await loadCandidate();
  await loadRest();
}
watch(cid, () => loadAll().catch((e) => toast.error(errorText(e))), { immediate: true });

useSSE('candidate:updated', (p) => { if (p.id === cid.value) loadAll().catch(() => {}); });
useSSE('scorecard:updated', (p) => { if (p.candidateId === cid.value) loadRest().catch(() => {}); });
useSSE('interview:scheduled', (p) => { if (p.candidateId === cid.value) loadRest().catch(() => {}); });
useSSE('interview:updated', (p) => { if (p.candidateId === cid.value) loadRest().catch(() => {}); });
useSSE('user:updated', (p) => { if (p.candidateId === cid.value) loadAll().catch(() => {}); });
// Practice results arrive live while the TDC or Tech Team has this page open.
useSSE('practice:updated', (p) => { if (p.candidateId === cid.value && (isTdc.value || isTech.value)) loadPractice().catch(() => {}); });
useLive([], loadAll);

// ---- TDC stage controls ----
const idx = computed(() => (candidate.value ? STAGES.indexOf(candidate.value.stage) : -1));
const nextStage = computed(() => (idx.value >= 0 && idx.value < STAGES.length - 1 ? STAGES[idx.value + 1] : null));
const prevStage = computed(() => (idx.value > 0 && candidate.value.stage !== 'Completed' ? STAGES[idx.value - 1] : null));
const skipTarget = computed(() => (idx.value + 2 < STAGES.length ? STAGES[idx.value + 2] : STAGES[idx.value - 2]));
const backOpen = ref(false);
const reason = ref('');
const reasonError = ref('');
const moving = ref(false);

async function move(to, withReason) {
  moving.value = true;
  reasonError.value = '';
  try {
    const { candidate: c } = await api(`/candidates/${cid.value}/status`, { method: 'PATCH', body: { to, reason: withReason ? reason.value : undefined } });
    candidate.value = c;
    toast.success(t('detail.moved', { name: c.name, stage: stageLabel(c.stage) }));
    backOpen.value = false;
    reason.value = '';
    await loadRest();
  } catch (e) {
    if (withReason) reasonError.value = errorText(e);
    else toast.error(errorText(e));
  } finally {
    moving.value = false;
  }
}
function submitBack() {
  if (reason.value.trim().length < 10) { reasonError.value = t('validation.reasonRequired'); return; }
  move(prevStage.value, true);
}

/** Demo: deliberately skip a stage and let the SQLite trigger reject it. */
async function trySkip() {
  try {
    await api(`/candidates/${cid.value}/status`, { method: 'PATCH', body: { to: skipTarget.value, demoDbCheck: true } });
  } catch (e) {
    toast.error(errorText(e));
  }
}

const releaseOpen = ref(false);
const scOpen = ref(false);
const ivOpen = ref(false);
</script>

<template>
  <div class="space-y-6">
    <RouterLink to="/candidates" class="inline-flex items-center gap-1 text-small font-semibold no-underline"><Icon name="chevronLeft" :size="16" /> {{ t('detail.back') }}</RouterLink>

    <EmptyState v-if="notFound" icon="lock" :title="t('errors.candidateNotFound')" :body="isRecruiter ? t('demo.unreleasedResult', { id: cid }) : ''" />

    <template v-else-if="candidate">
      <header class="flex flex-wrap items-center gap-4">
        <Avatar :name="candidate.name" :src="candidate.avatar" :size="64" />
        <div class="min-w-0 flex-1">
          <h1 class="text-display">{{ candidate.name }}</h1>
          <p class="mt-1 flex flex-wrap items-center gap-2 text-small text-muted">
            <span>{{ t('detail.idLabel', { id: candidate.id }) }}</span>
            <span aria-hidden="true">·</span><span>{{ streamLabel(candidate.stream) }}</span>
            <StagePill :stage="candidate.stage" />
            <span v-if="candidate.releasedToRecruiter" class="pill bg-good/15 text-good"><Icon name="check" :size="12" /> {{ t('tdc.released') }}</span>
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button v-if="isTech && candidate.stage !== 'Completed'" type="button" class="btn-primary" @click="scOpen = true"><Icon name="plus" :size="18" /> {{ t('detail.addScorecard') }}</button>
          <button v-if="isRecruiter" type="button" class="btn-primary" @click="ivOpen = true"><Icon name="calendar" :size="18" /> {{ t('recruiter.schedule') }}</button>
        </div>
      </header>

      <StatusBar :stage="candidate.stage" :large="false" />

      <!-- TDC-only: the status bar controls, release and audit -->
      <section v-if="isTdc" class="card card-pad" aria-labelledby="ctl-h">
        <h2 id="ctl-h" class="section-title">{{ t('detail.stageControls') }}</h2>
        <p v-if="candidate.stage === 'Completed'" class="mt-3 text-small text-muted">{{ t('detail.completedNote') }}</p>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <button v-if="nextStage" type="button" class="btn-primary" :disabled="moving" @click="move(nextStage, false)">
            {{ t('detail.moveForward', { stage: stageLabel(nextStage) }) }} <span aria-hidden="true">›</span>
          </button>
          <button v-if="prevStage" type="button" class="btn-secondary" :aria-expanded="backOpen ? 'true' : 'false'" aria-controls="back-form" @click="backOpen = !backOpen">
            <span aria-hidden="true">‹</span> {{ t('detail.moveBack', { stage: stageLabel(prevStage) }) }}
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="candidate.stage !== 'Work Ready' || candidate.releasedToRecruiter"
            :aria-describedby="candidate.stage !== 'Work Ready' ? 'release-hint' : undefined"
            @click="releaseOpen = true"
          >
            <Icon name="shield" :size="18" /> {{ candidate.releasedToRecruiter ? t('tdc.released') : t('tdc.release') }}
          </button>
        </div>
        <p v-if="candidate.stage !== 'Work Ready'" id="release-hint" class="hint">{{ t('tdc.releaseDisabled') }}</p>

        <form v-if="backOpen && prevStage" id="back-form" class="mt-4 max-w-lg rounded-ctl bg-surface-alt p-4" novalidate @submit.prevent="submitBack">
          <label for="back-reason" class="label">{{ t('detail.reasonLabel') }}</label>
          <textarea id="back-reason" v-model="reason" rows="3" class="input" :aria-invalid="!!reasonError" aria-describedby="back-reason-hint back-reason-err" />
          <p id="back-reason-hint" class="hint">{{ t('detail.reasonHint') }}</p>
          <p id="back-reason-err" class="field-error" aria-live="polite">{{ reasonError }}</p>
          <button type="submit" class="btn-primary btn-sm mt-2" :disabled="moving">{{ t('detail.confirmMove') }}</button>
        </form>

        <div v-if="config.demoMode" class="mt-5 rounded-ctl border border-dashed border-line p-3">
          <button type="button" class="btn-danger btn-sm" aria-describedby="skip-hint" @click="trySkip"><Icon name="warning" :size="16" /> {{ t('detail.trySkip') }}</button>
          <p id="skip-hint" class="hint">{{ t('detail.trySkipHint', { from: stageLabel(candidate.stage), to: stageLabel(skipTarget) }) }}</p>
        </div>
      </section>

      <div class="grid gap-6 lg:grid-cols-3">
        <div class="space-y-6 lg:col-span-2">
          <section class="card card-pad" aria-labelledby="sc-h">
            <h2 id="sc-h" class="section-title">{{ t('detail.scorecardsTitle') }}</h2>
            <p v-if="isRecruiter" class="mt-1 text-small text-muted">{{ t('detail.sharedOnlyNote') }}</p>
            <div v-if="scorecards.length" class="mt-4 space-y-3">
              <ScorecardCard v-for="s in scorecards" :key="s.id" :scorecard="s" :can-feedback="isTdc" :can-share="isTdc" @updated="loadRest" />
            </div>
            <EmptyState v-else compact icon="check" :title="t('detail.scorecardsEmpty')" />
          </section>

          <section class="card card-pad" aria-labelledby="pj-h">
            <h2 id="pj-h" class="section-title">{{ t('detail.projectsTitle') }}</h2>
            <ul v-if="projects.length" class="mt-4 grid gap-4 sm:grid-cols-2">
              <li v-for="p in projects" :key="p.id" class="overflow-hidden rounded-card border border-line">
                <img v-if="p.image" :src="p.image" :alt="t('candidate.projectImageAlt', { title: p.title })" class="h-32 w-full object-cover" loading="lazy" />
                <div class="p-4">
                  <h3 class="font-semibold text-ink">{{ p.title }}</h3>
                  <p v-if="p.description" class="mt-1 text-small text-muted">{{ p.description }}</p>
                  <div class="mt-2 flex gap-3 text-small">
                    <a v-if="p.liveUrl" :href="p.liveUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-semibold"><Icon name="link" :size="14" />{{ t('candidate.liveLink') }}</a>
                    <a v-if="p.repoUrl" :href="p.repoUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-semibold"><Icon name="code" :size="14" />{{ t('candidate.repoLink') }}</a>
                  </div>
                </div>
              </li>
            </ul>
            <EmptyState v-else compact icon="code" :title="t('detail.projectsEmpty')" />
          </section>
        </div>

        <div class="space-y-6">
          <section class="card card-pad" aria-labelledby="cv-h">
            <h2 id="cv-h" class="section-title">{{ t('detail.cvTitle') }}</h2>
            <button v-if="candidate.hasCv" type="button" class="btn-secondary btn-sm mt-3" @click="viewCv(candidate.id)"><Icon name="file" :size="16" /> {{ t('candidate.cvView') }}</button>
            <p v-else class="mt-3 text-small text-muted">{{ t('candidate.cvNone') }}</p>
          </section>

          <section v-if="(isTdc || isTech) && practice" class="card card-pad" aria-labelledby="pr-h">
            <h2 id="pr-h" class="section-title">{{ t('detail.practiceTitle') }}</h2>
            <template v-if="practice.count">
              <p class="mt-3 text-small text-ink">{{ t('detail.practiceStats', { n: practice.count, avg: practice.averageRecent }) }}</p>
              <p class="text-tiny text-muted">{{ t('detail.practiceLast', { at: formatDateTime(practice.lastAt) }) }}</p>
              <div class="mt-3 flex h-16 items-end gap-1" role="img" :aria-label="t('practice.chartLabel', { scores: practice.recent.map((r) => r.score).join(', ') })">
                <span v-for="r in practice.recent" :key="r.id" class="flex-1 rounded-t-[3px] bg-cta" :style="{ height: `${(r.score / 5) * 60}px` }" aria-hidden="true" />
              </div>
            </template>
            <p v-else class="mt-3 text-small text-muted">{{ t('detail.practiceNone') }}</p>
          </section>

          <section v-if="isTdc" class="card card-pad" aria-labelledby="sg-h">
            <h2 id="sg-h" class="section-title">{{ t('detail.skillsReadonly') }}</h2>
            <p v-if="candidate.skillsGapNotes" class="mt-3 whitespace-pre-wrap text-small text-ink">{{ candidate.skillsGapNotes }}</p>
            <ul v-if="candidate.skillsGapTags?.length" class="mt-3 flex flex-wrap gap-1.5">
              <li v-for="tag in candidate.skillsGapTags" :key="tag" class="pill bg-accent-bg text-accent">{{ tag }}</li>
            </ul>
            <p v-if="!candidate.skillsGapNotes && !candidate.skillsGapTags?.length" class="mt-3 text-small text-muted">{{ t('detail.noSkills') }}</p>
          </section>

          <section v-if="isTdc || isRecruiter" class="card card-pad" aria-labelledby="iv-h">
            <h2 id="iv-h" class="section-title">{{ t('detail.interviewsTitle') }}</h2>
            <ul v-if="interviews.length" class="chev-list mt-3 space-y-3">
              <li v-for="i in interviews" :key="i.id">
                <p class="text-small font-semibold text-ink">{{ formatDateTime(i.scheduledAt) }}</p>
                <p class="text-tiny text-muted">{{ i.recruiterName }} · {{ i.location }} · {{ offerLabel(i.status) }}</p>
              </li>
            </ul>
            <p v-else class="mt-3 text-small text-muted">{{ t('detail.interviewsEmpty') }}</p>
          </section>

          <section v-if="isTdc" class="card card-pad" aria-labelledby="au-h">
            <h2 id="au-h" class="section-title">{{ t('detail.auditTitle') }}</h2>
            <ol v-if="audit.length" class="mt-3 space-y-3">
              <li v-for="a in audit" :key="a.id" class="border-l-2 border-accent pl-3">
                <p class="text-small font-semibold text-ink">{{ stageLabel(a.from) }} <span class="text-accent" aria-hidden="true">›</span> {{ stageLabel(a.to) }}</p>
                <p class="text-tiny text-muted">{{ t('detail.auditBy', { name: a.changedBy }) }} · {{ formatDateTime(a.at) }}</p>
                <p v-if="a.reason" class="mt-0.5 text-tiny text-ink">{{ t('detail.auditReason', { reason: a.reason }) }}</p>
              </li>
            </ol>
            <p v-else class="mt-3 text-small text-muted">{{ t('detail.auditEmpty') }}</p>
          </section>
        </div>
      </div>

      <ReleaseDialog :open="releaseOpen" :candidate="candidate" @close="releaseOpen = false" @released="loadAll" />
      <ScorecardForm :open="scOpen" :candidates="[candidate]" :candidate-id="candidate.id" @close="scOpen = false" @saved="loadRest" />
      <InterviewScheduler :open="ivOpen" :candidate="candidate" @close="ivOpen = false" @scheduled="loadRest" />
    </template>

    <div v-else class="card card-pad h-40 animate-pulse" aria-hidden="true" />
  </div>
</template>
