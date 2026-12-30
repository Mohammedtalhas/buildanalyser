/**
 * Google Analytics 4, loaded only in production builds, with an ID configured, after the visitor accepts.
 * Never pass file names, module paths or raw error messages here: reports describe other people's apps.
 */
const GA_ID: string = import.meta.env.VITE_GA_ID ?? '';
const CONSENT_KEY = 'buildanalyser.analytics';

export type Consent = 'granted' | 'denied' | null;

export const analyticsEnabled = import.meta.env.PROD && /^G-[A-Z0-9]+$/.test(GA_ID);

interface Events {
  report_loaded: { source: 'file' | 'sample' | 'url'; format: string };
  report_failed: { source: 'file' | 'sample' | 'url'; reason: 'invalid_json' | 'unsupported' | 'fetch' };
  comparison_file_loaded: { slot: 'before' | 'after'; format: string };
  theme_changed: { theme: 'light' | 'dark' };
  feedback_clicked: Record<string, never>;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

let started = false;

// gtag.js only recognises the `arguments` object, not a plain array.
function gtag(..._args: unknown[]) {
  // eslint-disable-next-line prefer-rest-params
  (window.dataLayer ??= []).push(arguments);
}

export function readConsent(): Consent {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

export function saveConsent(consent: 'granted' | 'denied') {
  try {
    localStorage.setItem(CONSENT_KEY, consent);
  } catch {
    /* storage unavailable */
  }
}

export function startAnalytics() {
  if (!analyticsEnabled || started) return;
  started = true;
  // `?file=` can hold a private URL. gtag reports the address bar even when `page_location` is overridden,
  // so the query has to be gone before it loads.
  if (window.location.search || window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname);
  }
  gtag('js', new Date());
  gtag('config', GA_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.append(script);
}

export function track<K extends keyof Events>(name: K, params: Events[K]) {
  if (started) gtag('event', name, params);
}
