<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { api, errorText } from '@/composables/useApi';
import { authHeaders } from '@/composables/session';
import { useToast } from '@/composables/useToast';
import { formatDateTime, streamLabel } from '@/i18n';
import { cvStrength } from '@/utils/cvStrength';
import Icon from '@/components/Icon.vue';
import Modal from '@/components/Modal.vue';
import CvPreview from './CvPreview.vue';

const { t } = useI18n();
const auth = useAuthStore();
const toast = useToast();

const TEMPLATES = ['chevron', 'classic', 'minimal'];
const SECTION_KEYS = ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'languages', 'references', 'present'];

const loaded = ref(false);
const loadError = ref(false);
const cv = reactive({
  personal: { fullName: '', headline: '', email: '', phone: '', location: '', linkedin: '', github: '', website: '' },
  summary: '', skills: [], experience: [], education: [], projects: [], certifications: [], languages: [], references: '',
});
const template = ref('chevron');
const saveState = ref('idle'); // idle | saving | saved | error
const updatedAt = ref(null);
const publishedAt = ref(null);
const prefilled = ref(false);
const mobileTab = ref('edit');

const strength = computed(() => cvStrength(cv));
const strengthTone = computed(() => (strength.value.score >= 80 ? 'text-good' : strength.value.score >= 50 ? 'text-warn' : 'text-bad'));

// ---------- load + autosave ----------
let timer = null;
let skipNextSave = true;

async function load() {
  try {
    const data = await api('/cv');
    skipNextSave = true;
    Object.assign(cv, data.data);
    template.value = data.template;
    updatedAt.value = data.updatedAt;
    publishedAt.value = data.publishedAt;
    prefilled.value = data.prefilled;
    loaded.value = true;
  } catch {
    loadError.value = true;
  }
}

async function save() {
  clearTimeout(timer);
  timer = null;
  saveState.value = 'saving';
  try {
    const r = await api('/cv', { method: 'PUT', body: { data: cv, template: template.value } });
    updatedAt.value = r.updatedAt;
    prefilled.value = false;
    saveState.value = 'saved';
  } catch (e) {
    saveState.value = 'error';
    throw e;
  }
}

watch([cv, template], () => {
  if (skipNextSave) { skipNextSave = false; return; }
  saveState.value = 'pending';
  clearTimeout(timer);
  timer = setTimeout(() => save().catch(() => {}), 900);
}, { deep: true });

const flush = () => (timer || prefilled.value ? save() : Promise.resolve());
const beforeUnload = (e) => { if (timer) { save().catch(() => {}); e.preventDefault(); } };
onMounted(() => { load(); window.addEventListener('beforeunload', beforeUnload); });
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));
onBeforeRouteLeave(async () => { if (timer) await save().catch(() => {}); });

// ---------- list helpers ----------
const blank = {
  experience: () => ({ title: '', company: '', location: '', start: '', end: '', current: false, bullets: [''] }),
  education: () => ({ qualification: '', institution: '', start: '', end: '', details: '' }),
  projects: () => ({ title: '', description: '', tech: '', link: '' }),
  certifications: () => ({ name: '', issuer: '', year: '' }),
  languages: () => ({ name: '', level: '' }),
};
const add = (list) => cv[list].push(blank[list]());
const remove = (list, i) => cv[list].splice(i, 1);
const move = (list, i, dir) => {
  const j = i + dir;
  if (j < 0 || j >= cv[list].length) return;
  const [item] = cv[list].splice(i, 1);
  cv[list].splice(j, 0, item);
};

// skills tag input
const skillDraft = ref('');
function addSkill() {
  for (const s of skillDraft.value.split(',').map((x) => x.trim()).filter(Boolean)) {
    if (!cv.skills.some((k) => k.toLowerCase() === s.toLowerCase()) && cv.skills.length < 40) cv.skills.push(s.slice(0, 40));
  }
  skillDraft.value = '';
}

// import portfolio projects
async function importProjects() {
  try {
    const { projects } = await api(`/candidates/${auth.user.candidateId}/projects`);
    let added = 0;
    for (const p of projects) {
      if (cv.projects.some((x) => x.title.toLowerCase() === p.title.toLowerCase())) continue;
      cv.projects.push({ title: p.title, description: p.description || '', tech: '', link: p.liveUrl || p.repoUrl || '' });
      added += 1;
    }
    toast.info(t('cv.imported', { n: added }));
  } catch (e) {
    toast.error(errorText(e));
  }
}

// ---------- writing help ----------
const assist = reactive({ open: false, kind: 'summary', target: null, loading: false, mode: null, suggestions: [] });
async function openAssist(kind, target = null) {
  Object.assign(assist, { open: true, kind, target, loading: true, mode: null, suggestions: [] });
  const exp = target ? cv.experience[target.e] : null;
  try {
    const r = await api('/cv/assist', {
      method: 'POST',
      body: {
        kind,
        text: kind === 'summary' ? cv.summary : exp.bullets[target.b],
        context: { headline: cv.personal.headline, skills: cv.skills, role: exp ? exp.title : '', company: exp ? exp.company : '' },
      },
    });
    assist.mode = r.mode;
    assist.suggestions = r.suggestions;
  } catch (e) {
    assist.open = false;
    toast.error(errorText(e));
  } finally {
    assist.loading = false;
  }
}
function useSuggestion(text) {
  if (assist.kind === 'summary') cv.summary = text;
  else cv.experience[assist.target.e].bullets[assist.target.b] = text;
  assist.open = false;
}

// ---------- PDF ----------
const labels = () => Object.fromEntries(SECTION_KEYS.map((k) => [k, t(`cv.sections.${k}`)]));
const busy = ref('');
async function download() {
  busy.value = 'pdf';
  try {
    await flush();
    const res = await fetch('/api/cv/pdf', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ labels: labels() }) });
    if (!res.ok) throw new Error('pdf');
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(cv.personal.fullName || 'CV').replace(/[^\w-]+/g, '-')}-CV.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch {
    toast.error(t('cv.pdfFailed'));
  } finally {
    busy.value = '';
  }
}
async function publish() {
  busy.value = 'publish';
  try {
    await flush();
    const r = await api('/cv/publish', { method: 'POST', body: { labels: labels() } });
    publishedAt.value = r.publishedAt;
    toast.success(t('cv.published'));
  } catch (e) {
    toast.error(errorText(e));
  } finally {
    busy.value = '';
  }
}

const saveText = computed(() => ({
  saving: t('cv.saving'), pending: t('cv.saving'), saved: t('cv.saved'), error: t('cv.saveError'),
  idle: updatedAt.value ? t('cv.lastSaved', { at: formatDateTime(updatedAt.value) }) : t('cv.notSaved'),
}[saveState.value]));
</script>

<template>
  <div class="space-y-5">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-display">{{ t('cv.title') }}</h1>
        <p class="mt-1 text-muted">{{ t('cv.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-small" :class="saveState === 'error' ? 'text-bad' : 'text-muted'" role="status" aria-live="polite">
          <Icon v-if="saveState === 'saved'" name="check" :size="14" class="mr-0.5 inline text-good" />{{ saveText }}
        </span>
        <button type="button" class="btn-secondary btn-sm" :disabled="!loaded || !!busy" @click="download"><Icon name="download" :size="16" /> {{ busy === 'pdf' ? t('cv.preparing') : t('cv.download') }}</button>
        <button type="button" class="btn-primary btn-sm" :disabled="!loaded || !!busy" aria-describedby="publish-hint" @click="publish"><Icon name="upload" :size="16" /> {{ busy === 'publish' ? t('cv.publishing') : t('cv.publish') }}</button>
      </div>
    </header>
    <p id="publish-hint" class="-mt-3 text-small text-muted">
      <span class="text-accent" aria-hidden="true">› </span>{{ publishedAt ? t('cv.publishedAt', { at: formatDateTime(publishedAt) }) : t('cv.publishHint') }}
    </p>

    <p v-if="loadError" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ t('app.loadError') }}</p>
    <p v-if="prefilled && loaded" class="rounded-ctl bg-accent-bg px-3 py-2 text-small text-ink" role="status">{{ t('cv.prefilledNote') }}</p>

    <!-- Phones: switch between editing and preview -->
    <div class="flex gap-1 lg:hidden" role="tablist" :aria-label="t('cv.title')">
      <button type="button" role="tab" class="tab" :aria-selected="mobileTab === 'edit' ? 'true' : 'false'" @click="mobileTab = 'edit'">{{ t('cv.tabEdit') }}</button>
      <button type="button" role="tab" class="tab" :aria-selected="mobileTab === 'preview' ? 'true' : 'false'" @click="mobileTab = 'preview'">{{ t('cv.tabPreview') }}</button>
    </div>

    <div v-if="loaded" class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <!-- EDITOR -->
      <div class="space-y-5" :class="mobileTab === 'edit' ? '' : 'hidden lg:block'">
        <!-- Strength -->
        <section class="card card-pad" aria-labelledby="st-h">
          <div class="flex items-center gap-4">
            <div class="relative h-16 w-16 shrink-0" role="img" :aria-label="t('cv.strengthLabel', { score: strength.score })">
              <svg viewBox="0 0 36 36" class="h-16 w-16 -rotate-90" aria-hidden="true">
                <circle cx="18" cy="18" r="15.5" fill="none" class="stroke-line" stroke-width="3.5" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" :class="strengthTone" stroke-width="3.5" stroke-linecap="round" :stroke-dasharray="`${strength.score * 0.974} 100`" />
              </svg>
              <span class="absolute inset-0 flex items-center justify-center text-[15px] font-bold" :class="strengthTone" aria-hidden="true">{{ strength.score }}</span>
            </div>
            <div>
              <h2 id="st-h" class="section-title">{{ t('cv.strength') }}</h2>
              <p class="text-small text-muted">{{ strength.score >= 80 ? t('cv.strengthGreat') : strength.score >= 50 ? t('cv.strengthOk') : t('cv.strengthLow') }}</p>
            </div>
          </div>
          <ul class="mt-4 grid gap-1.5 sm:grid-cols-2">
            <li v-for="c in strength.checks" :key="c.key" class="flex items-start gap-2 text-small" :class="c.ok ? 'text-muted' : 'text-ink'">
              <span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full" :class="c.ok ? 'bg-good/20 text-good' : 'bg-accent-bg text-accent'" aria-hidden="true">
                <Icon :name="c.ok ? 'check' : 'chevronRight'" :size="11" />
              </span>
              <span><span class="sr-only">{{ c.ok ? t('cv.done') : t('cv.todo') }}: </span>{{ t(`cv.check.${c.key}`, c.params || {}) }}</span>
            </li>
          </ul>
        </section>

        <!-- Template -->
        <fieldset class="card card-pad">
          <legend class="sr-only">{{ t('cv.template') }}</legend>
          <p class="section-title" aria-hidden="true">{{ t('cv.template') }}</p>
          <div class="mt-3 grid grid-cols-3 gap-2">
            <label v-for="tp in TEMPLATES" :key="tp" class="cursor-pointer rounded-ctl border p-2 text-center text-small font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-capaciti-coral" :class="template === tp ? 'border-accent bg-accent-bg text-accent' : 'border-line text-ink hover:bg-surface-alt'">
              <input v-model="template" type="radio" name="cv-template" :value="tp" class="sr-only" />
              <span class="mx-auto mb-1.5 block h-10 w-8 rounded-sm border border-line bg-white" aria-hidden="true">
                <span class="block h-2.5 rounded-t-sm" :class="tp === 'chevron' ? 'bg-[#1B2240]' : tp === 'classic' ? 'border-b border-[#111]' : ''" />
              </span>
              {{ t(`cv.templates.${tp}`) }}
            </label>
          </div>
        </fieldset>

        <!-- Personal -->
        <section class="card card-pad space-y-3" aria-labelledby="pe-h">
          <h2 id="pe-h" class="section-title">{{ t('cv.personal') }}</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label for="cv-name" class="label">{{ t('auth.name') }}</label><input id="cv-name" v-model="cv.personal.fullName" class="input" autocomplete="name" /></div>
            <div><label for="cv-headline" class="label">{{ t('cv.headline') }}</label><input id="cv-headline" v-model="cv.personal.headline" class="input" :placeholder="t('cv.headlinePh', { stream: streamLabel(auth.user.stream) })" /></div>
            <div><label for="cv-email" class="label">{{ t('auth.email') }}</label><input id="cv-email" v-model="cv.personal.email" type="email" class="input" autocomplete="email" /></div>
            <div><label for="cv-phone" class="label">{{ t('cv.phone') }}</label><input id="cv-phone" v-model="cv.personal.phone" type="tel" class="input" autocomplete="tel" /></div>
            <div><label for="cv-location" class="label">{{ t('cv.location') }}</label><input id="cv-location" v-model="cv.personal.location" class="input" :placeholder="t('cv.locationPh')" /></div>
            <div><label for="cv-linkedin" class="label">LinkedIn</label><input id="cv-linkedin" v-model.trim="cv.personal.linkedin" class="input" inputmode="url" placeholder="linkedin.com/in/..." /></div>
            <div><label for="cv-github" class="label">GitHub</label><input id="cv-github" v-model.trim="cv.personal.github" class="input" inputmode="url" placeholder="github.com/..." /></div>
            <div><label for="cv-website" class="label">{{ t('cv.website') }}</label><input id="cv-website" v-model.trim="cv.personal.website" class="input" inputmode="url" /></div>
          </div>
        </section>

        <!-- Summary -->
        <section class="card card-pad space-y-2" aria-labelledby="su-h">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="su-h" class="section-title">{{ t('cv.sections.summary') }}</h2>
            <button type="button" class="btn-secondary btn-sm" @click="openAssist('summary')"><Icon name="wand" :size="16" /> {{ cv.summary ? t('cv.improve') : t('cv.writeForMe') }}</button>
          </div>
          <label for="cv-summary" class="sr-only">{{ t('cv.sections.summary') }}</label>
          <textarea id="cv-summary" v-model="cv.summary" rows="4" maxlength="1200" class="input" :placeholder="t('cv.summaryPh')" aria-describedby="cv-summary-hint" />
          <p id="cv-summary-hint" class="hint">{{ t('cv.summaryHint', { words: cv.summary.trim().split(/\s+/).filter(Boolean).length }) }}</p>
        </section>

        <!-- Skills -->
        <section class="card card-pad space-y-2" aria-labelledby="sk-h">
          <h2 id="sk-h" class="section-title">{{ t('cv.sections.skills') }}</h2>
          <ul v-if="cv.skills.length" class="flex flex-wrap gap-1.5">
            <li v-for="(s, i) in cv.skills" :key="s" class="pill bg-accent-bg text-accent">
              {{ s }}
              <button type="button" class="ml-0.5 rounded-full hover:text-ink" :aria-label="t('cv.removeSkill', { skill: s })" @click="cv.skills.splice(i, 1)"><Icon name="close" :size="12" /></button>
            </li>
          </ul>
          <div class="flex gap-2">
            <label for="cv-skill" class="sr-only">{{ t('cv.addSkill') }}</label>
            <input id="cv-skill" v-model="skillDraft" class="input" :placeholder="t('cv.skillPh')" aria-describedby="cv-skill-hint" @keydown.enter.prevent="addSkill" />
            <button type="button" class="btn-secondary whitespace-nowrap" @click="addSkill">{{ t('cv.addSkill') }}</button>
          </div>
          <p id="cv-skill-hint" class="hint">{{ t('cv.skillHint') }}</p>
        </section>

        <!-- Experience -->
        <section class="card card-pad space-y-3" aria-labelledby="ex-h">
          <h2 id="ex-h" class="section-title">{{ t('cv.sections.experience') }}</h2>
          <p v-if="!cv.experience.length" class="text-small text-muted">{{ t('cv.experienceEmpty') }}</p>
          <fieldset v-for="(e, i) in cv.experience" :key="i" class="space-y-3 rounded-ctl border border-line p-3">
            <legend class="px-1 text-small font-semibold text-muted">{{ t('cv.experienceN', { n: i + 1 }) }}</legend>
            <div class="grid gap-3 sm:grid-cols-2">
              <div><label :for="`ex-t-${i}`" class="label">{{ t('cv.jobTitle') }}</label><input :id="`ex-t-${i}`" v-model="e.title" class="input" /></div>
              <div><label :for="`ex-c-${i}`" class="label">{{ t('cv.company') }}</label><input :id="`ex-c-${i}`" v-model="e.company" class="input" /></div>
              <div><label :for="`ex-s-${i}`" class="label">{{ t('cv.start') }}</label><input :id="`ex-s-${i}`" v-model="e.start" type="month" class="input" /></div>
              <div>
                <label :for="`ex-e-${i}`" class="label">{{ t('cv.end') }}</label>
                <input :id="`ex-e-${i}`" v-model="e.end" type="month" class="input" :disabled="e.current" />
                <label class="mt-1.5 flex items-center gap-2 text-small text-ink"><input v-model="e.current" type="checkbox" class="h-4 w-4 accent-[#D3372E]" /> {{ t('cv.current') }}</label>
              </div>
            </div>
            <div>
              <p class="label" :id="`ex-b-${i}`">{{ t('cv.bullets') }}</p>
              <ol class="space-y-2" :aria-labelledby="`ex-b-${i}`">
                <li v-for="(b, j) in e.bullets" :key="j" class="flex items-start gap-2">
                  <label :for="`ex-${i}-b-${j}`" class="sr-only">{{ t('cv.bulletN', { n: j + 1 }) }}</label>
                  <textarea :id="`ex-${i}-b-${j}`" v-model="e.bullets[j]" rows="2" maxlength="300" class="input" :placeholder="t('cv.bulletPh')" />
                  <div class="flex flex-col gap-1">
                    <button type="button" class="icon-btn !h-8 !w-8" :aria-label="t('cv.strengthen')" :title="t('cv.strengthen')" :disabled="!b.trim()" @click="openAssist('bullet', { e: i, b: j })"><Icon name="wand" :size="15" /></button>
                    <button type="button" class="icon-btn !h-8 !w-8" :aria-label="t('cv.removeBullet', { n: j + 1 })" @click="e.bullets.splice(j, 1)"><Icon name="close" :size="15" /></button>
                  </div>
                </li>
              </ol>
              <button v-if="e.bullets.length < 8" type="button" class="mt-2 text-small font-semibold text-accent hover:underline" @click="e.bullets.push('')">+ {{ t('cv.addBullet') }}</button>
            </div>
            <div class="flex justify-end gap-1">
              <button type="button" class="btn-ghost btn-sm" :disabled="i === 0" @click="move('experience', i, -1)">{{ t('cv.moveUp') }}</button>
              <button type="button" class="btn-ghost btn-sm text-bad" @click="remove('experience', i)"><Icon name="trash" :size="15" /> {{ t('app.delete') }}</button>
            </div>
          </fieldset>
          <button type="button" class="btn-secondary btn-sm" @click="add('experience')"><Icon name="plus" :size="16" /> {{ t('cv.addExperience') }}</button>
        </section>

        <!-- Projects -->
        <section class="card card-pad space-y-3" aria-labelledby="pj-h">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="pj-h" class="section-title">{{ t('cv.sections.projects') }}</h2>
            <button type="button" class="btn-ghost btn-sm" @click="importProjects"><Icon name="refresh" :size="15" /> {{ t('cv.importPortfolio') }}</button>
          </div>
          <fieldset v-for="(x, i) in cv.projects" :key="i" class="space-y-3 rounded-ctl border border-line p-3">
            <legend class="px-1 text-small font-semibold text-muted">{{ t('cv.projectN', { n: i + 1 }) }}</legend>
            <div class="grid gap-3 sm:grid-cols-2">
              <div><label :for="`pj-t-${i}`" class="label">{{ t('candidate.projectTitle') }}</label><input :id="`pj-t-${i}`" v-model="x.title" class="input" /></div>
              <div><label :for="`pj-l-${i}`" class="label">{{ t('cv.link') }}</label><input :id="`pj-l-${i}`" v-model.trim="x.link" class="input" inputmode="url" /></div>
              <div class="sm:col-span-2"><label :for="`pj-x-${i}`" class="label">{{ t('cv.tech') }}</label><input :id="`pj-x-${i}`" v-model="x.tech" class="input" :placeholder="t('cv.techPh')" /></div>
              <div class="sm:col-span-2"><label :for="`pj-d-${i}`" class="label">{{ t('cv.description') }}</label><textarea :id="`pj-d-${i}`" v-model="x.description" rows="2" maxlength="400" class="input" /></div>
            </div>
            <div class="flex justify-end gap-1">
              <button type="button" class="btn-ghost btn-sm" :disabled="i === 0" @click="move('projects', i, -1)">{{ t('cv.moveUp') }}</button>
              <button type="button" class="btn-ghost btn-sm text-bad" @click="remove('projects', i)"><Icon name="trash" :size="15" /> {{ t('app.delete') }}</button>
            </div>
          </fieldset>
          <button type="button" class="btn-secondary btn-sm" @click="add('projects')"><Icon name="plus" :size="16" /> {{ t('cv.addProject') }}</button>
        </section>

        <!-- Education -->
        <section class="card card-pad space-y-3" aria-labelledby="ed-h">
          <h2 id="ed-h" class="section-title">{{ t('cv.sections.education') }}</h2>
          <fieldset v-for="(e, i) in cv.education" :key="i" class="space-y-3 rounded-ctl border border-line p-3">
            <legend class="px-1 text-small font-semibold text-muted">{{ t('cv.educationN', { n: i + 1 }) }}</legend>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="sm:col-span-2"><label :for="`ed-q-${i}`" class="label">{{ t('cv.qualification') }}</label><input :id="`ed-q-${i}`" v-model="e.qualification" class="input" :placeholder="t('cv.qualificationPh')" /></div>
              <div class="sm:col-span-2"><label :for="`ed-i-${i}`" class="label">{{ t('cv.institution') }}</label><input :id="`ed-i-${i}`" v-model="e.institution" class="input" /></div>
              <div><label :for="`ed-s-${i}`" class="label">{{ t('cv.startYear') }}</label><input :id="`ed-s-${i}`" v-model="e.start" class="input" inputmode="numeric" maxlength="7" placeholder="2022" /></div>
              <div><label :for="`ed-e-${i}`" class="label">{{ t('cv.endYear') }}</label><input :id="`ed-e-${i}`" v-model="e.end" class="input" maxlength="12" placeholder="2025" /></div>
            </div>
            <div class="flex justify-end"><button type="button" class="btn-ghost btn-sm text-bad" @click="remove('education', i)"><Icon name="trash" :size="15" /> {{ t('app.delete') }}</button></div>
          </fieldset>
          <button type="button" class="btn-secondary btn-sm" @click="add('education')"><Icon name="plus" :size="16" /> {{ t('cv.addEducation') }}</button>
        </section>

        <!-- Certifications + languages -->
        <section class="card card-pad space-y-3" aria-labelledby="ce-h">
          <h2 id="ce-h" class="section-title">{{ t('cv.sections.certifications') }}</h2>
          <div v-for="(c, i) in cv.certifications" :key="i" class="grid items-end gap-2 sm:grid-cols-[2fr_1.4fr_0.8fr_auto]">
            <div><label :for="`ce-n-${i}`" class="label">{{ t('tech.certName') }}</label><input :id="`ce-n-${i}`" v-model="c.name" class="input" /></div>
            <div><label :for="`ce-i-${i}`" class="label">{{ t('tech.certIssuer') }}</label><input :id="`ce-i-${i}`" v-model="c.issuer" class="input" /></div>
            <div><label :for="`ce-y-${i}`" class="label">{{ t('cv.year') }}</label><input :id="`ce-y-${i}`" v-model="c.year" class="input" maxlength="10" /></div>
            <button type="button" class="icon-btn" :aria-label="t('cv.removeItem', { n: i + 1 })" @click="remove('certifications', i)"><Icon name="trash" :size="16" /></button>
          </div>
          <button type="button" class="btn-secondary btn-sm" @click="add('certifications')"><Icon name="plus" :size="16" /> {{ t('cv.addCertification') }}</button>

          <h2 class="section-title pt-3">{{ t('cv.sections.languages') }}</h2>
          <div v-for="(l, i) in cv.languages" :key="`l${i}`" class="grid items-end gap-2 sm:grid-cols-[1.5fr_1.5fr_auto]">
            <div><label :for="`la-n-${i}`" class="label">{{ t('language.label') }}</label><input :id="`la-n-${i}`" v-model="l.name" class="input" placeholder="isiXhosa" /></div>
            <div><label :for="`la-l-${i}`" class="label">{{ t('cv.level') }}</label><input :id="`la-l-${i}`" v-model="l.level" class="input" :placeholder="t('cv.levelPh')" /></div>
            <button type="button" class="icon-btn" :aria-label="t('cv.removeItem', { n: i + 1 })" @click="remove('languages', i)"><Icon name="trash" :size="16" /></button>
          </div>
          <button type="button" class="btn-secondary btn-sm" @click="add('languages')"><Icon name="plus" :size="16" /> {{ t('cv.addLanguage') }}</button>

          <div class="pt-3">
            <label for="cv-refs" class="label">{{ t('cv.sections.references') }}</label>
            <input id="cv-refs" v-model="cv.references" class="input" :placeholder="t('cv.referencesPh')" />
          </div>
        </section>
      </div>

      <!-- PREVIEW -->
      <div :class="mobileTab === 'preview' ? '' : 'hidden lg:block'">
        <div class="lg:sticky lg:top-24">
          <p class="mb-2 text-small font-semibold text-muted">{{ t('cv.livePreview') }}</p>
          <CvPreview :cv="cv" :template="template" />
        </div>
      </div>
    </div>
    <div v-else-if="!loadError" class="card card-pad h-64 animate-pulse" aria-hidden="true" />

    <!-- Writing help -->
    <Modal :open="assist.open" :title="assist.kind === 'summary' ? t('cv.assistSummaryTitle') : t('cv.assistBulletTitle')" :description="t('cv.assistHint')" wide @close="assist.open = false">
      <div v-if="assist.loading" class="flex items-center gap-2 py-6 text-muted" role="status"><span class="animate-pulse text-accent" aria-hidden="true">› › ›</span> {{ t('cv.thinking') }}</div>
      <template v-else>
        <p class="mb-3 inline-flex items-center gap-1.5 rounded-pill bg-surface-alt px-2.5 py-0.5 text-tiny font-semibold text-muted">
          <Icon :name="assist.mode === 'ai' ? 'sparkle' : 'info'" :size="12" /> {{ assist.mode === 'ai' ? t('cv.modeAi') : t('cv.modeOffline') }}
        </p>
        <ul class="space-y-2">
          <li v-for="(s, i) in assist.suggestions" :key="i" class="rounded-ctl border border-line p-3">
            <p class="text-small text-ink">{{ s }}</p>
            <button type="button" class="btn-primary btn-sm mt-2" @click="useSuggestion(s)">{{ t('cv.useThis') }}</button>
          </li>
        </ul>
        <p v-if="!assist.suggestions.length" class="text-small text-muted">{{ t('cv.noSuggestions') }}</p>
      </template>
    </Modal>
  </div>
</template>
