#!/usr/bin/env node
/* بينسخ ملف أنماط التطبيق (01-app/src/styles.css) حرفيًا لـ src/appview/app-styles.css.
   الملف الناتج نسخة بايت ببايت من أنماط التطبيق (من غير أي زيادة)، عشان يفضل نفس الملف اللي بيتشحن.
   المعاينة في اللوحة بتستخدم نفس الملف ده جوّه الإطار، فمفيش نسخة تانية من الأنماط تتفرّع.

   الاستخدام:
     node scripts/sync-app-styles.mjs            # يحدّث الملف
     node scripts/sync-app-styles.mjs --check    # يتأكد إنه مطابق (بيرجع 1 لو مختلف)
     node scripts/sync-app-styles.mjs --print    # يطبع قواعد العرض من التطبيق

   مكان التطبيق: ../01-app/src/styles.css (افتراضي)، أو --app <مسار الملف>، أو APP_SRC. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const panelRoot = path.resolve(here, '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const print = args.includes('--print');
const appIdx = args.indexOf('--app');
const appCssPath = appIdx >= 0
  ? path.resolve(process.cwd(), args[appIdx + 1])
  : path.resolve(process.env.APP_SRC || path.join(panelRoot, '..', '01-app', 'src', 'styles.css'));
const outPath = path.join(panelRoot, 'src', 'appview', 'app-styles.css');

// القواعد اللي شريحة العرض معتمدة عليها — لو التطبيق غيّر أي واحدة منها، الفرق بيبان هنا
const OFFER_SELECTORS = ['.car {', '.slide {', '.slide.img {', '.sbadge {', '.sgo {', '.scap {', '.scap span {', '.cdots {', '.slide h3 {', '.slide p {', '.hs1 {'];

if (!fs.existsSync(appCssPath)) {
  console.error(`مش لاقي أنماط التطبيق في: ${appCssPath}
شغّل الأمر من جوه 02-panel والتطبيق جنبه (01-app/src/styles.css)، أو حدّد المسار:
  node scripts/sync-app-styles.mjs --app /path/to/01-app/src/styles.css`);
  process.exit(2);
}

const source = fs.readFileSync(appCssPath, 'utf8');
const next = source;

if (print) {
  const lines = source.split('\n');
  console.log(`# ${appCssPath}\n`);
  for (const sel of OFFER_SELECTORS) {
    const hit = lines.find((l) => l.trim().startsWith(sel));
    console.log(hit ? hit.trim() : `${sel}  (مش موجود)`);
  }
  process.exit(0);
}

const missing = OFFER_SELECTORS.filter((sel) => !source.split('\n').some((l) => l.trim().startsWith(sel)));

if (check) {
  const current = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '';
  if (current === next) {
    console.log(`✔ app-styles.css مطابق لـ ${appCssPath}`);
    if (missing.length) console.log(`⚠ قواعد مش موجودة في التطبيق: ${missing.join(' ')}`);
    process.exit(0);
  }
  const a = current.split('\n');
  const b = next.split('\n');
  const at = a.findIndex((l, i) => l !== b[i]);
  console.error(`✖ app-styles.css قديم — التطبيق اتغيّر. أول سطر مختلف: ${at + 1}`);
  console.error(`  اللوحة: ${String(a[at] ?? '').slice(0, 120)}`);
  console.error(`  التطبيق: ${String(b[at] ?? '').slice(0, 120)}`);
  console.error('  شغّل: node scripts/sync-app-styles.mjs');
  process.exit(1);
}

fs.writeFileSync(outPath, next);
console.log(`✔ اتحدّث ${path.relative(panelRoot, outPath)} من ${appCssPath} (${source.length} حرف)`);
if (missing.length) console.log(`⚠ قواعد مش موجودة في التطبيق: ${missing.join(' ')}`);
