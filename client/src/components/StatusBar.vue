<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { STAGES, stageLabel, stageHelp } from '@/i18n';

const props = defineProps({
  stage: { type: String, required: true },
  large: { type: Boolean, default: true },
});
const { t } = useI18n();
const idx = computed(() => STAGES.indexOf(props.stage));
</script>

<template>
  <section class="card card-pad" :aria-label="t('statusBar.title')">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="section-title">{{ t('statusBar.title') }}</h2>
      <p class="text-small text-muted">{{ t('statusBar.stepOf', { n: idx + 1, total: STAGES.length }) }}</p>
    </div>
    <p class="sr-only" aria-live="polite">{{ t('statusBar.current', { stage: stageLabel(stage) }) }}</p>

    <!-- Chevron segments: each stage is an arrow pointing to the next -->
    <ol class="mt-4 flex w-full gap-1" :class="large ? 'h-14' : 'h-10'">
      <li
        v-for="(s, i) in STAGES"
        :key="s"
        class="relative flex flex-1 items-center justify-center px-3 text-center text-tiny font-semibold sm:text-small"
        :class="[
          i < idx ? 'bg-capaciti-navy text-white dark:bg-capaciti-navy-soft' : '',
          i === idx ? 'bg-cta text-white' : '',
          i > idx ? 'bg-surface-alt text-muted' : '',
        ]"
        :style="{
          clipPath: i === 0
            ? 'polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%)'
            : i === STAGES.length - 1
              ? 'polygon(0 0, 100% 0, 100% 100%, 0 100%, 14px 50%)'
              : 'polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%, 14px 50%)',
          borderRadius: i === 0 ? '10px 0 0 10px' : i === STAGES.length - 1 ? '0 10px 10px 0' : '0',
        }"
        :aria-current="i === idx ? 'step' : undefined"
      >
        <span class="hidden sm:inline">{{ stageLabel(s) }}</span>
        <span class="sm:hidden" aria-hidden="true">{{ i + 1 }}</span>
        <span class="sr-only">
          {{ stageLabel(s) }}, {{ i < idx ? t('statusBar.done') : i === idx ? t('statusBar.now') : t('statusBar.next') }}
        </span>
      </li>
    </ol>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p class="text-[15px] font-semibold text-ink sm:hidden">{{ stageLabel(stage) }}</p>
      <p class="text-small text-muted">{{ stageHelp(stage) }}</p>
      <p class="text-tiny text-muted"><span aria-hidden="true" class="text-accent">› </span>{{ t('statusBar.controlledBy') }}</p>
    </div>
  </section>
</template>
