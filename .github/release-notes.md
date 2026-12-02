<div dir="rtl">

## Nakhla Cyber 2.0.0 (كانت Blazma Cyber)

البرنامج صار اسمه **Nakhla Cyber** ضمن عائلة نخلة، بشكل جديد بالأسود والأصفر.
التحديث يُثبَّت فوق Blazma Cyber مباشرة: إعداداتك ومفاتيح API والحجر والتقارير والفحص المجدول باقية كما هي.

### الجديد
- **نزّل وثبّت** من الإعدادات ← حول: يُنزَّل المثبّت من إصدارات GitHub لهذا المشروع، ولا يُشغَّل إلا إذا طابقت بصمته SHA-256 المنشورة.
- أول تشغيل يأخذك إلى الفحص الشامل، ثم يعرض مراقبة التنزيلات وفحصاً أسبوعياً.
- أخطاء إنذار كاذب أقل في حكم محلل الملفات.
- البحث بالهاش والتحقق من المجموع صارا داخل محلل الملفات.

### ما أُزيل ولماذا
ركّزنا البرنامج على حماية جهاز البيت، فأزلنا الأدوات البعيدة عن ذلك: استعادة كلمات المرور، OSINT،
التقاط حركة الشبكة، فحص Nmap، تحليل سجلات الأحداث (Hayabusa)، فحص الذاكرة (HollowsHunter)، القضايا
وسلسلة حفظ الأدلة، صيد التهديدات، مركز السمعة، مختبر الهاشات، الكرة الأرضية، وسرعة الشبكة في لوحة التحكم.

### التثبيت
`Nakhla-Cyber-2.0.0-x64-setup.exe` — للمستخدم الحالي دون صلاحيات مسؤول. قارن البصمة مع `SHA256SUMS.txt`.

</div>

---

## Nakhla Cyber 2.0.0 (formerly Blazma Cyber)

The app is now **Nakhla Cyber**, part of the Nakhla family, with a new ink-and-yellow look.
It installs over Blazma Cyber in place: settings, API keys, quarantine, reports and the scheduled checkup are kept.

### New
- **Download and install** in Settings → About: the installer comes from this project's GitHub release and runs only if its SHA-256 matches the published one.
- First run opens the checkup, then offers the Downloads watch and a weekly checkup.
- Fewer false positives in the File Analyzer verdict.
- Hash lookup and checksum verification moved into the File Analyzer.

### Removed, and why
The app now focuses on defending a home PC. Removed: password recovery, OSINT, network traffic
capture, Nmap service scan, event-log hunting (Hayabusa), memory scan (HollowsHunter), cases and
chain of custody, threat hunting, reputation center, hash lab, the IP globe and the dashboard network speed.

### Install
`Nakhla-Cyber-2.0.0-x64-setup.exe` — per-user, no administrator rights. Verify with `SHA256SUMS.txt`
(`Get-FileHash <file> -Algorithm SHA256`).
