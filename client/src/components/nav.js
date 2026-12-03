// Navigation per role. Each role gets its own set of destinations.
const DASH = { to: '/dashboard', key: 'nav.dashboard', icon: 'home' };
const CANDS = { to: '/candidates', key: 'nav.candidates', icon: 'users' };
const FEED = { to: '/feed', key: 'nav.feed', icon: 'feed' };
const CAL = { to: '/calendar', key: 'nav.calendar', icon: 'calendar' };
const PROFILE = { to: '/profile', key: 'nav.profile', icon: 'user' };
const CV = { to: '/cv', key: 'nav.cv', icon: 'file' };
const PRACTICE = { to: '/practice', key: 'nav.practice', icon: 'mic' };
// On phones the candidate's Profile lives behind the avatar in the top bar,
// so the bottom bar keeps five items.
const PROFILE_DESKTOP = { ...PROFILE, desktopOnly: true };

export const NAV = {
  candidate: [DASH, CV, PRACTICE, FEED, CAL, PROFILE_DESKTOP],
  tech_team: [DASH, CANDS, FEED, CAL, PROFILE],
  tdc: [DASH, CANDS, FEED, CAL, PROFILE],
  recruiter: [DASH, CANDS, FEED, CAL, PROFILE],
};
