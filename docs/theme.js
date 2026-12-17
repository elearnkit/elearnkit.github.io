// Apply explicit preferences before first paint. Otherwise CSS follows the OS.
(() => {
  const root = document.documentElement;
  const key = 'elearnkit-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const valid = value => value === 'dark' || value === 'light' ? value : 'system';
  let theme = 'system';
  try {
    theme = valid(localStorage.getItem(key));
  } catch { /* Storage may be disabled. */ }
  root.dataset.theme = theme;

  document.addEventListener('DOMContentLoaded', () => {
    const control = document.getElementById('theme');
    const dark = () => theme === 'system' ? system.matches : theme === 'dark';
    function sync() {
      root.dataset.theme = theme;
      control.setAttribute('aria-pressed', String(dark()));
      control.title = dark() ? 'Switch to light mode' : 'Switch to dark mode';
    }
    sync();
    control.hidden = false;
    control.addEventListener('click', () => {
      theme = dark() ? 'light' : 'dark';
      sync();
      try {
        localStorage.setItem(key, theme);
      } catch { /* The selection still works for this page. */ }
    });
    system.addEventListener('change', sync);
    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) {
        theme = valid(event.newValue);
        sync();
      }
    });
  });
})();
