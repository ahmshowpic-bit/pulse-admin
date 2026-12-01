# تحديث لوحة المتخصص Store (النسخة الجديدة)

الريبو: ريبو اللوحة (الـ admin repo). المجلد: الجذر. استبدل الملفات دي بنفس المسارات بالظبط:

- api/send-push.js (بقى يبعت وجهة الإشعار dest)
- api/delete-photos.js (جديد: مسح صور Cloudinary)
- src/App.jsx, src/icons.jsx, src/DestPicker.jsx, src/defaults.js, src/styles.css
- src/pages/{Overview,FixBanner,ContactSettings}.jsx (جديدة)
- src/pages/{Products,Requests,Offers,Push,Settings}.jsx (متعدلة)

## متغيرات Vercel
- موجودة: FIREBASE_SERVICE_ACCOUNT, ADMIN_EMAIL, VITE_* بتاعة Firebase. مفيش تغيير.
- اختيارية لمسح الصور تلقائي: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
  (من Cloudinary → Dashboard → API Keys). من غيرهم: مسح المنتج بيشتغل عادي والصورة بتفضل على Cloudinary، واللوحة بتقولك كده.

## قواعد Firebase
مفيش تغيير مطلوب (merged-rules-v3.json زي ما هو). حقل reply وأنواع الطلبات الجديدة (طلب صيانة، سؤال سعر، سؤال إكسسوار) كلها شغالة بالقواعد الحالية.

## مهم
- الأرقام في بانر الصيانة (+2000، 90%، سنة) أمثلة. غيّرها من الخدمات ← بانر الصيانة.
- الصور اللي اترفعت قبل كده مالهاش public_id، فمسحها هيتم من القاعدة بس.
