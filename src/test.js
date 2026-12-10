
import { animeFileIn, animeFileOut, animeFileText, animLogic, animeIn } from './lib/anime-portable';
const out = (m) => { document.getElementById('out').textContent += m + '\n'; };
const J = (x) => JSON.stringify(x);
async function main() {
  const old = await (await fetch('/his.json')).text();
  const r1 = animeFileIn(old);
  out('1) استيراد ملف Lottie القديم: ok=' + r1.ok + ' | رسالة: ' + (r1.error || '—'));

  const vid = {
    id: 'v1', name: 'فيديو تجريبي', asset: 'video', status: 'live', aspect: '16:9', fit: 'cover', bannerH: 240,
    bg: { type: 'solid', color: '#0B0F14' }, overlay: { enabled: false, title: 'خصم 20%', subtitle: 'على أول طلب', badge: 'جديد', color: '#FFFFFF' },
    video: { src: 'https://res.cloudinary.com/daj9zojx4/video/upload/v1700000000/test.mp4', poster: 'https://res.cloudinary.com/daj9zojx4/video/upload/so_1,w_800/test.jpg', w: 1280, h: 720, durationMs: 15000, loop: true, muted: true },
    placement: { surface: 'home-hero', order: 2 },
  };
  const f = animeFileOut([vid], {});
  const t = animeFileText(f);
  let ok = false; try { JSON.parse(t); ok = true; } catch (e) { out('parse err ' + e.message); }
  const L = f.animations[0].logic;
  out('2) تصدير فيديو: bytes=' + t.length + ' jsonOk=' + ok + ' logicKeys=' + J(Object.keys(L)));
  out('   fileKeys=' + J(Object.keys(f.logic)));
  out('   specs.video=' + J(L.specs.video));
  out('   safeArea=' + J({ container: L.safeArea.container, margin: L.safeArea.margin, safeBox: L.safeArea.safeBox, crop: L.safeArea.crop }));
  out('   prompt.ar=' + L.videoPrompt.ar);
  out('   briefVideo.ar=' + L.briefVideo.ar);
  out('   أي ذكر لـ Lottie في البلوك؟ ' + (/lottie/i.test(J(L)) ? 'آه' : 'لأ'));
  const back = animeFileIn(t);
  out('3) استيراد الملف المصدَّر: ok=' + back.ok + (back.ok ? ' | src=' + back.value.animations[0].value.video.src.slice(0, 44) + ' dur=' + back.value.animations[0].value.video.durationMs : ' | ' + back.error));

  // إعلان من غير فيديو (صورة/خلفية): التصدير بيتخطاه والاستيراد بيرفضه بـ video.src مطلوب
  const img = { id: 'i1', name: 'صورة وخلفية', asset: 'video', video: { src: '' }, bg: { type: 'solid', color: '#241A12' } };
  const f2 = animeFileOut([img], {});
  out('4) إعلان من غير فيديو: عدد الإعلانات في الملف=' + f2.animations.length + ' | برومبت موجود=' + !!f2.logic.videoPrompt);
  let msg = '';
  try { animeIn({ id: 'x', name: 'بدون فيديو', asset: 'video', video: { src: '' } }, 0); } catch (e) { msg = e.message; }
  out('   استيراد إعلان من غير فيديو: ' + msg);
  out('5) logic لإعلان من غير فيديو (animLogic مباشرة): ' + J(animLogic({ name: 'صورة', bg: { type: 'solid', color: '#241A12' }, overlay: { title: 'عرض' } }).brief.ar));
  window.__done = true;
}
main().catch((e) => { out('FATAL ' + (e && e.message)); window.__done = true; });
