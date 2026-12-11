import { useCallback, useEffect, useRef, useState } from 'react';
import { db, ref, onValue, get, set, update, remove, query, orderByChild, orderByKey, orderByValue, limitToLast, startAfter, endBefore, serverTimestamp } from '../firebase';
import { cacheGet, cacheSet, itemPut, itemDel, itemsAll, cacheClear } from './cache';
export const PAGE = 10;
export const tmo = (p, ms, label) => Promise.race([Promise.resolve(p), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms))]);
const errText = e => String(e && (e.code || e.message) || e).slice(0, 120);
const byNewest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
const IDENTITY_KEYS = ['visitorId', 'type', 'name', 'createdAt', 'productId'];
const isBlank = v => v === undefined || v === null || v === '';
export function identityFrom(item, src) {
  const out = {};
  IDENTITY_KEYS.forEach(k => {
    const v = isBlank(item[k]) ? src ? src[k] : undefined : item[k];
    if (!isBlank(v)) out[k] = v;
  });
  return out;
}
export function feedRowFor(item, patch, existing, now) {
  const identity = identityFrom(item, existing);
  const row = {
    ...patch,
    updatedAt: now
  };
  const filled = {};
  if (!existing) {
    Object.assign(row, identity);
    Object.assign(filled, identity);
  } else {
    Object.keys(identity).forEach(k => {
      if (isBlank(existing[k])) {
        row[k] = identity[k];
        filled[k] = identity[k];
      }
    });
  }
  return {
    row,
    filled
  };
}
export function useRequestsFeed() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const [legacyRaw, setLegacyRaw] = useState(null);
  const [error, setError] = useState('');
  const cursorRef = useRef(null);
  const anchorRef = useRef(0);
  const legacyRef = useRef(false);
  const legacyRawRef = useRef(null);
  const healedRef = useRef(new Set());
  useEffect(() => {
    legacyRef.current = legacy;
  }, [legacy]);
  useEffect(() => {
    legacyRawRef.current = legacyRaw;
  }, [legacyRaw]);
  useEffect(() => {
    let alive = true;
    let unsub = null;
    let unsubLegacy = null;
    (async () => {
      try {
        const cached = await tmo(itemsAll('requestsFeed'), 2500, 'cache');
        if (alive && cached.length) setItems(cached.sort(byNewest));
      } catch (e) {}
      const USE_FEED = false;
      let feedExists = false;
      if (USE_FEED) {
        try {
          const probe = await tmo(get(query(ref(db, 'requestsFeed'), limitToLast(1))), 15000, 'feedProbe');
          feedExists = probe.exists();
        } catch (e) {
          feedExists = false;
          if (/timeout/.test(String(e && e.message))) setError('الاتصال بطيء، لسه بيحاول… (' + errText(e) + ')');
        }
        if (!alive) return;
      }
      if (!feedExists) {
        setLegacy(true);
        setLoading(false);
        let got = false;
        const watchdog = setTimeout(() => {
          if (alive && !got) setError('القراءة بتاخد وقت طويل. جرّب تحديث الصفحة.');
        }, 10000);
        unsubLegacy = onValue(ref(db, 'requests'), snap => {
          got = true;
          clearTimeout(watchdog);
          if (alive) {
            setLegacyRaw(snap.val() || {});
            setError('');
          }
        }, e => {
          clearTimeout(watchdog);
          if (alive) setError('القراءة اترفضت: ' + errText(e));
        });
        return;
      }
      const lastSync = Number(await cacheGet('sync:feed:updatedAt')) || 0;
      anchorRef.current = lastSync;
      try {
        const delta = await get(query(ref(db, 'requestsFeed'), orderByChild('updatedAt'), startAfter(lastSync)));
        if (alive && delta.exists()) {
          let maxU = lastSync;
          const fresh = [];
          delta.forEach(c => {
            const v = {
              id: c.key,
              ...c.val()
            };
            fresh.push(v);
            if (v.updatedAt > maxU) maxU = v.updatedAt;
          });
          for (const v of fresh) await itemPut('requestsFeed', v.id, v);
          await cacheSet('sync:feed:updatedAt', maxU);
          anchorRef.current = maxU;
          setItems(cur => {
            const map = new Map(cur.map(i => [i.id, i]));
            fresh.forEach(v => map.set(v.id, v));
            return [...map.values()].sort(byNewest);
          });
        }
      } catch (e) {}
      try {
        const lastTomb = Number(await cacheGet('sync:tomb')) || 0;
        const tombs = await get(query(ref(db, 'deletedIds/requestsFeed'), orderByValue(), startAfter(lastTomb)));
        if (alive && tombs.exists()) {
          let maxT = lastTomb;
          const gone = [];
          tombs.forEach(c => {
            gone.push(c.key);
            if (Number(c.val()) > maxT) maxT = Number(c.val());
          });
          for (const id of gone) await itemDel('requestsFeed', id);
          await cacheSet('sync:tomb', maxT);
          setItems(cur => cur.filter(i => !gone.includes(i.id)));
        }
      } catch (e) {}
      setItems(cur => cur);
      let curItems = [];
      try {
        curItems = await tmo(itemsAll('requestsFeed'), 2500, 'cache2');
      } catch (e) {}
      if (!curItems.length) {
        try {
          const first = await get(query(ref(db, 'requestsFeed'), orderByChild('createdAt'), limitToLast(PAGE)));
          if (alive && first.exists()) {
            const page = [];
            first.forEach(c => page.push({
              id: c.key,
              ...c.val()
            }));
            for (const v of page) await itemPut('requestsFeed', v.id, v);
            setItems(page.sort(byNewest));
            setHasMore(page.length === PAGE);
            cursorRef.current = page.reduce((m, v) => Math.min(m, v.createdAt || Infinity), Infinity);
          }
        } catch (e) {}
      } else {
        setHasMore(true);
        cursorRef.current = curItems.reduce((m, v) => Math.min(m, v.createdAt || Infinity), Infinity);
      }
      setLoading(false);
      unsub = onValue(query(ref(db, 'requestsFeed'), orderByChild('updatedAt'), startAfter(anchorRef.current)), async snap => {
        if (!alive || !snap.exists()) return;
        const fresh = [];
        snap.forEach(c => fresh.push({
          id: c.key,
          ...c.val()
        }));
        for (const v of fresh) await itemPut('requestsFeed', v.id, v);
        setItems(cur => {
          const map = new Map(cur.map(i => [i.id, i]));
          fresh.forEach(v => map.set(v.id, v));
          return [...map.values()].sort(byNewest);
        });
      });
    })();
    return () => {
      alive = false;
      if (unsub) unsub();
      if (unsubLegacy) unsubLegacy();
    };
  }, []);
  const loadMore = useCallback(async () => {
    const cursor = cursorRef.current;
    if (cursor == null || cursor === Infinity) return;
    const q = query(ref(db, 'requestsFeed'), orderByChild('createdAt'), endBefore(cursor), limitToLast(PAGE));
    const snap = await get(q);
    if (!snap.exists()) {
      setHasMore(false);
      return;
    }
    const page = [];
    snap.forEach(c => page.push({
      id: c.key,
      ...c.val()
    }));
    for (const v of page) await itemPut('requestsFeed', v.id, v);
    cursorRef.current = page.reduce((m, v) => Math.min(m, v.createdAt || Infinity), Infinity);
    setHasMore(page.length === PAGE);
    setItems(cur => {
      const map = new Map(cur.map(i => [i.id, i]));
      page.forEach(v => map.set(v.id, v));
      return [...map.values()].sort(byNewest);
    });
  }, []);
  const patchEntry = useCallback(async (item, patch) => {
    const now = serverTimestamp();
    let existing = null;
    let known = false;
    try {
      const snap = await tmo(get(ref(db, `requestsFeed/${item.id}`)), 15000, 'feedRow');
      known = true;
      existing = snap.exists() ? snap.val() || {} : null;
    } catch (e) {
      known = false;
    }
    const vid = item.visitorId || existing && existing.visitorId || '';
    const writeFeed = !legacyRef.current || !!existing || !known && !!vid;
    const {
      row: feedRow
    } = feedRowFor(item, patch, known ? existing : null, now);
    const writePatch = patch.reply ? {
      ...patch,
      replyAt: now
    } : patch;
    const paths = {};
    if (vid) {
      Object.entries(writePatch).forEach(([k, v]) => {
        paths[`requests/${vid}/${item.id}/${k}`] = v;
      });
    }
    if (writeFeed) {
      Object.entries(feedRow).forEach(([k, v]) => {
        paths[`requestsFeed/${item.id}/${k}`] = v;
      });
    }
    if (item.productId && vid) {
      const marker = `openRequests/${vid}/${item.productId}`;
      if (patch.status === 'done') paths[marker] = null;else if (patch.status === 'new') paths[marker] = {
        requestId: item.id,
        createdAt: now
      };
    }
    if (!Object.keys(paths).length) return;
    try {
      await update(ref(db), paths);
    } catch (e) {
      if (!/permission|denied/i.test(String(e && (e.code || e.message)))) throw e;
      if (vid) await update(ref(db, `requests/${vid}/${item.id}`), writePatch);
    }
    if (writeFeed) {
      const merged = {
        ...item,
        ...feedRow,
        updatedAt: Date.now()
      };
      try {
        await itemPut('requestsFeed', item.id, merged);
      } catch (e) {}
      setItems(cur => {
        const map = new Map(cur.map(i => [i.id, i]));
        map.set(item.id, {
          ...(map.get(item.id) || {}),
          ...merged
        });
        return [...map.values()].sort(byNewest);
      });
    }
  }, []);
  const deleteEntry = useCallback(async item => {
    const paths = {
      [`requests/${item.visitorId}/${item.id}`]: null,
      [`requestsFeed/${item.id}`]: null,
      [`deletedIds/requestsFeed/${item.id}`]: serverTimestamp()
    };
    if (item.productId) paths[`openRequests/${item.visitorId}/${item.productId}`] = null;
    try {
      await update(ref(db), paths);
    } catch (e) {
      if (!/permission|denied/i.test(String(e && (e.code || e.message)))) throw e;
      await update(ref(db), {
        [`requests/${item.visitorId}/${item.id}`]: null
      });
    }
    await itemDel('requestsFeed', item.id);
    setItems(cur => cur.filter(i => i.id !== item.id));
  }, []);
  const getFull = useCallback(async item => {
    let vid = item.visitorId || '';
    if (!vid) {
      const all = legacyRawRef.current || {};
      for (const [v, reqs] of Object.entries(all)) {
        if (reqs && typeof reqs === 'object' && reqs[item.id]) {
          vid = v;
          break;
        }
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
        IDENTITY_KEYS.forEach(k => {
          const v = k === 'visitorId' ? vid : isBlank(item[k]) ? data[k] : item[k];
          if (!isBlank(v)) fix[k] = v;
        });
        try {
          await update(ref(db, `requestsFeed/${item.id}`), {
            ...fix,
            updatedAt: serverTimestamp()
          });
        } catch (e) {}
      }
      return {
        id: item.id,
        visitorId: vid,
        ...data
      };
    } catch (e) {
      return null;
    }
  }, []);
  return {
    items,
    loading,
    error,
    hasMore,
    legacy,
    legacyRaw,
    loadMore,
    patchEntry,
    deleteEntry,
    getFull
  };
}
export function usePagedNode(node) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const lastKeyRef = useRef(null);
  const reload = useCallback(() => {
    setError('');
    setLoading(true);
    setTick(t => t + 1);
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const cached = await tmo(itemsAll(node), 2500, 'cache');
        if (alive && cached.length) setItems(cached);
      } catch (e) {}
      try {
        const snap = await tmo(get(ref(db, node)), 15000, 'page');
        const page = [];
        if (snap.exists()) snap.forEach(c => page.push({
          id: c.key,
          ...c.val()
        }));
        page.sort(byNewest);
        for (const v of page) await itemPut(node, v.id, v);
        if (alive) {
          setItems(page);
          try {
            const cachedAll = await tmo(itemsAll(node), 1500, 'cacheclean');
            const live = new Set(page.map(x => x.id));
            for (const c of cachedAll) if (!live.has(c.id)) await itemDel(node, c.id);
          } catch (e) {}
          setHasMore(false);
          if (page.length) lastKeyRef.current = page[page.length - 1].id;
          setError('');
        }
      } catch (e) {
        if (alive) setError(/timeout/.test(String(e && e.message)) ? 'الاتصال بطيء والقراءة خدت وقت طويل. جرّب تحديث.' : 'القراءة فشلت: ' + errText(e));
      }
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [node, tick]);
  const loadMore = useCallback(async () => {
    const cursor = lastKeyRef.current;
    if (cursor == null) return;
    const snap = await get(query(ref(db, node), orderByKey(), endBefore(cursor), limitToLast(PAGE)));
    if (!snap.exists()) {
      setHasMore(false);
      return;
    }
    const page = [];
    snap.forEach(c => page.push({
      id: c.key,
      ...c.val()
    }));
    page.sort(byNewest);
    for (const v of page) await itemPut(node, v.id, v);
    lastKeyRef.current = page[page.length - 1].id;
    setHasMore(page.length === PAGE);
    setItems(cur => {
      const map = new Map(cur.map(i => [i.id, i]));
      page.forEach(v => map.set(v.id, v));
      return [...map.values()].sort(byNewest);
    });
  }, [node]);
  const upsertLocal = useCallback((id, v) => {
    itemPut(node, id, v);
    setItems(cur => {
      const map = new Map(cur.map(i => [i.id, i]));
      map.set(id, {
        id,
        ...v
      });
      return [...map.values()].sort(byNewest);
    });
  }, [node]);
  const removeLocal = useCallback(async id => {
    await itemDel(node, id);
    setItems(cur => cur.filter(i => i.id !== id));
    try {
      await set(ref(db, `deletedIds/${node}/${id}`), serverTimestamp());
    } catch (e) {}
  }, [node]);
  return {
    items,
    loading,
    error,
    hasMore,
    loadMore,
    reload,
    upsertLocal,
    removeLocal
  };
}
export async function bumpStat(key, value) {
  try {
    await set(ref(db, `settings/stats/${key}`), value);
  } catch (e) {}
}
export { cacheClear };
