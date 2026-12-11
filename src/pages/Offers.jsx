import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { db, ref, push, set, update, remove, get } from '../firebase';
import { useNode } from '../hooks';
import { bumpStat } from '../lib/feed';
import { useRestList } from '../lib/rest';
import { safeImage } from '../lib/util';
import { offerToMarkdown, importOffer, downloadText, safeFileName } from '../lib/portable';
import DestPicker from '../DestPicker';
import ImageUploader from '../components/ImageUploader';
import '../offers-editor.css';
import { deletePhotos } from '../lib/upload';
export default function Offers() {
  const settings = useNode('settings', null);
  const {
    items: offers,
    loading,
    error,
    reload,
    upsertLocal,
    removeLocal
  } = useRestList('offers');
  const {
    items: products
  } = useRestList('products');
  const countActive = list => list.filter(o => o && o.active !== false).length;
  const empty = {
    type: 'text',
    title: '',
    text: '',
    badge: '',
    btnLabel: '',
    image: '',
    imagePublicId: '',
    caption: '',
    dest: '',
    hero: false,
    appBg: false,
    bgOverlayColor: '#0F1419',
    bgOverlayOpacity: 0,
    bgTextColor: 'dark'
  };
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savedPid, setSavedPid] = useState('');
  const [needSave, setNeedSave] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [previewImage, setPreviewImage] = useState('');
  const [bgW, setBgW] = useState(390);
  const dropPhoto = (pid, exceptId) => {
    if (!pid) return;
    if ((offers || []).some(x => x.imagePublicId === pid && x.id !== exceptId)) return;
    deletePhotos([pid]);
  };
  const canUpload = settings && settings.cloudName;
  const isImage = form.type === 'image';
  const onUploaded = up => {
    setForm(f => {
      if (f.imagePublicId && f.imagePublicId !== savedPid) dropPhoto(f.imagePublicId, editId);
      return {
        ...f,
        image: up.url,
        imagePublicId: up.publicId
      };
    });
    setPreviewImage('');
    setNeedSave(true);
    setMsg('اترفعت الصورة ✓ — اضغط «إضافة العرض» تحت عشان يتحفظ');
  };
  const discardUnsaved = () => {
    if (form.imagePublicId && form.imagePublicId !== savedPid) dropPhoto(form.imagePublicId, editId);
  };
  const fileRef = useRef(null);
  const doExport = () => {
    setErr('');
    try {
      const md = offerToMarkdown(form);
      if (!downloadText(`offer-${safeFileName(form.title || form.type)}.md`, md)) throw new Error('download');
      setMsg('الملف اتنزّل ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) {
      setErr(`التصدير ما تمش: ${e && e.message ? e.message : 'اتأكد من الحقول الأول'}`);
    }
  };
  const onImportFile = async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    if (f.size > 300 * 1024) {
      setErr('الملف كبير أوي (أقصى 300 كيلوبايت).');
      return;
    }
    let text = '';
    try {
      text = await f.text();
    } catch (err) {
      setErr('ما قدرناش نقرا الملف.');
      return;
    }
    const r = importOffer(text);
    if (!r.ok) {
      setErr(`الملف مرفوض: ${r.error}`);
      return;
    }
    setEditId(null);
    setSavedPid('');
    setPreviewImage('');
    setForm({
      ...empty,
      ...r.value,
      active: true
    });
    setMsg('الملف اتقرأ ✓ — دي مسودة جديدة مش منشورة، راجعها وبعدين احفظ.');
    setTimeout(() => setMsg(''), 5000);
  };
  const dup = async o => {
    setErr('');
    try {
      const data = {
        type: o.type === 'image' ? 'image' : 'text',
        title: `${String(o.title || (o.type === 'image' ? 'عرض بصورة' : 'عرض')).slice(0, 100)} (نسخة)`,
        text: o.text || '',
        badge: o.badge || '',
        btnLabel: o.btnLabel || '',
        image: o.image || '',
        imagePublicId: o.imagePublicId || '',
        caption: o.caption || '',
        dest: o.dest || '',
        hero: false,
        active: false,
        appBg: false,
        bgOverlayColor: '#0F1419',
        bgOverlayOpacity: 0,
        bgTextColor: 'dark'
      };
      const k = push(ref(db, 'offers')).key;
      await set(ref(db, `offers/${k}`), {
        ...data,
        createdAt: Date.now()
      });
      upsertLocal(k, {
        ...data,
        createdAt: Date.now()
      });
      await set(ref(db, 'settings/versions/offers'), Date.now());
      setMsg('اتعملت نسخة مخفية ✓ افتحها وعدّلها وبعدين أظهرها');
      setTimeout(() => setMsg(''), 4000);
      reload();
    } catch (e) {
      setErr('النسخ ما تمش.');
    }
  };
  const exportOne = o => {
    setErr('');
    try {
      const md = offerToMarkdown(o);
      if (!downloadText(`offer-${safeFileName(o.title || o.type)}.md`, md)) throw new Error('download');
      setMsg('الملف اتنزّل ✓');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) {
      setErr(`التصدير ما تمش: ${e && e.message ? e.message : 'العرض فيه بيانات ناقصة'}`);
    }
  };
  const save = async () => {
    if (isImage && !form.image.trim()) {
      setErr('ارفع صورة العرض الأول.');
      return;
    }
    if (!isImage && (!form.title.trim() || !form.text.trim())) {
      setErr('اكتب العنوان والنص.');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const data = {
        type: isImage ? 'image' : 'text',
        title: form.title.trim(),
        text: form.text.trim(),
        badge: form.badge.trim(),
        btnLabel: form.btnLabel.trim(),
        image: isImage ? form.image.trim() : '',
        imagePublicId: isImage ? form.imagePublicId : '',
        caption: isImage ? form.caption.trim() : '',
        dest: form.dest || '',
        active: true,
        hero: !!form.hero,
        appBg: false,
        bgOverlayColor: form.bgOverlayColor || '#0F1419',
        bgOverlayOpacity: Math.min(100, Math.max(0, Number(form.bgOverlayOpacity) || 0)),
        bgTextColor: isImage && form.appBg && form.bgTextColor === 'light' ? 'light' : 'dark'
      };
      if (editId) {
        await update(ref(db, `offers/${editId}`), data);
        if (savedPid && savedPid !== data.imagePublicId) dropPhoto(savedPid, editId);
        upsertLocal(editId, {
          ...data,
          createdAt: (offers.find(x => x.id === editId) || {}).createdAt || Date.now()
        });
      } else {
        const k = push(ref(db, 'offers')).key;
        await set(ref(db, `offers/${k}`), {
          ...data,
          createdAt: Date.now()
        });
        upsertLocal(k, {
          ...data,
          createdAt: Date.now()
        });
      }
      bumpStat('offersActive', countActive(editId ? offers.map(x => x.id === editId ? {
        ...x,
        ...data
      } : x) : [...offers, data]));
      await set(ref(db, 'settings/versions/offers'), Date.now());
      setForm(empty);
      setEditId(null);
      setSavedPid('');
      setPreviewImage('');
      setNeedSave(false);
      setMsg('اتحفظ ✓ وظهر في التطبيق');
      reload();
      setTimeout(() => setMsg(''), 3000);
    } catch (ex) {
      setErr('الحفظ ما تمش.');
    }
    setBusy(false);
  };
  const edit = o => {
    discardUnsaved();
    setPreviewImage('');
    setEditId(o.id);
    setSavedPid(o.imagePublicId || '');
    setForm({
      type: o.type === 'image' ? 'image' : 'text',
      title: o.title || '',
      text: o.text || '',
      badge: o.badge || '',
      btnLabel: o.btnLabel || '',
      image: o.image || '',
      imagePublicId: o.imagePublicId || '',
      caption: o.caption || '',
      dest: o.dest || '',
      hero: !!o.hero,
      appBg: false,
      bgOverlayColor: '#0F1419',
      bgOverlayOpacity: 0,
      bgTextColor: 'dark'
    });
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };
  const toggle = async o => {
    const next = !(o.active !== false);
    await update(ref(db, `offers/${o.id}`), {
      active: next
    });
    upsertLocal(o.id, {
      ...o,
      active: next
    });
    bumpStat('offersActive', countActive(offers.map(x => x.id === o.id ? {
      ...x,
      active: next
    } : x)));
    await set(ref(db, 'settings/versions/offers'), Date.now());
  };
  const del = async id => {
    if (!window.confirm('تمسح العرض ده؟ صورته (لو فيه) هتتمسح كمان.')) return;
    const target = offers.find(x => x.id === id);
    await remove(ref(db, `offers/${id}`));
    await removeLocal(id);
    reload();
    bumpStat('offersActive', Math.max(0, countActive(offers.filter(o => o.id !== id))));
    await set(ref(db, 'settings/versions/offers'), Date.now());
    const shared = !!(target && target.imagePublicId && (offers || []).some(x => x.id !== id && x.imagePublicId === target.imagePublicId));
    const r = shared ? {
      skipped: true
    } : await deletePhotos([target && target.imagePublicId]);
    if (target && target.imagePublicId) setMsg(r && r.deleted ? 'اتمسح العرض والصورة ✓' : 'اتمسح العرض ✓ لكن مسح الصورة من Cloudinary ما تمش');
    setTimeout(() => setMsg(''), 5000);
  };
  const pageRef = useRef(null);
  const stageRef = useRef(null);
  const [pageH, setPageH] = useState(0);
  const [sc, setSc] = useState(0.72);
  useLayoutEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const el = pageRef.current;
    const fit = () => {
      const top = el ? el.getBoundingClientRect().top : 0;
      setPageH(Math.max(360, Math.round(window.innerHeight - top - 12)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      document.body.style.overflow = prev;
    };
  }, []);
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const fit = () => {
      const w = el.clientWidth - 10;
      const h = el.clientHeight - 10;
      if (w <= 0 || h <= 0) return;
      setSc(Math.max(0.3, Math.min(1, w / bgW, h / 780)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bgW]);
  const reset = () => {
    discardUnsaved();
    setEditId(null);
    setSavedPid('');
    setPreviewImage('');
    setForm(empty);
  };
  const imgUrl = safeImage(previewImage || form.image);
  const shownProducts = (products || []).filter(p => p && p.image).slice(0, 2);
  return <div className="oed" ref={pageRef} style={pageH ? {
    height: pageH
  } : undefined}>
      <div className="oed-top">
        <div className="oed-ttl">
          <b>{editId ? 'تعديل عرض' : 'إضافة عرض'}</b>
          <span className="oed-sub">{countActive(offers)} ظاهر من {offers.length}</span>
        </div>
        <div className="oed-seg" role="group" aria-label="نوع العرض">
          <button type="button" className={isImage ? '' : 'on'} onClick={() => setForm({
          ...form,
          type: 'text'
        })}>عرض نصي</button>
          <button type="button" className={isImage ? 'on' : ''} onClick={() => setForm({
          ...form,
          type: 'image'
        })}>عرض بصورة</button>
        </div>
        <span className="grow" />
        <button type="button" className="btn small ghost" onClick={doExport}>تصدير</button>
        <button type="button" className="btn small ghost" onClick={() => fileRef.current && fileRef.current.click()}>استيراد</button>
        <input ref={fileRef} type="file" accept=".md,.json,text/markdown,application/json" style={{
        display: 'none'
      }} onChange={onImportFile} />
        {editId ? <button type="button" className="btn small ghost" onClick={reset}>إلغاء</button> : null}
        <button type="button" className={needSave ? 'btn small attn' : 'btn small'} onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : editId ? 'حفظ التعديل' : 'إضافة العرض'}</button>
      </div>

      <div className="oed-main">
        <div className="oed-side">
          <div className="oed-card oed-prev">
            <div className="oed-chead">
              <b>المعاينة</b>
              <span className="grow" />
            </div>
            <div className="oed-dev">
              {[360, 390, 430].map(w => <button key={w} type="button" className={`chipbtn sm ${bgW === w ? 'on' : ''}`} onClick={() => setBgW(w)}>{w}</button>)}
              <span className="oed-devnote">عرض الشاشة</span>
            </div>
            <div className="oed-stage" ref={stageRef}>
              <div className="oed-phone" style={{
              width: bgW,
              height: 780,
              transform: `scale(${sc})`
            }}>
                <div className="oed-chrome">
                  <div className="oed-hdr">
                    <span className="oed-logo">المتخصص <b>Store</b></span>
                    <span className="oed-bell"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg></span>
                  </div>
                  <div className="oed-greet">
                    <h4>أهلًا يا أحمد</h4>
                    <p>كل اللي موبايلك محتاجه، في مكان واحد</p>
                  </div>
                  <div className="oed-slot">
                      {form.type === 'image' ? <div className="oed-hero">
                          <div className="oed-heroimg" style={imgUrl ? {
                      backgroundImage: `url(${imgUrl})`
                    } : undefined}>
                            {!imgUrl ? <span className="oed-heroempty">صورة العرض</span> : null}
                          </div>
                          {form.caption ? <div className="oed-herocapt">{form.caption}</div> : null}
                        </div> : <div className="oed-hero oed-herotxt">
                          {form.badge ? <span className="oed-badge">{form.badge}</span> : null}
                          <b>{form.title || 'عنوان العرض'}</b>
                          <p>{form.text || 'نص العرض يظهر هنا'}</p>
                          {form.btnLabel ? <span className="oed-cta">{form.btnLabel}</span> : null}
                        </div>}
                    </div>
                  <div className="oed-sect">الأقسام</div>
                  <div className="oed-cards">
                    {shownProducts.length > 0 ? shownProducts.map(p => <div key={p.id} className="oed-pcard">
                        <div className="oed-pimg" style={{
                      backgroundImage: `url(${safeImage(p.image)})`
                    }} />
                        <b dir="auto">{p.name}</b>
                        <i>{String(p.price || '').trim()} ج.م</i>
                      </div>) : <>
                        <div className="oed-pcard"><div className="oed-pimg" /><b className="oed-skel" /><i className="oed-skel sm" /></div>
                        <div className="oed-pcard"><div className="oed-pimg" /><b className="oed-skel" /><i className="oed-skel sm" /></div>
                      </>}
                  </div>
                  <div className="oed-tab"><b>الرئيسية</b><i>خدماتي</i><i>تواصل</i></div>
                </div>
              </div>
            </div>
            <div className="oed-note">
              {form.hero ? 'الشريحة زي ما هي في أول الصفحة، والعروض بتتقلب لوحدها كل ٤ ثواني.' : 'العرض مش معلّم كشريحة، فهيظهر بس لو مفيش عروض تانية معلّمة.'}
            </div>
          </div>
        </div>

        <div className="oed-work">
          <div className="oed-card oed-form">
            <div className="oed-chead">
              <b>بيانات العرض</b>
              <span className="grow" />
              <span className="oed-tag">{isImage ? 'صورة 1080×660' : 'شرائح نصية'}</span>
            </div>
            <div className="oed-fields">
              {isImage ? <>
                  <div>
                    <label className="flabel">صورة العرض</label>
                    <div className="row">
                      <input className="finput grow" value={form.image} onChange={e => setForm({
                    ...form,
                    image: e.target.value
                  })} placeholder="ارفع صورة من جهازك ←" />
                      <ImageUploader cloudName={settings && settings.cloudName} outW={1080} outH={660} label="رفع صورة" onUploaded={onUploaded} onPreview={setPreviewImage} onMessage={setErr} />
                    </div>
                    {!canUpload && <div className="fhint">عشان ترفع صور: حط Cloud Name و Upload Preset في صفحة الإعدادات.</div>}
                  </div>
                  <div>
                    <label className="flabel">سطر على الصورة (اختياري)</label>
                    <input className="finput" value={form.caption} onChange={e => setForm({
                  ...form,
                  caption: e.target.value
                })} placeholder="مثال: خصم 20% على الشاشات" maxLength={70} />
                    <div className="fhint">بيظهر في شريط غامق تحت الصورة عشان يبان على أي صورة.</div>
                  </div>
                </> : <>
                  <div>
                    <label className="flabel">العنوان</label>
                    <input className="finput" value={form.title} onChange={e => setForm({
                  ...form,
                  title: e.target.value
                })} placeholder="مثال: خصم 20% على الشاشات" />
                  </div>
                  <div>
                    <label className="flabel">النص</label>
                    <textarea className="finput" rows={2} value={form.text} onChange={e => setForm({
                  ...form,
                  text: e.target.value
                })} placeholder="خصم 20% على تغيير الشاشات طول الأسبوع" />
                  </div>
                  <div className="oed-two">
                    <div>
                      <label className="flabel">الشارة (اختياري)</label>
                      <input className="finput" value={form.badge} onChange={e => setForm({
                    ...form,
                    badge: e.target.value
                  })} placeholder="عرض الأسبوع" />
                    </div>
                    <div>
                      <label className="flabel">كلمة الزر (اختياري)</label>
                      <input className="finput" value={form.btnLabel} onChange={e => setForm({
                    ...form,
                    btnLabel: e.target.value
                  })} placeholder="اطلب صيانة" />
                    </div>
                  </div>
                </>}
              <DestPicker value={form.dest} onChange={v => setForm({
              ...form,
              dest: v
            })} label={isImage ? 'لما العميل يدوس على الصورة يروح فين؟' : 'الزر يفتح إيه؟'} />
              <label className="oed-chk">
                <input type="checkbox" checked={form.hero} onChange={e => setForm({
                ...form,
                hero: e.target.checked
              })} />
                يظهر في الشرائح الكبيرة في أول الصفحة
              </label>
            </div>
          </div>

          <div className="oed-card oed-list">
            <div className="oed-chead">
              <b>العروض ({offers.length})</b>
              <span className="grow" />
              <button type="button" className="btn small ghost" onClick={reload} disabled={loading}>{loading ? 'بيحدّث…' : '↻ تحديث'}</button>
            </div>
            {error && <div className="errmsg" style={{
            margin: '0 10px 8px'
          }}>
                <span className="grow">{error}</span>
                <button type="button" className="btn small ghost" onClick={reload}>حاول تاني</button>
              </div>}
            <div className="oed-rows">
              {!error && !loading && offers.length === 0 && <div className="empty">مفيش عروض لسه</div>}
              {offers.map(o => <div key={o.id} className={`oed-row${editId === o.id ? ' on' : ''}`}>
                  {o.type === 'image' && safeImage(o.image) ? <div className="oed-thumb" style={{
                backgroundImage: `url(${safeImage(o.image)})`
              }} /> : <div className="oed-thumb txt">نص</div>}
                  <div className="oed-rinfo">
                    <b dir="auto">{o.title || (o.type === 'image' ? 'عرض بصورة' : 'عرض')}</b>
                    <span className="oed-rmeta">{o.caption || o.text}</span>
                  </div>
                  {o.hero ? <span className="catbadge">شرائح</span> : null}
                  {o.appBg ? <span className="catbadge bg">خلفية</span> : null}
                  <span className={`stchip ${o.active !== false ? 'done' : 'new'}`}>{o.active !== false ? 'ظاهر' : 'مخفي'}</span>
                  <button type="button" className="btn small ghost" onClick={() => toggle(o)}>{o.active !== false ? 'إخفاء' : 'إظهار'}</button>
                  <button type="button" className="btn small ghost" onClick={() => edit(o)}>تعديل</button>
                  <button type="button" className="btn small ghost" onClick={() => dup(o)}>نسخ</button>
                  <button type="button" className="btn small ghost" onClick={() => exportOne(o)}>تصدير</button>
                  <button type="button" className="btn small danger" onClick={() => del(o.id)}>مسح</button>
                </div>)}
            </div>
          </div>
        </div>
      </div>

      {err || msg ? <div className={`oed-flash ${err ? 'err' : 'ok'}`}>{err || msg}</div> : null}
    </div>;
}
