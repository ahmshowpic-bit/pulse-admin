import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import OfferCard from './OfferCard';
import { DEFAULT_SETTINGS } from './defaults';
import appCss from './app-styles.css?raw';
import './offer-preview.css';

/* نفس ملف أنماط التطبيق (01-app/src/styles.css) — بيتحدّث بـ scripts/sync-app-styles.mjs */
import ar400 from '@fontsource/ibm-plex-sans-arabic/arabic-400.css?inline';
import ar500 from '@fontsource/ibm-plex-sans-arabic/arabic-500.css?inline';
import ar600 from '@fontsource/ibm-plex-sans-arabic/arabic-600.css?inline';
import ar700 from '@fontsource/ibm-plex-sans-arabic/arabic-700.css?inline';
import lt400 from '@fontsource/ibm-plex-sans-arabic/latin-400.css?inline';
import lt500 from '@fontsource/ibm-plex-sans-arabic/latin-500.css?inline';
import lt600 from '@fontsource/ibm-plex-sans-arabic/latin-600.css?inline';
import lt700 from '@fontsource/ibm-plex-sans-arabic/latin-700.css?inline';

const FONT_CSS = [ar400, ar500, ar600, ar700, lt400, lt500, lt600, lt700].join('\n');

// مقاسات شاشات الموبايل اللي بنعاين عليها (نفس مقاسات CSS في المتصفح: عرض الـ viewport)
const DEVICES = [360, 390, 430];

// الشريحة زي ما Home.jsx بيحوّل العرض ليها
function slideOf(o, st) {
  return {
    id: o.id || '__new',
    type: o.type === 'image' ? 'image' : 'text',
    image: o.image || '',
    caption: o.caption || '',
    badge: o.badge || st.heroBadge,
    title: o.title || 'عنوان العرض',
    text: o.text || 'نص العرض يظهر هنا',
    btn: o.btnLabel || 'شوف العرض',
  };
}

/* الشرائح اللي التطبيق هيعرضها فعلاً:
   - معلّم «هيرو»: كل العروض المعلّمة بترتيب الأحدث، والعرض اللي بتعدله مكانه بينهم.
   - مش معلّم: بيظهر لوحده (التطبيق بياخده بس لو مفيش عروض تانية معلّمة). */
function buildSlides(form, offers, st, currentId) {
  const cur = slideOf({ ...form, id: currentId || '__new' }, st);
  if (!form.hero) return { slides: [cur], index: 0 };
  const heroes = (offers || [])
    .filter((o) => o && o.hero && o.active !== false)
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((o) => slideOf(o, st));
  const at = heroes.findIndex((s) => s.id === cur.id);
  const slides = at >= 0 ? heroes.map((s, k) => (k === at ? cur : s)) : [...heroes, cur];
  return { slides, index: at >= 0 ? at : slides.length - 1 };
}

/* معاينة العرض جوه إطار بعرض موبايل حقيقي:
   نفس أنماط التطبيق حرفيًا (styles.css) + نفس ملفات الخط، ومفيش أي تنسيق من اللوحة بيسرّب جوه. */
export default function AppOfferPreview({ form, offers, settings, currentId, compact }) {
  const st = settings || DEFAULT_SETTINGS;
  const [deviceW, setDeviceW] = useState(390);
  const [height, setHeight] = useState(260);
  const [scale, setScale] = useState(1);
  const frameRef = useRef(null);
  const wrapRef = useRef(null);
  const rootRef = useRef(null);

  const { slides, index } = useMemo(() => buildSlides(form, offers, st, currentId), [form, offers, st, currentId]);

  // مستند الإطار: أنماط التطبيق + الخطوط، مرة واحدة
  useEffect(() => {
    const f = frameRef.current;
    if (!f) return undefined;
    // لازم doctype، وإلا المتصفح بيرندر في quirks mode وفرق الـ 1px بيبان في ارتفاع الشريحة
    if (f.dataset.pvDoc !== '1') {
      const d0 = f.contentDocument;
      d0.open();
      d0.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>');
      d0.close();
      f.dataset.pvDoc = '1';
    }
    const doc = f.contentDocument;
    if (!doc) return undefined;
    if (!doc.querySelector('style[data-app-preview]')) {
      const style = doc.createElement('style');
      style.setAttribute('data-app-preview', '1');
      style.textContent = FONT_CSS + '\n' + appCss;
      doc.head.appendChild(style);
    }
    // المعاينة مش شاشة كاملة: بنشيل أي ارتفاع مربوط بالـ viewport عشان الإطار ياخد ارتفاع المحتوى بس
    if (!doc.querySelector('style[data-pv-fit]')) {
      const fit = doc.createElement('style');
      fit.setAttribute('data-pv-fit', '1');
      fit.textContent = 'html, body { min-height: 0 !important; height: auto !important; overflow: hidden; } .pv-mount, .pv-mount > .app { min-height: 0 !important; height: auto !important; }';
      doc.head.appendChild(fit);
    }
    const mount = doc.createElement('div');
    mount.className = 'pv-mount';
    doc.body.appendChild(mount);
    const root = createRoot(mount);
    rootRef.current = root;
    return () => { root.unmount(); mount.remove(); rootRef.current = null; };
  }, []);

  // رسم الشريحة
  useEffect(() => {
    if (rootRef.current) {
      rootRef.current.render(<div className="app"><OfferCard slides={slides} index={index} /></div>);
    }
  }, [slides, index]);

  // نودّي الشريحة اللي بنعدّلها لمكانها في الشريط
  useEffect(() => {
    const f = frameRef.current;
    if (!f) return undefined;
    const raf = requestAnimationFrame(() => {
      const doc = f.contentDocument;
      const car = doc && doc.querySelector('.car');
      if (!car || !car.firstChild) return;
      const step = car.firstChild.getBoundingClientRect().width + 12;
      const rtl = getComputedStyle(car).direction === 'rtl';
      car.scrollTo({ left: (rtl ? -1 : 1) * index * step });
    });
    return () => cancelAnimationFrame(raf);
  }, [index, slides, height, deviceW]);

  // ارتفاع الإطار على قد المحتوى
  useEffect(() => {
    const f = frameRef.current;
    if (!f) return undefined;
    const doc = f.contentDocument;
    let raf = 0;
    const target = () => doc.querySelector('.pv-mount') || doc.body;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = Math.ceil(target().getBoundingClientRect().height);
        if (h > 0) setHeight((v) => (Math.abs(v - h) > 0.5 ? h : v));
      });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(target());
    const mo = new MutationObserver(measure);
    mo.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true });
    measure();
    return () => { ro.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  // لو العمود أضيق من مقاس الموبايل، بنصغّر الإطار للعرض بس (التخطيط نفسه بيفضل بعرض الموبايل)
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const fit = () => setScale(Math.min(1, el.clientWidth / deviceW));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [deviceW]);

  const note = form.hero
    ? 'بيظهر كشريحة في أول الصفحة، والعروض بتتقلب لوحدها كل ٤ ثواني.'
    : 'مش معلّم كشريحة، فهيظهر بس لو مفيش عروض تانية معلّمة.';

  return (
    <div className={`pvoff${compact ? ' compact' : ''}`}>
      <div className="pvoff-head">
        <span className="pvoff-title">كده هيظهر في التطبيق</span>
        <span className="pvoff-sizes" role="group" aria-label="عرض شاشة الموبايل">
          {DEVICES.map((d) => (
            <button key={d} type="button" className={`pvoff-size${d === deviceW ? ' on' : ''}`} onClick={() => setDeviceW(d)}>
              {d}
            </button>
          ))}
        </span>
      </div>
      <div className="pvoff-wrap" ref={wrapRef} style={{ height: Math.round(height * scale) }}>
        <div className="pvoff-scaler" style={{ width: deviceW, transform: `translateX(-50%) scale(${scale})` }}>
          <iframe
            ref={frameRef}
            title="معاينة العرض في التطبيق"
            className="pvoff-frame"
            style={{ width: deviceW, height }}
          />
        </div>
      </div>
      {scale < 0.999 && <div className="pvoff-scalenote">معروض {Math.round(scale * 100)}٪ — العرض الحقيقي {deviceW} بكسل</div>}
      <div className="pvoff-note">{note}</div>
    </div>
  );
}
