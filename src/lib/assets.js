import { useEffect } from 'react';
import { auth, db, ref, push, set, remove, onValue } from '../firebase';
export const ORPHAN_MS = 3 * 60 * 60 * 1000;
const TYPES = ['image', 'video', 'raw'];
export async function deleteAssets(items) {
  const list = (items || []).filter(x => x && x.publicId && TYPES.includes(x.type || 'image')).slice(0, 20);
  if (!list.length) return {
    skipped: true,
    none: true
  };
  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch('/api/delete-photos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        items: list.map(x => ({
          publicId: x.publicId,
          type: x.type || 'image'
        }))
      })
    });
    const out = await res.json().catch(() => ({
      failed: true
    }));
    return res.ok ? out : {
      failed: true,
      status: res.status,
      ...out
    };
  } catch (e) {
    return {
      failed: true
    };
  }
}
export async function markPending(item) {
  try {
    const key = push(ref(db, 'cloudPending')).key;
    await set(ref(db, `cloudPending/${key}`), {
      publicId: String(item.publicId || ''),
      type: TYPES.includes(item.type) ? item.type : 'image',
      where: String(item.where || ''),
      at: Date.now()
    });
    return key;
  } catch (e) {
    return '';
  }
}
export async function clearPending(key) {
  if (!key) return;
  try {
    await remove(ref(db, `cloudPending/${key}`));
  } catch (e) {}
}
export const usedIn = (nodes, publicId) => {
  if (!publicId) return false;
  try {
    return JSON.stringify(nodes || {}).includes(publicId);
  } catch (e) {
    return true;
  }
};
const readOnce = path => new Promise(resolve => {
  let done = false;
  let unsub = null;
  const fin = v => {
    if (done) return;
    done = true;
    try {
      if (unsub) unsub();
    } catch (e) {}
    resolve(v);
  };
  try {
    unsub = onValue(ref(db, path), snap => fin(snap.val() || {}), () => fin(null));
  } catch (e) {
    fin(null);
  }
  setTimeout(() => fin(null), 8000);
});
export function useOrphanSweep() {
  useEffect(() => {
    let alive = true;
    (async () => {
      const [pend, anims, products, offers] = await Promise.all([readOnce('cloudPending'), readOnce('animations'), readOnce('products'), readOnce('offers')]);
      if (!alive || !pend || !products) return;
      const nodes = {
        anims,
        products,
        offers
      };
      const old = Object.entries(pend).map(([key, v]) => ({
        key,
        ...(v || {})
      })).filter(p => p.publicId && Number(p.at) && Date.now() - Number(p.at) > ORPHAN_MS);
      for (const p of old) {
        if (!alive) return;
        if (usedIn(nodes, p.publicId)) {
          await clearPending(p.key);
          continue;
        }
        const r = await deleteAssets([{
          publicId: p.publicId,
          type: p.type
        }]);
        if (r && (r.deleted || r.skipped || r.none)) await clearPending(p.key);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
}
