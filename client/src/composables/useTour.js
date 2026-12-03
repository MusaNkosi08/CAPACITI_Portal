import { computed, ref } from 'vue';

/** Per-role tour steps. target is a [data-tour] value on the dashboard or top bar. */
export const TOURS = {
  candidate: ['status-bar', 'cv-builder', 'practice', 'projects', 'feedback', 'bell'],
  tech_team: ['awaiting', 'recent', 'certs', 'bell'],
  tdc: ['pipeline', 'feedback-queue', 'skills', 'scheduler', 'activity'],
  recruiter: ['work-ready', 'offers', 'bell', 'theme'],
};

const active = ref(false);
const role = ref(null);
const index = ref(0);
let onDone = null;

const steps = computed(() =>
  (TOURS[role.value] || []).map((target, i) => ({
    target,
    titleKey: `tour.${role.value}.s${i + 1}t`,
    bodyKey: `tour.${role.value}.s${i + 1}b`,
  }))
);
const current = computed(() => steps.value[index.value] || null);

export function useTour() {
  function start(forRole, { onFinish } = {}) {
    if (!TOURS[forRole]) return;
    role.value = forRole;
    index.value = 0;
    onDone = onFinish || null;
    active.value = true;
  }
  function next() {
    if (index.value < steps.value.length - 1) index.value += 1;
    else end();
  }
  function back() {
    if (index.value > 0) index.value -= 1;
  }
  /** Skip and finish both mark the tour complete on the server. */
  function end() {
    active.value = false;
    const cb = onDone;
    onDone = null;
    if (cb) cb();
  }
  return { active, steps, index, current, start, next, back, end };
}
