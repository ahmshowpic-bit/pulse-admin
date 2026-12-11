// رفع الصور والفيديو على Cloudinary برفع موقّع (signed upload).
// التوقيع بييجي من /api/cloudinary-sign بعد التحقق من توكن الأدمن،
// والـAPI Secret بيقعد على السيرفر بس — مفيش Unsigned Upload Preset مكشوف في الإعدادات.
import { auth } from '../firebase';

export const MAX_BYTES = 10 * 1024 * 1024; // أقصى حجم للصورة الأصلية: ١٠ ميجا

// كاش قصير للتوقيع (Cloudinary بيسمح بالتوقيع لوقت طويل، بس بنجدده كل ٤٥ ثانية).
let signCache = { at: 0, data: null };
const SIGN_TTL = 45000;

export async function getSign(force) {
  const now = Date.now();
  if (!force && signCache.data && now - signCache.at < SIGN_TTL) return signCache.data;
  const user = auth && auth.currentUser;
  if (!user) throw new Error('سجل دخولك من اللوحة الأول عشان تقدر ترفع.');
  let idToken = '';
  try { idToken = await user.getIdToken(); } catch (e) { idToken = ''; }
  if (!idToken) throw new Error('الجلسة انتهت — سجل دخولك تاني.');
  let out = null;
  let status = 0;
  try {
    const res = await fetch('/api/cloudinary-sign', { method: 'POST', headers: { Authorization: `Bearer ${idToken}` } });
    status = res.status;
    out = await res.json().catch(() => null);
  } catch (e) { throw new Error('مش قادر أوصل للسيرفر — اتأكد من النت.'); }
  if (!out || !out.signature) {
    const e = new Error((out && (out.note || out.error)) || `توقيع الرفع مش متاح (${status})`);
    e.signFailed = true;
    throw e;
  }
  signCache = { at: now, data: out };
  return out;
}

export function resetSign() { signCache = { at: 0, data: null }; }

// رفع واحد عبر XHR (نسبة تقدم حقيقية + إمكانية الإلغاء).
function xhrUpload(resource, blob, filename, sign, onProgress, handle, timeout) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', blob, filename || (resource === 'video' ? 'video.mp4' : 'image.jpg'));
    fd.append('api_key', sign.apiKey);
    fd.append('timestamp', String(sign.timestamp));
    fd.append('signature', sign.signature);
    if (sign.folder) fd.append('folder', sign.folder);
    const xhr = new XMLHttpRequest();
    if (handle) handle.abort = () => { try { xhr.abort(); } catch (e) { /* تجاهل */ } };
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(sign.cloudName)}/${resource}/upload`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)), e.loaded, e.total);
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch (e) { /* تجاهل */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
        if (onProgress) onProgress(100, blob.size, blob.size);
        resolve(data);
      } else {
        const err = new Error((data.error && data.error.message) || `upload failed ${xhr.status}`);
        err.status = xhr.status;
        reject(err);
      }
    };
    xhr.onerror = () => reject(new Error('الشبكة قطعت الرفع'));
    xhr.onabort = () => { const e = new Error('aborted'); e.aborted = true; reject(e); };
    xhr.ontimeout = () => reject(new Error('الرفع خد وقت أطول من المسموح'));
    xhr.timeout = timeout;
    xhr.send(fd);
  });
}

// لو التوقيع قديم أو مرفوض (401/403) بنجدده ونحاول مرة واحدة بس.
async function uploadSigned(resource, blob, filename, onProgress, handle, timeout) {
  let sign = await getSign();
  try {
    return await xhrUpload(resource, blob, filename, sign, onProgress, handle, timeout);
  } catch (e) {
    if (e && (e.status === 401 || e.status === 403) && !e.aborted) {
      sign = await getSign(true);
      return await xhrUpload(resource, blob, filename, sign, onProgress, handle, timeout);
    }
    throw e;
  }
}

// يرفع Blob/File ويرجّع { url, publicId }. onProgress(0..100) و handle.abort() للإلغاء.
export async function uploadWithProgress(blob, onProgress, handle, filename) {
  const data = await uploadSigned('image', blob, filename, onProgress, handle, 120000);
  return { url: data.secure_url, publicId: data.public_id || '' };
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

// رفع الفيديو (mp4/webm) برفع موقّع. بيرجّع الحجم والأبعاد والمدة من Cloudinary نفسها.
export async function uploadVideoWithProgress(file, onProgress, handle, filename) {
  const data = await uploadSigned('video', file, filename || file.name || 'anime.mp4', onProgress, handle, 300000);
  return {
    url: data.secure_url,
    publicId: data.public_id || '',
    bytes: Number(data.bytes) || file.size,
    width: Number(data.width) || 0,
    height: Number(data.height) || 0,
    durationMs: Math.round((Number(data.duration) || 0) * 1000),
    format: String(data.format || '').toLowerCase(),
  };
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
