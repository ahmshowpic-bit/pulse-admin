// كاش IndexedDB بسيط من غير مكتبات: مفاتيح + عناصر قوائم + علامات مزامنة.
const DB = 'almotakhasess-admin';
let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('kv');            // علامات المزامنة والإعدادات الصغيرة
      d.createObjectStore('items');         // عناصر القوائم: `${node}/${id}`
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
const tx = async (store, mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out && out._v !== undefined ? out._v : undefined);
    t.onerror = () => rej(t.error);
  });
};
export const cacheGet = (k) => open().then((d) => new Promise((res) => {
  const q = d.transaction('kv').objectStore('kv').get(k);
  q.onsuccess = () => res(q.result);
  q.onerror = () => res(undefined);
}));
export const cacheSet = async (k, v) => { try { await tx('kv', 'readwrite', (s) => s.put(v, k)); } catch (e) { /* تجاهل */ } };
export const itemPut = async (node, id, v) => { try { await tx('items', 'readwrite', (s) => s.put(v, `${node}/${id}`)); } catch (e) { /* تجاهل */ } };
export const itemDel = async (node, id) => { try { await tx('items', 'readwrite', (s) => s.delete(`${node}/${id}`)); } catch (e) { /* تجاهل */ } };
export const itemsAll = (node) => open().then((d) => new Promise((res) => {
  const out = [];
  const q = d.transaction('items').objectStore('items').openCursor();
  q.onsuccess = () => {
    const c = q.result;
    if (!c) return res(out);
    if (String(c.key).startsWith(`${node}/`)) out.push({ id: String(c.key).slice(node.length + 1), ...c.value });
    c.continue();
  };
  q.onerror = () => res(out);
}));
export const cacheClear = async () => {
  try {
    const d = await open();
    await Promise.all(['kv', 'items'].map((st) => new Promise((res) => {
      const t = d.transaction(st, 'readwrite'); t.objectStore(st).clear(); t.oncomplete = res; t.onerror = res;
    })));
  } catch (e) { /* تجاهل */ }
};
