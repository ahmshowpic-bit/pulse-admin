// توقيع رفع الصور/الفيديو على Cloudinary (Vercel Serverless — مجاني، مفيش Cloud Functions).
// الفكرة: اللوحة بتطلب توقيع بعد ما تدخل بجوجل، والسيرفر بيتأكد من توكن Firebase بتاعها
// وبعدين يرجّع api_key + timestamp + signature. الـ API Secret عمره ما بيوصل للمتصفح،
// ومفيش Unsigned Upload Preset مكشوف في أي مكان.
// متغيرات البيئة على Vercel:
//   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
//   FIREBASE_SERVICE_ACCOUNT (نفس اللي في send-push/delete-photos), ADMIN_EMAIL
//   CLOUDINARY_FOLDER (اختياري: فولدر ثابت للرفع)
// GET بيرجّع { ready } بس (بدون أي قيم) — عشان نتأكد إن المتغيرات متظبطة من غير ما نرفع حاجة.

import crypto from 'node:crypto';

let cachedCerts = { keys: null, at: 0 };

async function verifyAdmin(idToken, projectId, adminEmail) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) return false;
  const [h, p, sig] = parts;
  const header = JSON.parse(Buffer.from(h, 'base64url').toString());
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) return false;
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return false;
  if (!payload.exp || payload.exp < now) return false;
  if (payload.email !== adminEmail) return false;
  if (!cachedCerts.keys || now - cachedCerts.at > 3000) {
    const res = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
    cachedCerts = { keys: await res.json(), at: now };
  }
  const pem = cachedCerts.keys[header.kid];
  if (!pem) return false;
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${h}.${p}`);
  return verifier.verify(pem, sig, 'base64url');
}

const cloudCfg = () => ({
  cloud: process.env.CLOUDINARY_CLOUD_NAME || '',
  key: process.env.CLOUDINARY_API_KEY || '',
  secret: process.env.CLOUDINARY_API_SECRET || '',
});

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // فحص جاهزية: بوليان بس، مفيش أي قيم ولا أسماء.
  if (req.method === 'GET') {
    const c = cloudCfg();
    const ready = !!(c.cloud && c.key && c.secret);
    return res.status(ready ? 200 : 503).json({ ready });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  let sa;
  try { sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || ''); } catch (e) { sa = null; }
  const adminEmail = process.env.ADMIN_EMAIL || '';
  if (!sa || !sa.project_id || !adminEmail) return res.status(500).json({ error: 'الخدمة مش متظبطة' });

  const auth = req.headers.authorization || '';
  const idToken = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  try {
    if (!(await verifyAdmin(idToken, sa.project_id, adminEmail))) return res.status(401).json({ error: 'غير مصرح' });
  } catch (e) { return res.status(401).json({ error: 'غير مصرح' }); }

  const { cloud, key, secret } = cloudCfg();
  if (!cloud || !key || !secret) return res.status(503).json({ skipped: true, note: 'متغيرات Cloudinary ناقصة على السيرفر' });

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = process.env.CLOUDINARY_FOLDER || '';
  // بنوقّع timestamp + folder بس (ترتيب أبجدي مطلوب في Cloudinary)،
  // والمتصفح لازم يبعت نفس البارامترين دول بالظبط + api_key + الملف.
  const params = { timestamp };
  if (folder) params.folder = folder;
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  const signature = crypto.createHash('sha1').update(toSign + secret).digest('hex');

  return res.json({ cloudName: cloud, apiKey: key, timestamp, signature, folder });
}
