# أبلكيشن iPhone من الـ iPhone نفسه: Codex Cloud خطوة بخطوة

بتوصف الأبلكيشن اللي في دماغك، وCodex يكتب الكود، وتجرّبه Preview شغّال قدامك وتعدّل عليه. كل ده من المتصفح أو الموبايل، ومن غير ما تسطّب Xcode.

> **قبل ما تبدأ:** اللي هتشوفه **Preview** للتجربة. عشان الأبلكيشن ينزل على الـ iPhone بتاعك بجد، OpenAI بتقول لازم Mac عليه Xcode.

## 1. محتاج إيه

| الحاجة | التفاصيل |
|---|---|
| اشتراك ChatGPT | **Plus** أو **Pro** أو **Business**. الحساب المجاني وGo مفيهمش Codex Cloud |
| جهاز | كمبيوتر أو موبايل. لو هتعمل Environment خاصة بيك، دي بتتعمل من الكمبيوتر أو الويب بس |
| GitHub | مش شرط في الأول. تحتاجه لو هتشتغل على مشروع عندك |

مفيش رسوم منفصلة للـ Environment العادية، بس الاستخدام بيتحسب من حدود Codex في اشتراكك. تابعه من **Settings > Usage**.

## 2. افتح Codex Cloud

**من الكمبيوتر أو الويب (أسهل لأول مرة):**

1. سجّل دخول في [ChatGPT](https://chatgpt.com).
2. ابدأ شات جديد، واختار **Work in > Cloud**.
3. لو ظهرلك الـ **default environment** اختارها، وابدأ من غير repo.

**من الموبايل:**

1. افتح أبلكيشن ChatGPT، وادخل على **Codex**.
2. اختار **Cloud** والـ Environment اللي هتشتغل عليها.

مش لاقي Cloud؟ اتأكد إنك داخل بالحساب الصح. ولو حساب شغل، الـ admin هو اللي بيفتحها.

## 3. اوصف الأبلكيشن واطلب Preview

أهم حاجة تطلب منه الـ **preview** بالاسم. انسخ ده وغيّر الفكرة:

```text
Build a simple iPhone app in Swift: a daily habit tracker.
- One screen with a list of habits and a checkmark for each one
- A button to add a new habit
- Show how many habits are done today at the top
- Right-to-left Arabic interface
Keep it small and working. When it is ready, show me an iPhone preview I can try.
```

ابدأ بشاشة واحدة. الفكرة الصغيرة بتخلص أسرع، وتعديلها أسهل.

## 4. جرّبه بإيدك

1. لما يخلص، افتح الـ Preview من الشات.
2. دوس على الزراير، وجرّب الأبلكيشن كأنه على موبايلك.
3. عايز تجرّبه من الموبايل؟ سجّل دخول بـ **نفس الحساب** صاحب الـ Environment، وافتح اللينك الخاص اللي في الشات.

اللينك ده بيفتح الـ Preview بس، ومش بيسطّب الأبلكيشن.

## 5. عدّل لحد ما يعجبك

كمّل في **نفس الشات**، واطلب حاجة واحدة كل مرة:

```text
Make the add button bigger and move it to the bottom.
```

```text
When I complete all habits, show a short celebration message.
Then show me the updated preview.
```

ماتبدأش task جديدة عشان تكمّل: كل task ليها مساحة شغل لوحدها، ومش هتلاقي فيها اللي لسه ماتحفظش.

## 6. احفظ شغلك

الشغل اللي على الـ Cloud بيفضل ممكن ترجعله لحد **7 أيام** من آخر استخدام. لو الأبلكيشن عجبك، وصّل GitHub واطلب منه يعمل commit أو pull request.

## 7. لو عايز تنزّله على الـ iPhone بجد

محتاج Mac عليه Xcode: تفتح المشروع، وتعمل Signing بالـ Apple ID بتاعك، وتشغّله على موبايلك.

الـ Preview بيدعم iPhone وiPad. **Android وApple Watch مش مدعومين** لحد دلوقتي.

## المصادر

- [Using Codex Cloud](https://help.openai.com/en/articles/20001545-using-codex-cloud): صفحة OpenAI الرسمية، وفيها جزء الـ iPhone preview
- [Codex Cloud docs](https://learn.chatgpt.com/docs/cloud): أول تشغيل
- [Codex مع اشتراك ChatGPT](https://help.openai.com/articles/11369540): الاشتراكات وحدود الاستخدام
- [إعلان OpenAI Developers](https://x.com/OpenAIDevs/status/2137619257206976604)

الخطوات من صفحات OpenAI يوم 29 ديسمبر 2026. الميزة لسه جديدة، فممكن أسماء الزراير تتغيّر. البرومبتات اللي فوق أمثلة كتبناها إحنا، ولسه ماجرّبناهاش على Codex Cloud.
