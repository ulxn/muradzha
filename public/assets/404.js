// Use the app palette on error pages, independent of the mushaf.
(() => {
  let choice;
  try {
    choice = localStorage.getItem('al-qalam-theme');
    choice = JSON.parse(localStorage.getItem('muradzha-config-v1') || '{}')?.appTheme || choice;
  } catch {}
  const media = matchMedia('(prefers-color-scheme: dark)');
  function apply() {
    const theme = choice === 'system' ? (media.matches ? 'dark' : 'light') :
      choice === 'light' || choice === 'paper' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content =
      theme === 'dark' ? '#10151b' : '#f7f6f3';
  }
  apply();
  if (choice === 'system') media.addEventListener('change', apply);
})();
