// قراءة قوايم المتجر (المنتجات/العروض) بـREST مباشرة.
// سبب الوجود: قراءة الـSDK كانت بترجع snapshot ناقص أحيانًا (مفتاح واحد من ١١)
// والكاش كان بيغطي النقص فيبان العدد غلط. REST بيرجّع النود كامل كل مرة.
// الكتابة (حفظ/تعديل/مسح) لسه على SDK — دي شغالة ومفيش شكوى منها.
import { useCallback, useEffect, useState } from 'react';
import { authQuery } from './authtoken';

const BASE = 'https://ahmedpluse-e0454-default-rtdb.firebaseio.com';

export async function restList(node) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  let res;
  try {
    const aq = await authQuery();
    res = await fetch(`${BASE}/${node}.json?${aq}ts=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
  } catch (e) {
    throw new Error(e && e.name === 'AbortError' ? 'timeout بعد ١٠ ثواني' : String((e && e.message) || e));
  } finally { clearTimeout(t); }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const val = await res.json();
  if (!val || typeof val !== 'object') return [];
  return Object.entries(val).map(([id, v]) => ({ id, ...(v || {}) }));
}

export function useRestList(node) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => { setError(''); setLoading(true); setTick((t) => t + 1); }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await restList(node);
        if (alive) { setItems(list); setError(''); }
      } catch (e) {
        if (alive) setError(`مش قادر أقرا ${node === 'offers' ? 'العروض' : 'المنتجات'} من السيرفر (${String((e && e.message) || e)}). جرّب تحديث.`);
      }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [node, tick]);

  const upsertLocal = useCallback((id, v) => {
    setItems((cur) => {
      const map = new Map(cur.map((i) => [i.id, i]));
      map.set(id, { id, ...v });
      return [...map.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    });
  }, []);
  const removeLocal = useCallback((id) => setItems((cur) => cur.filter((i) => i.id !== id)), []);

  return { items, loading, error, reload, upsertLocal, removeLocal };
}
