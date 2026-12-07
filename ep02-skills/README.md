# الأوضة التِك 2 · Claude مش بيفتكر… بيقرا (Skills)

> اللي بيتكتب مرة، ما بيتشرحش تاني.

Claude مش بيفتكر قواعدك من محادثة لمحادثة. هو بيقراها من فولدر اسمه `skills`.
كل سكيل فولدر لوحده، وجواه ملف `SKILL.md` فيه القواعد. اكتبها مرة، وكل مرة تطلب حاجة شبهها هيمشي عليها.

القالب الجاهز في الفولدر ده: [`my-skill/SKILL.md`](my-skill/SKILL.md).

---

## 1. السكيل إيه؟

فولدر جوه `~/.claude/skills/`. اسم الفولدر هو اسم السكيل، وجواه:

- `SKILL.md`: القواعد. أوله جزء بين `---` و`---` فيه `name` و`description`.
- `references/` (اختياري): ملفات شرح أطول، بتتقري بس لما السكيل تحتاجها.
- `scripts/` (اختياري): سكريبتات السكيل بتشغّلها.

```
~/.claude/skills/
└── my-skill/
    ├── SKILL.md
    ├── references/
    └── scripts/
```

## 2. الوصف هو الزرار

Claude بيقرا `name` و`description` بتوع كل السكيلز بس، مش الملف كله.
لما طلبك يشبه الوصف، ساعتها بيفتح `SKILL.md` كله ويمشي عليه.

فاكتب في الوصف 3 حاجات:
1. السكيل بتعمل إيه، في جملة.
2. إمتى تشتغل.
3. الجمل اللي انت بتقولها فعلًا لما تطلبها (بالعربي والإنجليزي لو بتكلمه بالاتنين).

وصف مبهم = السكيل مش هتشتغل. وصف واسع قوي = هتشتغل في حاجات مالهاش علاقة.

---

## 3. التثبيت (القالب)

محتاج [Claude Code](https://code.claude.com/docs/en/setup) متسطّب، و`git`.

### Linux وmacOS

```bash
git clone https://github.com/mohamedjs/reels-guides
mkdir -p ~/.claude/skills
cp -r reels-guides/ep02-skills/my-skill ~/.claude/skills/
```

### Windows

الأسهل: شغّل Claude Code جوه **WSL** (Ubuntu)، ونفّذ نفس أوامر Linux اللي فوق.

لو بتشغّل Claude Code على Windows مباشرة (PowerShell):

```powershell
git clone https://github.com/mohamedjs/reels-guides
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
Copy-Item -Recurse reels-guides\ep02-skills\my-skill "$HOME\.claude\skills\"
```

---

## 4. اعمل سكيلك الأولى

1. غيّر اسم الفولدر `my-skill` لاسم سكيلك (حروف إنجليزي صغيرة وشَرطة، مثلًا `invoice-writer`).
2. افتح `SKILL.md`:
   - `name`: نفس اسم الفولدر.
   - `description`: الـ 3 حاجات اللي في القسم 2.
   - `Steps` و`Rules`: اكتب بالظبط اللي كنت بتشرحه لـ Claude كل مرة.
3. افتح جلسة Claude Code **جديدة** (السكيلز بتتقري أول الجلسة).
4. اطلب حاجة شبه الوصف. لو السكيل اشتغلت، هتلاقي Claude بيقول إنه بيستخدمها.
5. قاعدة اتغيرت؟ عدّل السطر في `SKILL.md`. المرة الجاية هيشتغل بيه.

تقدر كمان تحطها في مشروع واحد بس: `.claude/skills/my-skill/` جوه فولدر المشروع.

---

## 5. Gemini (Antigravity) يقرا نفس السكيلز

في الفيديو، Claude وGemini بيمشوا على نفس القواعد. ده لأن Antigravity متظبط يقرا نفس الفولدر.
Antigravity مش بيقرا `~/.claude/skills` لوحده، فبنضيفه في `~/.gemini/config/skills.json`
(غيّر `<you>` لاسم اليوزر بتاعك):

```json
{
  "entries": [
    { "path": "/home/<you>/.claude/skills" }
  ]
}
```

على macOS المسار بيبدأ بـ `/Users/<you>/` بدل `/home/<you>/`.

مفيش حاجة بتتنسخ: الاتنين بيقروا نفس الملفات، فأي تعديل في `SKILL.md` بيوصل للاتنين.
لو عندك سكيل بتشغّل Gemini نفسه (زي `delegate` من [الحلقة 1](../ep01-delegate/))، استبعدها عنده بـ
`"exclude": ["delegate"]` جوه نفس الـ entry، عشان ما يشغّلش نفسه تاني.

---

## 6. لو مش شغالة

| المشكلة | الحل |
|---|---|
| Claude مش بيستخدم السكيل | افتح جلسة جديدة. وخلّي الوصف فيه الجمل اللي بتقولها فعلًا |
| بتشتغل في حاجات مالهاش علاقة | ضيّق الوصف: قول إمتى **ما** تشتغلش |
| مش لاقي الفولدر | اتأكد إن `SKILL.md` جوه `~/.claude/skills/<name>/` مباشرة، مش في فولدر جوه فولدر |
| الـ frontmatter غلط | أول سطر في الملف لازم يكون `---` بالظبط، و`name` و`description` موجودين |

لو وقفت في حاجة، ابعتلي على إنستجرام [@moha.medjs408](https://www.instagram.com/moha.medjs408/).
