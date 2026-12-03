<script setup>
import { computed, nextTick, onMounted } from 'vue';
import { useAuthStore } from '@/stores/auth';
import { useTour } from '@/composables/useTour';
import CandidateDashboard from './dashboard/CandidateDashboard.vue';
import TechTeamDashboard from './dashboard/TechTeamDashboard.vue';
import TDCDashboard from './dashboard/TDCDashboard.vue';
import RecruiterDashboard from './dashboard/RecruiterDashboard.vue';

const auth = useAuthStore();
const tour = useTour();

const view = computed(() => ({
  candidate: CandidateDashboard,
  tech_team: TechTeamDashboard,
  tdc: TDCDashboard,
  recruiter: RecruiterDashboard,
}[auth.role]));

// First visit only: tour_completed is stored on the user, so it never repeats on any device.
onMounted(async () => {
  if (!auth.user || auth.user.tourCompleted || tour.active.value) return;
  await nextTick();
  setTimeout(() => {
    tour.start(auth.role, {
      onFinish: () => auth.update({ tourCompleted: true }).catch(() => {}),
    });
  }, 600);
});
</script>

<template>
  <component :is="view" />
</template>
