import { enabled, host, website } from './metrics.js';

// The production proxy allows JSON and x-umami-cache, but rejects the extra
// headers sent by script.js. Use Umami's event API on these static pages.
let cache;
async function track(name, data) {
  if (!enabled()) return;
  try {
    const response = await fetch(host + '/api/send', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      headers: { 'Content-Type': 'application/json', ...(cache && { 'x-umami-cache': cache }) },
      body: JSON.stringify({
        type: 'event',
        payload: {
          website, hostname: location.hostname, url: location.pathname, title: document.title,
          language: navigator.language, name, data,
        },
      }),
    });
    if (response.ok) {
      const result = await response.json();
      if (result.cache) cache = result.cache;
    }
  } catch {
    // A blocked tracker must never interrupt navigation or copying.
  }
}

// Never import this module into the inspector. The recorder reads the session
// returned by Umami for this page. Nothing is persisted in browser storage.
if (enabled()) {
  track().then(() => {
    if (!cache || !enabled() || location.search) return;
    window.umami = { getSession: () => ({ cache }) };
    const recorder = document.createElement('script');
    recorder.src = host + '/recorder.js';
    recorder.referrerPolicy = 'no-referrer';
    recorder.dataset.websiteId = website;
    document.head.append(recorder);
  });

  document.addEventListener('click', event => {
    const target = event.target.closest('button.copy, a[href]');
    if (!target) return;
    if (target.matches('button.copy')) {
      const code = target.closest('.code')?.querySelector('code');
      track('code-copy', { language: code?.className.replace(/^language-/, '') || 'unknown' });
    } else if (target.origin === location.origin) {
      track(target.matches('.intro .button') ? 'cta-click' : 'navigation', {
        destination: target.pathname,
      });
    } else if (['http:', 'https:'].includes(target.protocol)) {
      track('outbound-click', { domain: target.hostname });
    }
  });
}
