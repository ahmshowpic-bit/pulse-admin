// مواصفات ملف «الأنمي» — نفس النص اللي بيطلع في ملف التصدير حرفيًا.
// المصدر: anim-spec-export.json — متعدلوش بإيد.
export const ANIME_KIND = 'almotakhasess/anim@1';
export const ANIME_SCHEMA = 1;
export const ANIME_README = ["الملف ده بيوصّف قسم «الأنمي» في لوحة المتخصص وفي التطبيق. أي إيجنت أو مصمم يقدر يقراه لوحده ويطلّع منه ملفات أنمي شغالة من غير أي شرح إضافي.","الاستيراد: اللوحة ← قسم «الأنمي» ← «استيراد» ← اختار ملف .json أو .txt بنفس الشكل ده. الملف بيتفحص كله قبل أي حفظ: لو فيه حقل غلط أو قيمة بره الحدود، الاستيراد بيترفض برسالة بتقول اسم الحقل المرفوض، ومفيش أي حاجة بتتكتب.","التصدير: نفس الشكل بالظبط، بس فيه كل الأنمي اللي في القسم وقت التصدير.","الصيغة الأساسية للحركة هي Lottie (ملف .json من After Effects عن طريق Bodymovin). كل أنمي = ملف Lottie + بيانات العرض بتاعته (المقاس، النسبة، الخلفية، النص، مكان الظهور).","أي أنمي جديد: انسخ أي مثال من أمثلة animations تحت، غيّر lottie.src وحقل id، وسيبه على status=draft لحد ما يتراجع.","مشهد طويل: حط الملف الأول في lottie والباقي في sequence (أقصى 7 ملفات إضافية)، وكلهم بيتعرضوا ورا بعض في نفس الكارت. مجموع الملفات لحد 800KB ومجموع المدة لحد 40 ثانية.","النص: ملف الأنمي من غير أي نص جواه. النص اللي فوق الأنمي (عنوان/سطر/شارة) بيتكتب من اللوحة، والشارة فاضية افتراضيًا ومش بتظهر لو فاضية.","الدور: كل أنمي ليه role — greeting (ترحيب مرة واحدة كل فتحة تطبيق) أو idle (لفة مستمرة). فقاعة الترحيب اختيارية في overlay.bubble ومش بتظهر لو فاضية. تفاصيل منطق البانر في spec.banner.","الفيديو: نفس القسم بيقبل فيديو (mp4/webm) بـasset=video وحد 8 ميجا و40 ثانية. الفيديو بيشتغل صامت ومتكرر وبيملأ إطار الكارت، وبيتحفظ على الجهاز ويشتغل أوفلاين، ولو الجهاز مش ديدعم شفافية webm بيشتغل fallbackSrc mp4 بخلفية سادة.","الوقت: كل أنمي ليه timeSlot (any/morning/day/evening/night/custom) والتطبيق بيختار حسب ساعة الجهاز: ترحيب مرة واحدة → لوب الوقت → any → أقرب وقت → المدمج."];
export const ANIME_APP = {
  "name": "المتخصص Store",
  "package": "app.vercel.ahmed_pulse.twa",
  "panel": "https://pulse-admin-zeta.vercel.app",
  "surface": "الصفحة الرئيسية — كارت البانر اللي تحت الترحيب",
  "renders": "اللوحة: lottie-web (SVG). التطبيق: lottie-web جوه WebView (Capacitor) — نفس الملف بيرسم زي بعضه في الاتنين."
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
    "lottie": {
      "type": "object",
      "keys": {
        "src": {
          "type": "string",
          "note": "رابط https لملف Lottie (.json) — نفس دومين رفع اللوحة"
        },
        "bytes": {
          "type": "number",
          "max": 819200,
          "note": "حجم الملف بالبايت، الحد 300KB"
        },
        "w": {
          "type": "number",
          "max": 2048
        },
        "h": {
          "type": "number",
          "max": 2048
        },
        "fps": {
          "type": "number",
          "min": 24,
          "max": 60
        },
        "durationMs": {
          "type": "number",
          "min": 800,
          "max": 40000,
          "note": "مدة الملف الأساسي. لو فيه sequence، الرقم ده = مجموع مدة كل المشاهد"
        },
        "loop": {
          "type": "boolean",
          "default": true
        },
        "speed": {
          "type": "number",
          "min": 0.25,
          "max": 2,
          "default": 1
        },
        "transparent": {
          "type": "boolean",
          "note": "لازم true: الأنمي بيتحط فوق خلفية الكارت، فملف فيه خلفية صلبة هيغطي التصميم"
        },
        "assetsEmbedded": {
          "type": "boolean",
          "note": "لازم true: أي صورة جوه الأنمي لازم تكون مدمجة (base64) مش رابط خارجي"
        }
      }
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
        }
      }
    },
    "lottieBox": {
      "type": "object",
      "note": "مكان وحجم شخصية Lottie جوه الكارت",
      "keys": {
        "x": {
          "type": "number",
          "min": 0,
          "max": 100
        },
        "y": {
          "type": "number",
          "min": 0,
          "max": 100
        },
        "w": {
          "type": "number",
          "min": 5,
          "max": 100,
          "note": "٪ من عرض الكارت"
        },
        "h": {
          "type": "number",
          "min": 5,
          "max": 100,
          "note": "٪ من ارتفاع الكارت"
        },
        "anchor": {
          "values": [
            "center",
            "bottom-left",
            "bottom-right"
          ],
          "default": "center"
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
      "note": "مصدر وترخيص ملف Lottie — مطلوب عشان نعرف نستخدمه تجاريًا",
      "keys": {
        "author": {
          "type": "string"
        },
        "license": {
          "type": "string",
          "note": "مثال: LottieFiles Free License / CC BY 4.0 / ملك المتجر"
        },
        "url": {
          "type": "string"
        }
      }
    },
    "sequence": {
      "type": "array",
      "maxItems": 7,
      "note": "مشاهد إضافية تتعرض ورا بعض في نفس الكارت: الملف الأساسي (lottie) الأول، وبعده عناصر sequence بالترتيب، وبعد آخر مشهد يرجع للأول لو lottie.loop=true. لو الملف الواحد أكبر من 800KB قسّم المشهد لملفات وحطها هنا.",
      "item": {
        "type": "object",
        "keys": {
          "src": {
            "type": "string",
            "note": "رابط https للـjson (بديل عن data)"
          },
          "bytes": {
            "type": "number",
            "max": 819200
          },
          "w": {
            "type": "number",
            "max": 2048
          },
          "h": {
            "type": "number",
            "max": 2048
          },
          "fps": {
            "type": "number",
            "min": 24,
            "max": 60
          },
          "durationMs": {
            "type": "number",
            "min": 800,
            "max": 40000
          },
          "data": {
            "type": "object",
            "note": "ملف Lottie مدمج (نفس شكل ملف Lottie العادي)"
          }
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
        "lottie",
        "video"
      ],
      "default": "lottie",
      "note": "نوع الأصل: lottie (ملف .json) أو video (mp4/webm). باقي الحقول (المقاس، الوقت، النص، المكان) شغالة زي ما هي في النوعين."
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
    "maxLottieBytes": 819200,
    "maxTotalLottieBytes": 25165824,
    "maxLayersInLottie": 300,
    "noExpressions": true,
    "noExternalAssets": true,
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
    "maxClips": 8,
    "maxSequenceDurationMs": 40000,
    "noBakedText": true,
    "note_noBakedText": "ملف Lottie من غير أي نص جواه: النص كله بيتكتب من اللوحة (overlay). الشارة badge فاضية افتراضيًا ومش بتتعرض لو فاضية.",
    "maxVideoBytes": 8388608,
    "allowedVideoTypes": [
      ".mp4",
      ".webm"
    ]
  },
  "validation": {
    "onImport": "الملف بيتقرا كله ويتفحص قبل أي حفظ: kind و schemaVersion مطلوبين، وكل أنمي بيتفحص لوحده. أي خطأ = رفض الملف كله برسالة فيها مسار الحقل (مثال: animations[2].lottie.bytes: أكبر من 307200)",
    "unknownKeys": "أي مفتاح مش في المواصفات = رفض (عشان الأخطاء الإملائية ما تعديش صامتة)",
    "partialImport": "مسموح: الحقل importMode = merge (الافتراضي، بيضيف/بيحدّث بالـid) أو replace (بيمسح الأنمي المسودة ويستبدلها)",
    "sequence": "لو sequence موجود، كل مشهد بيتفحص لوحده، ومجموع الملفات ما يعديش 800KB ومجموع المدة ما يعديش 40000ms"
  },
  "examples": "شوف animations تحت — 3 أمثلة كاملة جاهزة للنسخ",
  "banner": {
    "note": "منطق البانر في التطبيق",
    "order": [
      "لو في عرض أو بانر مفعّل: العرض بيظهر الأول، وتحته شخصية الأنمي.",
      "لو مفيش عرض: الشخصية لوحدها في البانر.",
      "أول فتحة للتطبيق: الشخصية بتلعب greeting مرة واحدة، وبعد آخر لفة بتكمّل على idle.",
      "الـgreeting مرة واحدة لكل فتحة تطبيق (sessionStorage) — مش مع كل تنقّل بين الصفحات.",
      "الأنمي بيقف لما البانر يخرج من الشاشة أو التطبيق يروح الخلفية.",
      "لو الجهاز طالب حركة أقل (prefers-reduced-motion) بيظهر أول إطار ساكن بدل الحركة."
    ]
  },
  "time": {
    "note": "اختيار الأنمي في التطبيق (محلي بالكامل، من ساعة الجهاز)",
    "order": [
      "الترحيب (role=greeting) بيتشغّل مرة واحدة عند فتح التطبيق — لوقت الساعة الحالية لو موجود.",
      "بعد كده لوب الوقت الحالي (role=idle اللي timeSlot بتاعه = الوقت الحالي).",
      "لو مفيش أنمي للوقت الحالي: اللي timeSlot=any.",
      "لو مفيش: أقرب وقت بالساعة.",
      "لو مفيش أي أنمي على السيرفر: الأنمي المدمج في التطبيق.",
      "لو الساعة عدّت حدود الوقت والتطبيق مفتوح، الحركة بتتغير لوحدها من غير أي تدخل."
    ]
  }
};
