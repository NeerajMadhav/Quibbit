# CONTEXT: everything an editor or AI tool needs to work on Quibbit

Read this first. It is the full picture in one file. When it and the code disagree, the code is right: fix this file.
Checked against the code on 2026-12-30, version 0.1.0.

| For more detail | Read |
|---|---|
| Why each part works as it does, and how to add things | [docs/architecture.md](docs/architecture.md) |
| What people can do and say, every setting, troubleshooting | [GUIDE.md](GUIDE.md) |
| The product and its promises | [PRODUCT.md](PRODUCT.md) |
| Risks and protections | [SECURITY.md](SECURITY.md) |
| Licences of models and packages | [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) |

**Contents:** [1 Product](#1-the-product) · [2 Rules](#2-rules-to-keep) · [3 Stack](#3-tech-stack) · [4 Run](#4-set-up-run-test-package) · [5 Structure](#5-how-the-app-is-built) · [6 Files](#6-folder-and-file-map) · [7 Features](#7-what-it-does) · [8 Message flow](#8-how-a-message-is-handled) · [9 AI](#9-the-ai) · [10 Voice](#10-voice) · [11 Otter](#11-the-otter-and-its-ball) · [12 Data](#12-data) · [13 Settings](#13-settings) · [14 Security](#14-security) · [15 Adding things](#15-how-to-change-things) · [16 Tests](#16-tests) · [17 Traps](#17-traps-learned-the-hard-way) · [18 Limits and ideas](#18-limits-and-open-ideas)

## 1. The product

Quibbit is a desktop app: a pixel baby otter that lives on the screen, helps people speak better English by voice and text, and handles reminders, to-dos and notes. It also looks after the person: breaks, water, focus, calm.

- **For:** people who work or study at a computer and want to speak English with more confidence.
- **Promise:** private (on the laptop by default), honest (numbers are counted, never invented), never in the way, and alive.
- **Systems:** Windows 10/11 x64 is developed and tested. macOS 13+ and Linux (X11 or XWayland) are supported in the code but not tested on real machines.
- **Repository:** https://github.com/NeerajMadhav/Quibbit, branch `master`, MIT licence. No public release yet.

## 2. Rules to keep

These are decisions, not accidents. Ask the owner before breaking one.

**Product**
1. **On the device by default.** Online is off until the person chooses it. Never go from local to online silently.
2. **The AI only writes words.** Fixed rules create, change and delete data. Nothing a model writes may trigger an action.
3. **Growth means understanding and helping better.** Never a bigger otter, picture or window.
4. **Never in the way.** At most two chats a day by itself, no sound for them. One calm move beside the work, then stay. No darting about.
5. **It feels real.** Every pose is drawn as you would see it from that side. It never stands on air. Moods do not jump.
6. **Small bubble texts only** while someone chats in the window. Long answers stay in the window.
7. **Plain, short, correct wording.** Many users are learning English.
8. **Every deletion can be undone**, or asks first.
9. **It works with any model**, down to 0.5B. With a very small one, checked rules and answers come first.

**Code**
1. Fix the root cause with the smallest complete change. Update every caller, test and document it affects.
2. Every source file starts with a short comment that says what it does and why. Comment the *why*, not the *what*.
3. Validate input at the edge (`src/shared/contract.ts`). No secrets, and nothing a person said, in code or logs.
4. `src/features` must not import Electron, so it can be tested alone.
5. System differences belong in `src/main/platform.ts`. The exceptions are small and marked, such as `panes.ts` for Windows.
6. Use `log` from `src/main/log.ts`, not `console.log`.
7. Imports carry the `.ts` ending. The code style is dense: short names, several statements on a line. Match the file you are in.
8. Released database migrations are never edited, only added to.

**Working with the owner**
- Do not commit, push, publish or delete without being asked.
- Test what the change affects, not everything. Say plainly what was not tested.
- Ask before adding a package or downloading a model.

## 3. Tech stack

| Part | Choice | Version |
|---|---|---|
| App shell | Electron | 45.8 |
| Language | TypeScript, strict, ES modules | 7.1 |
| Runtime for developers | Node | 24 or newer |
| Build | electron-vite with Vite | 6.0 / 8.4 |
| Panel window | React, plain CSS | 19.3 |
| Otter and ball windows | Plain TypeScript and canvas, no framework | |
| Database | SQLite through Node's own `node:sqlite` | built in |
| Checking input | zod | 4.6 |
| Listening, first choice | TinyASR (English, Russian, Ukrainian file, used for English), one WebAssembly file, no package | one fixed commit, see `scripts/get-speech-models.mts` |
| Listening, fallback and practice | Whisper base.en int8, and Silero voice detection, through `sherpa-onnx-node` | 2.0 |
| Speaking | Kokoro int8 en v0.19, through `sherpa-onnx-node` | 2.0 |
| Built-in AI | llama.cpp through `node-llama-cpp`, GGUF models | 3.22 |
| Dates in sentences | chrono-node, plus own rules | 2.10 |
| Documents | pdfjs-dist (PDF), mammoth (DOCX) | 6.5 / 1.13 |
| Unit tests | Vitest | 5.1 |
| App tests | Playwright, driving the real Electron app | 1.66 |
| Installers | electron-builder: NSIS, DMG, AppImage, deb | 26.18 |

There is no server, account, analytics or telemetry.

## 4. Set up, run, test, package

```
npm install
npm run models
npm start
```

`npm run models` fetches about 355 MB of speech files into `models/`, which git does not hold. Each file is checked against a checksum. No `.env` file is needed.

| Command | What it does |
|---|---|
| `npm start` | Build and run |
| `npm run dev` | Run, and reload windows on change |
| `npm run typecheck` | Types only |
| `npm test` | All unit tests |
| `npm run check` | Types and unit tests |
| `npx vitest run tests/unit/<name>.test.ts` | One unit test file |
| `npx electron-vite build` | Build into `out/`. **App tests use this build, so run it first** |
| `npx playwright test <name> --workers=1` | One app test file |
| `npm run test:app` | Make test speech, build, run all app tests |
| `npm run package` | Installer into `release/` |
| `npm run icons -- sheet.png` | Draw the icons, and every pose on one sheet |

**Starting it later:** the desktop shortcut opens the app. From the project folder it first rebuilds when the code is newer than the build (`src/main/fresh.ts`), so nobody has to run `npm start` again.

**Start arguments:** `--user-data-dir=<folder>` runs a separate copy with its own data (all app tests use it). `--open` comes from the shortcut, `--at-login` from signing in. `--see-windows` lets a test copy look at real windows.

**Environment variables, all optional:** `OLLAMA_MODELS`, `XDG_CONFIG_HOME` (Linux), and for tests `QUIBBIT_APP`, `QUIBBIT_EXE`, `SHOTS` (folder for pictures).

**Checks on GitHub:** `.github/workflows/ci.yml` runs types, unit tests, a build and a few app tests on Windows, Linux, and Macs with an Apple and an Intel chip. Installers are built only when started by hand.

## 5. How the app is built

```
otter window ─┐                          ┌─ listening process  (voice detection, TinyASR, Whisper)
ball window ──┼─ checked calls ── main ──┼─ speaking process   (Kokoro)
panel window ─┘                          ├─ AI process         (llama.cpp), or Ollama, LM Studio, or online
                                         ├─ document process   (one per file)
                                         └─ PowerShell helper  (Windows only: where windows are)
```

- **The main process** owns all data and decisions. `src/main/core.ts` builds every service once and connects them. The rules live in `src/features`.
- **Windows** only show things and ask. They are sandboxed, and have no Node, files or network.
- **Helpers** do heavy work in their own process, so a crash cannot stop the otter or a reminder. They restart at most three times in two minutes.

**The one way in: checked calls.** A window calls `quibbit.call(name, input)` from `src/preload/index.ts`. Every call passes three gates in `src/main/handlers.ts`:
1. May this window ask it? (`PET_MAY`, `BALL_MAY`, the panel)
2. Is the input right? (zod schema in `src/shared/contract.ts`)
3. Is it too often? (`src/main/limits.ts`)

The answer is `{ ok: true, value }` or `{ ok: false, error }`. Main sends news back as named events, also typed in `contract.ts`.

| Group | Calls |
|---|---|
| Chat | `chat.send/stop/history/clear/corrections/shown`, `undo` |
| Voice | `voice.start/stop/state/finishTurn/sample`, `audio.chunk/played/failed` |
| Saved things | `notes.*`, `todos.*`, `reminders.*`, `documents.*`, `memory.*`, `reviews.*`, `history.*` |
| Practice | `practice.*`, `lesson.*`, `progress.*` |
| Person | `about.*`, `growth.*`, `insights.get`, `report.*`, `care.*`, `focus.*` |
| AI | `engine.*` |
| Otter | `pet.*`, `ball.*`, `diary.*` |
| App | `settings.*`, `panel.open`, `keys.*`, `data.*`, `storage.*`, `system.*`, `diagnostics.*`, `app.checkUpdate` |

## 6. Folder and file map

```
src/main        starting up, windows, security, live voice
src/features    one folder per ability, no Electron
src/ai          models, prompts, privacy, safety
src/speech      listening, speaking, turn-taking
src/storage     the database, upgrades, backups
src/preload     the only bridge between a window and the app
src/renderer    pet/ (otter), ball/, panel/ (React), shared/ (drawing)
src/shared      shapes, calls, colours, looks, measurements
tests/unit      fast rules tests        tests/app   the real app
scripts         speech files, icons, test speech
models          speech files (not in git)
out, release    builds (not in git)
resources       icons, Mac permissions
docs            architecture, pictures, the first plan
```

**`src/main`**

| File | What it does |
|---|---|
| `index.ts` | Start, single copy, tray, shortcuts, lock and sleep signals |
| `core.ts` | Builds and connects all services. Checks every 30 seconds for care, saving and dress |
| `handlers.ts`, `limits.ts` | Answer window calls, and how often each may come |
| `pet.ts` | Moves the otter and ball windows, bubble, buttons, clicks passing through |
| `panes.ts` | Windows only: rectangles of open windows, whether a screen is filled, and whether another program uses the microphone |
| `jobs.ts` | Lists running programs when asked, and watches the chosen ones until they end |
| `health.ts` | When to warn about memory, disk and battery |
| `windows.ts` | Creates locked-down windows and serves their files |
| `voice.ts` | A live voice session: microphone, text, reply, speech, interruption |
| `helpers.ts` | Starts and watches helper processes |
| `fresh.ts` | Rebuilds changed code when run from the project folder |
| `keys.ts`, `power.ts`, `awake.ts`, `platform.ts`, `log.ts` | Shortcuts, own battery and storage cost, No sleep (keeps screen and computer awake), system differences, rotating log |
| `security/connect.ts`, `security/vault.ts` | OpenRouter sign-in (OAuth with PKCE), and the encrypted key |

**`src/features`**

| Folder | Files |
|---|---|
| `conversation` | `service.ts` (one turn), `wishes.ts` (settings by voice), `lists.ts` and `find.ts` (saved things), `plans.ts`, `todos.ts`, `day.ts`, `split.ts` (several requests), `commands.ts` (everything the app can do, in plain English), `friend.ts` (listening), `mentor.ts` (practice), `clarify.ts`, `thread.ts` (what was going on), `back.ts`, `english.ts`, `knowledge.ts`, `facts.ts` (checked answers), `self.ts`, `small.ts`, `fun.ts`, `long.ts`, `overheard.ts` |
| `coach` | `service.ts` (practice), `library.ts` (topics, lessons), `topics.ts`, `paths.ts` (steps for any topic), `rules.ts` (grammar), `measure.ts` (counting), `levels.ts`, `answers.ts` |
| `pet` | `behaviour.ts` (its mind), `ball.ts`, `game.ts`, `edges.ts` (windows to climb), `typing.ts` (someone works), `levels.ts` (how active), `diary.ts` |
| `reminders` | `parse.ts` (understands times), `service.ts` (rings, repeats, catches up) |
| `memory` | `service.ts`, `digest.ts`, `archive.ts`, `habits.ts`, `about.ts` |
| `growth` | `bond.ts`, `flows.ts` (guided talks), `review.ts` (words coming back) |
| `care` | `service.ts` (breaks, water…), `calm.ts` (comfort, breathing) |
| `documents` | `service.ts`, `sections.ts`, `worker.ts` |
| `writing` | `fix.ts` (corrects a copied text: rules, then a good enough model whose answer is checked) |
| `jobs` | `programs.ts` (names and order of running programs) |
| Single files | `notes/service.ts`, `focus/service.ts`, `history/service.ts`, `insight/service.ts`, `report/service.ts` |

**`src/ai`:** `router.ts` (which model, privacy), `provider.ts` (the one interface), `providers/http.ts` (Ollama and OpenAI-style services), `providers/pace.ts` (online limits), `llm-worker.ts` (built-in AI), `local-models.ts` (finding and downloading), `prompts/index.ts` (every prompt), `guard.ts` (safety), `shape.ts` (cleans replies), `cache.ts` (kept answers).

**`src/speech`:** `worker.ts` (listen or speak), `listeners.ts` (which listener, and the fallback), `tinyasr.ts` (the first listener), `level.ts` (lifts soft voices), `turns.ts` (turn-taking, mishearings), `phonemes.ts` (text to sounds).

**`src/storage`:** `database.ts` (file, migrations, backups, `take`, `transaction`, `parsed`).

**`src/renderer`**

| Folder | Files |
|---|---|
| `panel` | `main.tsx` (navigation, welcome), `Chat`, `Practice`, `Notes`, `History`, `Progress`, `Settings`, and their parts `Care`, `Looks`, `Keys`, `Learned`, `Growing`, `Insights`, `Diary`, `Usage` (`.tsx`), `parts.tsx`, `panel.css` |
| `pet` | `main.ts` (animation, bubble, dragging), `audio.ts` (microphone and speaker), `sounds.ts`, `swing.ts`, `pet.css` |
| `ball` | `main.ts`, `ball.css` |
| `shared` | `otter.ts` (all poses), `things.ts` (clothes, toys), `antics.ts` (how things move), `effects.ts`, `ball.ts`, `grid.ts`, `paint.ts`, `colors.ts`, `bridge.ts` |

**`src/shared`:** `types.ts`, `contract.ts`, `body.ts` (sizes, gravity), `looks.ts`, `colors.ts`, `sounds.ts`, `steps.ts` (how-to cards, ten tricks), `keys.ts`, `awake.ts` (how long No sleep lasts), `words.ts`, `files.ts` (safe CSV), `errors.ts`.

## 7. What it does

| Ability | In short |
|---|---|
| Chat | By text or voice. Several requests in one sentence, corrections out loud ("at five, no, six"), new messages while it answers, undo, picks up where it stopped |
| Reminders | "Remind me at 5 to call mum", repeats, a "get ready" note before (10 minutes by default), missed ones shown later |
| Notes and to-dos | Lists grow over many messages. Plans in ordinary talk become reminders |
| Finding | "What did I say about the budget?" searches reminders, to-dos, notes, documents, practice, facts and old chats |
| English practice | Brief, speak, one strength and at most two fixes, try again. Styles: casual, interview, explain, workplace. Six skills: pace, fillers, sentences, wording, fluency, structure |
| Repeating | Words and mistakes come back after 1, 3, 7, 16 and 35 days |
| Documents | PDF, DOCX or text: practice topics and interview questions from your own files |
| Care | Water, moving, eyes, posture, hands, walk, lunch, sleep. Counted only while at the computer |
| Focus and quiet | A timer (15 minutes by default), or "don't disturb me" |
| Calm | Comfort, slow breathing, small jokes. Distress gets a fixed, caring answer with a helpline and no AI |
| Memory | Facts, likes, habits, interests, daily digests. All visible and removable |
| Growth | Closeness, favourite games, phrases you teach it |
| Reports and insights | Day, week, month. Every number is counted |
| Listen along | Hears the computer and the room, writes it down, never acts on it |
| Looks | Six looks, 40 things each (8 per place, or None), 12 colour themes, light and dark |
| Move to another computer | Export everything, import everything |

**Panel pages:** chat, practice, notes, history, progress, settings.
**Shortcuts:** `Ctrl+Shift+N` opens it, `Ctrl+Shift+Space` turns the microphone on or off. Both can be changed.

## 8. How a message is handled

Typing and speech both enter through `chat.send` and `ConversationService` (`src/features/conversation/service.ts`). It tries these in order and stops at the first that fits:

distress → safety check → **plain commands (`commands.ts`)** → which part of the chat (`shift`) →  an open question or guided talk → quiz answer → memory requests → focus → wishes about settings → care → English questions → questions about the otter → small talk → a missing detail → requests (one or many) → long text → guided talks → recall → reports → a new name, trick or feeling → practice topic → quick game → **only then the AI**.

So most requests are instant and work the same with any model.

**Three parts of the chat** (`settings.room`: `general`, `practice`, `talk`). Each message keeps its `room`, and an answer sees only its own part.
- `goTo` changes the part, `shift` decides it by itself when `autoRoom` is on. An explicit request works in every part and never moves anyone.
- `talk` is private: no corrections, no memory, and `history`, `insight`, `report` and `archive` leave it out, unless `linkTalks` is on. A new feature that reads `messages` must leave it out too.
- In `talk`, `friend.ts` answers by rules when there is no AI or only a very small one. A bigger model gets `friendPersona`. In `practice`, `mentor.ts` and `mentorPersona` do the same.
- `depth` in `ai/shape.ts` picks the length of an answer from the question. The setting moves it one step.
- `EngineStatus.trouble` means that the model is chosen but its last answer failed.

**Example:** "remind me at 5 to call mum and add milk to my list" → `split.ts` makes two requests → `reminders/parse.ts` reads the time → both are saved → one card each, with Undo.

Messages that arrive during an answer wait in line, at most 20. "Stop" and distress never wait.

## 9. The AI

| Place | How |
|---|---|
| Built in (default) | A GGUF file through llama.cpp. It also finds models that Ollama already downloaded |
| Ollama | Its own service on this computer |
| Any other model app | LM Studio, Jan, llama.cpp: an address on this computer only |
| Online | OpenRouter or another OpenAI-style service over `https`, only with consent |

- **Downloads offered in Settings:** Qwen3.5 2B, Qwen3.5 4B, Gemma 4 E2B, with a fixed address and checksum in `local-models.ts`.
- **Small models:** files under 1 GB count as `basic`. Then checked answers and measured rules are used instead of the model's opinion.
- **AI on or off** (`aiFirst`): on, the AI answers everything open. Off (default), checked answers come first and the AI only fills gaps.
- **Replies are checked sentence by sentence** in `shape.ts` and `guard.ts` before they are shown.
- **Times, dates and sums** come from `facts.ts`, never from a model.
- **Kept answers** (`cache.ts`): general questions only, never anything personal. At most 300, unused ones leave after 14 days.
- **Memory:** a model that is not used leaves by itself.
- **Online limits:** at most 18 free requests a minute (`pace.ts`).

## 10. Voice

Microphone (otter window, with echo cancelling) → 16 kHz → Silero finds speech → TinyASR writes it → `turns.ts` tidies it → `chat.send` → the reply → Kokoro speaks it sentence by sentence.

- **The ball is the switch.** Grey is off, red is on.
- It can be interrupted while it speaks. First it gets quieter, then it stops.
- The microphone turns off after 2 silent minutes. Audio is never written to disk.
- Listening and speaking are two processes, and give their memory back about 4 minutes after the last use.
- **Two listeners** (`listeners.ts`): TinyASR for chat and listening along. Whisper takes over when it cannot start, breaks, or hears nothing in clear speech. In practice Whisper goes first, because TinyASR always leaves out "um" and "uh". Only the one in use takes memory.
- Whisper reads at most 30 seconds at once, so long speech is cut at pauses.
- English only. No pronunciation score.

## 11. The otter and its ball

- **Mind:** `behaviour.ts` has five needs: energy, boredom, loneliness, curiosity, annoyance. Each action gets a weight, and one is picked by chance. No timetable.
- **Sides:** `floor`, `left`, `right`, `top`. Each has its own choices: `choose` for the floor, `aloftNext` for walls and top, `trick` for what you ask.
- **63 moods** (`PetMood` in `types.ts`), drawn in `renderer/shared/otter.ts` as palette numbers, without a canvas, so tests can read them.
- **Two windows:** the otter and the ball each have their own place, speed and weight. Physics is in `body.ts`, `ball.ts` and `Behaviour.fly`.
- **While someone works:** `typing.ts` notices it from idle time and the resting pointer. If the otter is in the way for 3 seconds, it walks to a place just beside, at most once in 45 seconds. Put down by hand, it stays.
- **Windows as a playground (Windows only):** `panes.ts` reads rectangles, `edges.ts` turns them into tops and sides. It climbs split lines, sits on windows and jumps between them, at most every 90 seconds, never on the one in front.
- **Full-screen film, game or presentation (Windows only):** both hide, and return afterwards. A reminder comes silently as "You have a reminder" for ten seconds. Its words wait until the full screen has been over for five seconds, or until **Show it** (`alert`, `conceal`, `reveal` in `pet.ts`).
- **Calls (Windows only):** while another program uses the microphone, `still` in `core.ts` stops voice, sounds, chats and care nudges. Our own program is left out by its path.
- **Shared screens:** `protect` in `pet.ts` keeps both windows out of screen captures.
- **News** such as an ended program goes through `tell` in `core.ts`: a system notice at once, the bubble when someone is there.
- **After lock or sleep:** both windows are made new (`back` in `pet.ts`).
- **Clicks:** the otter's window lets clicks through except on the otter, its bubble and its buttons.

## 12. Data

| System | Folder |
|---|---|
| Windows | `%APPDATA%\Quibbit` |
| macOS | `~/Library/Application Support/Quibbit` |
| Linux | `~/.config/Quibbit` |

It holds `quibbit.db`, `backups` (one a day, newest seven), `models` (downloaded AI) and `logs/quibbit.log`. Nothing personal is in the project folder.

| Tables | Hold |
|---|---|
| `settings` | Settings, and the open conversation thread |
| `messages`, `digests`, `corrections` | Chats, their short records, English fixes |
| `reminders`, `notes`, `todos` | What was saved |
| `sessions`, `attempts`, `skills`, `lessons`, `topics`, `reviews` | Practice |
| `memories`, `interests`, `habits`, `checkins` | What it knows about the person |
| `growth`, `phrases` | Friendship, and taught phrases |
| `documents`, `document_chunks` | Imported files |
| `activity` | History, filled by database triggers so no code can forget it |
| `deeds` | The otter's diary |
| `answers`, `usage` | Kept AI answers, and online requests a day |

The schema version is SQLite's `user_version`. Before an upgrade a backup is made. A damaged file falls back to the last good backup.

## 13. Settings

The shape is `Settings` in `types.ts`; rules and defaults are `settingsSchema` and `defaultSettings` in `contract.ts`.

| Group | Settings (default) |
|---|---|
| AI | `mode` (local), `localEngine` (builtin), `localModel`, `ollamaModel`, `serverUrl`, `serverModel`, `aiFirst` (off), `alwaysReady` (off), `replyLength` (normal) |
| Online | `onlineBaseUrl`, `onlineModel`, `onlineConsent`, `onlineBackup`, `shareDocumentsOnline`, `shareMemoryOnline` (all off), `onlineNoCollection` (on) |
| Voice | `speakReplies` (on), `voice`, `speed` (1), `volume` (0.9), `microphone`, `sounds` (on) |
| Otter | `petName`, `activity` (normal), `size` (3), `roam` (all), `starts` (2 a day), `quiet`, `look` (normal), `things` |
| Windows | `theme` (system), `color` (river), `openKeys`, `talkKeys`, `fixKeys`, `hideShared` (on), `quietCalls` (on), `closing` (keep), `startAtLogin` (on), `desktopShortcut` (on), `keepAwake` (off), `awakeUntil` (0, no end) |
| Care, in minutes, 0 is off | `water` (60), `waterGoal` (8 glasses), `move` (45), `posture` (90), `eyes`, `hands`, `walk` (0), `lunch` (13 o'clock), `lateNudge` (on), `headsUp` (10), `focusMinutes` (15) |
| Data | `useMemory` (on), `keepDays` (0, keep all), `compact` (big), `storageLimit` (100 MB), `saver` (auto), `name`, `about`, `onboarded` |

## 14. Security

- Windows are sandboxed, load only packaged files, and cannot open other sites.
- Every call is listed, checked and limited (section 5).
- The model cannot act. Text from documents and memories is fenced and marked as material.
- The online key is encrypted by the system (`security/vault.ts`).
- Local model addresses must be on this computer. Online addresses must be `https`.
- Downloads have fixed addresses and checksums.
- `panes.ts` reads window positions, and a yes or no about the microphone: no titles, text, pictures or program names.
- `jobs.ts` takes only program and script names from a command line, because it can hold passwords.
- The clipboard is read only on the fix shortcut. In Electron 45 all `clipboard` calls return promises.
- The log never holds what a person said, typed or imported.
- The database itself is not encrypted. Use the system's disk encryption.

## 15. How to change things

| To add | Do this |
|---|---|
| A setting | `Settings` in `types.ts`, then `settingsSchema` and `defaultSettings` in `contract.ts`, then the page in `Settings.tsx`. To change it by voice: one line in `wishes.ts` |
| A window call | Schema and result in `contract.ts`, a group in `limits.ts` (or it does not compile), the handler in `handlers.ts`, and `PET_MAY` if the otter's window needs it |
| A table or column | A new migration at the end of the list in `database.ts` |
| A pose | Drawing in `otter.ts`, its name in `PetMood`, when to choose it in `behaviour.ts` |
| A thing to wear or a toy | One line in `shared/looks.ts`, its drawing in `things.ts` under the same id, its sound in `shared/sounds.ts` |
| A practice topic or lesson | One entry in `coach/library.ts` |
| A grammar rule | One line in `coach/rules.ts`, with a wrong and a right sentence in `tests/unit/coach.test.ts` |
| A local model | One entry in `local-models.ts` with address, size and checksum |
| Something new to say or do in chat | A rule in the fitting file of `conversation`, and its place in the order in `service.ts` |

More recipes are at the end of [docs/architecture.md](docs/architecture.md). After a visible change, update `GUIDE.md`: phrases in quotes in its part 3 are tested by `tests/unit/guide.test.ts`.

## 16. Tests

- **Unit tests** in `tests/unit` need no window and no AI. Time and chance are passed in, so they never flicker.
- **App tests** in `tests/app` start the real app with an empty data folder (`launch.ts`), one at a time. Windows appear on the screen while they run.

| You changed | Run at least |
|---|---|
| Otter movement | `typing`, `motion`, `pet-and-security`, `alive` unit tests; `typing`, `learning`, `moving` app tests |
| Lock, sleep, windows | `back` app test |
| Reminders, chat | `reminder-parse`, `requests`, `organise`, `conversation`, `thread` unit tests |
| Coach | `coach` unit test |
| AI | `models`, `safety` unit tests |
| Looks, colours | `looks`, `colors` unit tests; `looks`, `themes` app tests |
| Database | `storage` unit test |
| Voice | `voice`, `hearing`, `listeners` unit tests; `voice` app test |

## 17. Traps learned the hard way

- **App tests test the old build** unless you run `npx electron-vite build` first.
- **Do not run app tests next to a build or the unit tests.** Timing suffers and tests fail by chance.
- **Windows can stop sending the mouse to a window after a lock**, while it still looks fine. That is why both are made new. Do not go back to only resetting them.
- **After a lock, page objects in tests are gone.** Ask for the new window again.
- **The ball must stay in front of the otter**, or its clicks go to the otter (`order` in `pet.ts`).
- **A step on a window side needs its `wall` id.** Without it the otter jumps to the edge of the screen.
- **PowerShell arguments:** Node already escapes quotes. Escaping them again breaks `panes.ts`.
- **sherpa-onnx 2.x drops words it does not know**, so `phonemes.ts` turns text into sounds first.
- **Whisper loses the end of fast speech** without silence after it (`TAIL` in `speech/worker.ts`).
- **CSS class names are shared by all pages.** A second `.path` squashed the learning paths. Search `panel.css` before you pick a name.
- **Test copies must not see real windows**, or they behave by chance. Hence `--see-windows`.
- **A Mac is different in many small ways**, all in `platform.ts`. The windows are of type `panel`, or a click on the otter takes the keyboard from the program in front. `skipTransformProcessType` keeps the Dock icon away. Nearly nothing counts as free memory, so use `freeMemory()` from `health.ts`, never `freemem()`. The app must be signed, if only with `identity: '-'`, because the switches in `electronFuses` break Electron's own signature. `tests/unit/mac.test.ts` runs these parts on every system.
- **Wayland** does not let an app place its window, so Linux runs through X11.

## 18. Limits and open ideas

**Limits:** spoken English only. No pronunciation score. Recall finds words, not meanings. Very small models can state wrong facts. Installers are not signed. Climbing windows and noticing full screen work on Windows only. Not for phones or tablets.

**Looked at and not used:** huggingface/speech-to-speech. It needs Python, PyTorch and a strong graphics card, and is not tested on Windows. Its useful ideas (interrupting, taking turns, parts that can be swapped) are here already.

**Open**
- **Check TinyASR (https://github.com/dkaraush/tinyasr) with real, accented voices.** So far it was compared on 40 computer-made clips only: 5.4% word errors against 10.4% for Whisper. It was first published in November 2026, so use a fixed version and test before taking a newer one.
- Try it on a real Mac and a real Linux desktop.
- Sign the installers and publish a first release.
