import React, { useEffect, useState } from 'react';
import { auth, db, ref, push, set, serverTimestamp } from '../firebase';
import DestPicker from '../DestPicker';
import { PushPreview } from '../Preview';

// صفحة إشعارات العروض: تبعت Push Notification لكل عملاء التطبيق اللي فعّلوا الجرس.
// الإرسال بيتم من فانكشن سيرفر على نفس مشروع Vercel (/api/send-push) —
// سر الخدمة (Service Account) محفوظ في متغيرات البيئة على Vercel، مش في الكود.
export default function Push() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [dest, setDest] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [devices, setDevices] = useState(null); // null = لسه بيحمّل
  const call = async (payload) => {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch('/api/send-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'فشل الطلب');
    return data;
  };
  // قراءة واحدة عند فتح الصفحة (من غير تحديث تلقائي)، ومعاها تنضيف التكرار
  const loadDevices = async () => {
    try { const d = await call({ action: 'list' }); setDevices(d.list || []); } catch (e) { setDevices([]); }
  };
  useEffect(() => { loadDevices(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const removeDevice = async (d) => {
    if (!window.confirm(`تمسح الجهاز ده؟ (${d.name || 'بدون اسم'})`)) return;
    try { await call({ action: 'remove', key: d.key }); setDevices((x) => (x || []).filter((i) => i.key !== d.key)); } catch (e) { setErr(e.message); }
  };
  const when = (ts) => { try { return ts ? new Date(ts).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—'; } catch (e) { return '—'; } };

  const send = async (isTest) => {
    if (!title.trim() || !body.trim()) { setErr('اكتب العنوان والنص الأول.'); return; }
    setBusy(true); setMsg(''); setErr('');
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/send-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ title: title.trim(), body: body.trim(), test: !!isTest, dest }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'فشل الإرسال');
      setMsg(isTest
        ? `الإشعار التجريبي اتبعت ✓ (وصل لـ ${data.sent ?? 0} جهاز، اتحذف ${data.pruned ?? 0} توكن قديم)`
        : `الإشعار اتبعت ✓ وصل لـ ${data.sent ?? 0} جهاز${data.pruned ? ` (اتحذف ${data.pruned} توكن قديم)` : ''}`);
      if (Array.isArray(data.list)) setDevices(data.list);
      // نفس الإشعار بيتسجل في قايمة إشعارات التطبيق (الجرس + عداد غير المقروء) — مش في التجريبي
      if (!isTest) {
        try {
          const nid = push(ref(db, 'notifications')).key;
          await set(ref(db, `notifications/${nid}`), {
            title: title.trim(), body: body.trim(), dest: dest || '', createdAt: serverTimestamp(),
          });
        } catch (e) { /* الإرسال تم خلاص؛ لو تسجيل القايمة فشل مش مشكلة الإرسال */ }
        setTitle(''); setBody('');
      }
    } catch (e) {
      setErr(e.message === 'فشل الإرسال' ? e.message : `حصل خطأ: ${e.message}`);
    }
    setBusy(false);
  };

  return (
    <>
      <div className="pvwrap">
        <div className="formcard">
          <h3>إشعار عرض للعملاء</h3>
          <div className="muted">الإشعار بيوصل لكل عميل فعّل الجرس في التطبيق — حتى لو التطبيق مقفول.</div>
          <div>
            <label className="flabel">عنوان الإشعار</label>
            <input className="finput" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: خصم 20% على الشاشات" maxLength={65} />
            <div className="fhint">السطر العريض في الإشعار. خليه قصير — لحد 65 حرف.</div>
          </div>
          <div>
            <label className="flabel">نص الإشعار</label>
            <textarea className="finput" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="مثال: العرض شغال طول الأسبوع في الفرع — اطلب من التطبيق" maxLength={240} />
            <div className="fhint">التفاصيل تحت العنوان: العرض إيه ولي امتى. لحد 240 حرف.</div>
          </div>
          <DestPicker value={dest} onChange={setDest} />
          <div className="fhint" style={{ marginTop: -6 }}>الصفحة اللي هتفتح في التطبيق لما العميل يدوس على الإشعار.</div>
          {msg && <div className="okmsg">{msg}</div>}
          {err && <div className="errmsg">{err}</div>}
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => send(false)} disabled={busy}>{busy ? 'جاري الإرسال…' : 'إرسال لكل العملاء'}</button>
            <button className="btn ghost" onClick={() => send(true)} disabled={busy}>{busy ? '…' : 'إرسال تجريبي'}</button>
          </div>
          <div className="fhint">التجريبي بيوصل بنص مسبوق بـ [تجربة] — جربه على موبايلك الأول.</div>
        </div>
        <PushPreview title={title} body={body} dest={dest} />
      </div>

      <div className="formcard">
        <h3>الأجهزة المسجلة {devices ? <span className="count">({devices.length})</span> : ''}</h3>
        <div className="muted">كل تثبيت للتطبيق بيتحسب جهاز واحد. لو لقيت جهاز قديم أو مكرر لنفس العميل امسحه، والتطبيق بيسجل نفسه تاني لوحده لو لسه شغال.</div>
        {devices === null && <div className="muted">بيحمّل…</div>}
        {devices && devices.length === 0 && <div className="muted">مفيش أجهزة مسجلة.</div>}
        {(devices || []).map((d) => (
          <div key={d.key} className="row" style={{ gap: 10, alignItems: 'center' }}>
            <span style={{ flex: 1 }}><bdi>{d.name || 'بدون اسم'}</bdi> — {d.platform === 'android-native' ? 'تطبيق أندرويد' : 'ويب'} — آخر تسجيل {when(d.updatedAt)}</span>
            <span className="catbadge" dir="ltr" title="موديل الجهاز">{d.deviceModel || '—'}</span>
            <button className="btn small danger" onClick={() => removeDevice(d)}>مسح</button>
          </div>
        ))}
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
