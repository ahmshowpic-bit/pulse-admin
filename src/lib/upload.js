// رفع الصور على Cloudinary (unsigned preset) مع نسبة تقدم حقيقية + مسح الصور عبر فانكشن السيرفر.
import { auth } from '../firebase';

export const MAX_BYTES = 10 * 1024 * 1024; // أقصى حجم للصورة الأصلية: ١٠ ميجا

// يرفع Blob/File ويرجّع { url, publicId }. onProgress(0..100) و signal.abort() للإلغاء.
export function uploadWithProgress(blob, cloudName, uploadPreset, onProgress, handle, filename) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', blob, filename || 'image.jpg');
    fd.append('upload_preset', uploadPreset);
    const xhr = new XMLHttpRequest();
    if (handle) handle.abort = () => { try { xhr.abort(); } catch (e) { /* تجاهل */ } };
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)), e.loaded, e.total);
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch (e) { /* تجاهل */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
        if (onProgress) onProgress(100, blob.size, blob.size);
        resolve({ url: data.secure_url, publicId: data.public_id || '' });
      } else reject(new Error((data.error && data.error.message) || `upload failed ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error('network'));
    xhr.onabort = () => { const e = new Error('aborted'); e.aborted = true; reject(e); };
    xhr.ontimeout = () => reject(new Error('timeout'));
    xhr.timeout = 120000;
    xhr.send(fd);
  });
}

// نسخة التشغيل: سقف 1080p. لو الفيديو أعلى من كده بنعمل نسخة 1080p H.264 بجودة عالية (q_auto:good)
// والأصل بيفضل عندنا في Cloudinary للاستبدال. لو الفيديو 1080p أو أقل بنشغّل الأصل زي ما هو.
export function playableUrl(url, w, h) {
  const u = String(url || '');
  if (!u) return '';
  if (!/res\.cloudinary\.com/.test(u) || !u.includes('/video/upload/')) return u;
  const over = Number(w) > 1920 || Number(h) > 1080;
  if (!over) return u;
  return u.replace('/video/upload/', '/video/upload/c_limit,w_1920,h_1080,q_auto:good,vc_h264/');
}

// بوستر الفيديو: صورة من الفريم عند ~١ ثانية (Cloudinary: so_1,w_800 + امتداد .jpg)
// بتظهر في القايمة وفي مكان المعاينة قبل التشغيل، عشان الفيديو ما يبانش «باظ» وهو واقف على فريم غامق.
export function posterUrlOf(src, publicId) {
  const u = String(src || '');
  if (!u) return '';
  if (!/res\.cloudinary\.com/.test(u) || !u.includes('/video/upload/')) return '';
  if (publicId) {
    const m = /res\.cloudinary\.com\/([^/]+)\//.exec(u);
    const cloud = m ? m[1] : '';
    if (cloud) return `https://res.cloudinary.com/${cloud}/video/upload/so_1,w_800/${publicId}.jpg`;
  }
  return u.replace('/video/upload/', '/video/upload/so_1,w_800/').replace(/\.(mp4|webm|mov)(\?.*)?$/i, '.jpg');
}

// رفع الفيديو (mp4/webm) بنفس الـunsigned preset. بيرجّع الحجم والأبعاد والمدة من Cloudinary نفسها.
export function uploadVideoWithProgress(file, cloudName, uploadPreset, onProgress, handle, filename) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', file, filename || file.name || 'anime.mp4');
    fd.append('upload_preset', uploadPreset);
    const xhr = new XMLHttpRequest();
    if (handle) handle.abort = () => { try { xhr.abort(); } catch (e) { /* تجاهل */ } };
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/video/upload`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)), e.loaded, e.total);
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch (e) { /* تجاهل */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
        if (onProgress) onProgress(100, file.size, file.size);
        resolve({
          url: data.secure_url,
          publicId: data.public_id || '',
          bytes: Number(data.bytes) || file.size,
          width: Number(data.width) || 0,
          height: Number(data.height) || 0,
          durationMs: Math.round((Number(data.duration) || 0) * 1000),
          format: String(data.format || '').toLowerCase(),
        });
      } else reject(new Error((data.error && data.error.message) || `upload failed ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error('الشبكة قطعت الرفع'));
    xhr.onabort = () => { const e = new Error('aborted'); e.aborted = true; reject(e); };
    xhr.ontimeout = () => reject(new Error('الرفع خد وقت أطول من المسموح'));
    xhr.timeout = 300000;
    xhr.send(fd);
  });
}

// مسح الصور من Cloudinary عن طريق فانكشن السيرفر. لو السر مش متظبط بترجع skipped.
export async function deletePhotos(publicIds) {
  const ids = (publicIds || []).filter(Boolean);
  if (!ids.length) return { skipped: true, none: true };
  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch('/api/delete-photos', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ publicIds: ids }) });
    const out = await res.json().catch(() => ({ failed: true }));
    return res.ok ? out : { failed: true, status: res.status, ...out };
  } catch (e) { return { failed: true }; }
}
