// توكن المستخدم لطلبات REST. بعض النودز محمية (animations بترجع 401 من غير توكن).
// بنستنى أول إعلان لحالة الدخول (بحد أقصى ٣ ثواني) عشان القراءة متسبقش تسجيل الدخول.
import { auth, onAuthStateChanged } from '../firebase';

let firstAuth = null;
function authReady() {
  if (!firstAuth) {
    firstAuth = new Promise((res) => {
      let done = false;
      const finish = (u) => { if (done) return; done = true; res(u || null); };
      let un = () => {};
      try { un = onAuthStateChanged(auth, (u) => { try { un(); } catch (e) { /* تجاهل */ } finish(u); }); } catch (e) { finish(null); }
      setTimeout(() => finish(auth && auth.currentUser), 3000);
    });
  }
  return firstAuth;
}

export async function authQuery() {
  try {
    const u = (auth && auth.currentUser) || (await authReady());
    if (!u) return '';
    const tok = await u.getIdToken();
    return tok ? `auth=${encodeURIComponent(tok)}&` : '';
  } catch (e) { return ''; }
}
