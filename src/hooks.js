// هوك بسيط لقراءة عقدة مباشرة من قاعدة البيانات
import { useEffect, useState } from 'react';
import { db, ref, onValue } from './firebase';

export function useNode(path, initial) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const unsub = onValue(ref(db, path), (snap) => {
      setValue(snap.exists() ? snap.val() : initial);
    });
    return () => unsub();
  }, [path]);
  return value;
}
