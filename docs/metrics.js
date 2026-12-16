// Public Umami site settings. Local previews and offline inspections stay local.
export const host = 'https://s.elearnkit.dev';
export const website = '75365d59-1359-4b25-96e9-1fcb0d0c91f4';

export function enabled() {
  return location.origin === 'https://elearnkit.dev' && navigator.onLine &&
    navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl;
}
