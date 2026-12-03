<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

// On-screen A4 preview. Mirrors the PDF the server renders for each template.
const props = defineProps({
  cv: { type: Object, required: true },
  template: { type: String, default: 'chevron' },
});
const { t } = useI18n();

const p = computed(() => props.cv.personal || {});
const display = (u) => (u || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
const contact = computed(() => [p.value.email, p.value.phone, p.value.location].filter(Boolean));
const links = computed(() => [p.value.linkedin, p.value.github, p.value.website].filter(Boolean).map(display));
const dates = (s, e, current) => [s, current ? t('cv.sections.present') : e].filter(Boolean).join(' - ');
const has = (list, f) => (list || []).some((x) => x[f]);

const theme = computed(() => ({
  chevron: { font: "'Inter', Helvetica, Arial, sans-serif", accent: '#D3372E', ink: '#1B2240', muted: '#5A6279' },
  classic: { font: "Georgia, 'Times New Roman', serif", accent: '#1B2240', ink: '#111111', muted: '#444444' },
  minimal: { font: "'Inter', Helvetica, Arial, sans-serif", accent: '#5A6279', ink: '#1B2240', muted: '#5A6279' },
}[props.template] || {}));
</script>

<template>
  <!-- Always light: it is a picture of the printed page, in both themes. -->
  <article
    class="cv-page mx-auto w-full overflow-hidden bg-white text-left shadow-lift"
    :style="{ fontFamily: theme.font, color: theme.ink, aspectRatio: '210 / 297' }"
    :aria-label="t('cv.previewLabel')"
  >
    <header v-if="template === 'chevron'" class="relative bg-[#1B2240] px-[7%] pb-[4%] pt-[5%] text-white">
      <svg class="absolute right-[6%] top-[22%] h-[38%]" viewBox="0 0 40 52" aria-hidden="true"><path d="M4 2 24 26 4 50M20 2 40 26 20 50" fill="none" stroke="#D3372E" stroke-width="5" /></svg>
      <h1 class="cv-name font-bold">{{ p.fullName || t('cv.placeholderName') }}</h1>
      <p v-if="p.headline" class="cv-headline text-[#FF9A92]">{{ p.headline }}</p>
      <p class="cv-small mt-[1.5%] text-[#D8DBE6]">{{ contact.join('  |  ') }}</p>
      <p v-if="links.length" class="cv-small text-[#D8DBE6]">{{ links.join('  |  ') }}</p>
    </header>
    <header v-else class="px-[7%] pt-[6%]" :class="template === 'classic' ? 'text-center' : ''">
      <h1 class="cv-name font-bold">{{ p.fullName || t('cv.placeholderName') }}</h1>
      <p v-if="p.headline" class="cv-headline" :style="{ color: theme.accent }">{{ p.headline }}</p>
      <p class="cv-small mt-[1%]" :style="{ color: theme.muted }">{{ contact.join('  |  ') }}</p>
      <p v-if="links.length" class="cv-small" :style="{ color: theme.muted }">{{ links.join('  |  ') }}</p>
      <hr class="mt-[2.5%]" :style="{ borderColor: template === 'classic' ? '#111' : '#E4E7EF' }" />
    </header>

    <div class="space-y-[2.2%] px-[7%] py-[3.5%]">
      <template v-for="sec in ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'languages', 'references']" :key="sec">
        <section
          v-if="(sec === 'summary' && cv.summary) || (sec === 'skills' && cv.skills.length) || (sec === 'experience' && has(cv.experience, 'title'))
            || (sec === 'projects' && has(cv.projects, 'title')) || (sec === 'education' && (has(cv.education, 'qualification') || has(cv.education, 'institution')))
            || (sec === 'certifications' && has(cv.certifications, 'name')) || (sec === 'languages' && has(cv.languages, 'name')) || (sec === 'references' && cv.references)"
        >
          <h2 class="cv-section flex items-center gap-[1.5%] border-b border-[#E4E7EF] pb-[0.6%] font-bold" :style="{ color: template === 'chevron' ? theme.ink : theme.accent }">
            <span v-if="template === 'chevron'" class="font-black" :style="{ color: theme.accent }" aria-hidden="true">›</span>
            <span :class="template === 'classic' ? '' : 'uppercase tracking-wider'">{{ t(`cv.sections.${sec}`) }}</span>
          </h2>

          <p v-if="sec === 'summary'" class="cv-body mt-[1%]">{{ cv.summary }}</p>
          <p v-else-if="sec === 'skills'" class="cv-body mt-[1%]">{{ cv.skills.join('  ·  ') }}</p>

          <div v-else-if="sec === 'experience'" class="mt-[1%] space-y-[1.6%]">
            <div v-for="(e, i) in cv.experience.filter((x) => x.title || x.company)" :key="i">
              <div class="flex justify-between gap-2">
                <p class="cv-body font-bold">{{ [e.title, e.company].filter(Boolean).join(', ') }}</p>
                <p class="cv-small shrink-0" :style="{ color: theme.muted }">{{ dates(e.start, e.end, e.current) }}</p>
              </div>
              <p v-if="e.location" class="cv-small" :style="{ color: theme.muted }">{{ e.location }}</p>
              <ul class="mt-[0.5%] space-y-[0.4%]">
                <li v-for="(b, j) in e.bullets.filter(Boolean)" :key="j" class="cv-body flex gap-[1.5%]">
                  <span :style="{ color: template === 'chevron' ? theme.accent : theme.muted }" aria-hidden="true">{{ template === 'chevron' ? '›' : '•' }}</span><span>{{ b }}</span>
                </li>
              </ul>
            </div>
          </div>

          <div v-else-if="sec === 'projects'" class="mt-[1%] space-y-[1.4%]">
            <div v-for="(x, i) in cv.projects.filter((y) => y.title)" :key="i">
              <div class="flex justify-between gap-2">
                <p class="cv-body font-bold">{{ x.title }}</p>
                <p v-if="x.link" class="cv-small shrink-0 truncate" :style="{ color: theme.muted }">{{ display(x.link) }}</p>
              </div>
              <p v-if="x.tech" class="cv-small" :style="{ color: theme.muted }">{{ x.tech }}</p>
              <p v-if="x.description" class="cv-body">{{ x.description }}</p>
            </div>
          </div>

          <div v-else-if="sec === 'education'" class="mt-[1%] space-y-[1.2%]">
            <div v-for="(e, i) in cv.education.filter((x) => x.qualification || x.institution)" :key="i">
              <div class="flex justify-between gap-2">
                <p class="cv-body font-bold">{{ e.qualification }}</p>
                <p class="cv-small shrink-0" :style="{ color: theme.muted }">{{ dates(e.start, e.end) }}</p>
              </div>
              <p class="cv-small" :style="{ color: theme.muted }">{{ e.institution }}</p>
              <p v-if="e.details" class="cv-body">{{ e.details }}</p>
            </div>
          </div>

          <ul v-else-if="sec === 'certifications'" class="mt-[1%] space-y-[0.4%]">
            <li v-for="(c, i) in cv.certifications.filter((x) => x.name)" :key="i" class="cv-body flex gap-[1.5%]">
              <span :style="{ color: template === 'chevron' ? theme.accent : theme.muted }" aria-hidden="true">{{ template === 'chevron' ? '›' : '•' }}</span>
              <span>{{ [c.name, c.issuer, c.year].filter(Boolean).join(', ') }}</span>
            </li>
          </ul>
          <p v-else-if="sec === 'languages'" class="cv-body mt-[1%]">{{ cv.languages.filter((l) => l.name).map((l) => (l.level ? `${l.name} (${l.level})` : l.name)).join('  ·  ') }}</p>
          <p v-else-if="sec === 'references'" class="cv-body mt-[1%]">{{ cv.references }}</p>
        </section>
      </template>
    </div>
  </article>
</template>

<style scoped>
/* Sizes scale with the page width so the preview looks the same at any size. */
.cv-page { container-type: inline-size; }
.cv-name { font-size: 4.4cqw; line-height: 1.15; }
.cv-headline { font-size: 2.2cqw; line-height: 1.4; }
.cv-section { font-size: 2cqw; }
.cv-body { font-size: 1.75cqw; line-height: 1.45; }
.cv-small { font-size: 1.55cqw; line-height: 1.45; }
</style>
