# EP3 · upload: إزاي Claude وGemini بيرفعوا فيديو من كروم

اللي في الحلقة: Claude بيتحكم في كروم (يفتح تابة، يدوس، يكتب، يقرا الشاشة)، ويقدر يرفع بنفسه، بس التنفيذ بيتحسب من رصيده، وهو محتاجه للتفكير.
عشان كده Gemini هو اللي بيرفع: بيتوصّل بكروم بـ Chrome DevTools Protocol (CDP) من Playwright، ويبعت الفايل بحجمه الأصلي.
تحت: إزاي تشغّل كروم على بورت (بروفايل لكل حساب)، السكريبت، وقالب البريف.

## 1. شغّل كروم ببروفايل منفصل وبورت

من Chrome 136 البورت مش بيشتغل على البروفايل الأساسي، فلازم فولدر بروفايل لوحده:

```bash
# Linux
google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-bot"
# macOS
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-bot"
# Windows (PowerShell)
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:USERPROFILE\chrome-bot"
```

اعمل لوجين بإيدك مرة واحدة جوه الكروم ده على المنصات اللي هترفع عليها. بروفايل تاني؟ فولدر تاني وبورت تاني (`9223`).

اتأكد إنه شغّال: افتح `http://127.0.0.1:9222/json/version`.

## 2. السكريبت (Playwright)

```bash
npm i playwright
```

```js
// upload.mjs  →  node upload.mjs
import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
const page = await browser.contexts()[0].newPage();      // تابة جديدة بتاعتك، متلمسش الباقي
try {
  await page.goto('https://studio.youtube.com', { timeout: 60000 });
  // ... افتح نافذة الرفع، وبعدين:
  await page.setInputFiles('input[type=file]', '/path/to/video.mp4');  // الفايل بحجمه الأصلي
  // املأ العنوان والوصف، ووقف قبل "نشر" لحد ما تراجع
} finally {
  await page.close();                                    // اقفل تابتك بس
  process.exit(0);
}
```

## 3. قالب البريف (اللي Claude بيكتبه وGemini بينفّذه)

```md
- Port: 9222 (one new tab, close only it)
- Check the signed-in account first. Wrong account → stop.
- File: /path/to/video.mp4
- Title: ...
- Description: ...
- Publish once. Not sure it published? Check, don't retry.
- STOP on: password, 2FA, CAPTCHA, new terms.
```

## 4. قواعد الأمان

- البورت على `127.0.0.1` بس. عمرك ما تفتحه على الشبكة أو النت: اللي يوصله يتحكم في حساباتك.
- استخدم بروفايل مخصوص للأتمتة، مش البروفايل اللي فيه كل حياتك.
- السكريبت ما يدخلش باسورد ولا يحل كابتشا. ده شغلك انت.
- النشر بموافقتك.
