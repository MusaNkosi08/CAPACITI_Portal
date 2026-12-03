import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const ALL = ['candidate', 'tech_team', 'tdc', 'recruiter'];
const STAFF = ['tech_team', 'tdc', 'recruiter'];

const routes = [
  { path: '/', redirect: '/dashboard' },
  { path: '/login', name: 'login', component: () => import('@/views/Login.vue'), meta: { guest: true, titleKey: 'auth.signIn' } },
  { path: '/register', name: 'register', component: () => import('@/views/Register.vue'), meta: { guest: true, titleKey: 'auth.registerTitle' } },
  { path: '/dashboard', name: 'dashboard', component: () => import('@/views/Dashboard.vue'), meta: { roles: ALL, titleKey: 'nav.dashboard' } },
  { path: '/candidates', name: 'candidates', component: () => import('@/views/candidates/CandidateList.vue'), meta: { roles: STAFF, titleKey: 'nav.candidates' } },
  { path: '/candidates/:id', name: 'candidate', component: () => import('@/views/candidates/CandidateDetail.vue'), meta: { roles: STAFF, titleKey: 'nav.candidates' }, props: true },
  { path: '/cv', name: 'cv', component: () => import('@/views/cv/CvBuilder.vue'), meta: { roles: ['candidate'], titleKey: 'nav.cv' } },
  { path: '/practice', name: 'practice', component: () => import('@/views/practice/InterviewPractice.vue'), meta: { roles: ['candidate'], titleKey: 'nav.practice' } },
  { path: '/feed', name: 'feed', component: () => import('@/views/feed/CohortFeed.vue'), meta: { roles: ALL, titleKey: 'nav.feed' } },
  { path: '/calendar', name: 'calendar', component: () => import('@/views/calendar/CalendarView.vue'), meta: { roles: ALL, titleKey: 'nav.calendar' } },
  { path: '/profile', name: 'profile', component: () => import('@/views/Profile.vue'), meta: { roles: ALL, titleKey: 'nav.profile' } },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

// Role guards: unauthenticated -> login; wrong role -> dashboard.
router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.ready) await auth.fetchMe();
  if (to.meta.guest) return auth.isAuthed ? { name: 'dashboard' } : true;
  if (!auth.isAuthed) return { name: 'login', query: to.fullPath !== '/dashboard' ? { next: to.fullPath } : undefined };
  if (to.meta.roles && !to.meta.roles.includes(auth.role)) return { name: 'dashboard' };
  return true;
});

export default router;
