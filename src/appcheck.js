import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
const KEY = String(import.meta.env.VITE_RECAPTCHA_ENTERPRISE_KEY || '').trim();
export function initAppCheck(app) {
  if (!KEY) return null;
  try {
    if (String(import.meta.env.VITE_APPCHECK_DEBUG || '') === 'true' && typeof self !== 'undefined') {
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    return initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(KEY),
      isTokenAutoRefreshEnabled: true
    });
  } catch (e) {
    return null;
  }
}
