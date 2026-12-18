# FLiTo من Apple: صورة واحدة ← مجسم 3D في ثواني

اللي في الحلقة: موديل من Apple اسمه **FLiTo** بياخد صورة واحدة لحاجة (كرسي، فاكهة، لعبة) ويطلعلك منها مجسم 3D.
ده الشرح الكامل: إيه هو، اللينكات الرسمية، وإزاي تشغّله على جهازك خطوة بخطوة على Mac أو Linux.
كل اللي تحت متاخد من صفحة الموديل على Hugging Face ومن الـ README الرسمي على GitHub، ومفيش فيه أرقام من عندي.

## 1. يعني إيه FLiTo

- FLiTo موديل image-to-3D سريع بخطوة واحدة: بياخد صورة واحدة ويطلّع **3D Gaussians** (بتعرض الشكل واللون حسب زاوية النظر) و**meshes**.
- السرعة اللي Apple كاتباها: **0.2 ثانية** على B200 (وH100 كمان)، و**3.2 ثانية** على MacBook M5 Max. الوقت ده من الصورة لحد الـ 3D Gaussians، من غير شيل الخلفية وحفظ النتيجة.
- هو نسخة متقطّرة (distilled) من موديل أبطأ اسمه **LiTo** (ICLR 2026)، ومحافظ على جودته.
- النتيجة بتتحمّل بصيغة `.spz` أو `.ply`، والـ mesh بصيغة `.glb`.

## 2. اللينكات الرسمية

| إيه | اللينك |
|---|---|
| الموديل على Hugging Face | https://huggingface.co/apple/FLiTo |
| الكود على GitHub | https://github.com/apple-aiml-research/ml-flito |
| صفحة المشروع (أمثلة وديمو) | https://apple-aiml-research.github.io/ml-flito/ |
| LiTo (الموديل الأصلي) | https://github.com/apple/ml-lito |

## 3. محتاج إيه

- **Mac:** macOS 14 أو أحدث على Apple silicon. الديمو بس (مش التدريب). بيشتغل بـ [MLX](https://github.com/ml-explore/mlx).
- **Linux:** كارت NVIDIA. الـ environment مكتوب لكروت A100 وH100 وB200 ومتجرّب على B200، ومحتاج درايفر NVIDIA لـ CUDA 12.8 (R570 أو أحدث). لو كارتك غير كده، الـ README بيقول تضيف الـ compute capability بتاعه في `TORCH_CUDA_ARCH_LIST` جوه `pyproject.toml` قبل الـ setup (الـ README نفسه بيقول إن ده untested لكروت زي RTX PRO 6000 Blackwell).
- **[pixi](https://pixi.sh):** بيدير الـ environment. سكريبتات الـ setup بتنزّل النسخة 0.82.0 بنفسها لو مش موجودة.
- **المساحة والنت:** أول تشغيل بينزّل حوالي **8 GB**: الموديل نفسه (3.6 إلى 4.1 GB، وFLiTo 1-step حجمه 4.1 GB)، وموديلات مساعدة تانية (DINOv2 وشيل الخلفية وغيرهم). كل ملف بينزل مرة واحدة.
- **Windows:** الـ README الرسمي بيدعم **Mac وLinux بس**. مفيش ذكر لـ Windows، وWSL2 مع كارت NVIDIA ماتجرّبش رسميًا، فمش هقول إنه بيشتغل.

## 4. التثبيت والتشغيل

انسخ الريبو مع الـ submodules (الخطوة دي واحدة للنظامين):

```sh
git clone --recurse-submodules --single-branch https://github.com/apple-aiml-research/ml-flito.git
cd ml-flito
```

### على Mac (Apple silicon)

الـ setup بياخد كام دقيقة:

```sh
bash env/setup_mac.sh
pixi run setup_mtlgemm    # اختياري: meshes أسرع (محتاج Xcode Metal Toolchain)
pixi run hf auth login    # اختياري: شيل الخلفية على الـ GPU بدل الـ CPU
pixi run python demos/flito/fastapi_flito_demo.py --port 8000
```

- `setup_mtlgemm` محتاج Metal Toolchain بتاع Xcode، بيتنزّل مرة واحدة بـ `xcodebuild -downloadComponent MetalToolchain`.
- `hf auth login`: اقبل شروط BRIA الأول من https://huggingface.co/briaai/RMBG-2.0. من غيره الشيل بيشتغل على الـ CPU بنفس النتيجة، بس أبطأ (على M5 Max حوالي 7 ثواني للصورة على الـ CPU مقابل حوالي ثانية على الـ GPU، حسب الـ README).

### على Linux مع كارت NVIDIA

لو عايز الديمو بس (الأسرع في التجهيز، حوالي 25 دقيقة على B200 حسب الـ README):

```sh
PIXI_ENV=infer bash env/setup.sh
pixi run -e infer python demos/flito/fastapi_flito_demo.py --port 8000
```

لو عايز التدريب كمان (حوالي ساعتين ونص على B200):

```sh
bash env/setup.sh
pixi run python demos/flito/fastapi_flito_demo.py --port 8000
```

ملاحظات من الـ README:
- `env/setup.sh` بيسطّب بـ `apt` مكتبات النظام (محتاج root أو `sudo`) وبعدين بيعمل compile لـ CUDA extensions.
- `MAX_JOBS` بيحدد كام compile job بيشتغلوا مع بعض. لو الرامات قليلة، حطه بنفسك: `MAX_JOBS=4 bash env/setup.sh`.
- في الديمو-بس، كل أمر لازم يتكتب بـ `pixi run -e infer ...` زي فوق.

## 5. استخدام الديمو

1. شغّل أمر `python demos/flito/fastapi_flito_demo.py --port 8000` من فوق.
2. أول ما تشغّله من الـ terminal هتظهرلك قايمة بالموديلات: Enter يشغّل الموديل المحدد، وSpace يضيف موديلات للمقارنة جنب بعض (على Mac أو كارت واحد، موديل واحد أحسن).
3. افتح `http://localhost:8000` في المتصفح وارفع صورة.
4. النتيجة بتظهر 3D Gaussians، وتقدر تنزّلها `.spz` أو `.ply`.
5. زرار **SDF mesh** بيحوّل النتيجة لـ mesh وتنزّله `.glb`.
6. لو الجهاز على سيرفر بعيد، اعمل port forward الأول: `ssh -L 8000:localhost:8000 <machine>`.

لو 8000 مشغول غيّر قيمة `--port` (الافتراضي لو مكتبتهوش هو `7860`).

## 6. اختار الـ checkpoint

الأرقام من جدول الـ README (الوقت من صورة لـ 3D Gaussians):

| الاسم | الخطوات | B200 | H100 | M5 Max | الحجم |
|---|---|---|---|---|---|
| `flito_1step` (الافتراضي) | 1 | 0.2 ث | 0.2 ث | 3.2 ث | 4.1 GB |
| `flito_4step_dmdinit` | 4 | 0.3 ث | 0.4 ث | 8.5 ث | 3.6 GB |
| `flito_4step_mfinit` | 4 | 0.4 ث | 0.5 ث | 9 ث | 4.1 GB |
| `flito_teacher_fm` (الـ teacher) | 25 Heun | 5.1 ث | 6.5 ث | 188 ث | 3.6 GB |

الـ teacher هو الأعلى جودة لكن أبطأ بكتير، والباقي مصنّفين "prototyping" في الـ README.

لتشغيل موديل تاني بالاسم:

```sh
pixi run python demos/flito/fastapi_flito_demo.py --port 8000 --checkpoint_url flito_4step_dmdinit
```

أو تنزّله بنفسك من Hugging Face:

```sh
pixi run hf download apple/FLiTo flito_4step_dmdinit.ckpt --local-dir checkpoints
pixi run python demos/flito/fastapi_flito_demo.py --port 8000 --checkpoint_url checkpoints/flito_4step_dmdinit.ckpt
```

ولو عايز تقارن أكتر من موديل جنب بعض: `--checkpoint_url flito_1step flito_4step_dmdinit`.

**PBR mesh (لسه شغل تحت التطوير):** شغّل `pixi run setup_pbr_mesh` مرة واحدة (على Linux ديمو-بس: `pixi run -e infer setup_pbr_mesh`)، وبعدين ضيف `--enable_pbr_mesh` للأمر. الـ README بيقول إنه preview وغالبًا بيطلّع "triangle soups" في الأماكن اللي هندستها معقدة.

## 7. نصايح للصورة

- الصورة بتتحوّل لـ **518 × 518** (كل الموديلات متدرّبة على الحجم ده).
- الديمو بيشيل الخلفية بنفسه (BRIA RMBG-2.0) ويقطع الجسم من الصورة، فاستخدم صورة واضحة لجسم واحد.
- الموديلات متدرّبة على Objaverse وObjaverseXL اللي فيهم **ناس وحيوانات قليلين**، فالنتايج على الحاجات العادية (أغراض، أثاث، فاكهة) أحسن من الناس والحيوانات. الـ README نفسه بيقول كده.

## 8. الرخصة

- الـ checkpoints تحت **Apple Machine Learning Research Model license** (للبحث، مش للاستخدام التجاري). اقرا ملف LICENSE في ريبو Hugging Face قبل ما تستخدم النتيجة في أي حاجة.
- شيل الخلفية الافتراضي (BRIA RMBG-2.0) مرخّص **للاستخدام غير التجاري بس**.
- الأمثلة المولّدة على صفحة المشروع تحت CC BY-NC-ND 4.0.
- موديلات تانية بتتنزّل وقت التشغيل ليها رخصها (مثلًا DINOv2 تحت Apache-2.0)، التفاصيل في ملف ACKNOWLEDGEMENTS في الريبو.

## 9. لو حصلت مشكلة

- **أول تشغيل بطيء:** طبيعي. بينزّل حوالي 8 GB وبيعمل warm-up بتوليد تجريبي (و`torch.compile` على CUDA).
- **الـ PBR mesh أول مرة بطيء على Linux:** الـ README بيقول أول meshes بعد التشغيل ممكن تاخد لحد دقيقتين، والباقي حوالي 10 ثواني على B200.
- **كارت NVIDIA غير A100/H100/B200:** ضيف الـ compute capability في `TORCH_CUDA_ARCH_LIST` جوه `pyproject.toml` قبل الـ setup (الكروت 8.x الأحدث زي L40S بتشتغل بالكود الموجود).
- **Compile بيخلص الرامات على Linux:** قلّل `MAX_JOBS`.
- **ml-flito مع ml-lito:** الاتنين بيسطّبوا باكدج بنفس الاسم `lito`، فخليهم في environments منفصلة.
- **حاجة تانية:** `--help` للديمو بيطلّع كل الـ flags.
