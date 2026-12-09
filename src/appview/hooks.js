// نسخة مبسّطة من هوكس التطبيق — قراءة بس، من غير كاش IndexedDB (المعاينة صفحة عرض)
import { useEffect, useState } from 'react';
import { db, ref, onValue } from '../firebase';

export function useVisitor() { return ''; }

export function useNode(path, fallback) {
  const [v, setV] = useState(fallback);
  useEffect(() => {
    if (!path) return undefined;
    const off = onValue(ref(db, path), (snap) => setV(snap.exists() ? snap.val() : fallback), () => {});
    return () => { try { off(); } catch (e) { /* تجاهل */ } };
  }, [path]);
  return v;
}

export function useNodeReady(path, fallback) {
  const [state, setState] = useState([fallback, false]);
  useEffect(() => {
    if (!path) return undefined;
    const off = onValue(
      ref(db, path),
      (snap) => setState([snap.exists() ? snap.val() : fallback, true]),
      () => setState([fallback, true])
    );
    return () => { try { off(); } catch (e) { /* تجاهل */ } };
  }, [path]);
  return state;
}

export function useLiveNode(path, fallback) { return useNode(path, fallback); }

export function useSyncedNode(path, version, fallback) { return useNode(path, fallback); }
