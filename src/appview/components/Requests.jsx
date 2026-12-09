import React, { useMemo } from 'react';
import { useLiveNode } from '../hooks';


function timeAgo(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'الآن';
  const m = Math.floor(s / 60);
  if (m < 60) return `من ${m} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return `من ${h} ساعة`;
  const d = Math.floor(h / 24);
  return `من ${d} يوم`;
}

// سطر بسيط للعميل بدون تفاصيل الطلب: اسم المنتج أو الخدمة بس
function summary(r) {
  if (r.type === 'رسالة') return 'بعت رسالة للمحل';
  if (r.type === 'طلب صيانة') {
    const m = String(r.details || '').match(/^الجهاز:\s*(.+)$/m);
    return m ? `صيانة: ${m[1].trim()}` : 'طلب صيانة';
  }
  if (r.type === 'سؤال سعر') {
    const m = String(r.details || '').match(/^القطعة:\s*(.+)$/m);
    return m ? `سعر: ${m[1].trim()}` : 'سؤال عن سعر';
  }
  if (r.type === 'سؤال إكسسوار') {
    const m = String(r.details || '').match(/^المطلوب:\s*(.+)$/m);
    return m ? `إكسسوار: ${m[1].trim()}` : 'سؤال إكسسوار';
  }
  if (r.type === 'طلب منتج') {
    const m = String(r.details || '').match(/^المنتج:\s*(.+)$/m);
    return m ? `طلبت: ${m[1].trim()}` : 'طلبت منتج';
  }
  return `طلبت: ${r.type || 'خدمة'}`;
}

const STATUS_LABELS = { new: 'قيد المراجعة', accepted: 'تم قبول الطلب', working: 'جاري التنفيذ', done: 'اتنفذ ✓', sold: 'اتباع', waiting: 'بانتظارك في المحل' };
const statusLabel = (st) => STATUS_LABELS[st || 'new'] || STATUS_LABELS.new;

function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}

export default function Requests({ visitorId, name, settings }) {
  const wa = waDigits(settings && settings.whatsappNumber);
  // اشتراك حيّ: أول ما المحل يحفظ رد، الرد بيظهر في نفس اللحظة من غير ما العميل يقفل التطبيق
  const data = useLiveNode(visitorId ? `requests/${visitorId}` : '', null);

  const list = useMemo(() => {
    if (!data) return [];
    return Object.entries(data)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [data]);

  return (
    <>
      <div className="phead">
        <div className="backbtn" style={{ visibility: 'hidden' }}>‹</div>
        <h3>طلباتي</h3>
      </div>

      {list.length === 0 ? (
        <div className="empty">لسه مابعتش طلبات
          <br />اطلب منتج من الأقسام أو خدمة من خدماتي</div>
      ) : (
        <div style={{ paddingTop: 10 }}>
          {list.map((r) => (
            <div key={r.id} className="reqcard">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="rtype">{summary(r)}</span>
                <span className={`status ${r.status === 'done' || r.status === 'sold' ? 'done' : ''}`}>{statusLabel(r.status)}</span>
              </div>
              {r.reply ? <div className="reply"><span className="rlabel">رد المحل</span>{r.reply}</div> : null}
              <div className="when">{timeAgo(r.createdAt)}</div>
              {wa && (
                <a className="wabtn" target="_blank" rel="noreferrer"
                  href={`https://wa.me/${wa}?text=${encodeURIComponent(`أهلًا، بسأل عن طلبي${name ? ` (باسم ${name})` : ''}: ${summary(r).replace(/^طلبت: /, '')}`)}`}>
                  تابع حالة الطلب على واتساب
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
