# C++ 3D Styles: 630 ستايل 3D متحرك… كله كود C++ بس

الريل كان عن موقع اسمه **C++ 3D Styles** عامله **Peter Gostev**. فيه 630 ستايل 3D متحرك، وكل ستايل معمول ببرنامج C++20 لوحده: **مفيش Blender ولا Three.js ولا Unreal ولا أي game engine**. البرنامج بيحسب كل فريم بنفسه، وFFmpeg بس بيلزق الفريمات في فيديو.

ده الشرح الكامل: اللينكات، وإزاي تنزّل الكود وتشغّله، وإزاي تاخد ستايل وتديه لـ AI agent. وفي الآخر كود المشهد اللي في أول الريل (العيلة قدام البحر)، اللي عملناه إحنا بنفس الفكرة.

## 1. اللينكات

| إيه | اللينك |
|---|---|
| الموقع (الـ 630 ستايل) | https://cpp-3d-styles.petergostev.chatgpt.site/ |
| كل أكواد الـ C++ في ملف واحد (حوالي 11 MB) | https://cpp-3d-styles.petergostev.chatgpt.site/Rebuild-0f347f070e884f98.zip |
| كود ستايل واحد (مثال: #01 القطر النحاس) | https://cpp-3d-styles.petergostev.chatgpt.site/builds/01a.zip |
| كود المشهد بتاعنا (العيلة قدام البحر) | [family-sea/](family-sea/) |

> **خلي بالك من الرخصة:** وقت كتابة الشرح ده (20 ديسمبر 2026) مالقيناش رخصة مكتوبة على الموقع ولا في ملفات الكود. يعني اتفرّج واتعلم وجرّب براحتك، لكن ماتستخدمش الكود في شغل تجاري قبل ما تتأكد من صاحبه.

## 2. الموقع فيه إيه

- **630 ستايل** متقسمين على 15 عيلة: Optics وCinematography وMaterials وPainting وNature وArchitecture وPaper وغيرهم.
- كل ستايل فيديو **6 ثواني** (144 فريم على 24 fps).
- تقدر تتفرج عليهم كـ **Globe** بيلف، أو **Bubbles**، أو **Drift**، أو كـ grid عادي. وفيه بحث (اضغط `/`) وفلاتر وShuffle.
- كل ستايل ليه زرار **View recipe** بيشرحه في 4 حاجات:
  - **Form**: الشكل اتبنى إزاي.
  - **Surface**: الخامة.
  - **Light and camera**: الإضاءة والكاميرا.
  - **Movement**: الحركة.
- ومع كل ستايل تنزيل لـ **C++ source** و**Recipe JSON**.
- **Compare** (زرار `C`): بيوريك نفس المشهد من غير طبقة الستايل، عشان تشوف الستايل نفسه بيضيف إيه.
- **Same style, new subject**: 16 ستايل ليهم مشهد تاني بنفس الستايل على موضوع مختلف خالص.

## 3. Copy recipe: خلّي الـ AI يعملك نفس الستايل

جوه الـ Recipe فيه زرار **Copy recipe**. بينسخلك prompt جاهز فيه وصف الستايل والأربع أجزاء بتوعه، وكمان فيه الحاجات اللي لازم تتراجع، ومكان الكود اللي تبدأ منه.

الطريقة:

1. نزّل الـ `C++ source` بتاع الستايل وفك الضغط.
2. افتح الفولدر في Claude Code أو Codex أو أي coding agent.
3. الصق الـ recipe واكتب تحتها الموضوع الجديد اللي عايزه، مثلاً: `same style, but a lighthouse on a cliff at night`.
4. الـ agent يعدّل الكود، وإنت تشغّله وتبص على الفيديو.

## 4. تشغّل ستايل من الموقع

**محتاج:**

- **C++20 compiler.** الموقع بيستخدم `clang++`، وعلى الأغلب `g++` حديث هيشتغل برضه.
  - **Mac:** `xcode-select --install`
  - **Linux (Ubuntu):** `sudo apt install clang ffmpeg python3`
  - **Windows:** الأسهل WSL (Ubuntu)، وبعدين نفس أوامر Linux.
- **FFmpeg** و**Python 3**.

**التشغيل** (مثال بستايل #01):

```sh
curl -LO https://cpp-3d-styles.petergostev.chatgpt.site/builds/01a.zip
unzip 01a.zip
cd "Study 1"
bash run.sh --preview 84   # فريم واحد بس للتجربة
bash run.sh                # الـ 144 فريم + الفيديو
bash run.sh --control      # نفس المشهد من غير طبقة الستايل
```

كل فولدر فيه `README.md` بيقولك تبدأ تقرا الكود من أنهي ملف وأنهي سطر.

## 5. المشهد بتاعنا: العيلة قدام البحر

![](family-sea/still.png)

المشهد اللي في أول الريل عملناه بنفس الفكرة: حوالي 2000 سطر C++20، ومن غير أي مكتبة 3D. البرنامج بيرسم الأب والأم والولد والشجرة والبحر بمعادلات (SDF)، وبيطلّع شعاع من الكاميرا لكل pixel عشان يعرف هيخبط في إيه (ray marching). كل ده بيشتغل على كل أنوية الـ CPU بـ OpenMP.

| الملف | فيه إيه |
|---|---|
| `main.cpp` | نقطة البداية والأوامر |
| `scene.hpp` | المشهد: العيلة والشجرة والأرض والبحر والسما |
| `render.hpp` | الـ ray marcher والإضاءة والظل وانعكاس الشمس على المية |
| `sdf.hpp` | الأشكال الأساسية (كورة وكبسولة وصندوق…) |
| `math.hpp` | الـ vectors والـ noise والألوان |
| `io.hpp` | كتابة الصور PPM وPNG من غير أي مكتبة |

**التشغيل** (Linux أو Mac بـ `g++` من Homebrew، أو WSL على Windows):

```sh
cd family-sea
g++ -std=c++20 -O3 -fopenmp -o family_sea main.cpp

# صورة واحدة للتجربة (الفريم 71)
./family_sea --width 540 --height 960 --spp 2 --frame 71 --still preview.png

# الفيديو كامل: 144 فريم بالطول
./family_sea --width 1080 --height 1920 --frames 144 --spp 4 --out-dir frames
ffmpeg -framerate 24 -i frames/frame_%04d.ppm -c:v libx264 -pix_fmt yuv420p -crf 18 family_sea.mp4
```

على جهاز بـ 12 core الفريم بياخد حوالي 2 لـ 4 ثواني، يعني الفيديو كله في حوالي 10 دقايق.

> على Mac الـ `clang` اللي مع Xcode مش بيدعم `-fopenmp`، فاستخدم `g++` من Homebrew (`brew install gcc`، وبعدين `g++-14` مثلاً)، أو شيل `-fopenmp` وهيشتغل بس أبطأ.
