# الأوضة التِك 1: delegate

> التنفيذ ممكن يتوزع. المسؤولية لأ.

## الفكرة
- Claude بيخطط ويكتب الخطة كاملة في بريف.
- Gemini (من Antigravity CLI اللي اسمه `agy`) بينفذ من البريف ده، من غير ما يشوف المحادثة.
- التنفيذ بيتحسب على رصيد Gemini، ورصيد Claude بيفضل للتفكير.
- التاسك الصعبة لموديل قوي، والبسيطة لموديل أخف. ولو التنفيذ غلط مرتين، بيطلع لموديل أقوى.
- Claude بيراجع النتيجة في الآخر.

## التثبيت (Claude Code)

```bash
git clone https://github.com/mohamedjs/claude-skills
cd claude-skills
mkdir -p ~/.claude/skills ~/.gemini/config/skills
cp -r delegate ~/.claude/skills/
cp -r implement-plan ~/.gemini/config/skills/
chmod +x ~/.claude/skills/delegate/delegate.sh
```

محتاج `agy` متثبت وعامل تسجيل دخول مرة واحدة.

**الشرح الكامل** (Windows وMac وLinux، لينك تحميل Antigravity، الموديلات حسب حسابك، وإزاي تكلمه خطوة بخطوة): [claude-skills/delegate](https://github.com/mohamedjs/claude-skills/tree/main/delegate).

## الاستخدام
قول لـ Claude Code «delegate المهمة دي لـ Gemini»، أو اكتب `/delegate`. على الحساب المجاني بتاع Google استخدم `hydrogen` (شغّل `agy models` تشوف الموديلات المتاحة ليك).

السكيل: [claude-skills/delegate](https://github.com/mohamedjs/claude-skills/tree/main/delegate)
