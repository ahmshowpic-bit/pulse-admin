// إرسال كل أنواع الطلبات والرسائل من مكان واحد:
// تنضيف النص + حدود الطول + حد المعدل (من الجهاز ومن قواعد Firebase) + وقت السيرفر.
import { db, ref, push, get, update, onValue, ServerValue, authReady } from './firebase';
import { cleanText, cleanName, cleanDigits, LIMITS } from './sanitize';

const MIN_GAP = 15000;          // 15 ثانية بين كل طلبين
const DAY = 86400000;
const MAX_DAY = 30;             // أقصى عدد طلبات في اليوم لكل جهاز
const LAST_KEY = 'req_last_sent';

let serverOffset = 0;
try { onValue(ref(db, '.info/serverTimeOffset'), (s) => { serverOffset = Number(s.val()) || 0; }); } catch (e) { /* تجاهل */ }

function fail(msg, code) { const e = new Error(msg); e.arabic = msg; e.code = code || 'req'; return e; }
const WAIT_MSG = 'استنى شوية قبل ما تبعت تاني.';
const DAY_MSG = 'وصلت للحد اليومي للطلبات. جرّب بكرة أو كلمنا على واتساب.';
const DUP_MSG = 'طلبك وصلنا قبل كده وهنرد عليك قريب.';

// تنضيف سطر أو أكتر من تفاصيل الطلب مع الحفاظ على الأسطر
export function cleanDetails(s) { return cleanText(s, LIMITS.details); }

export async function submitRequest(visitorId, p) {
  if (!visitorId) throw fail('استنى ثانية وحاول تاني.');
  const type = cleanText(p.type, 30);
  const name = cleanName(p.name);
  const details = cleanDetails(p.details);
  if (!type || !details) throw fail('البيانات ناقصة.');
  if (name.length < 2) throw fail('الاسم مش واضح.');

  let lastLocal = 0;
  try { lastLocal = Number(localStorage.getItem(LAST_KEY)) || 0; } catch (e) { /* تجاهل */ }
  if (Date.now() - lastLocal < MIN_GAP) throw fail(WAIT_MSG, 'rate');

  const user = await authReady;
  const key = push(ref(db, `requests/${visitorId}`)).key;
  const data = { type, name, details, createdAt: ServerValue.TIMESTAMP, status: 'new' };
  const phone = cleanDigits(p.phone, 11);
  if (phone) data.phone = phone;
  if (p.productId) data.productId = cleanText(p.productId, 80);

  // طلب واحد مفتوح لكل منتج لكل عميل: فحص مبكر برسالة ودية، والقواعد بتفرضه النهائي.
  // لما الطلب يتقفل من اللوحة (done أو مسح) العلامة بتتمسح والمنتج بيتاح تاني.
  let openPath = null;
  if (data.productId) {
    openPath = `openRequests/${visitorId}/${data.productId}`;
    try {
      const dupSnap = await get(ref(db, openPath));
      if (dupSnap.exists()) throw fail(DUP_MSG, 'dup');
    } catch (e) {
      if (e && e.code === 'dup') throw e;
      // قواعد أقدم مفيهاش openRequests: القراءة مرفوضة — بنكمّل من غير الفحص المبكر
    }
  }

  const plain = { [`requests/${visitorId}/${key}`]: data };
  // ملخص مسطح للوحة التحكم (ترقيم وتزامن أسرع). بيتبعت لوحده بعد الطلب عشان
  // لو القواعد لسه قديمة (مفيهاش requestsFeed) الطلب نفسه ميفشلش.
  const feed = { visitorId, type, name, status: 'new', createdAt: ServerValue.TIMESTAMP, updatedAt: ServerValue.TIMESTAMP };
  if (data.productId) feed.productId = data.productId;
  let withLimits = null;
  if (user) {
    let cur = null;
    try { const snap = await get(ref(db, `limits/${visitorId}`)); cur = snap.val(); } catch (e) { cur = null; }
    const now = Date.now() + serverOffset;
    if (cur && cur.last && cur.last > now - MIN_GAP) throw fail(WAIT_MSG, 'rate');
    let lim;
    if (cur && cur.dayStart && cur.dayStart > now - DAY) {
      if ((cur.count || 0) >= MAX_DAY) throw fail(DAY_MSG, 'day');
      lim = { last: ServerValue.TIMESTAMP, dayStart: cur.dayStart, count: (cur.count || 0) + 1 };
    } else {
      lim = { last: ServerValue.TIMESTAMP, dayStart: ServerValue.TIMESTAMP, count: 1 };
    }
    withLimits = { ...plain, [`limits/${visitorId}`]: lim };
  }

  // المحاولات بالترتيب: طلب + حدود + علامة المنتج ← بدون العلامة (قواعد أقدم) ← الطلب لوحده (أقدم)
  const attempts = [];
  if (openPath) attempts.push({ ...(withLimits || plain), [openPath]: { requestId: key, createdAt: ServerValue.TIMESTAMP } });
  attempts.push(withLimits || plain);
  if (withLimits) attempts.push(plain);
  let sent = false;
  for (let i = 0; i < attempts.length; i++) {
    try { await update(ref(db), attempts[i]); sent = true; break; }
    catch (e) {
      if (!/permission|denied/i.test(String(e && (e.code || e.message)))) throw e;
      if (i === 0 && openPath) {
        // الرفض ممكن يكون بسبب علامة اتكتبت للتو (ضغطتين ورا بعض) — نتأكد ونطلع الرسالة الودية
        try {
          const dupSnap = await get(ref(db, openPath));
          if (dupSnap.exists()) throw fail(DUP_MSG, 'dup');
        } catch (e2) { if (e2 && e2.code === 'dup') throw e2; }
      }
    }
  }
  if (!sent) throw fail(WAIT_MSG, 'rate');
  try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) { /* تجاهل */ }
  // محاولة منفصلة: الفشل هنا (قواعد أقدم) ميأثرش على الطلب
  try { await update(ref(db), { [`requestsFeed/${key}`]: feed }); } catch (e) { /* تجاهل: اللوحة بتشتغل بالوضع القديم */ }
}
