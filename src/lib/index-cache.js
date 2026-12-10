// فهرس المنتجات الخفيف اللي التطبيق بيقراه مع الإعدادات.
// الهدف: قايمة المنتجات في التطبيق تتنزّل من غير التفاصيل الكبيرة (وصف/مواصفات/ألوان…)،
// والتفاصيل تتجاب وقت فتح المنتج بس.
import { db, ref, get, set } from '../firebase';

export function buildIndex(productsObj) {
  const out = {};
  const src = productsObj || {};
  for (const id of Object.keys(src)) {
    const p = src[id];
    if (!p || typeof p !== 'object') continue;
    // مفاتيح قصيرة عن قصد: الفهرس بيتنزّل مع كل فتحة للتطبيق، وكل بايت بيتكرر على كل عميل
    out[id] = {
      n: p.name || '',          // الاسم
      p: p.price || '',         // السعر
      i: p.image || '',         // الصورة
      c: p.category || '',      // القسم
      k: p.condition || '',     // الحالة (جديد/مستعمل)
      s: p.sold === true,       // تم البيع
      sa: Number(p.soldAt) || 0,
      t: Number(p.createdAt) || 0,
    };
  }
  return out;
}

// بيقرا المنتجات من السيرفر ويبني الفهرس من جديد — بيتنادى بعد أي حفظ/بيع/حذف
export async function rebuildProductsIndex() {
  const snap = await get(ref(db, 'products'));
  const idx = buildIndex(snap.exists() ? snap.val() : {});
  await set(ref(db, 'settings/productsIndex'), idx);
  await set(ref(db, 'settings/versions/productsIndex'), Date.now());
  return Object.keys(idx).length;
}
