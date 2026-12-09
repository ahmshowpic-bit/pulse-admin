// طبقة البيانات: قوائم مقسّمة (١٠ كل مرة)، كاش IndexedDB، مزامنة تغييرات بس، وشواهد مسح.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  db, ref, onValue, get, set, update, remove,
  query, orderByChild, orderByKey, orderByValue, limitToLast, startAfter, endBefore, serverTimestamp,
} from '../firebase';
import { cacheGet, cacheSet, itemPut, itemDel, itemsAll, cacheClear } from './cache';

export const PAGE = 10;

// أي طلب بيت-علق أكتر من ms بيتحول لخطأ (عشان التحميل ما يفضلش للأبد)
export const tmo = (p, ms, label) => Promise.race([
  Promise.resolve(p),
  new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms)),
]);
const errText = (e) => String((e && (e.code || e.message)) || e).slice(0, 120);

const byNewest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);

/* ─── هوية سطر الملخص ───
   requestsFeed/<id> لازم يفضل فيه: visitorId, type, name, createdAt.
   أي تعديل من اللوحة (رد/حالة) بيتكتب فوق نفس السطر. لو السطر مش موجود
   (طلب قديم من قبل الـ feed) أو ناقص، بنكتبه كامل بالهوية — مش الرد لوحده.
   قبل كده كان بيتكتب { ...patch, updatedAt } بس، ولو السطر مش موجود
   بيتعمل سطر جديد من غير اسم، واللوحة تعرضه «بدون اسم». */
const IDENTITY_KEYS = ['visitorId', 'type', 'name', 'createdAt', 'productId'];
const isBlank = (v) => v === undefined || v === null || v === '';

export function identityFrom(item, src) {
  const out = {};
  IDENTITY_KEYS.forEach((k) => {
    const v = isBlank(item[k]) ? (src ? src[k] : undefined) : item[k];
    if (!isBlank(v)) out[k] = v;
  });
  return out;
}

// بيرجّع { row, filled }: row = التعديل + أي هوية ناقصة، filled = اللي اتكمّل بس
export function feedRowFor(item, patch, existing, now) {
  const identity = identityFrom(item, existing);
  const row = { ...patch, updatedAt: now };
  const filled = {};
  if (!existing) {
    Object.assign(row, identity);
    Object.assign(filled, identity);
  } else {
    Object.keys(identity).forEach((k) => {
      if (isBlank(existing[k])) { row[k] = identity[k]; filled[k] = identity[k]; }
    });
  }
  return { row, filled };
}

/* ─── feed الطلبات ───
   requestsFeed/<key> = { visitorId, type, name, status, createdAt, updatedAt }
   لو العقدة مش موجودة خالص (تطبيقات العملاء لسه قديمة) بنرجع للوضع القديم تلقائيًا. */
export function useRequestsFeed() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const [legacyRaw, setLegacyRaw] = useState(null);
  const [error, setError] = useState('');
  const cursorRef = useRef(null); // أقدم createdAt محمّل
  const anchorRef = useRef(0);
  const legacyRef = useRef(false); // الوضع القديم (مفيش feed) — عشان patchEntry مايعملش سطر ملخص جديد
  const legacyRawRef = useRef(null); // شجرة الطلبات المحمّلة (الدوران على الطلب + الترميم)
  const healedRef = useRef(new Set()); // سطور ملخص اتجرب ترميمها
  useEffect(() => { legacyRef.current = legacy; }, [legacy]);
  useEffect(() => { legacyRawRef.current = legacyRaw; }, [legacyRaw]);

  useEffect(() => {
    let alive = true;
    let unsub = null;
    let unsubLegacy = null;
    (async () => {
      // ١) عرض فوري من الكاش
      try {
        const cached = await tmo(itemsAll('requestsFeed'), 2500, 'cache');
        if (alive && cached.length) setItems(cached.sort(byNewest));
      } catch (e) { /* تجاهل */ }

      // ٢) القايمة الأساسية = شجرة الطلبات (requests): كل نسخ التطبيق بتكتب فيها الطلب
      //    والرد والحالة، فهي المرجع الكامل. الـ feed كان محاولة تسريع، لكن سطوره ممكن
      //    تكون ناقصة أو قديمة (تطبيق قديم، أو قواعد رفضت الكتابة) — فمش بنبني القايمة عليه.
      //    (لو احتجت ترجّع الـ feed يوم: خلي USE_FEED = true.)
      const USE_FEED = false;
      let feedExists = false;
      if (USE_FEED) {
        try {
          const probe = await tmo(get(query(ref(db, 'requestsFeed'), limitToLast(1))), 15000, 'feedProbe');
          feedExists = probe.exists();
        } catch (e) { feedExists = false; if (/timeout/.test(String(e && e.message))) setError('الاتصال بطيء، لسه بيحاول… (' + errText(e) + ')'); }
        if (!alive) return;
      }

      if (!feedExists) {
        // القايمة الكاملة من شجرة الطلبات (مصدر الحقيقة)
        setLegacy(true);
        // الشاشة متتعلقش: بنوقف دوران التحميل ونفضل نستنى أول رد (الشبكة البطيئة)
        setLoading(false);
        unsubLegacy = onValue(ref(db, 'requests'),
          (snap) => { if (alive) { setLegacyRaw(snap.val() || {}); setError(''); } },
          (e) => { if (alive) setError('القراءة اترفضت: ' + errText(e)); });
        return;
      }

      // ٣) مزامنة التغييرات منذ آخر زيارة
      const lastSync = Number(await cacheGet('sync:feed:updatedAt')) || 0;
      anchorRef.current = lastSync;
      try {
        const delta = await get(query(ref(db, 'requestsFeed'), orderByChild('updatedAt'), startAfter(lastSync)));
        if (alive && delta.exists()) {
          let maxU = lastSync;
          const fresh = [];
          delta.forEach((c) => { const v = { id: c.key, ...c.val() }; fresh.push(v); if (v.updatedAt > maxU) maxU = v.updatedAt; });
          for (const v of fresh) await itemPut('requestsFeed', v.id, v);
          await cacheSet('sync:feed:updatedAt', maxU);
          anchorRef.current = maxU;
          setItems((cur) => {
            const map = new Map(cur.map((i) => [i.id, i]));
            fresh.forEach((v) => map.set(v.id, v));
            return [...map.values()].sort(byNewest);
          });
        }
      } catch (e) { /* تجاهل */ }

      // ٤) شواهد المسح
      try {
        const lastTomb = Number(await cacheGet('sync:tomb')) || 0;
        const tombs = await get(query(ref(db, 'deletedIds/requestsFeed'), orderByValue(), startAfter(lastTomb)));
        if (alive && tombs.exists()) {
          let maxT = lastTomb;
          const gone = [];
          tombs.forEach((c) => { gone.push(c.key); if (Number(c.val()) > maxT) maxT = Number(c.val()); });
          for (const id of gone) await itemDel('requestsFeed', id);
          await cacheSet('sync:tomb', maxT);
          setItems((cur) => cur.filter((i) => !gone.includes(i.id)));
        }
      } catch (e) { /* تجاهل */ }

      // ٥) لو الكاش فاضي خالص: أول صفحة (١٠)
      setItems((cur) => cur);
      let curItems = []; try { curItems = await tmo(itemsAll('requestsFeed'), 2500, 'cache2'); } catch (e) { /* تجاهل */ }
      if (!curItems.length) {
        try {
          const first = await get(query(ref(db, 'requestsFeed'), orderByChild('createdAt'), limitToLast(PAGE)));
          if (alive && first.exists()) {
            const page = [];
            first.forEach((c) => page.push({ id: c.key, ...c.val() }));
            for (const v of page) await itemPut('requestsFeed', v.id, v);
            setItems(page.sort(byNewest));
            setHasMore(page.length === PAGE);
            cursorRef.current = page.reduce((m, v) => Math.min(m, v.createdAt || Infinity), Infinity);
          }
        } catch (e) { /* تجاهل */ }
      } else {
        setHasMore(true);
        cursorRef.current = curItems.reduce((m, v) => Math.min(m, v.createdAt || Infinity), Infinity);
      }
      setLoading(false);

      // ٦) بث حي للتغييرات الجديدة فقط (updatedAt بعد علامة المزامنة)
      unsub = onValue(query(ref(db, 'requestsFeed'), orderByChild('updatedAt'), startAfter(anchorRef.current)), async (snap) => {
        if (!alive || !snap.exists()) return;
        const fresh = [];
        snap.forEach((c) => fresh.push({ id: c.key, ...c.val() }));
        for (const v of fresh) await itemPut('requestsFeed', v.id, v);
        setItems((cur) => {
          const map = new Map(cur.map((i) => [i.id, i]));
          fresh.forEach((v) => map.set(v.id, v));
          return [...map.values()].sort(byNewest);
        });
      });
    })();
    return () => { alive = false; if (unsub) unsub(); if (unsubLegacy) unsubLegacy(); };
  }, []);

  // زرار "عرض المزيد": الصفحة الأقدم اللي بعدها
  const loadMore = useCallback(async () => {
    const cursor = cursorRef.current;
    if (cursor == null || cursor === Infinity) return;
    const q = query(ref(db, 'requestsFeed'), orderByChild('createdAt'), endBefore(cursor), limitToLast(PAGE));
    const snap = await get(q);
    if (!snap.exists()) { setHasMore(false); return; }
    const page = [];
    snap.forEach((c) => page.push({ id: c.key, ...c.val() }));
    for (const v of page) await itemPut('requestsFeed', v.id, v);
    cursorRef.current = page.reduce((m, v) => Math.min(m, v.createdAt || Infinity), Infinity);
    setHasMore(page.length === PAGE);
    setItems((cur) => {
      const map = new Map(cur.map((i) => [i.id, i]));
      page.forEach((v) => map.set(v.id, v));
      return [...map.values()].sort(byNewest);
    });
  }, []);

  // تعديل من اللوحة: يحدّث الطلب الأصلي + الملخص (بعلامة updatedAt جديدة)
  // ولو الطلب لمنتج: قفله (done) بيفتح المنتج لطلب جديد، وإرجاعه (new) بيقفله تاني
  // ملخص السطر بيتكتب دايمًا كامل بالهوية، عشان الاسم مايتحوّلش لـ«بدون اسم»
  const patchEntry = useCallback(async (item, patch) => {
    const now = serverTimestamp();

    // ١) نقرا سطر الملخص الأول: موجود؟ نعدّله ونكمّل أي هوية ناقصة. مش موجود؟ نكتبه كامل.
    let existing = null;
    let known = false;
    try {
      const snap = await tmo(get(ref(db, `requestsFeed/${item.id}`)), 15000, 'feedRow');
      known = true;
      existing = snap.exists() ? (snap.val() || {}) : null;
    } catch (e) { known = false; }

    const vid = item.visitorId || (existing && existing.visitorId) || '';
    // في الوضع القديم (مفيش feed خالص) مانعملش سطر ملخص جديد — اللوحة بتقرا من requests
    const writeFeed = !legacyRef.current || !!existing || (!known && !!vid);
    const { row: feedRow } = feedRowFor(item, patch, known ? existing : null, now);

    // مهم جدًا: update على الجذر بيحط القيمة عند المسار (استبدال)، مش بيدمجها.
    // فبنفرد كل حقل بمساره لوحده عشان الطلب ما يفقدش الاسم/النوع/التفاصيل/المنتج.
    // الرد لازم ياخد وقت (replyAt): التطبيق بيقارنه بـ replySeenAt عشان يعلّم «رد جديد»
    // ويشيل العلامة أول ما العميل يفتح الطلب. أي تعديل تاني مبيلمسش replyAt.
    const writePatch = patch.reply ? { ...patch, replyAt: now } : patch;

    const paths = {};
    if (vid) {
      Object.entries(writePatch).forEach(([k, v]) => { paths[`requests/${vid}/${item.id}/${k}`] = v; });
    }
    if (writeFeed) {
      Object.entries(feedRow).forEach(([k, v]) => { paths[`requestsFeed/${item.id}/${k}`] = v; });
    }
    if (item.productId && vid) {
      const marker = `openRequests/${vid}/${item.productId}`;
      if (patch.status === 'done') paths[marker] = null;
      else if (patch.status === 'new') paths[marker] = { requestId: item.id, createdAt: now };
    }
    if (!Object.keys(paths).length) return;

    try { await update(ref(db), paths); }
    catch (e) {
      // قواعد قديمة لسه مفيهاش requestsFeed/openRequests: عدّل الطلب الأصلي بس (الكل أو لا شيء)
      if (!/permission|denied/i.test(String(e && (e.code || e.message)))) throw e;
      // نفس الحكاية: تعديل على مسار الطلب نفسه بيدمج الحقول بدل ما يستبدل العقدة
      if (vid) await update(ref(db, `requests/${vid}/${item.id}`), writePatch);
    }

    // ٢) نحدّث السطر عندنا فورًا (الاسم يفضل ظاهر لحد ما الاشتراك الحي يرجع)
    if (writeFeed) {
      const merged = { ...item, ...feedRow, updatedAt: Date.now() };
      try { await itemPut('requestsFeed', item.id, merged); } catch (e) { /* تجاهل */ }
      setItems((cur) => {
        const map = new Map(cur.map((i) => [i.id, i]));
        map.set(item.id, { ...(map.get(item.id) || {}), ...merged });
        return [...map.values()].sort(byNewest);
      });
    }
  }, []);

  // مسح: الطلب + الملخص + علامة المنتج (يفتح لطلب جديد) + شاهد مسح (عشان باقي الأجهزة تمسحه من الكاش)
  const deleteEntry = useCallback(async (item) => {
    const paths = {
      [`requests/${item.visitorId}/${item.id}`]: null,
      [`requestsFeed/${item.id}`]: null,
      [`deletedIds/requestsFeed/${item.id}`]: serverTimestamp(),
    };
    if (item.productId) paths[`openRequests/${item.visitorId}/${item.productId}`] = null;
    try { await update(ref(db), paths); }
    catch (e) {
      if (!/permission|denied/i.test(String(e && (e.code || e.message)))) throw e;
      await update(ref(db), { [`requests/${item.visitorId}/${item.id}`]: null });
    }
    await itemDel('requestsFeed', item.id);
    setItems((cur) => cur.filter((i) => i.id !== item.id));
  }, []);

  // طلب تفاصيل طلب كامل عند الحاجة (الرد القديم مثلًا).
  // لو السطر مالوش visitorId (سطر ملخص قديم اتكتب ناقص) بندوّر على الطلب في شجرة
  // الطلبات المحمّلة كلها، وبنكتب الـ visitorId الصح في سطر الملخص مرة واحدة (ترميم).
  // وبيرجع null لو مش لاقيه أو القراءة فشلت — عشان الشاشة تعرض رسالة بدل تحميل أبدي.
  const getFull = useCallback(async (item) => {
    let vid = item.visitorId || '';
    if (!vid) {
      const all = legacyRawRef.current || {};
      for (const [v, reqs] of Object.entries(all)) {
        if (reqs && typeof reqs === 'object' && reqs[item.id]) { vid = v; break; }
      }
    }
    if (!vid) return null;
    try {
      const snap = await tmo(get(ref(db, `requests/${vid}/${item.id}`)), 15000, 'full');
      if (!snap.exists()) return null;
      const data = snap.val() || {};
      if (!item.visitorId && !healedRef.current.has(item.id)) {
        healedRef.current.add(item.id);
        const fix = {};
        IDENTITY_KEYS.forEach((k) => {
          const v = k === 'visitorId' ? vid : (isBlank(item[k]) ? data[k] : item[k]);
          if (!isBlank(v)) fix[k] = v;
        });
        try { await update(ref(db, `requestsFeed/${item.id}`), { ...fix, updatedAt: serverTimestamp() }); } catch (e) { /* تجاهل */ }
      }
      return { id: item.id, visitorId: vid, ...data };
    } catch (e) { return null; }
  }, []);

  return { dbg, items, loading, error, hasMore, legacy, legacyRaw, loadMore, patchEntry, deleteEntry, getFull };
}

/* ─── قائمة عقدة مقسّمة (المنتجات/العروض): orderByKey + startAfter ─── */
export function usePagedNode(node) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [dbg, setDbg] = useState(null); // تشخيص مؤقت (محمي)
  const lastKeyRef = useRef(null);
  // إعادة قراءة يدوية (زرار تحديث) — بتفضّي الخطأ وبتقرا من جديد
  const reload = useCallback(() => { setError(''); setLoading(true); setTick((t) => t + 1); }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const cached = await tmo(itemsAll(node), 2500, 'cache');
        if (alive) setDbg((d) => ({ ...(d || {}), cache: cached.length }));
        if (alive && cached.length) setItems(cached);
      } catch (e) { /* تجاهل */ }
      try {
        // قراءة عادية للنود: limitToLast كانت بترجع أحيانًا نتيجة ناقصة (مفتاح واحد من ١١).
        // العدد صغير فبنقرا كله ونقسّم على العميل.
        const snap = await tmo(get(ref(db, node)), 15000, 'page');
        const page = [];
        if (snap.exists()) snap.forEach((c) => page.push({ id: c.key, ...c.val() }));
        page.sort(byNewest);
        if (alive) setDbg((d) => ({ ...(d || {}), size: (snap && typeof snap.size === 'number') ? snap.size : -1, valKeys: Object.keys((snap && snap.val && snap.val()) || {}).length }));
        for (const v of page) await itemPut(node, v.id, v);
        if (alive) {
          // نتيجة الشبكة هي المصدر الوحيد: الكاش للعرض المؤقت وقت التحميل بس.
          // قبل كده كنا بنجمع الكاش مع الشبكة فالصفوف المحذوفة كانت تفضل ظاهرة.
          setItems(page);
          // تنضيف الكاش من أي صف مش موجود في الداتا
          try {
            const cachedAll = await tmo(itemsAll(node), 1500, 'cacheclean');
            const live = new Set(page.map((x) => x.id));
            for (const c of cachedAll) if (!live.has(c.id)) await itemDel(node, c.id);
          } catch (e) { /* التنضيف مش حرج */ }
          setHasMore(false); // بنقرا النود كله، فمفيش صفحات زيادة
          if (page.length) lastKeyRef.current = page[page.length - 1].id;
          setError('');
        }
      } catch (e) {
        // مهم: الخطأ لازم يبان — صفحة فاضية مش معناها إن مفيش بيانات
        if (alive) setError(/timeout/.test(String(e && e.message)) ? 'الاتصال بطيء والقراءة خدت وقت طويل. جرّب تحديث.' : 'القراءة فشلت: ' + errText(e));
      }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [node, tick]);

  const loadMore = useCallback(async () => {
    const cursor = lastKeyRef.current;
    if (cursor == null) return;
    const snap = await get(query(ref(db, node), orderByKey(), endBefore(cursor), limitToLast(PAGE)));
    if (!snap.exists()) { setHasMore(false); return; }
    const page = [];
    snap.forEach((c) => page.push({ id: c.key, ...c.val() }));
    page.sort(byNewest);
    for (const v of page) await itemPut(node, v.id, v);
    lastKeyRef.current = page[page.length - 1].id;
    setHasMore(page.length === PAGE);
    setItems((cur) => {
      const map = new Map(cur.map((i) => [i.id, i]));
      page.forEach((v) => map.set(v.id, v));
      return [...map.values()].sort(byNewest);
    });
  }, [node]);

  const upsertLocal = useCallback((id, v) => {
    itemPut(node, id, v);
    setItems((cur) => {
      const map = new Map(cur.map((i) => [i.id, i]));
      map.set(id, { id, ...v });
      return [...map.values()].sort(byNewest);
    });
  }, [node]);

  const removeLocal = useCallback(async (id) => {
    await itemDel(node, id);
    setItems((cur) => cur.filter((i) => i.id !== id));
    // شاهد مسح للأجهزة التانية
    try { await set(ref(db, `deletedIds/${node}/${id}`), serverTimestamp()); } catch (e) { /* تجاهل */ }
  }, [node]);

  return { items, loading, error, hasMore, loadMore, reload, upsertLocal, removeLocal };
}

/* عدادات صغيرة بتتخزن في settings/stats (اللوحة بس اللي بتكتبها) */
export async function bumpStat(key, value) {
  try { await set(ref(db, `settings/stats/${key}`), value); } catch (e) { /* تجاهل */ }
}

export { cacheClear };
