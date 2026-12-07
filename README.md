# خريطة مصر التفاعلية | Khareetat Misr Interactive Map Game

لعبة جغرافية تعليمية تفاعلية للأطفال (7–14 سنة) باللغة العربية (RTL) تعمل **بدون إنترنت بالكامل** عبر متصفح الويب (PWA) مع جاهزية للتغليف كبرنامج ويندوز مستقل (Tauri).

An offline-first, Arabic-first (RTL) educational geography puzzle game for ages 7–14 covering all 27 Egyptian governorates with spoken Arabic pronunciation, three difficulty levels, multi-child local progress profiles, and decoupled content packs.

---

## Quick Start (Windows) | التشغيل السريع

1. تأكد من تثبيت **Node.js** (الإصدار 18 أو أحدث).
2. اضغط مرتين على الملف **`start-game.bat`**.
   - يقوم الملف تلقائياً ببناء مجلد `dist/` إذا لم يكن موجوداً، ثم تشغيل الخادم المحلي وفتح اللعبة على `http://localhost:4173/`.
   - أبقِ نافذة التشغيل مفتوحة أثناء اللعب، واضغط `Ctrl+C` لإيقافها.

1. Ensure **Node.js 18+** is installed.
2. Double-click **`start-game.bat`**.
   - Builds `dist/` automatically if missing, starts `npx vite preview --host --port 4173`, and opens `http://localhost:4173/`.

### الأوامر اليدوية | Manual CLI Commands

```bash
npm install
npm run validate-pack   # التحقق من صحة حزمة الخرائط والملفات الصوتية والصور
npm run build           # فحص TypeScript وبناء النسخة النهائية في dist/
npm run preview         # معاينة النسخة المبنية محلياً
```

---

## وضع عدم الاتصال والشبكة المحلية | Offline PWA vs. Local Wi-Fi (LAN)

- **`http://localhost:4173/` أو استضافة `HTTPS`:** يُفعّل تطبيق الويب التقدمي (**PWA Service Worker**) بالكامل؛ بعد التحميل الأول يتم تخزين جميع الخرائط، الخطوط، الأوسمة، والـ **64 ملفاً صوتياً** محلياً للعمل وتثبيت التطبيق دون إنترنت.
- **عبر الشبكة المنزلية (`http://192.168.x.x:4173/`):** يمكن للأجهزة اللوحية والهواتف على نفس شبكة الـ Wi-Fi اللعب مباشرة أثناء اتصال الخادم المنزلي، لكن المتصفحات تقصّر تفعيل Service Worker والتثبيت دون إنترنت على `localhost` أو `HTTPS` لأسباب أمنية.

---

## بنية حزم المحتوى | Content Pack Architecture (`content/<pack_name>/`)

اللعبة مفصولة بالكامل عن بيانات مصر ويمكن إضافة خرائط جديدة (مثل حزم تاريخية أو قارات أخرى) دون تعديل محرك اللعب:

```text
content/
  egypt/
    pack.json       # بيانات الحزمة، الأقاليم، المسارات النسبية للصوت والمؤثرات
    map.geojson     # حدود المحافظات بدقة طوبولوجية نظيفة
    data.json       # الأسماء، حقول التاريخ، الجيران، وبطاقات المعرفة (3 فئات عمرية)
    audio/          # ملفات MP3 (الأسماء، الحقائق، المؤثرات الصوتية)
    images/         # شارات المعالم (WebP)
  _history_placeholder/   # نموذج استرشادي لحزم مستقبلية (مُستبعد من البناء النهائي)
```

للتحقق من أي حزمة محتوى قبل البناء:

```bash
npm run validate-pack
```

---

## جاهزية التغليف لنظام ويندوز | Packaging as a Windows `.exe` with Tauri

البنية الحالية جاهزة تماماً للتغليف عبر **Tauri** بدون أي تعديل على منطق اللعبة أو المسارات (جميع المسارات نسبية `./` ويتم تحميل الصوت محلياً عبر `Blob`):

1. ثبّت متطلبات **Rust + WebView2** وأضف Tauri CLI (`npm install -D @tauri-apps/cli`).
2. أنشئ إعداد Tauri (`npx tauri init`) مع ضبط:
   - `frontendDist`: `"../dist"`
   - `devUrl`: `"http://localhost:5173"`
   - `beforeBuildCommand`: `"npm run build"`
3. ابنِ ملف التثبيت التنفيذي `.exe` / `.msi`:

```bash
npx tauri build
```
