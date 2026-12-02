{wa && <a className="btn small wa" href={wa} target="_blank" rel="noopener noreferrer">واتساب</a>}
                <button className="btn small danger" style={{ marginInlineStart: 'auto' }} onClick={del}>مسح</button>
              </div>
            </>
          ) : <div className="muted">جاري تحميل التفاصيل…</div>}
        </div>
      )}
    </div>
  );
}

export default function Requests() {
  const { items, loading, error, hasMore, legacy, legacyRaw, loadMore, patchEntry, deleteEntry, getFull } = useRequestsFeed();
  const [filter, setFilter] = useState('الكل');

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
  const types = ['الكل', ...new Set(list.map((i) => i.type || 'طلب'))];
  const filtered = filter === 'الكل' ? list : list.filter((i) => (i.type || 'طلب') === filter);
  const newCount = list.filter((i) => (i.status || 'new') === 'new').length;

  return (
    <>
      {legacy && (
        <div className="notebar">الوضع القديم: الطلبات بتتحمل كلها لأن تطبيقات العملاء لسه ما حدّثتش. لما التحديث ينتشر هتشتغل الصفحات (١٠ كل مرة) تلقائيًا.</div>
      )}
      <div className="chipsbar">
        {types.slice(0, 8).map((t) => (
          <button key={t} className={`chipbtn ${filter === t ? 'on' : ''}`} onClick={() => setFilter(t)}>{t}</button>
        ))}
        <span className="muted" style={{ marginInlineStart: 'auto', fontSize: 12 }}>{newCount} جديد</span>
      </div>
      {error && <div className="denied">{error}</div>}
      {loading && <div className="empty">جاري التحميل…</div>}
      {!loading && filtered.length === 0 && <div className="empty">مفيش طلبات</div>}
      {filtered.map((r) => <Row key={r.id} item={r} patchEntry={patchEntry} deleteEntry={deleteEntry} getFull={legacy ? async () => r : getFull} />)}
      {!legacy && hasMore && filtered.length > 0 && (
        <button className="more" onClick={loadMore}>عرض المزيد <span>(١٠ كل مرة)</span></button>
      )}
    </>
  );
}
{wa && <a className="btn small wa" href={wa} target="_blank" rel="noopener noreferrer">واتساب</a>}
                <button className="btn small danger" style={{ marginInlineStart: 'auto' }} onClick={del}>مسح</button>
              </div>
            </>
          ) : <div className="muted">جاري تحميل التفاصيل…</div>}
        </div>
      )}
    </div>
  );
}

export default function Requests() {
  const { items, loading, error, hasMore, legacy, legacyRaw, loadMore, patchEntry, deleteEntry, getFull } = useRequestsFeed();
  const [filter, setFilter] = useState('الكل');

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
  const types = ['الكل', ...new Set(list.map((i) => i.type || 'طلب'))];
  const filtered = filter === 'الكل' ? list : list.filter((i) => (i.type || 'طلب') === filter);
  const newCount = list.filter((i) => (i.status || 'new') === 'new').length;

  return (
    <>
      {legacy && (
        <div className="notebar">الوضع القديم: الطلبات بتتحمل كلها لأن تطبيقات العملاء لسه ما حدّثتش. لما التحديث ينتشر هتشتغل الصفحات (١٠ كل مرة) تلقائيًا.</div>
      )}
      <div className="chipsbar">
        {types.slice(0, 8).map((t) => (
          <button key={t} className={`chipbtn ${filter === t ? 'on' : ''}`} onClick={() => setFilter(t)}>{t}</button>
        ))}
        <span className="muted" style={{ marginInlineStart: 'auto', fontSize: 12 }}>{newCount} جديد</span>
      </div>
      {error && <div className="denied">{error}</div>}
      {loading && <div className="empty">جاري التحميل…</div>}
      {!loading && filtered.length === 0 && <div className="empty">مفيش طلبات</div>}
      {filtered.map((r) => <Row key={r.id} item={r} patchEntry={patchEntry} deleteEntry={deleteEntry} getFull={legacy ? async () => r : getFull} />)}
      {!legacy && hasMore && filtered.length > 0 && (
        <button className="more" onClick={loadMore}>عرض المزيد <span>(١٠ كل مرة)</span></button>
      )}
    </>
  );
}
