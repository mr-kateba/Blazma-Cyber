<div dir="rtl">

<p align="center">
  <img src="branding/logo.svg" width="96" alt="Nakhla Cyber">
</p>

<h1 align="center">Nakhla Cyber — نخلة سايبر</h1>

<p align="center">
  حماية جهازك في البيت على Windows 10/11، بالعربي والإنجليزي ودون أن تغادر بياناتك جهازك.<br>
  كانت تسمى <b>Blazma Cyber</b> سابقاً. · <a href="README.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/mr-kateba/Blazma-Cyber/releases/latest"><b>التنزيل</b></a> ·
  <a href="https://github.com/mr-kateba/blazma-launcher-releases/releases/latest">مشغّل نخلة</a> ·
  <a href="PRIVACY.md">الخصوصية</a>
</p>

![الفحص الشامل](docs/screenshots/checkup-ar.png)

## ماذا يفعل
- **فحص شامل** بضغطة: أمان الجهاز، علامات العبث، برامج بدء التشغيل، إضافات المتصفح، الواي فاي،
  المنافذ المفتوحة والمجلدات المراقبة — مع تقرير للطباعة وتكرار أسبوعي اختياري.
- **درجة أمان الجهاز**: Defender والجدار الناري والتحديثات وSmartScreen وغيرها، مع شرح طريقة الإصلاح.
- **محلل الملفات**: تحليل لا يشغّل الملف أبداً (النوع، التوقيع، تفاصيل PE، YARA، capa، DIE)، مع
  البحث بالهاش والتحقق من المجموع. **مراقبة التنزيلات** تفحص كل ملف جديد.
- **مركز الأمان**: فحوص Microsoft Defender وسجل التهديدات والحجر.
- **افحص رابطاً أو رسالة بريد أو رمز QR أو عنوان IP**، و**هل تسرّبت كلمة مروري؟** (5 أحرف فقط من بصمتها تغادر الجهاز).
- **الواي فاي، المنافذ، أدوات الشبكة، التحليل الجنائي لويندوز (قراءة فقط)، سلامة الملفات، التقارير.**
- **مركز الخصوصية**: وضع عدم الاتصال يحجب كل طلب خارجي، وكل طلب يظهر في السجل.
- **التحديث** من الإعدادات: لا يُشغَّل المثبّت إلا إذا طابقت بصمته SHA-256 المنشورة على GitHub.

بلا حساب ولا تفعيل ولا تتبّع. الوضع البسيط افتراضي، والوضع الاحترافي يُظهر كل الأدوات.

| | |
|---|---|
| ![اختيار اللغة](docs/screenshots/language-picker.png) | ![محلل الملفات](docs/screenshots/file-analyzer-ar.png) |
| ![مركز الخصوصية](docs/screenshots/privacy-ar.png) | ![المظهر الفاتح](docs/screenshots/password-check-light-en.png) |

## التثبيت
نزّل `Nakhla-Cyber-<الإصدار>-x64-setup.exe` من [آخر إصدار](https://github.com/mr-kateba/Blazma-Cyber/releases/latest)
أو ثبّته من [مشغّل نخلة](https://github.com/mr-kateba/blazma-launcher-releases/releases/latest).
التثبيت للمستخدم الحالي دون صلاحيات مسؤول. إذا كان Blazma Cyber مثبتاً يُحدَّث في مكانه ويحتفظ
بإعداداتك ومفاتيحك والحجر والفحص المجدول.

## البناء من المصدر
```bash
npm ci
npm run check
npm run dist:win
```

## الخصوصية
كل شيء يعمل على جهازك. الاستعلامات الخارجية لا تحدث إلا عندما تبدأها أنت، ووضع عدم الاتصال يحجبها كلها.

## الرخصة
GPL-3.0-or-later © mr-kateba. المحركات والخطوط المرفقة برخصها الخاصة ([THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).

</div>
