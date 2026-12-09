// جسر بين شاشات التطبيق واللوحة: نفس قاعدة البيانات اللي اللوحة متصلة بيها
export { db, ref, onValue, get, update, push, set, remove, query, limitToLast, orderByKey, endBefore } from '../firebase';
import { serverTimestamp } from '../firebase';

export const ServerValue = { get TIMESTAMP() { return serverTimestamp(); } };
export const authReady = Promise.resolve(null);
export const messaging = Promise.resolve(null);
export const auth = null;
