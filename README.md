# voice-dive

Give a local web app a voice: it listens, answers aloud, presses its own buttons when asked, and asks before anything risky. Speech
recognition and speech both run **on your Mac**. No cloud service, no account, no API key.

**Free for private use. Companies and other organizations need a paid licence** ([details](#licence)).

It is two things in one repository:

- **a kit** (`assets/voice-kit`): plain JavaScript modules for the page and for a Node server, no npm packages;
- **an agent skill** (`SKILL.md`): instructions with which a coding agent such as Claude Code puts the kit into your app.

## What you need

- A Mac with Apple silicon, macOS 14 or newer
- Node 22 or newer
- For the models: a one-time download of about 4.1 GB, 6 GB of free disk space, and about 5 GB of memory while it is in use

## Try it

```bash
git clone https://github.com/dnsmalla/voice-dive.git
cd voice-dive/assets/voice-kit
node example/server.mjs
```

Open the address it prints, press **Voice**, and press **Download** the first time. Then say "add milk", "what is on the list?",
"press sort" or "clear the list".

## Put it into your app

With a coding agent, install the skill and ask for it ("add voice mode to this app"). For Claude Code:

```bash
git clone https://github.com/dnsmalla/voice-dive.git ~/.claude/skills/voice-dive
```

By hand, copy `server/` and `web/` from the kit, then:

```js
// server, bound to 127.0.0.1, before your own routes
const voice = createVoice({ dir: '/where/the/models/go' });
const handleVoice = createVoiceRoutes(voice);
if (await handleVoice(req, res)) return;
```

```js
// page
mountVoice({
  button: document.getElementById('voice'),
  command: (text) => (/^refresh\.?$/i.test(text) ? { run: reload } : null), // your own spoken commands
  onText: (text, { signal }) => askMyAssistant(text, signal),               // everything else: text, or pieces of text
});
```

[SKILL.md](SKILL.md) has the whole procedure, [references/desktop-shell.md](references/desktop-shell.md) what Tauri and Electron need.

## What it does

- English by default, Japanese after "switch to Japanese"
- A circle you can drag; a click opens mute, language and off. Red means the microphone is open
- "Stop" at any time, also while it is talking
- "Press …", "open …" and "type … into …" for what is on the screen
- Questions and approvals by voice

## What it will not do

- **Keep or send sound.** It goes to `127.0.0.1` and is neither stored nor logged.
- **Delete, send, pay or publish by voice.** Such a control is only named, and you click it. The kit knows them by their labels, so mark
  your own with `data-voice="click"`.
- **Take a "yes" for a question you have not heard to its end.**
- **Work on a server that is not your own computer.**

## Check it

```bash
cd assets/voice-kit
npm test                                   # no models needed
node test/real-voice.mjs                   # the installed models hear the commands
node test/real-voice.mjs --chrome          # the example, used by voice in a real Chrome
node test/real-voice.mjs --app http://127.0.0.1:3000/ '#voice' "How many are there? => three"   # your app
```

These checks use synthetic voices. A real room, with your voice and your loudspeaker, is yours to try.

## Limits

Two languages. Loudness decides what is talking, so a loud steady noise can be taken for a voice. The browser needs one click on the
button each time the page loads. The Electron notes have not been tried.

## Licence

**Free for private use. Not free for organizations.** A person may use, change and share it for private purposes. Use by or for a company,
or any other organization (also a non-profit, a school or a public office), needs a paid licence:
[open an issue](https://github.com/dnsmalla/voice-dive/issues) to ask for one. The terms are in [LICENSE](LICENSE). The source is open to
read, but this is not an open-source licence.

## Credits

The models are downloaded, not included, and have their own licences: [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) speaks and
[Qwen3-ASR](https://github.com/QwenLM/Qwen3-ASR) listens (Apache-2.0, in the MLX versions of
[mlx-community](https://huggingface.co/mlx-community)), run by [mlx-audio](https://github.com/Blaizzy/mlx-audio). The twelve voice samples in
`server/cast` are synthetic, made with Qwen3-TTS; they are nobody's voice.
