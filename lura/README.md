# Lura: a voice assistant that lives on your computer

You commented **lura**, so here is everything: what she is, what she can do, and how to install her
on Windows, macOS or Linux in a few minutes.

Lura is **free and open source** (MIT). Nothing is locked. You bring your own AI key and pay the
provider directly (Gemini and OpenRouter both have free tiers).

- Repo: https://github.com/mohamedjs/lura
- Downloads (latest version): https://github.com/mohamedjs/lura/releases/latest

## 1. What she does

Say **"Lura"**, hear a beep, and talk. She answers **out loud, in Arabic (Egyptian) or English**,
in the language you speak to her, and she acts on your computer.

- **Opens apps and web pages, drives your own Chrome** (your profile and sign-ins), finds files,
  reads you what's in a folder, tells you how the computer is doing.
- **Connectors (MCP):** Chrome, live web pages and your files are built in. Add GitHub, Notion,
  Gmail or any other MCP server by URL + token, or paste its `mcp.json`.
- **Any brain:** Google Gemini, OpenAI (GPT), Anthropic (Claude) or OpenRouter (hundreds of models).
- **Streaming voice:** she starts speaking the first sentence while the model is still writing the
  rest. **Realtime mode** (Gemini Live) for the fastest replies.
- **Interrupt her any time:** tap the face, or just talk over her with headphones.
- **Memory:** every conversation stays on your computer. Each new one starts from what she knows
  about you and a running summary.
- **Skills:** add Agent Skills (`SKILL.md`) and use them with any model.
- **Morning briefing:** the first time you call her each day, she can sum up your tasks, calendar,
  code and messages from the services you connected.
- **The hologram:** a floating face on every monitor. Pick the style (face, orb, holographic bust,
  ring), the colours (five themes or your own) and the size.
- **Lura Air (hand control):** move the mouse, click, scroll and resize windows with your hand in
  front of the camera. Point at a window and say "Lura, look at this".
- **Live captions** under the face, and a calm **dashboard** in Arabic or English.
- **Never silent:** if every online voice fails (no credit, no network), she speaks with an offline
  voice on your computer.
- **Updates herself:** a banner in the dashboard with an **Update now** button.

## 2. What you need

- A computer: **Windows 10/11 (64-bit)**, **macOS** (Apple silicon or Intel), or **Linux x86_64**
  (Ubuntu / Debian, or any distro with the tar.gz).
- A microphone and speakers (headphones are best).
- **One key: Google Gemini or OpenRouter.** It covers her hearing, her voice and her brain.
  - Gemini key (free tier): https://aistudio.google.com/apikey
  - OpenRouter key: https://openrouter.ai/keys
- Optional: an OpenAI or Anthropic key, if you want GPT or Claude as the brain. They still need the
  Gemini/OpenRouter key alongside for the voice.

## 3. Install

### Windows

1. Download `Lura-Setup-<version>.exe` from
   [the latest release](https://github.com/mohamedjs/lura/releases/latest).
2. Run it. If SmartScreen shows "Windows protected your PC", click **More info → Run anyway**
   (the installer isn't code-signed yet).
3. Lura starts and opens the dashboard. She starts by herself at login from now on.

No installer rights? Use `lura-<version>-windows-x64-portable.zip`, unzip it anywhere and run Lura from
the folder.

### macOS

Easiest, with [Homebrew](https://brew.sh):

```sh
brew tap mohamedjs/lura https://github.com/mohamedjs/lura
brew install --cask lura
```

Update later with `brew upgrade --cask --greedy lura`.

Or download the zip yourself:
[Apple silicon (M1–M5)](https://github.com/mohamedjs/lura/releases/latest/download/Lura-macos-arm64.zip) ·
[Intel](https://github.com/mohamedjs/lura/releases/latest/download/Lura-macos-x86_64.zip).
Unzip, drag **Lura** into Applications and open it.

**"Lura" Not Opened?** Lura isn't notarised by Apple yet, so the first launch of a downloaded
copy is blocked. Click **Done** (not *Move to Trash*), then open **System Settings → Privacy &
Security**, scroll down and click **Open Anyway** next to Lura. Or in Terminal:

```sh
xattr -dr com.apple.quarantine /Applications/Lura.app
```

Allow the **microphone** the first time she listens. On a Mac she lives in the **menu bar** (top
right), not in the Dock.

### Linux (Ubuntu / Debian)

Download `lura_<version>_amd64.deb` from
[the latest release](https://github.com/mohamedjs/lura/releases/latest), then:

```sh
sudo apt install ./lura_<version>_amd64.deb
```

Other distros: unpack `lura-<version>-linux-x86_64.tar.gz` and run `lura/LuraApp`.

## 4. First start (2 minutes)

1. The dashboard opens by itself. (Later: double-click the face, or the tray / menu-bar icon →
   Open dashboard.)
2. **Keys** tab: paste your Gemini or OpenRouter key and click **Test & save**. The key is checked
   before it's saved, kept in a file only you can read, and sent only to its own provider.
3. Optional: **Language & you**: your name, how she should address you, her name and the wake word.
   **Voice**: female or male, press ▶ to hear a voice.
4. Say **"Lura"**. You hear a rising beep. Talk. When you stop for a while (or say bye) you hear a
   falling beep and she goes back to waiting.

No wake word: press the big button in the dashboard, or **Talk now** in the tray menu.

## 5. Things to ask her

- "Open Spotify." · "Open YouTube and play some lo-fi."
- "Open the news in Chrome and read me the headlines."
- "Find my invoice PDF." · "What's in my Downloads folder?"
- "How's the computer doing?" (CPU temperature, memory, internet)
- With connectors: "Add a task to Notion", "List my GitHub pull requests".
- «لورا، افتحي يوتيوب وشغلي حاجة هادية»: she answers in Egyptian Arabic.

## 6. Connect your services

Dashboard → **Connectors**:

- **Chrome:** click **Set up**. It opens `chrome://inspect/#remote-debugging` in your Chrome;
  switch it on once. From then on she uses your real Chrome, with your sign-ins.
- **Add a server:** paste its URL + token, or paste the `mcp.json` snippet from the server's README
  (same format as every other MCP client).

## 7. Safe by design

- She **asks before acting** on anything that sends, posts, buys or deletes.
- Deleting and overwriting are **blocked in code**, not just in a prompt: `rm`, `del`, `format`,
  `sudo` and friends never run. Ask her to look, then do the deleting yourself.
- The wake word is heard **offline**. Nothing leaves your computer until you say it.
- The dashboard listens only on `127.0.0.1`, with a token.

## 8. If something doesn't work

| Problem | Try this |
|---|---|
| She doesn't react to "Lura" | Dashboard → **Microphone**: pick the right mic and watch the level meter while you talk. Speak a bit closer. |
| She hears but doesn't answer | Check the key in **Keys** (Test & save). A free Gemini key has a daily limit; an OpenRouter key works as a backup. |
| She talks to herself / cuts herself off | Use headphones, or tap the face to interrupt instead of talking over her. |
| macOS: "Lura" Not Opened | See the macOS section above (Open Anyway, or the `xattr` line). |
| macOS: Lura Air asks again after an update | Remove Lura from System Settings → Accessibility and add it back. |
| Something else | Run `lura selftest` (checks mic, speaker, keys, model and voice), then open an issue: https://github.com/mohamedjs/lura/issues |

Command line, for the curious:

```
lura dashboard    open the dashboard
lura say          talk now, without the wake word
lura briefing     the morning briefing, now
lura selftest     check microphone, speaker, keys, models and voice
```

---

Full docs: [README](https://github.com/mohamedjs/lura#readme) ·
[Day-to-day guide](https://github.com/mohamedjs/lura/blob/main/USAGE.md).
Stuck? Send me a DM on Instagram.
