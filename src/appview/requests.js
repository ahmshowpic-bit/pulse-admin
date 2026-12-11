export function cleanDetails() {
  return '';
}
export async function submitRequest() {
  const e = new Error('المعاينة للعرض بس — الطلبات بتتبعت من التطبيق.');
  e.arabic = 'دي معاينة بس، مفيش طلبات بتتبعت منها.';
  throw e;
}
