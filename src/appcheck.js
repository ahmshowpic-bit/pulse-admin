// Firebase App Check — reCAPTCHA Enterprise (score-based، مش ظاهر للعميل خالص: مفيش كابتشا ولا شاشة).
// المفتاح بيتقرا من VITE_RECAPTCHA_ENTERPRISE_KEY (في .env محليًا وفي إعدادات Vercel).
// لو المفتاح مش متظبط: الدالة بترجع null والتطبيق بيكمل شغال عادي (مفيش أي كراش).
// ملاحظة مهمة: reCAPTCHA Enterprise بيرفض أي دومين مش مسجّل على المفتاح،
// وعمره ما يتسجل عليه localhost لمفتاح مستخدم في الإنتاج.
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

const KEY = String(import.meta.env.VITE_RECAPTCHA_ENTERPRISE_KEY || '').trim();

export function initAppCheck(app) {
  if (!KEY) return null;
  try {
    // للتجربة المحلية بس: VITE_APPCHECK_DEBUG=true بيطبع توكن ديباج في الكونسول
    if (String(import.meta.env.VITE_APPCHECK_DEBUG || '') === 'true' && typeof self !== 'undefined') {
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    return initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (e) {
    return null;
  }
}
