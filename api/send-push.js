// فانكشن إرسال إشعارات العروض (Vercel Serverless — مجاني على الخطة المجانية).
// سر الخدمة (Service Account) محفوظ في متغير بيئة على Vercel باسم FIREBASE_SERVICE_ACCOUNT —
// مش موجود في الكود ولا بيتبعت للمتصفح.
//
// متغيرات البيئة المطلوبة على Vercel:
//   FIREBASE_SERVICE_ACCOUNT  — محتوى ملف JSON بتاع Service Account كامل
//   ADMIN_EMAIL               — إيميل الأدمن (نفس المسموح له في قواعد قاعدة البيانات)
//   FIREBASE_DATABASE_URL     — (اختياري) رابط قاعدة البيانات، الافتراضي بيتاشتق من project_id

import crypto from 'node:crypto';

const b64url = (buf) => Buffer.from(buf).toString('base64url');

// إنشاء Access Token من Service Account (JWT RS256 → OAuth2 token endpoint)
async function getAccessToken(sa, scopes) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: scopes.join(' '),
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const assertion = `${header}.${claim}.${signer.sign(sa.private_key, 'base64url')}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error('token-failed');
  return data.access_token;
}

// التحقق من هوية الأدمن: التوكن اللي جاي من اللوحة لازم يكون Firebase ID Token صحيح بتاع الإيميل المسموح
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
  if (!sa || !sa.client_email || !sa.private_key) return res.status(500).json({ error: 'الخدمة مش متظبطة: متغير FIREBASE_SERVICE_ACCOUNT ناقص على Vercel' });
  if (!adminEmail) return res.status(500).json({ error: 'الخدمة مش متظبطة: متغير ADMIN_EMAIL ناقص على Vercel' });

  const auth = req.headers.authorization || '';
  const idToken = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  try {
    if (!(await verifyAdmin(idToken, sa.project_id, adminEmail))) {
      return res.status(401).json({ error: 'غير مصرح — سجل دخولك من اللوحة تاني' });
    }
  } catch (e) {
    return res.status(401).json({ error: 'غير مصرح — سجل دخولك من اللوحة تاني' });
  }

  const { title, body, test, action, key: removeKey, dest } = req.body || {};
  const safeDest = /^(tab|cat|offer):[^\s]{0,60}$/.test(String(dest || '')) ? String(dest) : '';
  const isList = action === 'list';
  const isRemove = action === 'remove';
  if (!isList && !isRemove && (!title || !body)) return res.status(400).json({ error: 'العنوان والنص مطلوبين' });
  const finalTitle = test ? `[تجربة] ${title}` : title;

  let accessToken;
  try {
    accessToken = await getAccessToken(sa, [
      'https://www.googleapis.com/auth/firebase.messaging',
      'https://www.googleapis.com/auth/firebase.database',
      'https://www.googleapis.com/auth/userinfo.email',
    ]);
  } catch (e) {
    return res.status(500).json({ error: 'مش قادر أوصل لخدمة الإشعارات — اتأكد من مفتاح الخدمة' });
  }

  const dbUrl = (process.env.FIREBASE_DATABASE_URL || `https://${sa.project_id}-default-rtdb.firebaseio.com`).replace(/\/$/, '');
  if (isRemove) {
    if (!removeKey || /[.#$\[\]/]/.test(String(removeKey))) return res.status(400).json({ error: 'مفتاح غير صالح' });
    await fetch(`${dbUrl}/pushTokens/${encodeURIComponent(String(removeKey))}.json?access_token=${encodeURIComponent(accessToken)}`, { method: 'DELETE' });
    return res.json({ removed: 1 });
  }
  const tokensRes = await fetch(`${dbUrl}/pushTokens.json?access_token=${encodeURIComponent(accessToken)}`);
  const tokensObj = (await tokensRes.json()) || {};
  const allRaw = Object.entries(tokensObj).filter(([, v]) => v && v.token);
  if (allRaw.length === 0) return res.json({ sent: 0, pruned: 0, devices: 0, list: [], note: 'مفيش أجهزة مسجلة لسه' });

  let sent = 0;
  let pruned = 0;
  const delKey = (k) => fetch(`${dbUrl}/pushTokens/${encodeURIComponent(k)}.json?access_token=${encodeURIComponent(accessToken)}`, { method: 'DELETE' });

  // نفس التوكن متسجل تحت أكتر من مفتاح (النسخة القديمة كانت بتحفظ بمفتاح من التوكن) — نخلي واحد بس
  const byToken = new Map();
  for (const e of allRaw) {
    const cur = byToken.get(e[1].token);
    if (!cur || (e[1].updatedAt || 0) > (cur[1].updatedAt || 0)) {
      if (cur) { await delKey(cur[0]); pruned += 1; }
      byToken.set(e[1].token, e);
    } else { await delKey(e[0]); pruned += 1; }
  }
  const all = [...byToken.values()];

  // جهاز واحد = توكن واحد: لو نفس العميل (visitorId) عنده كذا توكن (مسح بيانات/إعادة تثبيت)
  // بنخلي الأحدث بس ونمسح القديم — عشان العدد يبقى أجهزة حقيقية ومفيش إشعار مكرر.
  const latest = new Map();
  const loose = [];
  for (const e of all) {
    const vid = e[1].visitorId;
    if (!vid) { loose.push(e); continue; }
    const cur = latest.get(vid);
    if (!cur || (e[1].updatedAt || 0) > (cur[1].updatedAt || 0)) {
      if (cur) { await delKey(cur[0]); pruned += 1; }
      latest.set(vid, e);
    } else {
      await delKey(e[0]);
      pruned += 1;
    }
  }
  const entries = [...latest.values(), ...loose];
  const list = entries.map(([k, v]) => ({ key: k, name: v.name || '', platform: v.platform || '', deviceModel: v.deviceModel || '', updatedAt: v.updatedAt || 0 }));
  if (isList) return res.json({ devices: entries.length, pruned, list });
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

  const failed = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  await Promise.all(entries.map(async ([key, v]) => {
    const payload = {
      message: {
        token: v.token,
        notification: { title: String(finalTitle).slice(0, 65), body: String(body).slice(0, 240) },
        ...(safeDest ? { data: { dest: safeDest } } : {}),
        // الجهاز اللي النت مقفول عليه: جوجل تحتفظ بالإشعار 24 ساعة وتوصله أول ما يرجع
        ttl: '86400s',
        webpush: {
          headers: { Urgency: 'high', TTL: '86400' },
          notification: { dir: 'rtl', lang: 'ar' },
          fcmOptions: { link: 'https://ahmed-pulse.vercel.app/' },
        },
        // الإشعارات الأصلية (تطبيق الأندرويد): قناة عالية الأهمية + ظاهرة على شاشة القفل
        android: {
          ttl: '86400s',
          priority: 'HIGH',
          notification: {
            channel_id: 'offers_v3',
            icon: 'ic_notification_icon',
            color: '#D64F0A',
            visibility: 'PUBLIC',
            notification_priority: 'PRIORITY_MAX',
          },
        },
      },
    };

    let lastCode = '';
    let minimalTried = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const r = await fetch(fcmUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify(payload),
        });
        if (r.ok) { sent += 1; return; }
        const errData = await r.json().catch(() => ({}));
        lastCode = errData?.error?.details?.[0]?.errorCode || errData?.error?.status || ('HTTP_' + r.status);
        // التوكن مات (التطبيق اتمسح مثلًا) — امسحه من القاعدة عشان القايمة تفضل نضيفة
        if (lastCode === 'UNREGISTERED' || r.status === 404) {
          await delKey(key);
          pruned += 1;
          failed.push({ name: v.name || '', platform: v.platform || '', code: lastCode });
          return;
        }
        if (r.status === 429 || r.status >= 500) { await sleep(400 * attempt); continue; }
        // لو فيربيز رفض شكل الرسالة نفسها، جرب نسخة مصغرة مرة واحدة قبل ما تسجلها فشل
        if (lastCode === 'INVALID_ARGUMENT' && !minimalTried) {
          minimalTried = true;
          try {
            const r2 = await fetch(fcmUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
              body: JSON.stringify({ message: { token: v.token, notification: { title: String(finalTitle).slice(0, 65), body: String(body).slice(0, 240) } } }),
            });
            if (r2.ok) { sent += 1; return; }
            const e2 = await r2.json().catch(() => ({}));
            lastCode = (e2?.error?.details?.[0]?.errorCode || e2?.error?.status || lastCode) + '/min';
          } catch (e) { /* تجاهل */ }
        }
        failed.push({ name: v.name || '', platform: v.platform || '', code: lastCode });
        return;
      } catch (e) {
        lastCode = 'NETWORK';
        await sleep(400 * attempt);
      }
    }
    failed.push({ name: v.name || '', platform: v.platform || '', code: lastCode || 'FAILED' });
  }));

  return res.json({ sent, pruned, failed: failed.length, failedList: failed.slice(0, 20), total: entries.length, devices: entries.length, list });
}
