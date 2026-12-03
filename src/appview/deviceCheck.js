// أدوات فحص الجهاز مالهاش لازمة في اللوحة — نسخة فاضية عشان شاشة المعاينة تتبني
export const deviceCheckAvailable = () => false;
export const dcInfo = async () => ({});
export const dcUsage = async () => ({});
export const dcUsageAccess = async () => false;
export const dcOpenUsageAccess = async () => {};
export const dcOpenAppSettings = async () => {};
export function fmtBytes(n) { return String(n || 0); }
export const gb1 = (n) => (Number(n) / 1073741824).toFixed(1);
export async function speedTest() { return 0; }
export const HEALTH = {};
export function analyze() { return null; }
export function buildReport() { return ''; }
