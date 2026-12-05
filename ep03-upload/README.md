# EP3 · upload: إزاي Claude وGemini بيرفعوا فيديو من كروم

اللي في الحلقة: Claude بيتحكم في كروم (يفتح تابة، يدوس، يكتب، يقرا الشاشة)، ويقدر يرفع بنفسه، بس التنفيذ بيتحسب من رصيده، وهو محتاجه للتفكير.
عشان كده Gemini هو اللي بيرفع: بيتوصّل بكروم بـ Chrome DevTools Protocol (CDP) من Playwright، ويبعت الفايل بحجمه الأصلي.
تحت: إزاي تشغّل كروم على بورت (بروفايل لكل حساب)، تربطه بـ Claude وGemini عن طريق MCP، السكريبت، وإزاي Claude يسلّم الرفع لـ Gemini.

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

## 2. اربط كروم بـ Claude وGemini عن طريق MCP (Chrome DevTools)

ده اللي بيخلّي Claude يتحكم في الكروم ده: يفتح تابة، يدوس، يكتب، ويقرا الشاشة. السيرفر اسمه `chrome-devtools-mcp`، وبيتوصّل بالكروم اللي شغّال على البورت بدل ما يفتح كروم جديد.

```bash
# Claude Code
claude mcp add chrome-devtools -- npx -y chrome-devtools-mcp@latest \
  --browserUrl http://127.0.0.1:9222 --workspace "$HOME/Videos" --usageStatistics=false

# Gemini CLI
gemini mcp add -s user chrome-devtools npx -y chrome-devtools-mcp@latest \
  --browserUrl http://127.0.0.1:9222 --workspace "$HOME/Videos" --usageStatistics=false

# Antigravity CLI (agy)
agy mcp add chrome-devtools -- npx -y chrome-devtools-mcp@latest \
  --browserUrl http://127.0.0.1:9222 --workspace "$HOME/Videos" --usageStatistics=false
```

- `--browserUrl`: يتوصّل بالكروم بتاعك (اللي عامل فيه لوجين) بدل كروم فاضي.
- `--workspace`: الفولدر اللي مسموح يرفع منه فايلات. من غيره أداة `upload_file` مش هتشوف غير فولدر الـ temp. حط الفولدر اللي فيه فيديوهاتك.
- `--usageStatistics=false`: من غيره السيرفر بيبعت إحصائيات استخدام لجوجل.

اتأكد: `claude mcp list` (أو `gemini mcp list` / `agy mcp list`) لازم يظهر `chrome-devtools`. وفي الشات قول له «list pages»: المفروض يرجع التابات المفتوحة في الكروم ده.

MCP كويس للتحكم والقراية خطوة خطوة. للرفع نفسه السكريبت اللي تحت أضمن: بيبعت الفايل بحجمه الأصلي في خطوة واحدة.

## 3. السكريبت (Playwright)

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

## 4. قالب البريف (اللي Claude بيكتبه وGemini بينفّذه)

```md
- Port: 9222 (one new tab, close only it)
- Check the signed-in account first. Wrong account → stop.
- File: /path/to/video.mp4
- Title: ...
- Description: ...
- Publish once. Not sure it published? Check, don't retry.
- STOP on: password, 2FA, CAPTCHA, new terms.
```

## 5. Claude يسلّم الرفع لـ Gemini

Claude بيكتب البريف في فايل، وبعدين يشغّل Gemini عليه من التيرمنال. Gemini بيقرا البريف، يكتب السكريبت أو يستخدم MCP، ويرفع.

```bash
# Antigravity CLI
agy --model gemini-4-neon-high -i "$(cat brief.md)"

# أو Gemini CLI
gemini -i "$(cat brief.md)"
```

- `-i` بيشغّل البريف وبيفضل الشات مفتوح، فانت شايف كل خطوة وبتوافق على كل أمر.
- متستخدمش `--dangerously-skip-permissions` ولا `--approval-mode yolo`: دول بيخلّوه ينفّذ أي حاجة من غير ما يسألك، وهو ماسك كروم فيه حساباتك.
- في Claude Code تقدر تقول له: «اكتب البريف في brief.md وشغّل agy عليه»، وهو بيكتب الأمر وانت توافق.
- بعد الرفع: افتح البروفايل بنفسك واتأكد إن البوست نزل مرة واحدة.

## 6. قواعد الأمان

- البورت على `127.0.0.1` بس. عمرك ما تفتحه على الشبكة أو النت: اللي يوصله يتحكم في حساباتك.
- استخدم بروفايل مخصوص للأتمتة، مش البروفايل اللي فيه كل حياتك.
- السكريبت ما يدخلش باسورد ولا يحل كابتشا. ده شغلك انت.
- النشر بموافقتك.
