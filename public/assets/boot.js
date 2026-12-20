// Runs before the app module and styles, including on a cold deep-link load.
(() => {
  const root = document.documentElement;
  try {
    const saved = localStorage.getItem('al-qalam-theme');
    root.dataset.theme = ['light', 'dark', 'paper'].includes(saved) ? saved :
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  } catch { root.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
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
