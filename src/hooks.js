// قراءة العقد من قاعدة البيانات بـREST (مش SDK).
// سبب التغيير: قراءة الـSDK كانت بترجع أحيانًا snapshot ناقص أو تفضل معلّقة،
// فالصفحات كانت تقعد على «جاري التحميل…» للأبد. REST بيرجّع النود كامل أو خطأ واضح.
import { useCallback, useEffect, useState } from 'react';
import { authQuery } from './lib/authtoken';

const BASE = 'https://ahmedpluse-e0454-default-rtdb.firebaseio.com';
const TIMEOUT_MS = 10000;

export async function restGet(path) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const aq = await authQuery();
    const res = await fetch(`${BASE}/${path}.json?${aq}ts=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

// نسخة بترجع القيمة بس (للصفحات القديمة اللي مش بتعرض حالة تحميل)
export function useNode(path, initial) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const v = await restGet(path);
        if (alive) setValue(v == null ? initial : v);
      } catch (e) { /* القيمة بتفضل initial */ }
    })();
    return () => { alive = false; };
  }, [path]);
  return value;
}

// نسخة كاملة: قيمة + تحميل + خطأ + إعادة محاولة
export function useNodeState(path, initial) {
  const [value, setValue] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false); // نجحنا نقرا النود (حتى لو فاضي)
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => { setError(''); setLoading(true); setTick((t) => t + 1); }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const v = await restGet(path);
        if (alive) { setValue(v == null ? initial : v); setError(''); setLoaded(true); }
      } catch (e) {
        if (alive) setError(`مش قادر أقرا البيانات من السيرفر (${String((e && e.message) || e)}). جرّب تحديث.`);
      }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [path, tick]);
  return { value, loading, loaded, error, reload };
}
