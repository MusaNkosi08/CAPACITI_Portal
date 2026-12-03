<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { useConfig } from '@/composables/useConfig';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { STREAMS, streamLabel, formatDateTime, translateParams } from '@/i18n';
import Icon from '@/components/Icon.vue';
import EmptyState from '@/components/EmptyState.vue';

const { t, locale } = useI18n();
const auth = useAuthStore();
const config = useConfig();
const toast = useToast();

// setup | answering | feedback | summary
const view = ref('setup');
const setup = reactive({ stream: auth.user.stream || STREAMS[0], type: 'mixed', count: 3, difficulty: 'entry' });
const session = ref(null);
const index = ref(0);
const answer = ref('');
const feedback = ref(null);
const busy = ref(false);
const history = ref([]);
const answerError = ref('');

// ---------- history ----------
async function loadHistory() {
  history.value = (await api('/practice/sessions')).sessions;
}
onMounted(() => loadHistory().catch(() => {}));
const done = computed(() => history.value.filter((s) => s.status === 'done'));
const chart = computed(() => done.value.slice(0, 10).reverse());
const unfinished = computed(() => history.value.find((s) => s.status === 'active' && s.answered < s.total));
const average = computed(() => (done.value.length ? Math.round((done.value.slice(0, 5).reduce((s, x) => s + x.overallScore, 0) / Math.min(5, done.value.length)) * 10) / 10 : null));

// ---------- timer ----------
const seconds = ref(0);
let tick = null;
function startTimer() {
  stopTimer();
  seconds.value = 0;
  tick = setInterval(() => { seconds.value += 1; }, 1000);
}
function stopTimer() { clearInterval(tick); tick = null; }
const clock = computed(() => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, '0')}`);

// ---------- voice input + read aloud ----------
const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const canListen = !!Recognition;
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
const SPEECH_LANG = { en: 'en-ZA', zu: 'zu-ZA', xh: 'xh-ZA', af: 'af-ZA', nso: 'en-ZA' };
const listening = ref(false);
let recognizer = null;
function toggleListen() {
  if (!canListen) return;
  if (listening.value) { recognizer && recognizer.stop(); return; }
  recognizer = new Recognition();
  recognizer.lang = SPEECH_LANG[locale.value] || 'en-ZA';
  recognizer.continuous = true;
  recognizer.interimResults = false;
  recognizer.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i += 1) {
      if (e.results[i].isFinal) answer.value = `${answer.value}${answer.value && !answer.value.endsWith(' ') ? ' ' : ''}${e.results[i][0].transcript.trim()}`;
    }
  };
  recognizer.onerror = (e) => { if (e.error !== 'aborted') toast.error(t('practice.micError')); };
  recognizer.onend = () => { listening.value = false; };
  listening.value = true;
  recognizer.start();
}
function speak(text) {
  if (!canSpeak) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = session.value && session.value.mode === 'ai' ? SPEECH_LANG[locale.value] || 'en-ZA' : 'en-ZA';
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}
function stopAudio() {
  if (recognizer && listening.value) recognizer.stop();
  if (canSpeak) window.speechSynthesis.cancel();
}
onBeforeUnmount(() => { stopTimer(); stopAudio(); });

// ---------- flow ----------
const question = computed(() => (session.value ? session.value.questions[index.value] : null));

async function start() {
  busy.value = true;
  try {
    const { session: s } = await api('/practice/sessions', { method: 'POST', body: { ...setup } });
    session.value = s;
    index.value = 0;
    answer.value = '';
    feedback.value = null;
    view.value = 'answering';
    startTimer();
  } catch (e) {
    toast.error(errorText(e));
  } finally {
    busy.value = false;
  }
}

async function resume(id) {
  busy.value = true;
  try {
    const { session: s } = await api(`/practice/sessions/${id}`);
    session.value = s;
    index.value = Math.max(0, s.answers.filter(Boolean).length);
    answer.value = '';
    view.value = index.value >= s.total ? 'summary' : 'answering';
    if (view.value === 'answering') startTimer();
  } catch (e) {
    toast.error(errorText(e));
  } finally {
    busy.value = false;
  }
}

async function submitAnswer() {
  answerError.value = '';
  if (answer.value.trim().length < 3) { answerError.value = t('validation.answerRequired'); return; }
  stopAudio();
  stopTimer();
  busy.value = true;
  try {
    const { answer: a } = await api(`/practice/sessions/${session.value.id}/answers`, {
      method: 'POST',
      body: { index: index.value, answer: answer.value, seconds: seconds.value },
    });
    session.value.answers[index.value] = a;
    feedback.value = a.feedback;
    view.value = 'feedback';
  } catch (e) {
    answerError.value = errorText(e);
    startTimer();
  } finally {
    busy.value = false;
  }
}

async function next() {
  if (index.value < session.value.total - 1) {
    index.value += 1;
    answer.value = '';
    feedback.value = null;
    view.value = 'answering';
    startTimer();
    return;
  }
  await finish();
}

async function finish() {
  busy.value = true;
  try {
    const { session: s } = await api(`/practice/sessions/${session.value.id}/finish`, { method: 'POST', body: {} });
    session.value = { ...session.value, ...s };
    view.value = 'summary';
    await loadHistory();
  } catch (e) {
    toast.error(errorText(e));
  } finally {
    busy.value = false;
  }
}

function restart() {
  stopAudio();
  stopTimer();
  session.value = null;
  view.value = 'setup';
}

// Offline feedback comes as i18n keys; AI feedback is already written in the candidate's language.
const text = (item) => {
  if (item == null) return '';
  if (typeof item === 'string') return item;
  const params = translateParams(item.params || {});
  if (params.parts) params.parts = String(params.parts).split(', ').map((p) => t(`practice.star.${p}`)).join(', ');
  return t(item.key, params);
};
const scoreTone = (n) => (n >= 4 ? 'text-good' : n >= 3 ? 'text-warn' : 'text-bad');
watch(view, () => window.scrollTo({ top: 0 }));
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-display">{{ t('practice.title') }}</h1>
      <p class="mt-1 text-muted">{{ t('practice.subtitle') }}</p>
    </header>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="space-y-5">
        <!-- SETUP -->
        <section v-if="view === 'setup'" class="card card-pad" aria-labelledby="setup-h">
          <h2 id="setup-h" class="section-title">{{ t('practice.setupTitle') }}</h2>
          <p class="mt-1 inline-flex items-center gap-1.5 rounded-pill bg-surface-alt px-2.5 py-0.5 text-tiny font-semibold text-muted">
            <Icon :name="config.aiConfigured ? 'sparkle' : 'info'" :size="12" /> {{ config.aiConfigured ? t('practice.modeAi') : t('practice.modeOffline') }}
          </p>
          <form class="mt-4 grid gap-4 sm:grid-cols-2" @submit.prevent="start">
            <div>
              <label for="pr-stream" class="label">{{ t('auth.stream') }}</label>
              <select id="pr-stream" v-model="setup.stream" class="input">
                <option v-for="s in STREAMS" :key="s" :value="s">{{ streamLabel(s) }}</option>
              </select>
            </div>
            <fieldset>
              <legend class="label">{{ t('practice.type') }}</legend>
              <div class="flex flex-wrap gap-1.5">
                <label v-for="ty in ['mixed', 'behavioural', 'technical']" :key="ty" class="cursor-pointer rounded-pill border px-3 py-1.5 text-small font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-capaciti-coral" :class="setup.type === ty ? 'border-accent bg-accent-bg text-accent' : 'border-line text-ink'">
                  <input v-model="setup.type" type="radio" name="pr-type" :value="ty" class="sr-only" /> {{ t(`practice.types.${ty}`) }}
                </label>
              </div>
            </fieldset>
            <fieldset>
              <legend class="label">{{ t('practice.count') }}</legend>
              <div class="flex gap-1.5">
                <label v-for="n in [3, 5]" :key="n" class="cursor-pointer rounded-pill border px-3 py-1.5 text-small font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-capaciti-coral" :class="setup.count === n ? 'border-accent bg-accent-bg text-accent' : 'border-line text-ink'">
                  <input v-model.number="setup.count" type="radio" name="pr-count" :value="n" class="sr-only" /> {{ t('practice.questionsN', { n }) }}
                </label>
              </div>
            </fieldset>
            <fieldset>
              <legend class="label">{{ t('practice.level') }}</legend>
              <div class="flex gap-1.5">
                <label v-for="lv in ['entry', 'intermediate']" :key="lv" class="cursor-pointer rounded-pill border px-3 py-1.5 text-small font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-capaciti-coral" :class="setup.difficulty === lv ? 'border-accent bg-accent-bg text-accent' : 'border-line text-ink'">
                  <input v-model="setup.difficulty" type="radio" name="pr-level" :value="lv" class="sr-only" /> {{ t(`practice.levels.${lv}`) }}
                </label>
              </div>
            </fieldset>
            <div class="sm:col-span-2 flex flex-wrap items-center gap-3">
              <button type="submit" class="btn-primary" :disabled="busy"><Icon name="play" :size="16" /> {{ busy ? t('practice.preparing') : t('practice.start') }}</button>
              <button v-if="unfinished" type="button" class="btn-secondary" :disabled="busy" @click="resume(unfinished.id)">{{ t('practice.continue', { n: unfinished.answered, total: unfinished.total }) }}</button>
            </div>
          </form>
          <ul class="chev-list mt-5 space-y-1.5 border-t border-line pt-4 text-small text-muted">
            <li>{{ t('practice.tip1') }}</li>
            <li>{{ t('practice.tip2') }}</li>
            <li>{{ t('practice.tip3') }}</li>
          </ul>
        </section>

        <!-- ANSWERING / FEEDBACK -->
        <template v-if="(view === 'answering' || view === 'feedback') && question">
          <div class="flex items-center justify-between gap-3">
            <p class="text-small font-semibold text-muted" aria-live="polite">{{ t('practice.questionOf', { n: index + 1, total: session.total }) }}</p>
            <ol class="flex gap-1" aria-hidden="true">
              <li v-for="(q, i) in session.questions" :key="i" class="h-1.5 w-8 rounded-pill" :class="i < index || (i === index && view === 'feedback') ? 'bg-cta' : i === index ? 'bg-accent/50' : 'bg-line'" />
            </ol>
          </div>

          <section class="card card-pad" aria-labelledby="q-h">
            <div class="flex items-start gap-3">
              <span class="pill shrink-0" :class="question.type === 'technical' ? 'bg-capaciti-navy text-white dark:bg-capaciti-navy-soft' : 'bg-accent-bg text-accent'">{{ t(`practice.types.${question.type}`) }}</span>
              <span v-if="view === 'answering'" class="ml-auto inline-flex items-center gap-1 text-small tabular-nums" :class="seconds > 150 ? 'text-warn' : 'text-muted'" :aria-label="t('practice.timer', { time: clock })"><Icon name="clock" :size="15" /> {{ clock }}</span>
            </div>
            <h2 id="q-h" class="mt-3 text-title text-ink">{{ question.q }}</h2>
            <button v-if="canSpeak" type="button" class="mt-2 inline-flex items-center gap-1 text-small font-semibold text-accent hover:underline" @click="speak(question.q)"><Icon name="speaker" :size="15" /> {{ t('practice.readAloud') }}</button>

            <form v-if="view === 'answering'" class="mt-4 space-y-2" @submit.prevent="submitAnswer">
              <label for="pr-answer" class="label">{{ t('practice.yourAnswer') }}</label>
              <textarea id="pr-answer" v-model="answer" rows="7" maxlength="5000" class="input" :placeholder="question.type === 'behavioural' ? t('practice.answerPhStar') : t('practice.answerPh')" :aria-invalid="!!answerError" :aria-describedby="answerError ? 'pr-answer-err' : 'pr-answer-hint'" />
              <p v-if="answerError" id="pr-answer-err" class="field-error" role="alert">{{ answerError }}</p>
              <p v-else id="pr-answer-hint" class="hint">{{ t('practice.answerHint', { words: (answer.match(/\S+/g) || []).length }) }}</p>
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <button type="submit" class="btn-primary" :disabled="busy">{{ busy ? t('practice.scoring') : t('practice.submit') }}</button>
                <button v-if="canListen" type="button" class="btn-secondary" :aria-pressed="listening ? 'true' : 'false'" @click="toggleListen">
                  <Icon :name="listening ? 'stop' : 'mic'" :size="16" /> {{ listening ? t('practice.stopListening') : t('practice.speak') }}
                </button>
                <span v-if="listening" class="inline-flex items-center gap-1.5 text-small text-accent" role="status"><span class="h-2 w-2 animate-pulse rounded-full bg-cta" aria-hidden="true" /> {{ t('practice.listening') }}</span>
                <span v-if="!canListen" class="text-tiny text-muted">{{ t('practice.noMic') }}</span>
                <button type="button" class="btn-ghost btn-sm ml-auto" @click="restart">{{ t('practice.quit') }}</button>
              </div>
            </form>
          </section>

          <!-- FEEDBACK -->
          <section v-if="view === 'feedback' && feedback" class="card card-pad" aria-labelledby="fb-h" aria-live="polite">
            <div class="flex flex-wrap items-center gap-4">
              <div class="text-center">
                <p class="text-[34px] font-bold leading-none" :class="scoreTone(feedback.score)">{{ feedback.score }}<span class="text-[17px] text-muted">/5</span></p>
                <p class="mt-1 flex justify-center gap-0.5" aria-hidden="true">
                  <span v-for="n in 5" :key="n" class="text-[17px] font-black leading-none" :class="n <= feedback.score ? 'text-accent' : 'text-line'">›</span>
                </p>
              </div>
              <div class="flex-1">
                <h2 id="fb-h" class="section-title">{{ t('practice.feedback') }}</h2>
                <p class="mt-1 text-small text-ink">{{ text(feedback.summary) }}</p>
                <p class="mt-1 text-tiny text-muted">{{ feedback.mode === 'ai' ? t('practice.byAi') : t('practice.byOffline') }}</p>
              </div>
            </div>
            <div class="mt-4 grid gap-4 sm:grid-cols-2">
              <div class="rounded-ctl bg-good/10 p-3">
                <h3 class="text-small font-semibold text-good">{{ t('practice.strengths') }}</h3>
                <ul class="chev-list mt-1.5 space-y-1 text-small text-ink"><li v-for="(s, i) in feedback.strengths" :key="i">{{ text(s) }}</li></ul>
              </div>
              <div class="rounded-ctl bg-accent-bg p-3">
                <h3 class="text-small font-semibold text-accent">{{ t('practice.improve') }}</h3>
                <ul class="chev-list mt-1.5 space-y-1 text-small text-ink">
                  <li v-for="(s, i) in feedback.improvements" :key="i">{{ text(s) }}</li>
                  <li v-if="!feedback.improvements.length">{{ t('practice.nothingMajor') }}</li>
                </ul>
              </div>
            </div>
            <details v-if="feedback.betterAnswer" class="mt-4 rounded-ctl border border-line p-3" open>
              <summary class="cursor-pointer text-small font-semibold text-ink">{{ t('practice.strongAnswer') }}</summary>
              <p class="mt-2 text-small text-ink">{{ feedback.betterAnswer }}</p>
            </details>
            <div class="mt-4 flex flex-wrap gap-2">
              <button type="button" class="btn-primary" :disabled="busy" @click="next">
                {{ index < session.total - 1 ? t('practice.next') : t('practice.seeResults') }} <span aria-hidden="true">›</span>
              </button>
            </div>
          </section>
        </template>

        <!-- SUMMARY -->
        <section v-if="view === 'summary' && session" class="card card-pad" aria-labelledby="sum-h">
          <h2 id="sum-h" class="section-title">{{ t('practice.summaryTitle') }}</h2>
          <div class="mt-4 flex flex-wrap items-center gap-5">
            <div class="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-accent-bg">
              <span class="text-[30px] font-bold leading-none" :class="scoreTone(session.overallScore)">{{ session.overallScore }}</span>
              <span class="text-tiny text-muted">{{ t('practice.outOf5') }}</span>
            </div>
            <p class="max-w-md text-small text-ink">{{ session.overallScore >= 4 ? t('practice.summaryGreat') : session.overallScore >= 3 ? t('practice.summaryGood') : t('practice.summaryKeepGoing') }}</p>
          </div>
          <ol class="mt-5 divide-y divide-line">
            <li v-for="(q, i) in session.questions" :key="i" class="flex items-start gap-3 py-3">
              <span class="mt-0.5 w-8 shrink-0 text-center text-[15px] font-bold" :class="session.answers[i] ? scoreTone(session.answers[i].feedback.score) : 'text-muted'">{{ session.answers[i] ? session.answers[i].feedback.score : '-' }}</span>
              <div class="min-w-0">
                <p class="text-small font-medium text-ink">{{ q.q }}</p>
                <p v-if="session.answers[i]" class="text-tiny text-muted">{{ text(session.answers[i].feedback.summary) }}</p>
              </div>
            </li>
          </ol>
          <div class="mt-4 flex flex-wrap gap-2">
            <button type="button" class="btn-primary" @click="restart"><Icon name="refresh" :size="16" /> {{ t('practice.again') }}</button>
          </div>
        </section>
      </div>

      <!-- HISTORY -->
      <aside class="space-y-5">
        <section class="card card-pad" aria-labelledby="hi-h">
          <h2 id="hi-h" class="section-title">{{ t('practice.progress') }}</h2>
          <template v-if="done.length">
            <p class="mt-2 text-small text-muted">{{ t('practice.average', { score: average, n: Math.min(5, done.length) }) }}</p>
            <div class="mt-3 flex h-28 items-end gap-1.5" role="img" :aria-label="t('practice.chartLabel', { scores: chart.map((s) => s.overallScore).join(', ') })">
              <div v-for="s in chart" :key="s.id" class="flex flex-1 flex-col items-center justify-end gap-1" aria-hidden="true">
                <span class="text-[10px] font-semibold text-muted">{{ s.overallScore }}</span>
                <span class="w-full rounded-t-[4px] bg-cta" :style="{ height: `${(s.overallScore / 5) * 80}px` }" />
              </div>
            </div>
            <ul class="mt-4 divide-y divide-line">
              <li v-for="s in done.slice(0, 6)" :key="s.id" class="flex items-center justify-between gap-2 py-2 text-small">
                <span class="min-w-0">
                  <span class="block truncate font-medium text-ink">{{ t(`practice.types.${s.type}`) }} · {{ streamLabel(s.stream) }}</span>
                  <span class="block text-tiny text-muted">{{ formatDateTime(s.completedAt) }}</span>
                </span>
                <span class="font-bold" :class="scoreTone(s.overallScore)">{{ s.overallScore }}</span>
              </li>
            </ul>
          </template>
          <EmptyState v-else compact icon="mic" :title="t('practice.noHistoryTitle')" :body="t('practice.noHistoryBody')" />
        </section>
        <p class="text-tiny text-muted"><Icon name="lock" :size="12" class="mr-1 inline" />{{ t('practice.privacy') }}</p>
      </aside>
    </div>
  </div>
</template>
