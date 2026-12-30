# GroundsJS: 58 شكل أرض لـ Three.js في المتصفح

مكتبة مفتوحة المصدر (Apache 2.0) بتضيف 58 نوع أرض جاهزين لـ **Three.js** ببيانات ارتفاع وبلل وتآكل، تقدر تجرّبهم في المتصفح مباشرة.

> **قبل ما تبدأ:** المكتبة مش بتيجي بملفات صوت جاهزة. دالة `surfaceAt(x, z)` بتقولك اللاعب واقف على أنهي أرض ودرجة البلل، وأنت اللي بتشغّل صوت الخطوة المناسب في لعبتك.

## 1. جرّبها في المتصفح دلوقتي

- [سوق الكورة على الـ 58 أرض (Drive the ball)](https://maxliebscher.github.io/GroundsJS/examples/launch.html?drive)
- [أثر الخطوات في التلج](https://maxliebscher.github.io/GroundsJS/examples/reactive/?ground=snow) · [الطين](https://maxliebscher.github.io/GroundsJS/examples/reactive/?ground=mud) · [الرمل](https://maxliebscher.github.io/GroundsJS/examples/reactive/?ground=sand)
- [الحجر المبلول مع المطر](https://maxliebscher.github.io/GroundsJS/examples/?site=Cobblestones&wet=1)
- [ورق الشجر الناشف في الخريف](https://maxliebscher.github.io/GroundsJS/examples/litter.html?bed=autumn&view=eye)
- [الطين المشقّق](https://maxliebscher.github.io/GroundsJS/examples/?site=Cracked%20clay)
- [مكتبة الأراضي الكاملة](https://maxliebscher.github.io/GroundsJS/examples/library.html)

## 2. التشغيل والتثبيت

المكتبة لسه مش منشورة على npm (حتى 30 ديسمبر 2026)، فبتنزّل الـ repo من GitHub:

```sh
git clone https://github.com/maxliebscher/groundsjs.git
cd groundsjs
npm install
npm run dev
```

وعشان تستخدمها جوه مشروع Three.js تاني، ثبّتها بالمسار المحلي (محتاجة `three` إصدار `>=0.185.1 <0.189`):

```sh
npm install ../groundsjs
```

## 3. تعرف اللاعب واقف على أنهي أرض (`surfaceAt`)

```js
// اسأل عن أي نقطة (x, z) على الأرض
const info = ground.surfaceAt(player.position.x, player.position.z)

// info فيها الارتفاع، النوع (kind)، والبلل (wet)
// وبناءً على info.kind بتشغّل صوت الخطوة المناسب في لعبتك
```

## 4. قيود مهم تعرفها

- **الأصوات:** المكتبة مش بتيجي بملفات صوت، بس بتديك بيانات السطح (`surfaceAt`).
- **الأثر الحي تحت الرجل (`createReactiveGround`):** شغّال للتلج والطين والرمل والرمل المبلول بس، مش لكل الـ 58 أرض. والأثر بيتخزّن في كاش بحجم ثابت، فبعد مسافة طويلة الآثار القديمة بتختفي.
- **WebGPU:** الدعم لسه تجريبي.
- **الرخصة:** Apache 2.0 (احتفظ بالرخصة وملف NOTICE عند إعادة النشر).

## المصادر

- [مستودع GroundsJS على GitHub](https://github.com/maxliebscher/groundsjs) (تأليف Max Liebscher)
- [موقع الديمو الرسمي](https://maxliebscher.github.io/GroundsJS/)
- [توثيق الـ API](https://github.com/maxliebscher/groundsjs/blob/main/docs/API.md)
