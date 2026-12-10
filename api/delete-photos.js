// مسح صور منتج من Cloudinary (Vercel Serverless — مجاني).
// آمن لو متغيرات Cloudinary مش متظبطة: بيرجّع { skipped: true } ومفيش حاجة بتتمسح ولا بتفشل.
// متغيرات البيئة (اختيارية) على Vercel:
//   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
// وبنفس متغيرات send-push للتحقق من الأدمن: FIREBASE_SERVICE_ACCOUNT + ADMIN_EMAIL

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

export default async function handler(req, res) {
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

  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !key || !secret) return res.json({ skipped: true, deleted: 0, note: 'مسح الصور من Cloudinary مش متفعّل (المتغيرات ناقصة)' });

  // بيقبل شكلين: publicIds (صور، الشكل القديم) أو items [{publicId, type}] لأنواع تانية زي الفيديو
  const body = req.body || {};
  const raw = Array.isArray(body.items) && body.items.length
    ? body.items.map((x) => ({ publicId: String((x && x.publicId) || ''), type: String((x && x.type) || 'image') }))
    : (Array.isArray(body.publicIds) ? body.publicIds : []).map((x) => ({ publicId: String(x), type: 'image' }));
  const TYPES = ['image', 'video', 'raw'];
  const items = raw
    .filter((x) => /^[\w\-./]{1,200}$/.test(x.publicId) && TYPES.includes(x.type))
    .slice(0, 20);
  let deleted = 0;
  const failed = [];
  for (const it of items) {
    try {
      const ts = Math.floor(Date.now() / 1000);
      const signature = crypto.createHash('sha1').update(`public_id=${it.publicId}&timestamp=${ts}${secret}`).digest('hex');
      const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${it.type}/destroy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ public_id: it.publicId, timestamp: String(ts), api_key: key, signature }),
      });
      const d = await r.json().catch(() => ({}));
      if (d.result === 'ok') deleted += 1;
      else failed.push({ publicId: it.publicId, result: d.result || `http ${r.status}` });
    } catch (e) { failed.push({ publicId: it.publicId, result: 'error' }); }
  }
  return res.json({ deleted, requested: items.length, failed });
}
