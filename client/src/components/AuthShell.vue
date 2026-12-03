<script setup>
import { useI18n } from 'vue-i18n';
import LogoMark from './LogoMark.vue';
import LanguageSwitcher from './LanguageSwitcher.vue';
import ThemeToggle from './ThemeToggle.vue';
import { STAGES, stageLabel } from '@/i18n';

defineProps({ title: String, subtitle: String });
const { t } = useI18n();
</script>

<template>
  <div class="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
    <!-- Brand panel -->
    <section class="relative hidden overflow-hidden bg-capaciti-navy p-12 text-white lg:flex lg:flex-col" aria-hidden="true">
      <div class="relative"><LogoMark inverse large /></div>
      <div class="pointer-events-none absolute -right-24 top-1/2 -translate-y-1/2 select-none text-[360px] font-black leading-none text-capaciti-coral/90">›</div>
      <div class="pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 select-none text-[360px] font-black leading-none text-white/5">›</div>
      <div class="relative mt-auto max-w-md">
        <p class="text-[34px] font-bold leading-tight">{{ t('app.name') }}</p>
        <p class="mt-3 text-[17px] text-capaciti-muted-dark">{{ t('auth.tagline') }}</p>
        <ol class="mt-8 flex flex-wrap gap-2">
          <li v-for="s in STAGES" :key="s" class="rounded-pill border border-white/20 px-3 py-1 text-small">
            <span class="text-capaciti-coral-light">› </span>{{ stageLabel(s) }}
          </li>
        </ol>
      </div>
    </section>

    <!-- Form panel -->
    <section class="flex flex-col bg-surface px-5 py-6 sm:px-10">
      <div class="flex items-center justify-between">
        <span class="lg:invisible"><LogoMark /></span>
        <div class="flex items-center gap-1"><LanguageSwitcher /><ThemeToggle /></div>
      </div>
      <div class="mx-auto my-auto w-full max-w-md py-10">
        <h1 class="text-display text-ink">{{ title }}</h1>
        <p class="mt-1 text-muted">{{ subtitle }}</p>
        <div class="mt-8"><slot /></div>
      </div>
    </section>
  </div>
</template>
