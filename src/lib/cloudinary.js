// إعدادات Cloudinary بقت في adminConfig/cloudinary (مقروءة للأدمن بس).
// بنقرا القديم من settings كـ fallback عشان الرفع ما يقفش في الفترة بين نشر الكود ونشر القواعد.
import { useEffect, useState } from 'react';
import { db, ref, onValue } from '../firebase';

export const CLOUD_PATH = 'adminConfig/cloudinary';

// نسخة آمنة من useNode: لو القراءة مرفوضة (القواعد لسه قديمة) بترجع القيمة الابتدائية
// من غير ما تطلع إيرور في الكونسول.
export function useNodeSafe(path, initial) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const unsub = onValue(ref(db, path), (snap) => setValue(snap.exists() ? snap.val() : initial), () => setValue(initial));
    return () => unsub();
  }, [path]);
  return value;
}

export function useCloudinary() {
  const cfg = useNodeSafe(CLOUD_PATH, null);
  const legacy = useNodeSafe('settings', null);
  const cloudName = (cfg && cfg.cloudName) || (legacy && legacy.cloudName) || '';
  const uploadPreset = (cfg && cfg.uploadPreset) || (legacy && legacy.uploadPreset) || '';
  return { cloudName, uploadPreset, loaded: !!(cfg || legacy) };
}
