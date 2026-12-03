# الأوضة التِك 2: الفيديو ده اتعمل إزاي

> من غير كاميرا ولا مايك. أربع أدوات وبس.

مفيش Higgsfield ولا أي أداة فيديو بالذكاء الاصطناعي. الأدوات الأربعة كلها ببلاش:

| الأداة | بنستخدمها في إيه | اللينك |
|---|---|---|
| Blender | الأوضة والشخصيات تري دي، والرندر | https://www.blender.org |
| Poly Haven | خامات (textures) مجانية، زي خشب المكتب | https://polyhaven.com/textures |
| Gemini TTS في AI Studio | صوت الشخصيتين | https://aistudio.google.com/generate-speech |
| FFmpeg | يجمع الفريمات والصوت في فيديو واحد | https://ffmpeg.org |

## الخطوات

### 1. السكريبت
- حوار قصير بين اتنين: 12 لـ 16 سطر، وحوالي 100 كلمة (أقل من دقيقة).
- اكتب أسامي الأدوات بالعربي زي ما بتتنطق (بلندر، إف إف إم بيج)، عشان الصوت ينطقها صح.

### 2. الصوت (Gemini TTS)
1. افتح AI Studio على صفحة Generate speech، واختار multi-speaker.
2. الموديل: Gemini Flash TTS. الصوتين: Charon لـ Claude، وKore لـ Gemini.
3. حط كل سطر في بلوك المتكلم بتاعه، وحط الستايل ده:
   `اتنين أصحاب بيتكلموا بهدوء في أوضة بالليل، بعامية مصرية طبيعية وواضحة، ببطء وثقة، ووقفة صغيرة قبل كل رد. اقروا النص بالظبط كلمة كلمة.`
4. Run، وبعدين Download. هيطلعلك ملف wav واحد فيه الحوار كله.

### 3. توقيت كل سطر
بنعدي الصوت على Whisper (faster-whisper) عشان نعرف كل سطر بيبدأ ويخلص إمتى. التوقيت ده هو اللي بيقول للكاميرا تقطع على مين.

### 4. Blender
- الأوضة والشخصيتين متبنيين بسكريبت Python جوه Blender.
- خامة خشب المكتب من Poly Haven: بتنزل الـ Diffuse والـ Normal والـ Roughness وتوصلهم بالـ Principled BSDF.
- الكاميرا بتقطع على المتكلم حسب التوقيت، والرندر بـ Cycles على كارت الشاشة.
- Blender بيطلع كل فريم صورة PNG.

### 5. FFmpeg
الفريمات لفيديو:

```bash
ffmpeg -framerate 24 -i frames/frame_%04d.png -c:v libx264 -crf 18 -pix_fmt yuv420p silent.mp4
```

الفيديو مع الصوت، وعلو الصوت على مقاس إنستجرام (-16 LUFS):

```bash
ffmpeg -i silent.mp4 -i vo.wav \
  -filter_complex "[1:a]loudnorm=I=-16:TP=-1.5,aresample=48000[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart episode.mp4
```

## لو بتستخدم Claude Code
السكيلين دول بيعملوا الخطوات دي كلها:
- [blender-3d-explainer](https://github.com/mohamedjs/claude-skills/tree/main/blender-3d-explainer): الأوضة والرندر وتوصيل الكاميرا بالصوت.
- [gemini-tts-video](https://github.com/mohamedjs/claude-skills/tree/main/gemini-tts-video): الصوت من AI Studio وتوقيت كل سطر.

```bash
git clone https://github.com/mohamedjs/claude-skills
cp -r claude-skills/blender-3d-explainer claude-skills/gemini-tts-video ~/.claude/skills/
```
