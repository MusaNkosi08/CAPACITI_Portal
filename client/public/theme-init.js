// Runs before first paint (loaded from <head>) to avoid a light flash in dark
// mode. A separate file, not inline, so the Content Security Policy can forbid
// inline scripts.
(function () {
  try {
    var t = localStorage.getItem('capaciti.theme');
    if (!t) t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    if (t === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {}
})();
