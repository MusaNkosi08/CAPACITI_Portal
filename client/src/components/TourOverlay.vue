<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePreferredReducedMotion } from '@vueuse/core';
import { useTour } from '@/composables/useTour';
import { useFocusTrap } from '@/composables/useFocusTrap';

const { t } = useI18n();
const tour = useTour();
const motion = usePreferredReducedMotion();
const panel = ref(null);
const nextBtn = ref(null);
const rect = ref(null);
const titleId = useId();
const bodyId = useId();
const announcement = ref('');

const PAD = 8;
const total = computed(() => tour.steps.value.length);

function measure() {
  const step = tour.current.value;
  if (!step) return;
  const el = document.querySelector(`[data-tour="${step.target}"]`);
  if (!el || el.offsetParent === null) { rect.value = null; return; }
  const r = el.getBoundingClientRect();
  rect.value = { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

async function focusStep() {
  const step = tour.current.value;
  if (!step) return;
  const el = document.querySelector(`[data-tour="${step.target}"]`);
  if (el && el.offsetParent !== null) {
    el.scrollIntoView({ block: 'center', behavior: motion.value === 'reduce' ? 'auto' : 'smooth' });
    setTimeout(measure, motion.value === 'reduce' ? 0 : 350);
  }
  measure();
  announcement.value = t('tour.announce', { n: tour.index.value + 1, total: total.value, title: t(step.titleKey) });
  await nextTick();
  nextBtn.value && nextBtn.value.focus();
}

watch([() => tour.active.value, () => tour.index.value], ([on]) => { if (on) focusStep(); });

useFocusTrap(panel, () => tour.active.value, { onEscape: () => tour.end(), initial: () => nextBtn.value });

onMounted(() => {
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', measure, true);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure);
  window.removeEventListener('scroll', measure, true);
});

// Tooltip sits below the target if there's room, otherwise above; centred if no target.
const tipStyle = computed(() => {
  const w = Math.min(340, window.innerWidth - 24);
  if (!rect.value) return { width: `${w}px`, left: '50%', top: '50%', transform: 'translate(-50%, -50%)' };
  const r = rect.value;
  const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
  const below = r.top + r.height + 12;
  if (below + 200 < window.innerHeight) return { width: `${w}px`, left: `${left}px`, top: `${below}px` };
  return { width: `${w}px`, left: `${left}px`, top: `${Math.max(12, r.top - 12)}px`, transform: 'translateY(-100%)' };
});
</script>

<template>
  <Teleport to="body">
    <div v-if="tour.active.value && tour.current.value" class="fixed inset-0 z-[100]">
      <!-- Spotlight: a transparent box whose huge shadow dims everything else -->
      <div
        v-if="rect"
        class="pointer-events-none fixed rounded-card ring-2 ring-capaciti-coral transition-all duration-200"
        :style="{ top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px`, boxShadow: '0 0 0 9999px rgb(18 24 49 / 0.62)' }"
        aria-hidden="true"
      />
      <div v-else class="fixed inset-0 bg-capaciti-navy-deep/60" aria-hidden="true" />

      <div
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('tour.label')"
        :aria-describedby="bodyId"
        class="fixed rounded-card border border-line bg-surface p-4 shadow-lift"
        :style="tipStyle"
      >
        <p class="text-tiny font-semibold uppercase tracking-wider text-accent">
          <span aria-hidden="true">› </span>{{ t('tour.stepOf', { n: tour.index.value + 1, total }) }}
        </p>
        <h2 :id="titleId" class="mt-1 text-[17px] font-semibold text-ink">{{ t(tour.current.value.titleKey) }}</h2>
        <p :id="bodyId" class="mt-1.5 text-small text-muted">{{ t(tour.current.value.bodyKey) }}</p>
        <div class="mt-4 flex items-center gap-2">
          <button type="button" class="btn-ghost btn-sm" @click="tour.end()">{{ t('tour.skip') }}</button>
          <div class="ml-auto flex gap-2">
            <button v-if="tour.index.value > 0" type="button" class="btn-secondary btn-sm" @click="tour.back()">{{ t('tour.back') }}</button>
            <button ref="nextBtn" type="button" class="btn-primary btn-sm" @click="tour.next()">
              {{ tour.index.value === total - 1 ? t('tour.finish') : t('tour.next') }} <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>
        <div class="mt-3 flex justify-center gap-1.5" aria-hidden="true">
          <span v-for="(s, i) in tour.steps.value" :key="s.target" class="text-small font-bold" :class="i === tour.index.value ? 'text-accent' : 'text-line'">›</span>
        </div>
      </div>
      <span class="sr-only" aria-live="assertive">{{ announcement }}</span>
    </div>
  </Teleport>
</template>
