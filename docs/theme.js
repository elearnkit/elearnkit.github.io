// Apply the saved preference before the first paint. System mode follows live OS changes.
(() => {
  const root = document.documentElement;
  const key = 'elearnkit-theme';
  const valid = value => value === 'dark' || value === 'light' ? value : 'system';
  let theme = 'system';
  try {
    theme = valid(localStorage.getItem(key));
  } catch { /* Storage may be disabled. */ }
  root.dataset.theme = theme;

  document.addEventListener('DOMContentLoaded', () => {
    const control = document.getElementById('theme');
    control.value = theme;
    control.hidden = false;
    control.addEventListener('change', () => {
      root.dataset.theme = valid(control.value);
      try {
        if (control.value === 'system') localStorage.removeItem(key);
        else localStorage.setItem(key, control.value);
      } catch { /* The selection still works for this page. */ }
    });
  });
})();
