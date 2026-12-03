import React, { useMemo, useState } from 'react';
import { useNode } from '../hooks';
import { usePagedNode } from '../lib/feed';
import Home from '../appview/components/Home';
import Services from '../appview/components/Services';
import Fix from '../appview/components/Fix';
import Contact from '../appview/components/Contact';
import Requests from '../appview/components/Requests';
import '../appview/appview.css';

/* معاينة التطبيق: شاشات التطبيق نفسه (نفس المكوّنات والأنماط) بتترسم هنا بالبيانات الحقيقية.
   صفحة عرض بس: مفيش أي كتابة في قاعدة البيانات من هنا. */

const SCREENS = [
  ['home', 'الرئيسية'],
  ['services', 'خدماتي'],
  ['fix', 'صيانة'],
  ['contact', 'تواصل'],
  ['requests', 'طلباتي'],
];

const TAB_OF_DEST = {
  'tab:home': 'home', 'tab:services': 'services', 'tab:fix': 'fix',
  'tab:contact': 'contact', 'tab:requests': 'requests',
};

export default function AppPreview() {
  const [screen, setScreen] = useState('home');
  const settings = useNode('settings', null);
  const products = usePagedNode('products').items || [];
  const offers = usePagedNode('offers').items || [];
  const codes = useNode('codes', null);
  const requestsTree = useNode(screen === 'requests' ? 'requests' : '', null);

  // آخر عميل بعت طلب — عشان شاشة «طلباتي» تتعرض ببيانات حقيقية
  const demoVisitor = useMemo(() => {
    const all = requestsTree || {};
    let best = '';
    let bestAt = -1;
    Object.entries(all).forEach(([vid, reqs]) => {
      if (!reqs || typeof reqs !== 'object') return;
      Object.values(reqs).forEach((r) => {
        const at = Number(r && r.createdAt) || 0;
        if (at > bestAt) { bestAt = at; best = vid; }
      });
    });
    return best;
  }, [requestsTree]);

  const count = {
    products: products.length,
    offers: offers.length,
    requests: demoVisitor ? Object.keys((requestsTree || {})[demoVisitor] || {}).length : 0,
  };

  const goTab = (t) => { if (SCREENS.some(([k]) => k === t)) setScreen(t); };
  const openDest = (dest) => { const t = TAB_OF_DEST[dest]; if (t) setScreen(t); };

  const ready = !!settings;

  return (
    <>
      <div className="pagehead">
        <div>
          <h3>معاينة التطبيق</h3>
          <div className="muted">نفس شاشات التطبيق بالبيانات اللي عندك — أي تعديل في اللوحة بيبان هنا على طول.</div>
        </div>
        <div className="segbar">
          {SCREENS.map(([k, label]) => (
            <button key={k} className={`segbtn ${screen === k ? 'on' : ''}`} onClick={() => setScreen(k)}>{label}</button>
          ))}
        </div>
      </div>

      <div className="appprev">
        <div className="phonebox">
          <div className="phonetop"><span>9:41</span><span className="notch" /><span>▮▮▮</span></div>
          <div className="phonescroll">
            {!ready ? <div className="pvempty">جاري تحميل بيانات المحل…</div> : (
              <div className="appview">
                {screen === 'home' && (
                  <Home settings={settings} products={products} offers={offers} name="عميل" visitorId="" goTab={goTab} openDest={openDest} onOrder={() => {}} onOpen={() => {}} />
                )}
                {screen === 'services' && (
                  <Services visitorId="" name="عميل" settings={settings} codesData={codes} goTab={goTab} />
                )}
                {screen === 'fix' && <Fix settings={settings} visitorId="" name="عميل" />}
                {screen === 'contact' && <Contact visitorId="" name="عميل" settings={settings} />}
                {screen === 'requests' && (
                  demoVisitor
                    ? <Requests visitorId={demoVisitor} name="عميل" settings={settings} />
                    : <div className="pvempty">مفيش طلبات لسه — أول طلب يوصل هيتعرض هنا زي ما العميل بيشوفه.</div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="sidecard">
          <h4>إيه اللي بيتعرض</h4>
          <div className="muted">الشاشة اللي جنبك هي التطبيق نفسه، مش رسمة زيها. اللي بيتغير هنا هو اللي العميل هيشوفه.</div>
          <div className="sidecounts">
            <div><b>{count.products}</b><span>منتج</span></div>
            <div><b>{count.offers}</b><span>عرض</span></div>
            <div><b>{count.requests}</b><span>طلب لآخر عميل</span></div>
          </div>
          <div className="sidenote">
            <b>طلباتي</b> بتتعرض بطلبات آخر عميل بعت — عشان تشوف الرد والحالة زي ما هو شايفهم.
          </div>
          <div className="sidenote">
            المعاينة للعرض بس: مفيش أي حاجة بتتكتب في قاعدة البيانات، وأي زرار «اطلب» هنا مش بيبعت طلب.
          </div>
          <div className="sidefoot muted">الأقسام في الرئيسية: جديدة، مستعملة، جراب أو اسكرينة، صيانة.</div>
        </div>
      </div>
    </>
  );
}
