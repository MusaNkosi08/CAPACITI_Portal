<script setup>
// The official CAPACITI logos.
//  - full: the wordmark with "A division of UVU Africa"
//  - compact: the circle emblem only, for tight spaces
// In dark mode (or with `inverse`, on navy panels) the full logo switches to
// a white version, and the emblem sits on a white disc so the navy stays visible.
import logo from '@/assets/brand/capaciti-logo.png';
import logoWhite from '@/assets/brand/capaciti-logo-white.png';
import mark from '@/assets/brand/capaciti-mark.png';

defineProps({
  compact: { type: Boolean, default: false },
  inverse: { type: Boolean, default: false },
  large: { type: Boolean, default: false },
});
</script>

<template>
  <span class="inline-flex items-center">
    <template v-if="compact">
      <span class="inline-flex shrink-0 rounded-full dark:bg-white dark:p-[2px]" :class="inverse && 'bg-white p-[2px]'">
        <img :src="mark" alt="CAPACITI" width="34" height="34" class="block h-[34px] w-[34px]" />
      </span>
    </template>
    <template v-else>
      <img v-if="inverse" :src="logoWhite" alt="CAPACITI, a division of UVU Africa" :class="large ? 'h-12' : 'h-9'" class="block w-auto" />
      <template v-else>
        <img :src="logo" alt="CAPACITI, a division of UVU Africa" :class="large ? 'h-12' : 'h-9'" class="block w-auto dark:hidden" />
        <img :src="logoWhite" alt="CAPACITI, a division of UVU Africa" :class="large ? 'h-12' : 'h-9'" class="hidden w-auto dark:block" />
      </template>
    </template>
  </span>
</template>
