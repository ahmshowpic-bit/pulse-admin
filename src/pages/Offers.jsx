import React, { useMemo, useState } from 'react';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNode } from '../hooks';
import { usePagedNode, bumpStat } from '../lib/feed';
import { safeImage } from '../lib/util';
import DestPicker from '../DestPicker';
import AppOfferPreview from '../appview/AppOfferPreview';
import ImageUploader from '../components/ImageUploader';
import { deletePhotos } from '../lib/upload';

// صفحة الأخبار والعروض: عرض نصي أو عرض بصورة (بانر) في نفس الشرائح
export default function Offers() {
  const settings = useNode('settings', null);
  const { items: offers, loading, error, hasMore, loadMore, reload, upsertLocal, removeLocal } = usePagedNode('offers');
  const countActive = (list) => list.filter((o) => o && o.active !== false).length;

  const empty = { type: 'text', title: '', text: '', badge: '', btnLabel: '', image: '', imagePublicId: '', caption: '', dest: '', hero: false };
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savedPid, setSavedPid] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [previewId, setPreviewId] = useState(''); // معاينة عرض من القايمة

  const canUpload = settings && settings.cloudName && settings.uploadPreset;
  const isImage = form.type === 'image';

  const onUploaded = (up) => {
    setForm((f) => {
      if (f.imagePublicId && f.imagePublicId !== savedPid) deletePhotos([f.imagePublicId]);
      return { ...f, image: up.url, imagePublicId: up.publicId };
    });
    setMsg('اترفعت الصورة ✓');
  };
  const discardUnsaved = () => { if (form.imagePublicId && form.imagePublicId !== savedPid) deletePhotos([form.imagePublicId]); };

  const save = async () => {
    if (isImage && !form.image.trim()) { setErr('ارفع صورة العرض الأول.'); return; }
    if (!isImage && (!form.title.trim() || !form.text.trim())) { setErr('اكتب العنوان والنص.'); return; }
    setErr(''); setBusy(true);
    try {
      const data = {
        type: isImage ? 'image' : 'text',
        title: form.title.trim(), text: form.text.trim(),
        badge: form.badge.trim(), btnLabel: form.btnLabel.trim(),
        image: isImage ? form.image.trim() : '', imagePublicId: isImage ? form.imagePublicId : '',
        caption: isImage ? form.caption.trim() : '',
        dest: form.dest || '', active: true, hero: !!form.hero,
      };
      if (editId) {
        await update(ref(db, `offers/${editId}`), data);
        if (savedPid && savedPid !== data.imagePublicId) deletePhotos([savedPid]);
        upsertLocal(editId, { ...data, createdAt: (offers.find((x) => x.id === editId) || {}).createdAt || Date.now() });
      } else {
        const k = push(ref(db, 'offers')).key;
        await set(ref(db, `offers/${k}`), { ...data, createdAt: Date.now() });
        upsertLocal(k, { ...data, createdAt: Date.now() });
      }
      bumpStat('offersActive', countActive(editId ? offers.map((x) => (x.id === editId ? { ...x, ...data } : x)) : [...offers, data]));
      await set(ref(db, 'settings/versions/offers'), Date.now());
      setForm(empty); setEditId(null); setSavedPid(''); setMsg('اتحفظ ✓ وظهر في التطبيق');
      reload(); // القايمة تتحدث من الداتا نفسها بعد الإضافة
      setTimeout(() => setMsg(''), 3000);
    } catch (ex) { setErr('الحفظ ما تمش.'); }
    setBusy(false);
  };

  const edit = (o) => {
    discardUnsaved();
    setEditId(o.id); setSavedPid(o.imagePublicId || '');
    setForm({
      type: o.type === 'image' ? 'image' : 'text', title: o.title || '', text: o.text || '',
      badge: o.badge || '', btnLabel: o.btnLabel || '', image: o.image || '', imagePublicId: o.imagePublicId || '',
      caption: o.caption || '', dest: o.dest || '', hero: !!o.hero,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggle = async (o) => {
    const next = !(o.active !== false);
    await update(ref(db, `offers/${o.id}`), { active: next });
    upsertLocal(o.id, { ...o, active: next });
    bumpStat('offersActive', countActive(offers.map((x) => (x.id === o.id ? { ...x, active: next } : x))));
    await set(ref(db, 'settings/versions/offers'), Date.now());
  };
  const del = async (id) => {
    if (!window.confirm('تمسح العرض ده؟ صورته (لو فيه) هتتمسح كمان.')) return;
    const target = offers.find((x) => x.id === id);
    await remove(ref(db, `offers/${id}`));
    await removeLocal(id);
    reload(); // القايمة تتحدث بعد المسح
    bumpStat('offersActive', Math.max(0, countActive(offers.filter((o) => o.id !== id))));
    await set(ref(db, 'settings/versions/offers'), Date.now());
    const r = await deletePhotos([target && target.imagePublicId]);
    if (target && target.imagePublicId) setMsg(r && r.deleted ? 'اتمسح العرض والصورة ✓' : 'اتمسح العرض ✓ لكن مسح الصورة من Cloudinary ما تمش');
    setTimeout(() => setMsg(''), 5000);
  };

  return (
    <>
      <div className="pvwrap">
        <div className="formcard">
          <h3>{editId ? 'تعديل عرض' : 'إضافة عرض'}</h3>
          <div className="muted">العروض بتظهر في الشرائح الكبيرة في أول التطبيق، وبتتقلب لوحدها كل 4 ثواني. تقدر تعمل عرض نصي أو عرض بصورة.</div>

          <div>
            <label className="flabel">نوع العرض</label>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button className={`btn small ${isImage ? 'ghost' : ''}`} onClick={() => setForm({ ...form, type: 'text' })}>عرض نصي</button>
              <button className={`btn small ${isImage ? '' : 'ghost'}`} onClick={() => setForm({ ...form, type: 'image' })}>عرض بصورة</button>
            </div>
            <div className="fhint">النصي بنكتبه من هنا. الصورة بترفعها من جهازك، وممكن تحط عليها سطر صغير.</div>
          </div>

          {isImage ? (
            <>
              <div>
                <label className="flabel">صورة العرض (1080×520)</label>
                <div className="row">
                  <input className="finput grow" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="ارفع صورة من جهازك ←" />
                </div>
                <div style={{ marginTop: 8 }}>
                  <ImageUploader cloudName={settings && settings.cloudName} uploadPreset={settings && settings.uploadPreset} outW={1080} outH={520} label="رفع صورة" onUploaded={onUploaded} onMessage={setErr} />
                </div>
                <div className="fhint">مقاس البانر في التطبيق 1080×520 بكسل (نسبة 2:1 تقريبًا). الصورة بتتقص بالمقاس ده تلقائي قبل الرفع.</div>
                {!canUpload && <div className="hint" style={{ marginTop: 6 }}>عشان ترفع صور: حط Cloud Name و Upload Preset في صفحة الإعدادات.</div>}
              </div>
              <div>
                <label className="flabel">سطر على الصورة (اختياري)</label>
                <input className="finput" value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} placeholder="مثال: خصم 20% على الشاشات" maxLength={70} />
                <div className="fhint">بيظهر في شريط غامق تحت الصورة عشان يبان على أي صورة.</div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="flabel">العنوان</label>
                <input className="finput" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="مثال: خصم 20% على الشاشات" />
                <div className="fhint">أول سطر كبير في العرض. خليه قصير وواضح.</div>
              </div>
              <div>
                <label className="flabel">النص</label>
                <textarea className="finput" rows={3} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="خصم 20% على تغيير الشاشات طول الأسبوع" />
                <div className="fhint">سطر أو اتنين توضح العرض: المدة، النسبة، أو الشرط.</div>
              </div>
              <div className="grid2">
                <div>
                  <label className="flabel">الشارة الصغيرة (اختياري)</label>
                  <input className="finput" value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="مثال: عرض الأسبوع" />
                  <div className="fhint">كلمة صغيرة فوق العنوان.</div>
                </div>
                <div>
                  <label className="flabel">كلمة الزر (اختياري)</label>
                  <input className="finput" value={form.btnLabel} onChange={(e) => setForm({ ...form, btnLabel: e.target.value })} placeholder="مثال: اطلب صيانة" />
                  <div className="fhint">الكلام اللي على الزر في العرض.</div>
                </div>
              </div>
            </>
          )}

          <DestPicker value={form.dest} onChange={(v) => setForm({ ...form, dest: v })} label={isImage ? 'لما العميل يدوس على الصورة يروح فين؟' : 'الزر يفتح إيه؟'} />
          <div className="fhint" style={{ marginTop: -6 }}>الصفحة اللي هتفتح للعميل لما يدوس.</div>

          <label style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={form.hero} onChange={(e) => setForm({ ...form, hero: e.target.checked })} />
            يظهر في الشرائح الكبيرة في أول الصفحة
          </label>
          <div className="fhint">تقدر تعلّم أكتر من عرض، نصي أو بصورة، والعميل بيسحب بينهم وبيتقلبوا لوحدهم.</div>

          {err && <div className="errmsg">{err}</div>}
          {msg && <div className="okmsg">{msg}</div>}
          <div className="row">
            <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : editId ? 'حفظ التعديل' : 'إضافة العرض'}</button>
            {editId && <button className="btn ghost" onClick={() => { discardUnsaved(); setEditId(null); setSavedPid(''); setForm(empty); }}>إلغاء</button>}
          </div>
        </div>
        <AppOfferPreview form={form} />
      </div>

      <div className="sectiontitle" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span>العروض ({offers.length})</span>
        <button className="btn small ghost" onClick={reload} disabled={loading} style={{ marginInlineStart: 'auto' }}>{loading ? 'بيحدّث…' : '↻ تحديث'}</button>
      </div>
      {error && (
        <div className="errmsg" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="grow">{error}</span>
          <button className="btn small ghost" onClick={reload}>حاول تاني</button>
        </div>
      )}
      {!error && !loading && offers.length === 0 && <div className="empty">مفيش عروض لسه</div>}
      {offers.map((o) => (
        <div key={o.id} className="card">
          <div className="row">
            {o.type === 'image' && safeImage(o.image) ? <div className="prodthumb" style={{ backgroundImage: `url(${safeImage(o.image)})`, width: 86, borderRadius: 10 }} /> : null}
            <div className="grow">
              <h4>{o.title || (o.type === 'image' ? 'عرض بصورة' : 'عرض')} {o.hero && <span className="catbadge">في الشرائح</span>}</h4>
              <div className="muted" style={{ marginTop: 3 }}>{o.caption || o.text}</div>
            </div>
            <span className={`stchip ${o.active !== false ? 'done' : 'new'}`}>{o.active !== false ? 'ظاهر' : 'مخفي'}</span>
            <button className="btn small ghost" onClick={() => setPreviewId((v) => (v === o.id ? '' : o.id))}>{previewId === o.id ? 'قفل المعاينة' : 'معاينة'}</button>
            <button className="btn small ghost" onClick={() => toggle(o)}>{o.active !== false ? 'إخفاء' : 'إظهار'}</button>
            <button className="btn small ghost" onClick={() => edit(o)}>تعديل</button>
            <button className="btn small danger" onClick={() => del(o.id)}>مسح</button>
          </div>
          {previewId === o.id && (
            <div className="rowprev"><AppOfferPreview form={o} compact /></div>
          )}
        </div>
      ))}
      {hasMore && offers.length > 0 && <button className="more" onClick={loadMore}>عرض المزيد <span>(١٠ كل مرة)</span></button>}
    </>
  );
}
