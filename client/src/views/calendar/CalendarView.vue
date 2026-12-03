<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import FullCalendar from '@fullcalendar/vue3';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import { useMediaQuery } from '@vueuse/core';
import { api } from '@/composables/useApi';
import { useSSE, useLive } from '@/composables/useSSE';
import { INTL_TAG } from '@/i18n';
import Icon from '@/components/Icon.vue';

const { t, locale } = useI18n();
const cal = ref(null);
const todays = ref([]);
const isMobile = useMediaQuery('(max-width: 767px)');

// Fixed colours chosen to keep white/navy text at AA in both themes.
const COLORS = {
  cohort_start: { bg: '#2A3360', fg: '#FFFFFF' },
  bootcamp: { bg: '#B45309', fg: '#FFFFFF' },
  upskilling: { bg: '#177A42', fg: '#FFFFFF' },
  interview: { bg: '#D3372E', fg: '#FFFFFF' },
  birthday: { bg: '#FDE8E6', fg: '#1B2240' },
};
const TYPES = Object.keys(COLORS);

function label(e) {
  if (e.type === 'birthday') return t('calendar.birthdayOf', { name: e.title });
  if (e.type === 'interview') return t('calendar.interviewWith', { name: e.title });
  return e.title;
}

async function fetchEvents(info, success, failure) {
  try {
    const q = new URLSearchParams({ start: info.startStr.slice(0, 10), end: info.endStr.slice(0, 10) });
    const { events } = await api(`/events?${q}`);
    todays.value = events.filter((e) => e.type === 'birthday' && e.isToday);
    success(events.map((e) => ({
      id: e.id,
      title: label(e),
      start: e.start,
      allDay: e.allDay,
      backgroundColor: COLORS[e.type]?.bg,
      borderColor: COLORS[e.type]?.bg,
      textColor: COLORS[e.type]?.fg,
      classNames: [e.isToday ? 'fc-birthday-today' : ''],
      extendedProps: { type: e.type, isToday: e.isToday },
    })));
  } catch (err) {
    failure(err);
  }
}

const refetch = () => cal.value && cal.value.getApi().refetchEvents();
useSSE('events:updated', refetch);
useSSE('interview:scheduled', refetch);
useSSE('interview:updated', refetch);
useSSE('birthday', refetch);
useLive(['user:updated'], refetch);

const options = computed(() => ({
  plugins: [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin],
  initialView: isMobile.value ? 'listMonth' : 'dayGridMonth',
  headerToolbar: isMobile.value
    ? { left: 'prev,next', center: 'title', right: 'today' }
    : { left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,listMonth' },
  height: 'auto',
  firstDay: 1,
  locale: {
    code: INTL_TAG[locale.value] || 'en-ZA',
    buttonText: { today: t('calendar.today'), month: t('calendar.month'), week: t('calendar.week'), list: t('calendar.list') },
    noEventsText: t('calendar.noEvents'),
    allDayText: '',
  },
  events: fetchEvents,
  eventDisplay: 'block',
  dayMaxEvents: 3,
  eventContent: (arg) => {
    const today = arg.event.extendedProps.isToday;
    return { html: `<span class="fc-ev">${today ? '<span aria-hidden="true">›› </span>' : ''}${escapeHtml(arg.event.title)}</span>` };
  },
}));

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-display">{{ t('calendar.title') }}</h1>
      <p class="mt-1 text-muted">{{ t('calendar.subtitle') }}</p>
    </header>

    <div class="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div class="card card-pad overflow-hidden">
        <FullCalendar :key="locale" ref="cal" :options="options" />
      </div>

      <aside class="space-y-6">
        <section class="card card-pad" aria-labelledby="bd-h">
          <h2 id="bd-h" class="section-title">{{ t('calendar.todayBirthdays') }}</h2>
          <ul v-if="todays.length" class="mt-3 space-y-2">
            <li v-for="b in todays" :key="b.id" class="flex items-center gap-2 rounded-ctl bg-accent-bg px-3 py-2">
              <span class="flex h-7 w-7 items-center justify-center rounded-full bg-cta text-white" aria-hidden="true"><Icon name="cake" :size="14" /></span>
              <span class="flex-1 text-small font-semibold text-ink">{{ b.title }}</span>
              <span class="pill bg-cta text-white" aria-hidden="true">‹ › </span>
            </li>
          </ul>
          <p v-else class="mt-3 text-small text-muted">{{ t('calendar.noBirthdaysToday') }}</p>
        </section>

        <section class="card card-pad" aria-labelledby="lg-h">
          <h2 id="lg-h" class="section-title">{{ t('calendar.legend') }}</h2>
          <ul class="mt-3 space-y-2">
            <li v-for="ty in TYPES" :key="ty" class="flex items-center gap-2 text-small text-ink">
              <span class="h-3.5 w-3.5 rounded" :style="{ background: COLORS[ty].bg, outline: ty === 'birthday' ? '1px solid #F04E45' : 'none' }" aria-hidden="true" />
              {{ t(`calendar.types.${ty}`) }}
            </li>
          </ul>
        </section>
      </aside>
    </div>
  </div>
</template>

<style>
.fc-ev { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.fc-birthday-today { box-shadow: 0 0 0 2px #F04E45 inset; }
</style>
