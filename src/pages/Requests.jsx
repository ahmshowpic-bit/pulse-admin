import React, { useMemo, useState } from 'react';
import { useRequestsFeed } from '../lib/feed';
import { fmt, cleanText, waHref } from '../lib/util';
import { auth, db, ref, push, set } from '../firebase';

// ── الحالات حسب القسم ──────────────────────────────────────────────
// كل قسم ليه حالاته المناسبة: «بيتصلح» مالهاش معنى في جراب، و«اتسلّم» اتشالت خلاص من اللوحة والتطبيق.
// المفتاح المخزّن في الداتا هو الكود (new/preparing/working/done) والتسمية للعرض بس.
export const STATUS_LABEL = { new: 'جديد', preparing: 'متجهّز', working: 'بيتصلح', done: 'خلص ✓' };
// طلبات قديمة متخزنة بـ«delivered»: بتتعرض «متجهّز» من غير أي migration
export const normStatus = (st) => (st === 'delivered' ? 'preparing' : (st || 'new'));
const CAT_STATUSES = {
  repair: ['new', 'working', 'done'],
  accessory: ['new', 'preparing'],
  product: ['new', 'preparing'],
  service: ['new', 'done'],
};
const STATUS_ORDER = ['new', 'preparing', 'working', 'done'];

// القسم من نوع الطلب زي ما التطبيق بيبعته بالحرف
export function catOf(type) {
  const t = String(type || '').trim();
  if (t === 'طلب صيانة' || t === 'حل مشكلة') return 'repair';
  if (t === 'سؤال إكسسوار') return 'accessory';
  if (t === 'طلب منتج') return 'product';
  return 'service'; // شحن رصيد / تجديد باقة / سؤال سعر / رسالة / أي نوع جديد
}
export const statusesOf = (type) => CAT_STATUSES[catOf(type)] || CAT_STATUSES.service;
const labelOf = (st) => STATUS_LABEL[normStatus(st)] || STATUS_LABEL.new;
// الحالة اللي بتقفل الطلب وتبعت «طلبك جاهز» (صيانة وخدمات: خلص، اكسسوار وجهاز: اتسلّم)
const finalStatusOf = (type) => (catOf(type) === 'repair' || catOf(type) === 'service' ? 'done' : 'preparing');

// إشعار «طلبك جاهز» بيتكتب لوحده أول ما حالة الطلب تبقى «خلص» — مش بالإيد من صفحة الإشعارات.
// الإشعار مربوط بالعميل صاحبه (target = visitorId) والتطبيق بيعرضه لصاحبه بس.
async function notifyOrderReady(visitorId, type) {
  if (!visitorId) return;
  const nid = push(ref(db, 'notifications')).key;
  await set(ref(db, `notifications/${nid}`), {
    title: 'طلبك جاهز',
    body: `طلبك (${type || 'خدمة'}) اتنفذ وجهز للمحل. تقدر تتابعه من «طلباتي».`,
    createdAt: Date.now(),
    target: visitorId,
    kind: 'order',
    // الضغط على الإشعار جوّه التطبيق يوديه على تاب «طلباتي» مباشرة
    dest: 'tab:requests',
  });
}


// إشعار لصاحب الطلب بس (مش بث للجميع): نفس قناة offers_v3 ونفس شكل رسالة البث،
// فالصوت وشاشة القفل زي ما هما. لو العميل مالوش توكن مسجل، الفانكشن بترجع skipped
// والحفظ بيكمل عادي — الإشعار عمره ما يكسر حفظ الرد.
async function notifyOne(visitorId, title, body, dest) {
  try {
    if (!visitorId) return false;
    const u = auth.currentUser;
    if (!u) return false;
    const idToken = await u.getIdToken();
    const res = await fetch('/api/send-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ action: 'one', visitorId, title, body, dest: dest || '' }),
    });
    if (!res.ok) return false;
    const d = await res.json().catch(() => ({}));
    return Number(d.sent || 0) > 0;
  } catch (e) { return false; }
}

// طلب واحد: ملخص من الـ feed، والتفاصيل الكاملة بتتجاب عند الفتح بس
// محادثة الطلب: رسايل متخزنة في requests/<visitorId>/<id>/msgs — {from:'c'|'s', text, at}
const msgsOf = (full) => Object.entries((full && full.msgs) || {})
  .map(([id, v]) => ({ id, ...v }))
  .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));

function Row({ item, patchEntry, deleteEntry, getFull, showType }) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(null);
  const [missing, setMissing] = useState(false); // التفاصيل مش موجودة: رسالة بدل تحميل أبدي
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const st = normStatus(item.status);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && !full) {
      let f = null;
      try { f = await getFull(item); } catch (e) { f = null; }
      setFull(f);
      setMissing(!f);
      setDraft((f && f.reply) || '');
    }
  };
  const saveReply = async () => {
    setBusy(true);
    try {
      const fin = finalStatusOf(item.type);
      const replyText = cleanText(draft, 300);
      await patchEntry(item, { reply: replyText, status: fin });
      // نفس الرد بينزل كرسالة في محادثة الطلب كمان (التطبيق بيعرض المحادثة)
      if (replyText && item.visitorId) {
        try {
          const k = push(ref(db, `requests/${item.visitorId}/${item.id}/msgs`)).key;
          await set(ref(db, `requests/${item.visitorId}/${item.id}/msgs/${k}`), { from: 's', text: replyText, at: Date.now() });
        } catch (e) { /* الرسالة التانية مش هتوقف حفظ الرد */ }
      }
      if (st !== fin) await notifyOrderReady(item.visitorId, item.type).catch(() => {});
      // إشعار بوش لصاحب الطلب بس بنص الرد (أول ٦٠ حرف) — مش هيوقف الحفظ لو فشل
      if (replyText) await notifyOne(item.visitorId, 'رد جديد على طلبك', String(replyText).slice(0, 60), 'tab:requests');
      setOpen(false);
    } catch (e) { /* تجاهل */ }
    setBusy(false);
  };
  // الحالات بقت حسب القسم (statusesOf)، والحالة النهائية هي اللي بتبعت إشعار للعميل.
  const setStatus = async (next) => {
    if (busy || next === st) return;
    setBusy(true);
    try {
      await patchEntry(item, { status: next });
      if (next === finalStatusOf(item.type)) await notifyOrderReady(item.visitorId, item.type).catch(() => {});
    } catch (e) { /* تجاهل */ }
    setBusy(false);
  };
  const del = async () => {
    if (!window.confirm('تمسح الطلب ده نهائي؟')) return;
    await deleteEntry(item);
  };
  const wa = full && full.phone ? waHref(full.phone, `أهلاً ${full.name || ''}، بخصوص طلبك في المتخصص ستور`) : '';

  return (
    <div className={`rrow ${open ? 'open' : ''}`}>
      <div className="rline" onClick={toggle} role="button">
        <span className={`rdot ${st === 'done' ? 'done' : ''}`} />
        <span className="rname"><bdi>{item.name || 'بدون اسم'}</bdi></span>
        {showType && <span className="rtypetag">{item.type || 'طلب'}</span>}
        <span className="rdate">{fmt(item.createdAt)}</span>
        <span className={`rstate ${st === 'done' || st === 'delivered' ? 'done' : st === 'working' || st === 'preparing' ? 'work' : 'new'}`}>{labelOf(st)}</span>
        <button
          className={`rreply ${open ? 'on' : ''}`}
          onClick={(e) => { e.stopPropagation(); toggle(); }}
          title={open ? 'اقفل تفاصيل الطلب' : 'رد على الطلب'}
        >{open ? 'إغلاق' : 'رد'}</button>
      </div>
      {open && (
        <div className="rbody">
          {full ? (
            <>
              <div className="rdet">{full.details}</div>
              {full.phone && <div className="rphone" dir="ltr">{full.phone}</div>}
              {msgsOf(full).length ? (
                <div className="pchat">
                  {msgsOf(full).map((m) => (
                    <div key={m.id} className={`pmsg ${m.from === 's' ? 'them' : 'me'}`}>
                      <b>{m.from === 's' ? 'المحل' : 'العميل'}</b>
                      <span>{m.text}</span>
                    </div>
                  ))}
                  <div className="pmuted">ردود العميل: {msgsOf(full).filter((m) => m.from === 'c').length} من ٥</div>
                </div>
              ) : null}
              <textarea className="finput" maxLength={300} rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="ردك للعميل (بيظهر له في التطبيق)" />
              <div className="row">
                <button className="btn small" onClick={saveReply} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ الرد'}</button>
                {statusesOf(item.type).map((k) => (
                  <button key={k} className={`btn small ghost${st === k ? ' on' : ''}`} onClick={() => setStatus(k)} disabled={busy}>{STATUS_LABEL[k]}</button>
                ))}
                {wa && <a className="btn small wa" href={wa} target="_blank" rel="noopener noreferrer">واتساب</a>}
                <button className="btn small danger" style={{ marginInlineStart: 'auto' }} onClick={del}>مسح</button>
              </div>
            </>
          ) : missing ? (
            <div className="muted">مش لاقي تفاصيل الطلب ده في قاعدة البيانات. جرّب تحديث الصفحة، ولو فضلت كده الطلب غالبًا اتمسح.</div>
          ) : <div className="muted">جاري تحميل التفاصيل…</div>}
        </div>
      )}
    </div>
  );
}

function Section({ title, count, fresh, children, open, onToggle }) {
  return (
    <section className={`gcard ${open ? '' : 'folded'}`}>
      <div className="ghead" onClick={onToggle} role="button">
        <b>{title}</b>
        <span className="gcount">{count}</span>
        {fresh > 0 && <span className="gfresh">{fresh} جديد</span>}
        <span className="gchev">{open ? '▾' : '▸'}</span>
      </div>
      {open && <div className="gbody">{children}</div>}
    </section>
  );
}

export default function Requests() {
  const { items, loading, error, hasMore, legacy, legacyRaw, loadMore, patchEntry, deleteEntry, getFull } = useRequestsFeed();
  const [groupBy, setGroupBy] = useState('type'); // type | status
  const [folded, setFolded] = useState({}); // أقسام مطوية

  // وضع قديم (العملاء لسه على تطبيقات قبل الـ feed): نفس السلوك القديم
  const legacyItems = useMemo(() => {
    if (!legacyRaw) return [];
    const list = [];
    Object.entries(legacyRaw).forEach(([visitorId, reqs]) => {
      if (!reqs) return;
      Object.entries(reqs).forEach(([id, v]) => list.push({ id, visitorId, ...v }));
    });
    return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [legacyRaw]);

  const list = legacy ? legacyItems : items;

  const groups = useMemo(() => {
    const map = new Map();
    list.forEach((r) => {
      const stt = r.status || 'new';
      const key = groupBy === 'status' ? labelOf(stt) : (r.type || 'طلب');
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    });
    const arr = [...map.entries()].map(([title, rows]) => ({
      title,
      rows: rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
      fresh: rows.filter((r) => (r.status || 'new') === 'new').length,
    }));
    if (groupBy === 'status') {
      const ord = {};
      STATUS_ORDER.forEach((k, i) => { ord[STATUS_LABEL[k]] = i; });
      arr.sort((a, b) => (ord[a.title] ?? 9) - (ord[b.title] ?? 9));
    }
    else arr.sort((a, b) => b.rows.length - a.rows.length);
    return arr;
  }, [list, groupBy]);

  const newCount = list.filter((i) => (i.status || 'new') === 'new').length;
  // «قيد التنفيذ» = أي حالة شغّالة في أي قسم (بيتصلح للصيانة، متجهّز للاكسسوار والجهاز)
  const workCount = list.filter((i) => ['working', 'preparing'].includes(i.status || '')).length;
  const busy = loading || (legacy && legacyRaw === null);

  return (
    <>
      <div className="pagehead">
        <div className="countline">
          <b>{list.length}</b> طلب · <b className="acc">{newCount}</b> جديد · <b>{workCount}</b> قيد التنفيذ
        </div>
        <div className="segbar">
          <button className={`segbtn ${groupBy === 'type' ? 'on' : ''}`} onClick={() => setGroupBy('type')}>حسب النوع</button>
          <button className={`segbtn ${groupBy === 'status' ? 'on' : ''}`} onClick={() => setGroupBy('status')}>حسب الحالة</button>
        </div>
      </div>

      {error && <div className="denied">{error}</div>}
      {busy && <div className="empty">جاري التحميل…</div>}
      {!busy && list.length === 0 && <div className="empty">مفيش طلبات</div>}

      <div className="sections">
        {groups.map((g) => (
          <Section
            key={g.title}
            title={g.title}
            count={g.rows.length}
            fresh={g.fresh}
            open={!folded[g.title]}
            onToggle={() => setFolded((f) => ({ ...f, [g.title]: !f[g.title] }))}
          >
            {g.rows.map((r) => (
              <Row key={r.id} item={r} patchEntry={patchEntry} deleteEntry={deleteEntry} getFull={legacy ? async () => r : getFull} showType={groupBy === 'status'} />
            ))}
          </Section>
        ))}
      </div>

      {!legacy && hasMore && list.length > 0 && (
        <button className="more" onClick={loadMore}>عرض المزيد <span>(١٠ كل مرة)</span></button>
      )}
    </>
  );
}
