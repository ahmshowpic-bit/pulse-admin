// مواصفات ملف «الإعلان» — نفس النص اللي بيطلع في ملف التصدير حرفيًا.
// المصدر: anim-spec-export.json — متعدلوش بإيد.
export const ANIME_KIND = 'almotakhasess/anim@1';
export const ANIME_SCHEMA = 1;
export const ANIME_README = [
  "الملف ده بيوصّف قسم «الإعلان» في لوحة المتخصص وفي التطبيق. أي إيجنت أو مصمم يقدر يقراه لوحده ويطلّع منه ملف إعلان شغال من غير أي شرح إضافي.",
  "القسم بقى إعلان فيديو بس: كل إعلان = ملف فيديو (mp4 أو webm) + بيانات العرض (الترتيب، النص اللي فوقه، الخلفية). حد الحجم 50 ميجا وحد المدة 120 ثانية.",
  "الاستيراد: اللوحة ← قسم «الإعلان» ← «استيراد» ← اختار ملف .json أو .txt بنفس الشكل ده. الملف بيتفحص كله قبل أي حفظ: لو فيه حقل غلط أو قيمة بره الحدود، الاستيراد بيترفض برسالة بتقول اسم الحقل المرفوض، ومفيش أي حاجة بتتكتب.",
  "التصدير: نفس الشكل بالظبط، بس فيه كل الإعلانات اللي في القسم وقت التصدير.",
  "كل ملف تصدير فيه بلوك logic: وصف الإعلان بالعربي والإنجليزي (brief)، المشاهد بالترتيب بمُددها (scenes)، الأصل الكامل (assets)، طريقة العرض (playback)، مواصفات الكادر والفيديو (specs)، وبرومبت جاهز لتوليد فيديو (videoPrompt) مع الهامش الآمن (safeArea) ووصف المشاهد للفيديو (briefVideo). البلوك ده للقراءة بس — الاستيراد بيتجاهله.",
  "الفيديو بيشتغل تلقائي وصامت ومتكرر وبيملأ إطار البانر (cover)، وبيتحفظ على جهاز العميل أول تشغيل فيشتغل من غير نت بعد كده. لو الجهاز مش بيدعم شفافية webm بيشتغل fallbackSrc (mp4 بخلفية سادة).",
  "الإعلان فيديو بس: Lottie اتشال خلاص من اللوحة والتطبيق. ملف تصدير قديم فيه lottie أو sequence بيترفض عند الاستيراد برسالة واضحة، ومفيش أي إعلان Lottie بيظهر في البانر.",
  "النص اللي فوق الإعلان (عنوان/سطر/شارة) بيتكتب من اللوحة. الشارة فاضية افتراضيًا ومش بتظهر لو فاضية. النص عادي بدون إيموجي.",
  "الترتيب: لو أكتر من إعلان حالته «ظاهر في التطبيق»، التطبيق بيعرض اللي placement.order بتاعه أصغر. لو مفيش إعلان ظاهر، البانر بيتشال من الرئيسية خالص.",
  "أي إعلان جديد: انسخ أي مثال من أمثلة animations تحت، غيّر video.src وحقل id، وسيبه على status=draft لحد ما يتراجع.",
  "حذف الأصول: أي فيديو مرفوع من اللوحة بيتمسح من Cloudinary لما الإعلان يتمسح أو الفيديو يتستبدل، وما بيتحذفش أصل مستخدم في سجل تاني."
];
export const ANIME_APP = {
  "name": "المتخصص Store",
  "package": "app.vercel.ahmed_pulse.twa",
  "panel": "https://pulse-admin-zeta.vercel.app",
  "surface": "الصفحة الرئيسية — كارت البانر اللي تحت الترحيب",
  "renders": "اللوحة: عنصر <video>. التطبيق: نفس عنصر الفيديو جوه WebView (Capacitor) — نفس الملف بيتشغّل زي بعضه في الاتنين."
};
export const ANIME_SPEC = {
  "units": {
    "x": "٪ من عرض الكارت (0–100)",
    "y": "٪ من ارتفاع الكارت (0–100)",
    "bannerH": "بكسل منطقي (CSS px) لارتفاع كارت البانر في التطبيق",
    "fontSize": "٪ من أصغر بُعد للكارت (الخط والأشكال بتتقاس بيه عشان تتظبط على أي شاشة)",
    "durationMs": "مللي ثانية"
  },
  "animation": {
    "id": {
      "type": "string",
      "note": "معرّف فريد داخل القسم، حروف إنجليزي وأرقام وشرطة، 1–40"
    },
    "name": {
      "type": "string",
      "limit": "1–60 حرف",
      "note": "الاسم اللي بيظهر في اللوحة"
    },
    "status": {
      "type": "enum",
      "values": [
        "draft",
        "live",
        "paused"
      ],
      "note": "المسودة مش بتظهر في التطبيق. live بس هي اللي بتظهر"
    },
    "aspect": {
      "type": "enum",
      "values": [
        "1:1",
        "4:5",
        "9:16",
        "3:2",
        "16:9"
      ],
      "note": "نسبة الكارت. 3:2 هو المقاس المقترح لبانر الرئيسية"
    },
    "fit": {
      "type": "enum",
      "values": [
        "contain",
        "cover"
      ],
      "default": "contain",
      "note": "contain = الأنمي تبان كاملة وباقي الكارت ياخد لون الخلفية. cover = تملأ الكارت وتقص الجناب"
    },
    "bannerH": {
      "type": "number",
      "min": 120,
      "max": 420,
      "default": 220,
      "note": "ارتفاع كارت البانر في التطبيق"
    },
    "bg": {
      "type": "object",
      "keys": {
        "type": {
          "values": [
            "solid",
            "gradient"
          ],
          "default": "solid"
        },
        "color": {
          "type": "color",
          "format": "#RRGGBB",
          "default": "#0B0F14"
        },
        "from": {
          "type": "color",
          "format": "#RRGGBB"
        },
        "to": {
          "type": "color",
          "format": "#RRGGBB"
        },
        "angle": {
          "type": "number",
          "min": 0,
          "max": 360
        }
      },
      "note": "الخلفية اللي بتظهر ورا الأنمي وبتكمّل باقي الكارت لما fit=contain"
    },
    "overlay": {
      "type": "object",
      "note": "النص اللي بيتكتب فوق الأنمي (اسم المتجر + سطر صغير). اختياري: لو الأنمي نفسه فيه النص، خليه enabled=false",
      "keys": {
        "enabled": {
          "type": "boolean",
          "default": true
        },
        "title": {
          "type": "string",
          "limit": "1–24 حرف",
          "default": "المتخصص"
        },
        "subtitle": {
          "type": "string",
          "limit": "1–40 حرف"
        },
        "badge": {
          "type": "string",
          "limit": "0–16 حرف",
          "note": "زي «وصل حديثًا» — فاضي = مفيش شارة"
        },
        "color": {
          "type": "color",
          "default": "#FFFFFF"
        },
        "align": {
          "values": [
            "right",
            "center",
            "left"
          ],
          "default": "right"
        },
        "x": {
          "type": "number",
          "min": 0,
          "max": 100,
          "note": "٪ من عرض الكارت"
        },
        "y": {
          "type": "number",
          "min": 0,
          "max": 100
        },
        "bubble": {
          "type": "string",
          "limit": "0–40 حرف",
          "default": "",
          "note": "فقاعة كلام جانب الشخصية وقت الترحيب بس. فاضية = مفيش فقاعة. مش بتظهر في الـidle."
        },
        "font": {
          "values": [
            "plex",
            "cairo",
            "tajawal"
          ],
          "default": "plex",
          "note": "خط النص — الثلاثة مدمجين في اللوحة والتطبيق"
        },
        "size": {
          "type": "number",
          "min": 3,
          "max": 14,
          "default": 7,
          "note": "حجم الخط ٪ من أصغر بُعد للكارت"
        },
        "bg": {
          "type": "color",
          "default": "",
          "note": "خلفية النص #RRGGBB — فاضي = مفيش خلفية"
        },
        "shadow": {
          "type": "boolean",
          "default": true,
          "note": "ظل تحت النص يبان على الفيديو الفاتح"
        }
      }
    },
    "placement": {
      "type": "object",
      "keys": {
        "surface": {
          "values": [
            "home-hero"
          ],
          "default": "home-hero",
          "note": "home-hero = كارت البانر في أول الصفحة الرئيسية"
        },
        "order": {
          "type": "number",
          "min": 1,
          "max": 20,
          "note": "لو أكتر من أنمي live، التطبيق بيلف بينهم بالترتيب ده كل لفة"
        }
      }
    },
    "source": {
      "type": "object",
      "note": "مصدر وترخيص الفيديو — مطلوب عشان نعرف نستخدمه تجاريًا",
      "keys": {
        "author": {
          "type": "string"
        },
        "license": {
          "type": "string",
          "note": "مثال: CC BY 4.0 / ملك المتجر"
        },
        "url": {
          "type": "string"
        }
      }
    },
    "role": {
      "type": "enum",
      "values": [
        "greeting",
        "idle"
      ],
      "default": "idle",
      "note": "greeting = ترحيب بيتشغّل مرة واحدة كل فتحة تطبيق (٢-٣ ثواني: يلوّح/ينط/يفتح إيده). idle = لفة مستمرة بتفضل شغالة طول ما البانر ظاهر. لو مفيش greeting في التطبيق، الشخصية بتبدأ على الـidle على طول."
    },
    "asset": {
      "type": "enum",
      "values": [
        "video"
      ],
      "default": "video",
      "note": "نوع الأصل: فيديو بس (mp4/webm). مفيش Lottie خلاص."
    },
    "timeSlot": {
      "type": "enum",
      "values": [
        "any",
        "morning",
        "day",
        "evening",
        "night",
        "custom"
      ],
      "default": "any",
      "note": "وقت ظهور الأنمي حسب ساعة الجهاز المحلية. الافتراضي لو مفيش تخصيص: morning 5–11، day 11–17، evening 17–21، night 21–5."
    },
    "fromHour": {
      "type": "number",
      "min": 0,
      "max": 23,
      "note": "بداية الوقت المخصص (مع timeSlot=custom)"
    },
    "toHour": {
      "type": "number",
      "min": 0,
      "max": 23,
      "note": "نهاية الوقت المخصص (مع timeSlot=custom). لو البداية أكبر من النهاية، الوقت بيلف على نص الليل."
    },
    "video": {
      "type": "object",
      "note": "بيتستخدم لما asset=video. الفيديو بيتحفظ على الجهاز أول تشغيل ويشتغل أوفلاين.",
      "keys": {
        "src": {
          "type": "string",
          "note": "رابط https لملف mp4/webm (أو مسار مدمج يبدأ بـ/). webm بـalpha لو محتاج خلفية شفافة"
        },
        "fallbackSrc": {
          "type": "string",
          "note": "نسخة mp4 بخلفية سادة، بتشتغل لو الجهاز مش بيدعم شفافية webm"
        },
        "bytes": {
          "type": "number",
          "max": 8388608,
          "note": "حجم الملف، الحد 8 ميجا"
        },
        "w": {
          "type": "number",
          "max": 1920
        },
        "h": {
          "type": "number",
          "max": 1920
        },
        "durationMs": {
          "type": "number",
          "min": 800,
          "max": 40000
        },
        "loop": {
          "type": "boolean",
          "default": true
        },
        "muted": {
          "type": "boolean",
          "default": true,
          "note": "لازم true — التطبيق بيشغّل الفيديو صامت عشان autoplay يشتغل"
        },
        "transparent": {
          "type": "boolean",
          "default": false,
          "note": "true لو الفيديو بخلفية شفافة (webm alpha)"
        }
      }
    }
  },
  "limits": {
    "maxAnimations": 60,
    "allowedFileTypes": [
      ".json",
      ".txt"
    ],
    "forbidden": [
      "<",
      ">",
      "javascript:",
      "http://",
      "data:text/html"
    ],
    "maxVideoBytes": 52428800,
    "maxVideoDurationMs": 120000,
    "allowedVideoTypes": [
      ".mp4",
      ".webm"
    ]
  },
  "validation": {
    "onImport": "الملف بيتقرا كله ويتفحص قبل أي حفظ: kind و schemaVersion مطلوبين، وكل إعلان بيتفحص لوحده. أي خطأ = رفض الملف كله برسالة فيها مسار الحقل (مثال: animations[2].video.src: مطلوب رابط الفيديو)",
    "unknownKeys": "أي مفتاح مش في المواصفات = رفض (عشان الأخطاء الإملائية ما تعديش صامتة)",
    "partialImport": "مسموح: الحقل importMode = merge (الافتراضي، بيضيف/بيحدّث بالـid) أو replace (بيمسح الإعلانات المسودة ويستبدلها)"
  },
  "examples": "شوف animations تحت — 3 أمثلة كاملة جاهزة للنسخ",
  "banner": {
    "note": "منطق البانر في التطبيق",
    "order": [
      "الإعلان الظاهر (status=live) اللي placement.order بتاعه أصغر هو اللي بيتعرض في أول الرئيسية.",
      "لو مفيش إعلان ظاهر: البانر بيتشال من الرئيسية خالص — مفيش مكان فاضي.",
      "الفيديو بيشتغل autoplay + muted + loop + playsInline من غير كنترولز وبيملأ الإطار (cover).",
      "الفيديو بيقف لما البانر يخرج من الشاشة أو التطبيق يروح الخلفية.",
      "الترتيب مع العروض: العرض بيظهر الأول، وتحته بانر الإعلان."
    ]
  },
  "time": {
    "note": "ملغى: قسم الإعلان ملوش أوقات. الحقول timeSlot/fromHour/toHour لسه بتتقبل في شكل الملف للتوافق بس التطبيق بيتجاهلها."
  }
};
