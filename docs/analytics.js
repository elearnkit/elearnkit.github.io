import { enabled, host, website } from './metrics.js';

// Only public pages import this module. Umami handles the initial pageview.
if (enabled()) {
  const tracker = document.createElement('script');
  tracker.src = host + '/script.js';
  tracker.referrerPolicy = 'no-referrer';
  tracker.dataset.websiteId = website;
  tracker.dataset.excludeSearch = 'true';
  tracker.dataset.excludeHash = 'true';
  tracker.onload = () => {
    if (!window.umami || !enabled() || location.search) return;
    const recorder = document.createElement('script');
    recorder.src = host + '/recorder.js';
    recorder.referrerPolicy = 'no-referrer';
    recorder.dataset.websiteId = website;
    document.head.append(recorder);
  };
  document.head.append(tracker);

  document.addEventListener('click', event => {
    const target = event.target.closest('button.copy, a[href]');
    if (!target || !enabled()) return;
    if (target.matches('button.copy')) {
      const code = target.closest('.code')?.querySelector('code');
      window.umami?.track('code-copy', { language: code?.className.replace(/^language-/, '') || 'unknown' });
    } else if (target.origin === location.origin) {
      window.umami?.track(target.matches('.intro .button') ? 'cta-click' : 'navigation', {
        destination: target.pathname,
      });
    } else if (['http:', 'https:'].includes(target.protocol)) {
      window.umami?.track('outbound-click', { domain: target.hostname });
    }
  });
}
