# الأوضة التِك 1 · delegate: Claude بيخطط، Gemini بينفذ، Claude بيراجع

> التنفيذ ممكن يتوزع. المسؤولية لأ.

سكيل لـ **Claude Code**. انت بتطلب من Claude حاجة كبيرة (فيتشر، ريفاكتور، شاشة جديدة):

1. Claude بيكتب خطة كاملة في فايل جوه المشروع (`docs/001-....md`): أسماء الفايلات، كل فايل بيعمل إيه، الشروط، وإزاي نتأكد إن الشغل صح.
2. بيبعت الخطة لموديل في **Antigravity CLI** (الأمر اسمه `agy`)، زي Gemini 4 Hydrogen أو Carbon أو Neon، وGemini هو اللي بيكتب الكود.
3. Gemini بيرجّع تقرير: خلص ولا عنده أسئلة، وغيّر أنهي فايلات، وشغّل أنهي تشيكات.
4. Claude بيرد على أسئلته في نفس المحادثة، وبعدين بيراجع الـ diff كله ويشغّل التشيكات بنفسه.

الفايدة: الكتابة الكتير بتتحسب على رصيد Google بتاعك، ورصيد Claude بيفضل للتفكير والمراجعة.
Claude عمره ما بيعمل commit أو push من غير ما تقوله، وGemini ممنوع يعمل push خالص.

السكيل نفسها في الفولدر ده: [`delegate/`](delegate/) (لـ Claude Code) و[`implement-plan/`](implement-plan/) (لـ Gemini جوه agy).

---

## 1. محتاج إيه

| الحاجة | ليه |
|---|---|
| [Claude Code](https://code.claude.com/docs/en/setup) | هو اللي بيخطط ويراجع، والسكيل بتتحمّل فيه |
| [Antigravity CLI](https://antigravity.google/download) (`agy`) | هو اللي بيشغّل Gemini عشان ينفذ |
| حساب Google | تسجيل الدخول في `agy` (فيه خطة مجانية) |
| `git` و`python3` و`bash` | السكريبت بيستخدمهم. المشروع لازم يكون git repo |

### الموديلات حسب حسابك على Google

| الخطة | الموديلات اللي هتشتغل |
|---|---|
| مجاني (حساب Google شخصي) | `hydrogen` بس |
| Google AI Pro / Ultra | `hydrogen` و`carbon` و`neon`، و`agy-sonnet` و`agy-opus` (في Pro من غير الـ trial) |
| Gemini Enterprise / Google Cloud | كل اللي فوق، و`flash` و`argon` |

اتأكد بنفسك بعد التثبيت: `agy models` بيطلّعلك الموديلات المتاحة لحسابك. لو ما اخترتش موديل، السكيل بتستخدم `hydrogen` لأنه موجود في كل الخطط.

---

## 2. التثبيت

### Linux

```bash
# 1) Antigravity CLI
curl -fsSL https://antigravity.google/cli/install.sh | bash
agy --version

# 2) سجّل دخول مرة واحدة (هيفتح المتصفح، اختار Google OAuth)
agy

# 3) السكيل
git clone https://github.com/mohamedjs/reels-guides
cd reels-guides/ep01-delegate
mkdir -p ~/.claude/skills ~/.gemini/config/skills
cp -r delegate ~/.claude/skills/
cp -r implement-plan ~/.gemini/config/skills/
chmod +x ~/.claude/skills/delegate/delegate.sh
```

`agy` بيتثبت في `~/.local/bin/agy`. لو الأمر مش لاقيه، افتح ترمينال جديد، أو ضيف `~/.local/bin` للـ PATH.

### macOS

نفس خطوات Linux بالظبط في Terminal (الـ CLI محتاج macOS 13 أو أحدث):

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
agy
git clone https://github.com/mohamedjs/reels-guides
cd reels-guides/ep01-delegate
mkdir -p ~/.claude/skills ~/.gemini/config/skills
cp -r delegate ~/.claude/skills/
cp -r implement-plan ~/.gemini/config/skills/
chmod +x ~/.claude/skills/delegate/delegate.sh
```

لو عايز برنامج Antigravity نفسه (مش لازم للسكيل): من [صفحة التحميل](https://antigravity.google/download)، اختار Apple Silicon أو Intel.

### Windows (عن طريق WSL)

السكيل عبارة عن سكريبت `bash`، فعلى Windows شغّلها جوه **WSL** (Linux جوه Windows):

1. ثبّت WSL مرة واحدة من PowerShell كـ Administrator: `wsl --install`، وبعدين اعمل restart ([شرح Microsoft](https://learn.microsoft.com/en-us/windows/wsl/install)).
2. افتح **Ubuntu** من قائمة Start، وثبّت جواه [Claude Code](https://code.claude.com/docs/en/setup) بطريقة Linux.
3. كمّل نفس خطوات **Linux** اللي فوق جوه Ubuntu (agy والتسجيل والسكيل).
4. افتح مشروعك من جوه WSL (مثلًا `~/projects/my-app`) وشغّل `claude` من هناك.

مهم: Claude Code و`agy` لازم الاتنين يكونوا جوه WSL. لو `agy` متثبت على Windows بس (بـ PowerShell: `irm https://antigravity.google/cli/install.ps1 | iex`)، تقدر تستخدمه بإيدك، بس السكيل مش هتشوفه.

### اتأكد إن كله تمام

```bash
agy models                                   # لازم يطلّع لستة موديلات، مش طلب تسجيل دخول
ls ~/.claude/skills/delegate                 # SKILL.md  delegate.sh
ls ~/.gemini/config/skills/implement-plan    # SKILL.md
```

وجوه أي git repo فاضي جرّب سؤال صغير:

```bash
~/.claude/skills/delegate/delegate.sh ask hydrogen-low "Reply with the single word ok."
```

لو رد بـ `ok` يبقى `agy` شغّال والسكيل شايفاه.

---

## 3. بتكلمه إزاي

افتح Claude Code جوه مشروعك (`claude`) واكتب طلبك عادي، وقول إنك عايزه يعمل delegate. أمثلة:

```
delegate: اعمل صفحة تسجيل دخول بالإيميل والباسورد، والـ validation على الفورم
```

```
delegate الشغل ده لـ Gemini: ضيف pagination بالـ cursor على endpoint الأوردرات، وتيستات ليها
```

```
delegate ask neon: اقرا الـ logs دي وقولي إيه سبب الـ timeout
```

```
/delegate build carbon — اعمل ريفاكتور لـ OrderService لفايلات صغيرة
```

ممكن تقول الموديل (`hydrogen` / `carbon` / `neon` / `agy-sonnet` / `agy-opus`)، ولو ما قلتش Claude بيختار حسب صعوبة الشغل، وبيقولك اختار إيه وليه في سطر.

### اللي بيحصل بعد ما تطلب، خطوة بخطوة

1. **Claude بيعمل branch جديد.** السكيل مش بتشتغل على `main`.
2. **بيكتب الخطة** في `docs/NNN-<اسم>.md`: الهدف، الفايلات بالأسماء، مسؤولية كل فايل، الشروط، والتشيكات (tests / lint / build). الملف ده بيفضل في المشروع، وتقدر تقراه وتعدّل عليه.
3. **بيشغّل Gemini** في الخلفية: `delegate.sh build <model> docs/NNN-<اسم>.md`. جوه `agy`، سكيل `implement-plan` بتخلّي Gemini ينفذ الخطة بس: من غير فايلات زيادة، ومن غير commit، ومن غير ما يلمس `docs/`.
4. **Gemini بيرجّع تقرير JSON:** `status` (`done` أو `blocked`)، والأسئلة، والفايلات اللي اتغيرت، والتشيكات اللي شغّلها.
5. **لو عنده أسئلة**، Claude بيرد في نفس المحادثة (`delegate.sh reply ...`) وبيكتب الإجابة في قسم Decisions في الخطة.
6. **Claude بيراجع:** بيقرا الـ diff كله ويشغّل التشيكات بنفسه. لو فيه غلط، بيبعت لستة تصليحات. ولو الموديل غلط مرتين، بيطلع لموديل أقوى (`hydrogen → carbon → neon → agy-sonnet → agy-opus`، حسب اللي في خطتك).
7. **بيقولك** مين عمل إيه («neon نفّذ X، وأنا صلّحت Y»)، والـ commit بيحصل لما انت تقول بس.

### لو رصيد Claude خلص في النص

Claude بيكتب في آخر الخطة قسم `## Handoff` (إيه اللي خلص، وإيه الباقي). كمّل انت مع Gemini مباشرة:

```bash
agy
# وجوه agy اكتب:
/implement-plan docs/NNN-<اسم>.md
```

---

## 4. مشاكل وحلولها

| الرسالة | الحل |
|---|---|
| `agy not found at ...` | ثبّت `agy` (الخطوة 1)، أو حدد مكانه: `export DELEGATE_AGY_BIN=/path/to/agy` |
| `authentication required` | شغّل `agy` مرة لوحده وسجّل دخول |
| موديل مش موجود / unknown model | شغّل `agy models` واستخدم alias موجود في خطتك (المجاني: `hydrogen` بس) |
| `on the default branch, create a branch first` | اعمل branch: `git switch -c feature/x` |
| `tracked changes outside docs/, commit or stash ...` | اعمل commit أو `git stash` للتعديلات القديمة، عشان الـ diff يبقى شغل Gemini بس |
| `the plan must live inside a git repo` | `git init` في المشروع |
| quota / rate limit | استنى، أو انزل لموديل تاني (`agy usage` بيوريك رصيدك) |
| `WARNING: executor modified the design doc` | Gemini عدّل الخطة: رجّعها (`git checkout -- docs/`) والـ run ده مرفوض |

---

## 5. الأمان (اقراها)

- الخطة والكود بيتبعتوا لـ Google (حتى لو الموديل Claude جوه agy). ما تحطش أسرار أو مفاتيح في الخطة.
- `agy` بيشتغل بصلاحية `accept-edits`: بيعدّل الفايلات وممكن يشغّل أوامر بصلاحية يوزرك. الحماية الحقيقية هي: branch منفصل، والسكريبت بيقفل `git push`، ومراجعة Claude.
- قفل الـ push بيغطي `git` بس، مش `gh` أو `curl` أو أدوات الـ deploy. خلّي مفاتيح الـ production بعيد عن الجهاز اللي بتشغّل عليه.
- ما تشغّلش agy بـ `--dangerously-skip-permissions`.

---

## الفايلات

| الفايل | بيعمل إيه |
|---|---|
| [`delegate/SKILL.md`](delegate/SKILL.md) | تعليمات Claude: إزاي يخطط ويختار الموديل ويراجع |
| [`delegate/delegate.sh`](delegate/delegate.sh) | السكريبت اللي بيكلّم `agy` (`build` / `reply` / `ask`) |
| [`implement-plan/SKILL.md`](implement-plan/SKILL.md) | سكيل Gemini جوه `agy`: ينفذ الخطة بالظبط، من غير commit |

الرخصة: MIT.
