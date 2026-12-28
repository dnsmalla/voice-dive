<p align="center">
  <img src=".github/readme/banner.svg" alt="voice-dive. Give a local web app a voice. It runs on your Mac and asks before anything risky." width="100%">
</p>

<p align="center">
  <a href="#requirements"><img src="https://img.shields.io/badge/Mac-Apple%20silicon-0f5a63?style=flat-square&labelColor=04161c" alt="Mac with Apple silicon"></a>
  <a href="#requirements"><img src="https://img.shields.io/badge/Node-22%2B-0f5a63?style=flat-square&labelColor=04161c" alt="Node 22 or newer"></a>
  <img src="https://img.shields.io/badge/npm%20packages-none-0f5a63?style=flat-square&labelColor=04161c" alt="No npm packages">
  <img src="https://img.shields.io/badge/languages-English%20%C2%B7%20Japanese-0f5a63?style=flat-square&labelColor=04161c" alt="English and Japanese">
  <a href="#licence"><img src="https://img.shields.io/badge/licence-free%20for%20private%20use-c8483a?style=flat-square&labelColor=04161c" alt="Free for private use"></a>
</p>

<p align="center">
  <a href="https://dnsmalla.github.io/voice-dive/"><b>Try the demo</b></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#add-it-to-your-app">Add it to your app</a> ·
  <a href="#safety">Safety</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#licence">Licence</a>
</p>

voice-dive lets people use your web app by talking to it. It listens, answers aloud and presses the app's own buttons. Speech recognition
and speech both run on the Mac itself, with no cloud service, account or API key.

<p align="center">
  <img src=".github/readme/demo.gif" alt="The example shopping list used by voice. “Add milk” adds milk. “Clear the list” is asked about first and refused with “No”. “Press delete everything” is not done: the app asks for a click." width="760">
</p>
<p align="center"><sub>The example app in a real run with synthetic voices. The pauses are shortened.</sub></p>

## What you can say

| Say | What happens |
|---|---|
| "Open settings", "Press sort" | It finds the button on the screen. One that only shows something is pressed at once; any other is asked about first. |
| "Type blue shoes into the search box" | It fills in the field. |
| Your own commands, such as "Add milk" | Your code runs, straight away or after a "yes". |
| Anything else | It goes to your assistant, and the answer is read aloud. |
| "Stop" | It goes quiet, even in the middle of a sentence. |
| "Switch to Japanese" | It understands Japanese from then on. |
| "Voice off" | The microphone closes. |

While it is on, a circle floats over the page. Drag it anywhere, or click it to mute, change the language or turn it off. **Red means the
microphone is open.**

## Quick start

```bash
git clone https://github.com/dnsmalla/voice-dive.git
cd voice-dive/assets/voice-kit
node example/server.mjs
```

1. Open the address it prints and press **Voice**.
2. The first time, press **Download** and wait for the speech models (4.1 GB).
3. Say "add milk", "what is on the list?" or "clear the list".

### Requirements

| What | You need |
|---|---|
| **Computer** | Mac with Apple silicon, macOS 14 or newer |
| **Software** | Node 22 or newer |
| **Disk** | 6 GB free, for a one-time download of 4.1 GB |
| **Memory** | About 5 GB while it is in use |

## Add it to your app

### With a coding agent

This repository is also an agent skill. For Claude Code, install it once:

```bash
git clone https://github.com/dnsmalla/voice-dive.git ~/.claude/skills/voice-dive
```

Then ask: *"Add voice-dive to this app."*

### By hand

Copy `server/` and `web/` from [`assets/voice-kit`](assets/voice-kit) into your app, then connect the two sides.

**Server**, bound to `127.0.0.1`, before your own routes:

```js
const voice = createVoice({ dir: '/where/the/models/go' });
const handleVoice = createVoiceRoutes(voice);

if (await handleVoice(req, res)) return;
```

**Page**, with `web/circle.css` loaded:

```js
mountVoice({
  button: document.getElementById('voice'),

  // Your own commands. Return null for everything else.
  command(text) {
    if (!/^clear the list\.?$/i.test(text)) return null;
    return { ask: 'Empty the whole list?', say: 'The list is empty.', run: clearList };
  },

  // Everything else: return text, or pieces of text as they arrive.
  onText: (text, { signal }) => askMyAssistant(text, signal),
});
```

A command can do one of three things:

| Return | Result |
|---|---|
| `{ say, run }` | Runs at once |
| `{ ask, say, run }` | Asks, and runs after a "yes" |
| `{ byHand: 'Delete account' }` | Never runs by voice; the user is told to click it |

[SKILL.md](SKILL.md) has the full procedure and every option. For Tauri or Electron, also read
[references/desktop-shell.md](references/desktop-shell.md).

## Safety

- **Sound stays on the Mac.** It goes to `127.0.0.1` and is never stored, logged or sent anywhere.
- **Risky buttons need a click.** Delete, send, pay and publish are never pressed by voice. The kit recognises them by their labels; mark
  your own with `data-voice="click"`.
- **A "yes" only counts once the question has been heard** to its end.
- **Only exact words are commands.** Text from a model, a page or a file cannot press a button.
- **It is for local apps only.** The server has to run on the user's own computer.

## How it works

```mermaid
flowchart TB
  mic([Microphone]) --> hear["Speech recognition<br/>on your Mac"]
  hear --> words{"What was said?"}
  words -->|your command| run[Your code]
  words -->|a button's name| press[The app's own button]
  words -->|anything else| agent[Your assistant]
  run --> speak["Speech<br/>on your Mac"]
  press --> speak
  agent --> speak
```

| Folder | Contents |
|---|---|
| [`assets/voice-kit/web`](assets/voice-kit/web) | Microphone, circle, commands and safety rules for the page |
| [`assets/voice-kit/server`](assets/voice-kit/server) | Model download, listening and speaking |
| [`assets/voice-kit/example`](assets/voice-kit/example) | The shopping list shown above |
| [`references`](references) | Desktop apps, and the faults found while building this |

## Test it

```bash
cd assets/voice-kit
npm test                            # the logic; no models needed
node test/real-voice.mjs            # the installed models hear the commands
node test/real-voice.mjs --chrome   # the example, used by voice in Chrome
```

You can test your own running app the same way:

```bash
node test/real-voice.mjs --app http://127.0.0.1:3000/ '#voice' "How many are there? => three"
```

These tests use synthetic voices, so try it yourself too, with your own voice in your own room.

## Known limits

- It understands English and Japanese only.
- It recognises talking by loudness, so a loud, steady noise can be taken for a voice.
- The browser needs one click on the button each time the page loads.
- The Electron instructions have not been tried yet.

## Licence

| Who | Cost |
|---|---|
| A person, for private purposes | **Free** to use, change and share |
| A company or any other organization, including non-profits, schools and public offices | **Paid licence** |

To ask for a paid licence, [open an issue](https://github.com/dnsmalla/voice-dive/issues). The full terms are in [LICENSE](LICENSE). You can
read the source, but this is not an open-source licence.

## Credits

[Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) speaks and [Qwen3-ASR](https://github.com/QwenLM/Qwen3-ASR) listens, in the MLX versions of
[mlx-community](https://huggingface.co/mlx-community), run by [mlx-audio](https://github.com/Blaizzy/mlx-audio). The models are downloaded, not
included, and have their own licences (Apache-2.0). The twelve voice samples are synthetic, made with Qwen3-TTS. The banner is set in Young
Serif and Hanken Grotesk.
