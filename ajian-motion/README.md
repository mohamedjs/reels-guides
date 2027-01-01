# Ajian Motion: 200 حركة 3D جاهزة لشخصيتك

أداة مفتوحة المصدر فيها 200 حركة للجسم (جري، نط، سلم، أبواب وغيرهم)، وكل حركة ملف **BVH** وملف **JSON**. ومعاها محرك بيولّد حركات جديدة. الكود والحركات برخصة MIT.

المشروع: [Ajian-Motion/ajian-motion](https://github.com/Ajian-Motion/ajian-motion)

## 1. نزّلها

1. نزّل [ملف الـ ZIP](https://github.com/Ajian-Motion/ajian-motion/archive/refs/heads/main.zip) وفكّه.
2. الحركات في فولدر `Motions`: ملفات Blender في `Motions/BVH`.

## 2. اتفرّج على الحركات

افتح `index.html` في Chrome أو Edge على الكمبيوتر، واختار **Skeleton only**. بعدها دوس **200 Presets** واختار فولدر `Motions/JSON`.

## 3. دخّل حركة في Blender

1. من القايمة: **File > Import > Motion Capture (.bvh)**.
2. اختار ملف، مثلًا `Motions/BVH/stairFlow/ArmDownFree.bvh`.
3. في الإعدادات خلّي **Scale** بـ `0.01`، لأن الملفات بالسنتيمتر.
4. فعّل **Update Scene FPS** و **Update Scene Duration**، ودوس Import.

هيظهرلك هيكل عظمي بيتحرك. ملف BVH فيه حركة الجسم بس. السلم أو الباب مساراتهم في ملف JSON.

## 4. ركّبها على شخصيتك

الخطوة دي اسمها **Retargeting**: بتنقل حركة الهيكل ده لعضم شخصيتك. لازم شخصيتك يكون لها هيكل بشري متوافق (حوض، ضهر، رقبة، دراعات، رجلين).

ممكن تعملها بإضافة Retargeting في Blender، أو تطلبها من Codex أو Claude بالبرومبت ده:

```text
In my .blend file there is a humanoid character with an armature. Import this BVH file (centimetres, scale 0.01), map its bones to my armature, and retarget the motion in world space. Scale the hip movement to my character's height. Bake the result to a new action, save to a new .blend file, and render a few still frames so I can check the feet and hands.
```

راجع الرجلين والإيدين بعدها. لو الشخصية بتمسك حاجة، غالبًا هتحتاج تظبيط بإيدك.

## 5. ولّد حركة جديدة

محتاج Python 3.10 أو 3.11.

**Windows (PowerShell)**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe motion.py --example run --seconds 4 --speed 3.42 --turn 60 --out local/run.bvh
```

**Mac و Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python motion.py --example run --seconds 4 --speed 3.42 --turn 60 --out local/run.bvh
```

`--speed` السرعة بالمتر في الثانية، و `--turn` اللفة بالدرجات. غيّر اسم الملف في كل مرة، لأنه مش بيكتب فوق القديم.

## 6. من خلال Codex

افتح فولدر المشروع في Codex، وانسخ البرومبت ده من [شرح المشروع](https://github.com/Ajian-Motion/ajian-motion/blob/main/docs/CODEX.md):

```text
Use the Ajian Motion Skill. Generate a 4.4-second sprint that accelerates to 5.8 m/s and turns 47 degrees to the left while still running. Use seed 2511. Save fresh JSON and BVH files under local/. Check the JSON and tell me how to play it. Leave character consent to me.
```

## إيه اللي جرّبته بنفسي؟

ركّبت 6 حركات من المكتبة على شخصيتي في Blender، ودي اللي في الريل. خطوات 5 و 6 منقولة من شرح المشروع، ولسه ما شغّلتهاش.

## خد بالك

- مفيش حركة وش ولا شفايف، ومش بيحوّل فيديو لحركة.
- رخصة MIT بتغطي الكود والحركات. لو هتنشر الملفات نفسها، سيب معاها ملف الرخصة.
- شخصية Ajian ليها [رخصة لوحدها](https://github.com/Ajian-Motion/ajian-motion/blob/main/licenses/AJIAN-CHARACTER.md): مش للاستخدام التجاري ولا لإعادة النشر.
