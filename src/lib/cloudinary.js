import { useEffect, useState } from 'react';
import { db, ref, onValue } from '../firebase';
export const CLOUD_PATH = 'adminConfig/cloudinary';
export function useNodeSafe(path, initial) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const unsub = onValue(ref(db, path), snap => setValue(snap.exists() ? snap.val() : initial), () => setValue(initial));
    return () => unsub();
  }, [path]);
  return value;
}
export function useCloudinary() {
  const cfg = useNodeSafe(CLOUD_PATH, null);
  const legacy = useNodeSafe('settings', null);
  const cloudName = cfg && cfg.cloudName || legacy && legacy.cloudName || '';
  return {
    cloudName,
    loaded: !!(cfg || legacy)
  };
}
