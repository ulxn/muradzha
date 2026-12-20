// Runs before the app module and styles, including on a cold deep-link load.
(() => {
  const root = document.documentElement;
  const themes = ['light', 'dark', 'paper'];
  const media = matchMedia('(prefers-color-scheme: dark)');
  let previous, prefs, existing = false;
  try {
    previous = localStorage.getItem('al-qalam-theme');
    const raw = localStorage.getItem('muradzha-config-v1');
    existing = !!(raw || previous || localStorage.getItem('muradzha-view-v1') ||
      localStorage.getItem('muradzha-practice-v2') || localStorage.getItem('al-qalam-murojaah-v1') ||
      localStorage.getItem('muradzha-library-v1'));
    prefs = JSON.parse(raw || '{}');
  } catch { /* Storage may be disabled or contain an invalid old record. */ }
  const legacy = themes.includes(previous) ? previous : themes.includes(prefs?.theme) ? prefs.theme : null;
  const choice = [...themes, 'system'].includes(prefs?.appTheme) ? prefs.appTheme :
    legacy || (existing ? 'system' : 'dark');
  // Paper was a light app palette in 3.6.0. It now applies only to scripture.
  const app = choice === 'paper' ? 'light' : choice;
  const quran = themes.includes(prefs?.quranTheme) ? prefs.quranTheme :
    legacy || (choice === 'paper' ? 'paper' : existing ? (media.matches ? 'dark' : prefs?.lightTheme === 'paper' ? 'paper' : 'light') : 'paper');
  root.dataset.appearance = app;
  root.dataset.theme = app === 'system' ? (media.matches ? 'dark' : 'light') : app;
  root.dataset.quranTheme = quran;
  let finished = false;
  const timer = setTimeout(() => {
    if (finished) return;
    const message = document.getElementById('bootMessage');
    const status = document.getElementById('bootStatus');
    if (status) status.hidden = false;
    if (message) message.textContent = 'Loading is taking longer than expected. Check your connection and retry.';
    const retry = document.getElementById('bootRetry');
    if (retry) retry.hidden = false;
  }, 10000);
  window.finishMuradzhaBoot = () => {
    // Let pending scroll restoration run before the first visible frame.
    setTimeout(() => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      root.removeAttribute('data-boot');
      const status = document.getElementById('bootStatus');
      if (status) status.hidden = true;
    }, 0);
  };
})();
