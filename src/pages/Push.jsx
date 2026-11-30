import React, { useState } from 'react';
import { auth } from '../firebase';

// صفحة إشعارات العروض: تبعت Push Notification لكل عملاء التطبيق اللي فعّلوا الجرس.
// الإرسال بيتم من فانكشن سيرفر على نفس مشروع Vercel (/api/send-push) —
// سر الخدمة (Service Account) محفوظ في متغيرات البيئة على Vercel، مش في الكود.
export default function Push() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const send = async (isTest) => {
    if (!title.trim() || !body.trim()) { setErr('اكتب العنوان والنص الأول.'); return; }
    setBusy(true); setMsg(''); setErr('');
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/send-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ title: title.trim(), body: body.trim(), test: !!isTest }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'فشل الإرسال');
      setMsg(isTest
        ? `الإشعار التجريبي اتبعت ✓ (وصل لـ ${data.sent ?? 0} جهاز، اتحذف ${data.pruned ?? 0} توكن قديم)`
        : `الإشعار اتبعت ✓ وصل لـ ${data.sent ?? 0} جهاز${data.pruned ? ` (اتحذف ${data.pruned} توكن قديم)` : ''}`);
      if (!isTest) { setTitle(''); setBody(''); }
    } catch (e) {
      setErr(e.message === 'فشل الإرسال' ? e.message : `حصل خطأ: ${e.message}`);
    }
    setBusy(false);
  };

  return (
    <>
      <div className="formcard">
        <h3>إشعار عرض للعملاء</h3>
        <div className="muted">الإشعار بيوصل لكل عميل فعّل الجرس في التطبيق — حتى لو التطبيق مقفول.</div>
        <div>
          <label className="flabel">عنوان الإشعار</label>
          <input className="finput" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: خصم 20% على الشاشات" maxLength={65} />
        </div>
        <div>
          <label className="flabel">نص الإشعار</label>
          <textarea className="finput" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="مثال: العرض شغال طول الأسبوع في الفرع — اطلب من التطبيق" maxLength={240} />
        </div>
        {msg && <div className="okmsg">{msg}</div>}
        {err && <div className="errmsg">{err}</div>}
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => send(false)} disabled={busy}>{busy ? 'جاري الإرسال…' : 'إرسال لكل العملاء'}</button>
          <button className="btn ghost" onClick={() => send(true)} disabled={busy}>{busy ? '…' : 'إرسال تجريبي'}</button>
        </div>
      </div>

      <div className="hint">
        أول مرة بس (مرة واحدة): ١) من كونسول Firebase ← Project settings ← Cloud Messaging ← Web Push certificates ← اعمل Key pair وانسخه في صفحة الإعدادات هنا (خانة VAPID Key).
        ٢) من Project settings ← Service accounts ← Generate new private key، وحط محتوى الملف في Vercel ← Settings ← Environment Variables باسم FIREBASE_SERVICE_ACCOUNT.
        ٣) زوّد متغير ADMIN_EMAIL بإيميلك. التفاصيل بالخطوات في ملف PUSH-SETUP.md.
        <br />الإشعار التجريبي بيوصل بنص مسبوق بـ [تجربة] عشان تتأكد إن كل حاجة شغالة قبل ما تبعت للعملاء.
      </div>
    </>
  );
}
