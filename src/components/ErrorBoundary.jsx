import React from 'react';

/* حاجز أخطاء: أي عطل في صفحة بيبان كرسالة عربية واضحة بدل شاشة بيضا،
   والقائمة الجانبية بتفضل زي ما هي عشان تقدر تروح لصفحة تانية.
   بيمسك كمان فشل تحميل صفحة (chunk) بعد تحديث، وبيقول للعميل يحدّث. */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { err: null };
  }

  static getDerivedStateFromError(err) {
    return { err };
  }

  componentDidCatch(err, info) {
    try { console.error('panel page error:', err, info); } catch (e) { /* تجاهل */ }
  }

  render() {
    if (!this.state.err) return this.props.children;
    const msg = String((this.state.err && (this.state.err.message || this.state.err)) || '');
    const lazyFail = /dynamically imported module|Importing a module script failed|Loading chunk/i.test(msg);
    return (
      <div className="crashbox">
        <h3>{lazyFail ? 'الصفحة محتاجة تحديث' : 'حصل خطأ في الصفحة دي'}</h3>
        <div className="muted">
          {lazyFail
            ? 'في نسخة جديدة من اللوحة اتنزلت وانت فاتح الصفحة. اضغط تحديث وهترجع طبيعي.'
            : 'باقي اللوحة شغالة عادي — جرّب صفحة تانية من القائمة، أو حدّث الصفحة.'}
        </div>
        <div className="crashmsg" dir="ltr">{msg}</div>
        <div className="row">
          <button className="btn" onClick={() => window.location.reload()}>تحديث الصفحة</button>
          <button className="btn ghost" onClick={() => this.setState({ err: null })}>جرّب تاني</button>
        </div>
      </div>
    );
  }
}
