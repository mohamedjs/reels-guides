# Astra 3D Studio: استوديو 3D بيتبني كله بالكود مع AI agents

اللي في الحلقة ريبو اسمه **Astra 3D Studio**. بتكتب فكرة المشهد في سطر واحد، فيجهّزلك فولدر شغل فيه قالب مشهد وملف brief وchecklist للمراجعة. بعد كده Claude Code أو Codex أو أي coding agent تاني يبني المشهد بالكود، ويرندره في **Three.js** أو **Blender** أو **Unreal Engine 5**.
ده الشرح الكامل: إيه هو، والتثبيت، وإزاي تعمل أول مشهد، وفي الآخر ليستة الـ 50 أداة.
كل المعلومات اللي تحت متاخدة من الـ README وملف `START_HERE.md` اللي في الريبو.

## 1. يعني إيه Astra 3D Studio

- ورشة 3D مجهزة إن agent يشتغل فيها. كل حاجة في المشهد معمولة بالكود: الأشكال والخامات والإضاءة والحركة والصوت. **مفيش صور متولدة بالـ AI ولا موديلات جاهزة متحمّلة من بره.**
- كل مشهد **deterministic**: لو حطيت نفس الوقت (`?t=3`) بيطلّع نفس الفريم بالظبط كل مرة، وده اللي بيخلّي الرندر ينفع يتعاد ويتراجع.
- كل مشهد بيطلع بتلات نسخ عشان تحكم على الشكل بعيد عن الخامة:
  - **Final**: المشهد كامل بالخامات والإضاءة.
  - **Clay**: الشكل من غير أي خامات.
  - **Wireframe**: الهيكل نفسه.
- الريبو فيه 5 أمثلة جاهزة: عدسة كاميرا (Blender)، ولمبة أوبال (Three.js)، وجرس محطة بفيزيا وصوت (Three.js + Web Audio)، وأعلام قماش بتتحرك، وجاليري نحاس (Unreal Engine 5).

## 2. اللينكات

| إيه | اللينك |
|---|---|
| الريبو على GitHub | https://github.com/0xCodez/astra-3d-studio |
| الديمو اللايف (تقدر تبدّل بين Final وClay وWireframe) | https://0xcodez.github.io/astra-3d-studio/ |
| دليل البداية | https://github.com/0xCodez/astra-3d-studio/blob/main/START_HERE.md |

> **خلي بالك من الرخصة:** وقت كتابة الشرح ده (19 ديسمبر 2026)، الريبو **مفيهوش ملف LICENSE**. يعني تقدر تتفرج عليه وتتعلم منه وتجرّبه، لكن مفيش إذن صريح إنك تنسخ الكود أو تستخدمه في شغل تجاري لحد ما صاحبه يحط رخصة. والريبو جديد (اتعمل 18 ديسمبر 2026)، فممكن يتغير.

## 3. محتاج إيه

- **Node.js 22.12 أو أحدث، أو 24 أو أحدث.** ده الأساسي الوحيد.
- **متصفح للرندر:** لو مش موجود، `npx playwright install chromium`، أو حط مسار Chrome في `ASTRA_CHROME`.
- **Blender 4.5 LTS أو أحدث (اختياري):** بيشتغل headless بالـ Python اللي جواه، ومش محتاج add-ons.
- **Unreal Engine 5 (اختياري).**
- بيشتغل على **Mac وWindows وLinux**.

## 4. التثبيت

```sh
git clone https://github.com/0xCodez/astra-3d-studio.git
cd astra-3d-studio
npm ci
npm run doctor    # بيقولك إيه اللي موجود عندك: Node والمتصفح وBlender وUnreal
npm run dev       # افتح اللينك اللي بيطبعه
```

الصفحة الرئيسية فيها الأمثلة الخمسة. تقدر تبدّل بين Final وClay وWireframe، وتفتح أي مثال 3D وتلفّ حواليه.

## 5. أول مشهد ليك

**1. اكتب الفكرة في سطر:**

```sh
npm run brief -- "A brass desk lamp with a ribbed glass shade" --slug desk-lamp
```

الأمر ده **مفيهوش AI**. هو بس بينسخ قالب مشهد في `work/desk-lamp/`، ومعاه طلبك الأصلي في `BRIEF.md` وchecklist للمراجعة. المشهد بيبدأ بجيروسكوب معايرة، عشان تتأكد إن الكاميرا والتحكم شغالين قبل ما تبني حاجة.

**2. ادّي الـ brief لـ agent** (Claude Code أو Codex أو غيرهم). الريبو بيقترح رسالة زي دي:

> Read `work/desk-lamp/BRIEF.md`. Replace the calibration gyroscope with the requested desk lamp. Agree on dimensions, material slots and pivot names before splitting the work. Keep time-based capture and controls working. Check three passes and a narrow phone view. Record evidence in `work/desk-lamp/QA.md`.

لو عايز أكتر من agent يشتغلوا مع بعض، الشغل بيتقسم بالملفات: واحد للشكل `geometry.js`، وواحد للخامات `materials.js`، وواحد للإضاءة `lighting.js`، وواحد للحركة `motion.js`، وواحد للمراجعة `QA.md`. والـ lead هو اللي بيجمّعهم. التفاصيل في [docs/brief.md](https://github.com/0xCodez/astra-3d-studio/blob/main/docs/brief.md).

**3. رندر وراجع:**

```sh
npm run render -- work/desk-lamp --out ../desk-lamp-proof
```

بيطلّع `final.png` و`clay.png` و`wire.png` بنفس التايم كود، ومعاهم ملف `measurements.json`. بص على الصور نفسها، لأن إن الـ log يطلع نضيف مش معناه إن الصورة مظبوطة.

## 6. الفريق اللي الريبو بيقترحه

الريبو بيقترح تقسيمة على كذا موديل. إنت اللي بتحدد الهدف وبتوافق على النتيجة:

| الموديل | دوره |
|---|---|
| **Astra 6.3** | اللي بينفّذ: بيبني المشهد، ويحرّك الكاميرا، ويظبط الإضاءة والحركة، ويمكس الصوت، ويطلّع النتيجة |
| **Fable 5.2** | المخرج والمراجع: بيحوّل الـ brief لليستة شوتات، ويراجع الفريمات، ويرجّع ملاحظات بالتايم كود |
| **Opus 5.5** | المتخصص: بياخد شغل Blender أو Unreal أو الـ pipeline، ويرجّعه جاهز يتركّب |

## 7. ليستة الـ 50 أداة

الـ README بتاع الريبو فيه ليستة بـ 50 أداة مفتوحة المصدر في 7 أقسام، ومع كل أداة لينك الرخصة بتاعتها:

- Motion graphics
- 3D وCAD
- Meshes وglTF
- الرندر والألوان
- الـ AI والـ Gaussian splatting
- المونتاج والكابشن
- الصوت

من الأدوات اللي فيها: HyperFrames وRemotion وManim وBlender وBlender MCP وglTF Transform وTRELLIS وFFmpeg وwhisper.cpp.

الليستة كاملة هنا: https://github.com/0xCodez/astra-3d-studio#the-50-tool-stack

قبل ما تستخدم أي أداة في شغل تجاري، اقرا الرخصة بتاعتها. الريبو نفسه منبّه إن فيه أدوات عليها قيود.

## 8. أوامر الفحص

```sh
npm test              # unit tests
npm run check         # الملفات المطلوبة والصور واللينكات، ومفيش مسارات لوكال ولا أسرار
npm run test:browser  # smoke test للصفحة والأمثلة
npm run build         # موقع static في dist/
```
