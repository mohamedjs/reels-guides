// TinyASR from the command line: any audio or video -> text, subtitles (.srt) and word times (.json). Offline after the first run.
//   node tinyasr.mjs <file> [language] ["names and terms"]
//   node tinyasr.mjs video.mp4 ar-EG "Claude, Blender"
// Needs Node 18+ and ffmpeg. The first run downloads the language file (about 30 to 38 MB) into ./tinyasr-models.
// The model is by Telegram (Apache 2.0): https://huggingface.co/TelegramMessenger/TinyASR
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const [, , file, lang = 'ar-EG', names = ''] = process.argv;
if (!file || !fs.existsSync(file)) { console.log('usage: node tinyasr.mjs <audio or video> [ar-EG | ar | en | ru | uk | fr | de] ["names"]'); process.exit(1); }
const PACKS = { ar: 'ar', en: 'en-ru-uk', ru: 'en-ru-uk', uk: 'en-ru-uk', fr: 'fr-de', de: 'fr-de' };
const pack = PACKS[lang.split('-')[0]];
if (!pack) { console.log(`"${lang}" is not in PACKS. Find its file on the model page and add it at the top of this script.`); process.exit(1); }

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tinyasr-models');
const HF = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/';
async function get(name, url, gz) {
  const f = path.join(D, name);
  if (!fs.existsSync(f)) {
    console.log('downloading', name);
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    let b = Buffer.from(await r.arrayBuffer()); if (gz) b = zlib.gunzipSync(b);
    fs.mkdirSync(D, { recursive: true }); fs.writeFileSync(f + '.part', b); fs.renameSync(f + '.part', f);
  }
  return fs.readFileSync(f);
}
const wasm = await get('tinyasr.wasm', 'https://raw.githubusercontent.com/dkaraush/tinyasr/82df8aaa266baacd80f54f80459028dd24e55b31/web/tinyasr.wasm');
const model = await get(pack + '.tzf', HF + pack + '.tzf.gz', true);
const vad = await get('silero_vad.onnx', HF + 'silero_vad.onnx.gz', true);

const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 2 ** 31 - 1 });
const pcm = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)));

const x = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: { now: () => performance.now() / 1000 } }).exports;
const mem = () => new Uint8Array(x.memory.buffer);
const put = b => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return p; };
const cstr = s => put(new TextEncoder().encode(s + '\0'));
const str = p => { const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
const err = x.tinyasr_alloc(512); mem()[err] = 0;
const need = p => { if (!p) throw new Error('TinyASR: ' + str(err)); return p; };

const t0 = performance.now();
const m = need(x.tinyasr_load(put(model), model.length, put(vad), vad.length, err, 512));
const f = need(x.tinyasr_file_new(m, cstr(lang), 4, err, 512));
if (names) x.tinyasr_file_set_context(f, cstr(names));
const words = [];
const drain = () => { for (let r; (r = x.tinyasr_file_next(f));) for (const w of JSON.parse(str(r))) {
  if (w.join && words.length) { const l = words[words.length - 1]; l.word += w.text; l.end = w.end; } else words.push({ word: w.text, start: w.start, end: w.end });
} };
for (let i = 0; i < pcm.length; i += 80000) {
  const c = pcm.subarray(i, i + 80000), p = x.tinyasr_alloc(c.length * 4);
  new Float32Array(x.memory.buffer, p, c.length).set(c);
  x.tinyasr_file_push(f, p, c.length); x.tinyasr_dealloc(p, c.length * 4); drain();
}
x.tinyasr_file_finish(f); drain();

// subtitles: a new line after a pause, a sentence end, or 7 words
const lines = [];
for (const w of words) {
  const l = lines[lines.length - 1], last = l && l[l.length - 1];
  if (!l || w.start - last.end > .5 || /[.؟?!]$/.test(last.word) || l.length >= 7) lines.push([w]); else l.push(w);
}
const ts = s => { const ms = Math.round(s * 1000), p = (n, k = 2) => String(n).padStart(k, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const out = file.replace(/\.[^./\\]+$/, '');
fs.writeFileSync(out + '.srt', lines.map((l, i) => `${i + 1}\n${ts(l[0].start)} --> ${ts(l[l.length - 1].end)}\n${l.map(w => w.word).join(' ')}\n`).join('\n'));
fs.writeFileSync(out + '.words.json', JSON.stringify(words, null, 1));
console.log(lines.map(l => l.map(w => w.word).join(' ')).join('\n'));
console.log(`\n${(pcm.length / 16000).toFixed(0)} s of audio in ${((performance.now() - t0) / 1000).toFixed(1)} s -> ${out}.srt, ${out}.words.json`);
