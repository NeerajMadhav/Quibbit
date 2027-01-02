# Quibbit

**A baby otter that lives on your desktop, helps you speak better English, and remembers things for you.**

![The otter walking, climbing, hanging and listening on all four sides of a screen](docs/images/sides.png)

Tap the otter, or click its ball, and talk or type right beside it. It answers in text and, if you like, out loud. It sets reminders, helps you practise interviews and everyday conversation, and looks after you while you work. Everything can run on your own laptop, with no account and no internet.

**[Guide: set up and use it](GUIDE.md)** · **[Product: what it does and how](PRODUCT.md)** · [How the code is organised](docs/architecture.md) · [Security](SECURITY.md)

## What it does

- **Lives its own life** on all four sides of your screen. It walks, climbs, hangs and swings, with a little real weight, and picks what to do by how it feels. Pick it up, stroke it, throw it, and give it any name.
- **Stays out of your way.** It starts a chat at most twice a day, never with a sound, and keeps still while you focus or meet.
- **Talks with you**, by voice or text. The ball is the microphone: grey is off, red is on.
- **Handles several things at once**, asks when something is missing, and has Undo.
- **Coaches your English** with one strength and at most two fixes, and brings your mistakes back before you forget them.
- **Knows you.** It learns by itself what you like and do, and remembers past conversations in your own words. You can see, change and remove all of it in Settings.
- **Reports** on your day, week or month, with numbers counted from what you really did.
- **Looks after you** with breaks, water, focus sessions, calm breathing and a short look back on your day.
- **Keeps things private and small.** Local mode sends nothing out, and old chats are shortened by themselves.

| Ask beside the otter | Get a reminder | Breathe together |
|---|---|---|
| ![Two requests typed at once](docs/images/beside.png) | ![A reminder to call Ravi](docs/images/reminder.png) | ![Breathing along with the otter](docs/images/breathe.png) |

**It remembers, does several things at once, and reports**

![Recalling an earlier chat, doing four things from one sentence, and a weekly report](docs/images/chat.png)

**Your week, counted**

![A weekly report with focus, water, breaks and good things](docs/images/report.png)

**English practice with feedback**

![Feedback after explaining prompt chaining](docs/images/practice.png)

**Many moods**

![Every pose of the otter](docs/images/moods.png)

The pictures use made-up example data. The first one is a drawing made with the app's own otter; the others are the real app.

## Start

You need Node 24 or newer.

```
npm install
npm run models
npm start
```

The second line fetches the speech files (about 355 MB) once. After that, the desktop shortcut is enough: it also brings in changed code by itself. The [guide](GUIDE.md) has every step of the installation, your first day, all settings, and how to remove it.

## Install without Node

There is no public release yet. Once there is, download the file for your system from the Releases page, open it, and Quibbit walks in. Installers are not signed yet, so Windows or macOS may warn you about an unknown publisher. A work laptop may block it completely; ask whoever manages it.

| System | Status |
|---|---|
| Windows 10 and 11 (64-bit) | Developed and tested here |
| macOS 13 or newer, Apple chip or Intel | Built for it, not yet tested on a real Mac. See [On a Mac](GUIDE.md#on-a-mac) |
| Linux | Built for it, not yet tested on a real desktop. The otter needs X11 or XWayland |

8 GB of memory is enough for the smallest models, 16 GB is comfortable.

## Choose its brain

| Choice | Good for |
|---|---|
| A model you already have in Ollama | Starting at once. Quibbit finds it by itself, and Ollama does not need to run |
| LM Studio, Jan, llama.cpp, any other model app, or your own `.gguf` file | Using the model you like. Settings, AI |
| Qwen3.5 2B, 4B or Gemma 4 E2B, downloaded in Settings | Better answers and coaching, still private |
| OpenRouter, signed in through your browser | Strong free models on any laptop. Needs internet, and your text leaves the laptop |

Very small models (under 1 GB) chat quickly but often state wrong facts. With one of those, Quibbit's lessons and feedback use only its own measured rules and hand-written topics.

## Work on it

`npm run check` runs the type check and unit tests. `npm run test:app` drives the real app, with recorded speech as the microphone. `npm run package` builds an installer.

## Limits

- Speech recognition often leaves out "um" and "uh", so filler counts are approximate.
- It understands spoken English only. Other languages mixed in may be written down as wrong English words.
- Break, water and breathing reminders are general wellbeing nudges, not medical advice.
- Pronunciation and accent are not scored.
- It is a desktop app. Its window fits any width, but it does not install on phones or tablets.
- On a Mac, starting with the computer works only in the installed app, not from the project folder.
- Only on Windows can it tell when another app is full screen or uses the microphone. Elsewhere, say "I'm in a meeting" first.
- Quibbit is an AI and can be wrong. It is not a replacement for a teacher.

MIT licence. Credits are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
