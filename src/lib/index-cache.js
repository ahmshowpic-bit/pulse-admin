import { db, ref, get, set } from '../firebase';
export function buildIndex(productsObj) {
  const out = {};
  const src = productsObj || {};
  for (const id of Object.keys(src)) {
    const p = src[id];
    if (!p || typeof p !== 'object') continue;
    out[id] = {
      n: p.name || '',
      p: p.price || '',
      i: p.image || '',
      c: p.category || '',
      k: p.condition || '',
      s: p.sold === true,
      sa: Number(p.soldAt) || 0,
      t: Number(p.createdAt) || 0
    };
  }
  return out;
}
export async function rebuildProductsIndex() {
  const snap = await get(ref(db, 'products'));
  const idx = buildIndex(snap.exists() ? snap.val() : {});
  await set(ref(db, 'settings/productsIndex'), idx);
  await set(ref(db, 'settings/versions/productsIndex'), Date.now());
  return Object.keys(idx).length;
}
