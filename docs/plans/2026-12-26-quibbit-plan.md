---
title: Quibbit end-to-end implementation plan
status: in-progress      # draft | approved | in-progress | done
created: 2026-12-26
source: brainstorm conversation, 2026-12-26
---

# Quibbit: end-to-end implementation plan

**Quibbit is a cute pixel companion that lives on your desktop (Windows, Mac or Linux), helps you speak better English, and remembers things for you.** It runs fully on your laptop, or with an online model if you choose one.

## Progress

Tick a phase only when its "Done when" checks have been run and passed.

- [x] Phase 0: Prove the risky parts (Windows)
- [x] Phase 1: Foundation (Windows)
- [ ] Phase 2: The character on the desktop. Built and tested on Windows. Left: a one-hour run, and your opinion of the look
- [x] Phase 3: Notes, to-dos and reminders (Windows)
- [ ] Phase 4: Text chat, local and online. Built. Local tested live. Left: a live OpenRouter sign-in, chat search, summaries of long chats, scored model tests
- [ ] Phase 5: Voice conversation. Built, tested with recorded speech. Left: a 10-minute talk with a real microphone, optional recording (5.6)
- [ ] Phase 6: English coach and interview prep. Built and tested. Left: starting check (6.1), dropping files in, tests with a larger model
- [ ] Phase 7: Memory, progress and personality. Built. Left: seasonal looks, trend charts, a week of real use
- [ ] Phase 8: Hardening. Partly done. Left: eight-hour run, weak laptop, Bluetooth, several monitors
- [ ] Phase 9: Packaging and GitHub release. Packaged contents tested. Left: finished installer, clean-laptop test, Mac and Linux, signing, publishing

**Resume:** the app is built and runs on Windows with `npm start`. Five rounds are built and tested, then the six looks, ball play, and a round of real conversations (`talk.test.ts`), the ball kept in front, and a cleaner panel with Settings in five groups. Then plans and lists in ordinary talk (`plans.ts`, `todos.ts`, `organise.test.ts`), an own sound and effect for everything (`sounds.ts`), and a desktop shortcut. Next: the user tries it with a real microphone, following GUIDE.md. The installer cannot be finished on this laptop (see Errors); `.github/workflows/ci.yml` builds it on GitHub once the user agrees to publish.

**Second round (2026-12-26), asked for after version 1. All built and tested on Windows:**

- [x] Comfortable size, new otter drawing with 34 poses, any name
- [x] Moves by mood (crawl, run, jump, climb, slide, swing, being lifted and thrown), also while the window is open
- [x] Taps build up: wave, giggle, roll, dizzy, grumpy, runs away, forgives
- [x] Talk and type beside the otter, with no window
- [x] Several requests in one message, 14 more topics, tricks and quick games
- [x] History tab
- [x] Starts with the computer. Left: one real restart on the user's laptop
- [x] Prompt injection guardrails
- [x] Every screen fits widths from 320 to 1600

**Third round (2026-12-26). Built and tested on Windows with recorded speech:**

- [x] Break, water, eye and late-night reminders, from time at the computer
- [x] History pages, and download as spreadsheet or text
- [x] Moods lean slowly and change through small poses
- [x] Optional "About you", with a prompt to copy into any AI tool
- [x] Setup on one screen, everything else optional
- [x] Voice and AI load when needed and leave memory after a rest. 295 MB idle, 1.2 GB ready to talk
- [x] Small models: each sentence checked, exact facts by rule. Unclear, quiet and self-corrected speech
- [x] Practice from the user's own life, a polished answer to hear and repeat, quiz from own mistakes
- [x] Comfort, jokes and guided breathing
- [x] Computer's own voice as a light option
- [ ] Left: real microphone, real restart, a full day of use. First sound of an AI answer took 5.0 to 6.7 s on battery saver, over the 4 s goal

**Fourth round (2026-12-26). Asks and how each is handled:**

- [x] Quiet by default: self-started chats at most twice a day and silent, reminders to rest wait for a pause in typing, focus sessions and "don't disturb me", offers to ask less often
- [x] Learns likes, dislikes, habits, places and recurring topics (`features/memory/service.ts`). "Remember that…", "forget…", "what do you know about me?"
- [x] Recalls past chats from what was really said (`features/memory/archive.ts`), and shortens old chats into daily, later weekly records, by size, week or month
- [x] Reports for a day, week or month, compared with the time before (`features/report`)
- [x] Growing: look back on the day, plan with a first step and a time, words and mistakes that come back after 1, 3, 7, 16 and 35 days (`features/growth`)
- [x] Questions instead of guesses (`features/conversation/clarify.ts`), up to 20 messages waiting in line, 30 requests in one message, long texts read in pieces (`long.ts`)
- [x] All four sides of the screen, 14 new moods, and the ball as microphone switch
- [x] Change it by asking: slower, louder, text only, shorter answers, stay at the bottom (`wishes.ts`)
- [x] "About you" grew from 12 to 22 lines
- [x] Checked in the real app (23 app and 6 voice tests), GUIDE.md, PRODUCT.md and README with images
- [ ] Left: real microphone, real restart, macOS and Linux. First sound of an AI answer took 2.5 to 6.7 s, so the 4 s goal is not always met. Full-screen apps cannot be detected without extra native code

Why these: few, well-timed nudges beat both many and none ([field experiment](https://scholars.duke.edu/publication/1402953)); "when it is X, I will do Y" plans ([overview](https://cancercontrol.cancer.gov/brp/research/constructs/implementation-intentions)); spaced recall ([review](https://link.springer.com/10.1007/s10648-020-09572-8)); noticing good things has a small effect ([review](https://link.springer.com/10.1007/s41042-023-00086-6)). All read on 2026-12-26.

**Fifth round (2026-12-26). Asks and how each is handled:**

- [x] Ball: 11 of 52 pixels instead of 13, kicked, and hopping with the voice
- [x] Follow-up: the ball is no longer carried everywhere. It is a thing of its own (`features/pet/ball.ts`, `renderer/ball`): it stays where it was left, and the otter goes to it to play or to listen. It can be thrown
- [x] Follow-up: every pose is drawn as it would really be seen. On walls: side and back, tummy to the wall, one eye when it looks at the wall. Moving on the floor: head from the side. Book and paper seen from behind. The kick is timed to the ball (`pet.kick`). 581 unit, 28 app and 6 voice tests passed; idle memory 332 MB
- [x] Follow-up: limits, checks and failures from end to end. Limits for every call (`main/limits.ts`), online pacing and one retry (`ai/providers/pace.ts`), one place for error words (`shared/errors.ts`), backups checked before anything closes, reminder clock and otter survive a failed step, stuck helpers and crashed windows recover. Tests: `tests/unit/safety.test.ts`, `tests/app/safety.spec.ts`
- [x] Follow-up: full review. Reminders with several times or days, monthly reminders, timers, midnight, half hours and "before" are understood; saved items can be heard, ticked off, moved and removed by talking (`conversation/lists.ts`); a new request is never taken as the answer to an open question; false "I did it" claims are dropped; editing a second reminder no longer keeps the first one's words. Tests: `tests/unit/requests.test.ts`
- [x] Follow-up: six looks with 25 things each, chosen one by one in Settings (`shared/looks.ts`, `renderer/shared/things.ts`, `panel/Looks.tsx`, tests in `looks.test.ts`). They replace the single winter look. The normal look is the default.
- [x] Follow-up: ball game with the person (`features/pet/game.ts`, poses `ready`, `reach`, `hold`, tests in `game.test.ts` and `learning.spec.ts`)
- [x] Follow-up: written answers about itself (`conversation/self.ts`), the otter's own voice (`OTTER` in `shared/body.ts`), and a prompt that returns a finished profile in one box or asks first (`memory/about.ts`)
- [x] Follow-up: voice under load. The microphone is opened after its receiver is loaded, and "listening" is shown when sound arrives, so first words are not lost. The otter no longer starts on top of someone who has just spoken. The first spoken piece is shorter. Tests: `tests/unit/voice.test.ts`
- [x] Each side has its own actions. Down is always down: no more turning the whole picture. Swinging only from the top (`behaviour.ts`, `aloftNext`)
- [x] Light physics: speeding up and slowing down, bouncing, sliding, a real pendulum, soft landings, holding on where it is put down
- [x] Learns habits and liked suggestions without being asked (`features/memory/habits.ts`), shown in Settings
- [x] Add, change, delete and undo for facts, practice words, to-dos, reminders and history entries
- [x] Fewer fixed values: sizes and gravity in `shared/body.ts`, suggestions chosen by what the user accepts instead of in turn
- [ ] Left: real microphone, real restart, macOS and Linux

**Decisions made while building:** the character is an original baby otter, drawn in code (`src/renderer/shared/otter.ts`) instead of an image file. For now the AI is the user's own `qwen2.5:0.5b`; it is treated as "basic", so it never teaches facts or judges English. System fonts are used, so nothing extra was downloaded.

---

## Part A: What we are building

### A1. Your requests and where each is handled

| # | You asked for | Phase |
|---|---|---|
| R1 | Improve English through conversation, by voice and text | 4, 5, 6 |
| R2 | Run completely locally | 0, 4, 5 |
| R3 | Use online services (Gemma, OpenRouter free models) with no local AI service needed | 4 |
| R4 | Switch between local and online freely | 4 |
| R5 | Pixel character that lives and plays on the desktop and taskbar (the Dock on a Mac) | 2 |
| R6 | Talk to the character directly about anything, like a real person | 4, 5, 7 |
| R7 | Name a topic (e.g. prompt chaining): get context, read it, explain it back, get feedback | 6 |
| R8 | Interview style differs from casual style | 6 |
| R9 | Correct fundamentals: pauses, wording, sentence formation, fluency, start/middle/end | 6 (lessons in 6.4, measuring in 6.5) |
| R10 | Difficulty rises gradually, with suggestions and guidance | 6 |
| R11 | Provide a resume and source material, and have it point back to them | 6 |
| R12 | To-do lists and small notes | 3 |
| R13 | "Remind me at two o'clock, meeting with my teammate" creates the note and the reminder | 3, 5 |
| R14 | Character appears and tells you when a reminder is due | 3 |
| R15 | Cute, and makes you want to keep using it | 2, 7 |
| R16 | Secure | 1, 8, and rules in A6 |
| R17 | Real time and reliable | 0, 5, 8 |
| R18 | Organised folders, extendable, manageable, easy to debug | 1, 8 |
| R19 | Easy to install and use | 9 |
| R20 | Publish on GitHub as your own product | 9 |
| R21 | Improve your understanding of the topic, not only the wording | 6 |
| R22 | Work easily on all kinds of laptops, including Mac | Every phase; rules in A10 |
| R23 | Plug and play: install, open and use, with no technical setup | 4, 5, 9; rules in A11 |

### A2. Not in version 1

- Pronunciation or accent scoring. It needs a specialised model and is easy to get wrong.
- Phones, tablets and Chromebooks. They need a different kind of app.
- User accounts, cloud sync, or any server of ours.
- Always-listening wake word ("Hey Quibbit").
- Reading your screen or controlling other apps.
- Calendar and email connections.
- Online speech services. Voice stays on the laptop.
- Automatic updates. The app links to new releases instead.

### A3. How success is judged

| Measure | Target for version 1 |
|---|---|
| Reminders | 100% of due reminders shown, including those missed while the laptop was off |
| Time from you finishing speaking to Quibbit's first sound | 2.5 s or less online, 4 s or less local (**goals; Phase 0 tells us what is realistic**) |
| Character's cost when idle | Under 2% CPU |
| Memory | Quibbit and its models leave your usual apps usable. The exact limit is set in Phase 0 |
| Reminder understanding | 95% or more of test phrases correct, with zero wrong times saved silently |
| Offline use | Everything except online models works with Wi-Fi off |
| Easy start | A first-time user reaches a working character and reminder with no typing of keys, commands or settings, in five clicks or fewer after installing |
| Other laptops | The final acceptance test passes on every system we call "supported" (A10) |
| Your own improvement | Fewer fillers and better structure over 10 sessions, shown in the progress view |

### A4. Technology choices

| Part | Choice | Why |
|---|---|---|
| Desktop app and screens | Electron + TypeScript + React | Transparent, always-on-top, click-through windows are documented. Node is already installed; Tauri would also need Rust, which is not |
| Character drawing | HTML canvas, whole-number scaling | Keeps pixel art sharp at every display scale |
| Build and package | electron-vite, electron-builder | Standard for Electron |
| Speech (voice detection, speech-to-text, text-to-speech) | `sherpa-onnx-node`, **version 2.x only** | One library with Windows, Mac and Linux builds, inside the app. **No Python and no separate server.** Version 1.x contained a GPL component; 2.x does not |
| Speech-to-text model | Whisper small.en or base.en, chosen in Phase 0 | Whisper small.en weights are Apache-2.0 |
| Voice | Kokoro, with a pronunciation word list | Apache-2.0 weights. Unlisted names and technical words need testing |
| Knowing you have finished | Silero VAD, plus Smart Turn if Phase 0 shows it helps | MIT and BSD-2. Smart Turn also needs `onnxruntime-node`, so test that both libraries load together |
| Local language model | **Built in**, using `node-llama-cpp` | No separate program to install. It has builds for Windows, Mac and Linux and documents Electron support. Model chosen in Phase 0 |
| Local model, for advanced users | Ollama, optional | Use models you already have |
| Online language model | Any OpenAI-compatible service, with OpenRouter as the first preset | One adapter covers many services |
| Storage | SQLite, using Node's built-in module if Phase 0 confirms it in Electron, otherwise `better-sqlite3` | One local file, no server |
| Time parsing | `chrono-node` | Works without AI |
| Validation | `zod` | One schema for app messages, settings and AI output |
| Logs | `pino` | Structured local log files |
| Code checks | ESLint, Prettier, TypeScript strict mode | Consistent, readable code |
| Resume reading | `pdfjs-dist` (PDF), `mammoth` (DOCX), plain text | Permissive licences |
| Tests | Vitest, Playwright | Logic tests and real-app tests |

### A5. How the parts fit

```
+------------ Windows, Mac or Linux ---------------+
|  Pet window            Panel window              |   What you see.
|  (transparent)         (chat, prep, notes,       |   No direct access to files,
|                         progress, settings)      |   keys or the internet.
+-----------+--------------------+-----------------+
            | checked messages   |
+-----------v--------------------v-----------------+
|  Main process: the only part with authority      |
|  reminders | notes | coach | memory | settings   |
|  model router | storage | key vault | logs       |
+------+----------------+------------------+-------+
       |                |                  |
 +-----v------+  +------v------+  +--------v--------+
 | Speech     |  | Document    |  | Language model  |
 | process    |  | process     |  | Built in (local)|
 | (on laptop)|  | (resumes)   |  | or online       |
 +------------+  +-------------+  +-----------------+
```

Rules that keep it manageable:

1. The windows only display and collect input. Decisions happen in the main process.
2. Reminders never depend on AI or speech.
3. Speech and document reading run in separate processes. If one crashes, the character and reminders keep working.
4. Every model sits behind the same interface, so changing it touches one file.
5. The AI can only *propose* an action. Ordinary code checks it and carries it out.
6. Anything that differs between Windows, Mac and Linux lives in `src/main/platform/`. No other code checks which system it is on.

### A6. Security and privacy rules (every phase)

1. Microphone is off by default. It turns on when you press to talk or start a conversation, always with a visible sign.
2. Raw audio is never sent online and is not saved, unless you turn on saving for replay.
3. Online mode is opt-in. The current mode (Local or Online) is always visible.
4. It never switches from local to online by itself.
5. Resume, source material and memories need separate permission before being sent online.
6. API keys are encrypted with the system's protected storage (DPAPI on Windows, Keychain on Mac, the secret store on Linux), never shown again, and never logged. If Linux has no secret store, keep the key only until Quibbit closes; never save it unprotected.
7. App windows run sandboxed with context isolation, no Node access, and a strict content policy.
8. Text from the AI, resumes and sources is treated as data. It is never run as code or shown as raw HTML.
9. Model downloads use fixed addresses and a checksum. A mismatch is deleted.
10. No usage tracking.
11. The database is protected by your computer account but is not separately encrypted. Say so in the privacy notes and recommend disk encryption (BitLocker or FileVault).
12. Transcripts are kept until you delete them, with an option to remove them automatically after 30 or 90 days.

### A7. Folder structure

```
quibbit/
  src/
    main/                  app start-up, windows, tray, authority
      ipc/                 message handlers, one file per feature
      windows/             pet window, panel window
      security/            permissions, content policy, key vault
      platform/            the only place for Windows, Mac and Linux differences
    preload/               the small, typed bridge to the windows
    renderer/
      pet/                 character drawing, animation, behaviour
      panel/               chat, prep, notes, progress, settings
      shared/              buttons, colours, common pieces
    features/
      reminders/           scheduling, time understanding
      notes/               notes and to-dos
      conversation/        chat sessions, replies, interruptions
      coach/               briefs, measurements, feedback, levels
      memory/              what Quibbit remembers
      documents/           resume and source import
    ai/
      providers/           built-in, ollama, openai-compatible
      prompts/             versioned prompts
      schemas/             expected shape of AI answers
      router.ts            picks the provider, enforces privacy rules
    speech/                separate process: listen, transcribe, speak
    storage/               database, migrations
    shared/                message definitions, logging, common types
  assets/character/        original artwork and animation map
  evals/                   test phrases and scoring for AI quality
  tests/                   unit, integration, real-app
  docs/                    plans, architecture, user guide, decisions
  scripts/                 model download, benchmarks, sprite build
```

Each feature keeps its logic, storage access and tests together, so it can be changed or removed alone.

### A8. Data stored on your laptop

| Table | Holds |
|---|---|
| `notes` | Title, text, created, updated |
| `todos` | Text, done, optional note, order |
| `reminders` | Message, due time (UTC), time zone, repeat rule, state (scheduled, due, snoozed, done, cancelled), optional note |
| `conversations`, `messages` | Mode, text, time, model used |
| `practice_sessions` | Topic, mode, level, brief, start and end |
| `attempts` | Transcript, measurements, feedback, linked session |
| `skill_levels` | Skill, level, recent results |
| `documents`, `document_chunks` | Imported resume or source, split into referenced sections |
| `memories` | Fact, where it came from, date |
| `settings` | Preferences, never keys in plain text |
| `lessons` | Fundamentals lessons and drills completed |
| `recordings` | Only if you turn on saving: file location, linked attempt, expiry date |

### A9. What happens in one voice turn

| Step | Runs in | If it fails |
|---|---|---|
| 1. Capture sound | Panel or pet window | Show the microphone problem and offer typing |
| 2. Detect start and stop | Speech process | Let you end the turn by button |
| 3. Turn speech into text | Speech process | Ask you to repeat, or type |
| 4. Check for a reminder or note | Main process, by rules | Continue as normal chat |
| 5. Get the reply | Local or online model | Explain, keep your words, offer retry |
| 6. Check the reply | Main process | Ask the model once more, then show a plain message |
| 7. Speak and animate | Speech process and pet window | Show the reply as text |

Each step is timed, so a slow turn can be traced to one cause.

### A10. Working on every laptop

**Support levels for version 1**

| System | Level | Notes |
|---|---|---|
| Windows 10 and 11, Intel/AMD | Supported | Developed and tested here |
| macOS 13 or newer, Apple Silicon | Supported once tested on a real Mac | Built-in local AI still to be tested on 13 and newer. Optional Ollama needs macOS 14 |
| macOS 13 or newer, Intel | Beta | Local AI is likely to be slow here, so online AI is recommended |
| Windows on ARM | Beta | Builds exist for our main parts; needs a real device to test |
| Linux (Ubuntu, Fedora, Debian) | Beta | Some desktops stop apps from placing their own windows, so Quibbit may stay in one spot |

"Supported" means tested on a real machine. "Beta" means it is built and automatically tested, with limits listed.

**What differs between systems**

| Feature | Windows | Mac | Linux |
|---|---|---|---|
| Where Quibbit walks | Above the taskbar | Above the Dock | Above the panel, or stays docked on Wayland desktops |
| Menu | Tray | Menu bar | Tray where available, always in the panel too |
| Microphone | Windows privacy setting | Permission prompt at first use | Desktop's sound settings |
| Notifications | Needs an app identity | Permission prompt | Desktop notification service |
| Shortcuts | Ctrl | Command | Ctrl |
| Installer | `.exe` | `.dmg` | `.AppImage` and `.deb` |

**Adapting to laptop strength**

Quibbit runs a short speed test at first launch and suggests a setup. You can always change it. Memory figures are starting points, to be corrected by real measurements.

| Laptop | Listening and speaking | AI replies |
|---|---|---|
| Under 8 GB memory | Off by default, typing first | Online |
| 8 GB | Smallest speech models | Online |
| 16 GB | Standard speech models | Small local model or online |
| 32 GB, Apple Silicon with 16 GB or more, or a graphics card | Standard speech models | Larger local model or online |

The character, notes and reminders work on every level, with no AI needed.

### A11. Plug and play

**The promise:** install, open, and Quibbit is useful at once. Everything heavier arrives in the background.

| Moment | What the user does | What already works |
|---|---|---|
| Install | Opens one file | Nothing else to install |
| First minute | Says hello, picks "On this laptop" or "Online" | Character, notes, reminders, voice reminders |
| Online chosen | Signs in to OpenRouter in the browser and approves | Full chat and coaching |
| On this laptop chosen | Presses "Get ready" once, seeing the size first | Full chat and coaching after the download |
| Every day after | Clicks Quibbit or presses the shortcut and talks | Everything |

Rules:

1. No terminal, no config files, no copied keys, no separate programs.
2. The smallest speech models come **inside the installer**, so voice works straight away. Better ones are optional downloads.
3. Quibbit picks sensible settings itself. Technical choices sit under "Advanced".
4. Downloads continue in the background, resume after a break, and never block notes or reminders.
5. Every problem message says what happened and has a button that fixes it.
6. Settings are remembered. Nothing is asked twice.
7. Large downloads, going online and the microphone always ask first. These are the only required questions.

---

## Part B: The phases

Every phase ends the same way: run its checks, show you the result, and wait for your go-ahead.

### Phase 0: Prove the risky parts

**Goal:** find out what your laptop can really do before building on assumptions.
**Produces:** `scripts/bench/`, `docs/decisions/0001-models-and-speech.md`
**Needs from you:** approval to download test models (sizes shown first), about 20 short voice recordings, and access to a Mac for testing (a borrowed one is fine).

#### 0.1 Prepare
1. Set up the project
   a. Initialise git in this folder.
   b. Add an ignore file covering models, recordings, keys and builds.
   c. Create the project context files (requirements, architecture, security, tracker).
2. Prepare test material
   a. Write 20 short scripts: casual, interview, reminders, and some with deliberate "um", "uh" and pauses.
   b. Record them. They stay on the laptop and out of git.

#### 0.2 Test the desktop window
1. Transparent character window
   a. Use a small window only as big as the character, moved around the screen, not a full-screen layer. This avoids most differences between systems.
   b. Show a placeholder above the taskbar.
   c. Confirm clicks pass through empty space and land on the character.
   d. Test 100%, 125% and 150% display scaling, and a second monitor if you have one.
2. Check that other full-screen apps can be detected. If not, use a manual quiet mode.

#### 0.3 Test speech
1. Load `sherpa-onnx-node` inside a separate Electron process, both in development **and in a packaged build**.
2. Speech-to-text
   a. Compare Whisper base.en and small.en on your recordings.
   b. Record accuracy on your voice, speed and memory.
   c. Count how many real fillers each keeps, with and without a prompt that encourages them.
   d. Include names and technical words you really use, such as "prompt chaining".
3. Voice
   a. Measure Kokoro's time to first sound.
   b. Pick two or three voices for you to choose from.
   c. Test names, acronyms, numbers, dates and technical words that may be missing from the word list.
4. End of turn
   a. Compare silence alone with silence plus Smart Turn.
   b. Count how often each cuts you off mid-thought.
5. Record the version and licence of every library and model, and reject any with GPL or non-commercial terms.

#### 0.4 Test language models
1. Built-in engine
   a. Load `node-llama-cpp` in development **and in a packaged build**.
   b. Check that an engine crash or a full memory cannot take the character or reminders down. Try a separate process first.
   c. Confirm it can run beside the speech library.
2. Local candidates (4-bit files, sizes on Hugging Face, 2026-12-26)
   a. Qwen3.5 2B (1.3 GB), Qwen3.5 4B (2.7 GB), Gemma 4 E2B (3.1 GB). All are Apache-2.0.
   b. `qwen2.5:0.5b`, already installed in Ollama, as a speed baseline only.
3. For each, measure
   a. Time to first word, words per second and peak memory.
   b. Grammar correction quality on 20 sentences.
   c. Whether it reliably returns the required answer format.
4. Online: run the same tests on two OpenRouter free models, and try browser sign-in. You sign in yourself.
5. Run the full chain together (listen, think, speak) with your usual apps open.

#### 0.5 Test other systems early
1. Build the test app automatically for Windows, Mac (Apple Silicon and Intel) and Linux.
2. Run on real machines
   a. A Mac: character window, microphone permission, speech and the built-in AI engine.
   b. An 8 GB laptop, or a memory limit that imitates one: online mode with local speech.
   c. Linux in a virtual machine, on both X11 and Wayland desktops.
3. Record what works, and correct the support levels in A10.

#### 0.6 Decide
1. Confirm storage: built-in SQLite inside Electron, or `better-sqlite3`.
2. Use the asynchronous `safeStorage` functions for keys. Electron's documentation now recommends them over the older ones.
3. Write the results and choices in the decision record.
4. Update the speed targets in A3 to measured, realistic numbers.

**Done when:** there is a results table from your laptop, a packaged test build speaks and transcribes, the test build has been tried on each system available to us, and you approve the choices.
**If it fails:** no Mac available → Mac stays Beta. Local too slow → online model recommended, local kept as private mode. sherpa fails when packaged → use whisper.cpp for listening, and Kokoro through `onnxruntime-node` or the system's built-in voices for speaking. Smart Turn conflicts with sherpa → use silence detection only. Built-in AI engine fails → ship llama.cpp's own server program inside the app, started and stopped by Quibbit.

---

### Phase 1: Foundation

**Goal:** a secure, tested app shell that everything else plugs into.
**Files:** `package.json`, `src/main/`, `src/preload/`, `src/storage/`, `src/shared/`, `src/renderer/panel/`, `src/renderer/shared/`, `.github/workflows/ci.yml`

#### 1.1 Project setup
1. Create the Electron, TypeScript and React project with strict type checks.
2. Add linting, formatting, unit tests and real-app tests.
3. Pin versions with a lockfile. Check each package's licence.
4. Set up checks that run on every change: types, lint, tests, build, package vulnerabilities, leaked secrets.
5. Run those checks on **Windows, Mac and Linux** from the first day, so problems appear early.

#### 1.2 Secure shell
1. Lock down the app windows
   a. Sandbox and context isolation on, Node access off.
   b. Strict content policy; block page navigation and new windows.
   c. Deny all permissions except the microphone for our own window.
2. Typed messages
   a. Define each message with a schema.
   b. Check the sender and the content of every message.
3. Allow only one running copy. A second launch focuses the first.

#### 1.3 Storage
1. Open the database in the app's data folder.
2. Add numbered migrations, with a backup copy before each one.
3. Handle a damaged database: keep the file, tell you, offer the last backup.

#### 1.4 Settings, logs and tray
1. Settings store with validation and safe defaults.
2. Logs
   a. Written to a rotating local file, one ID per conversation turn.
   b. Keys, transcripts and resume text are never logged.
3. Tray menu: show or hide, quiet mode, settings, open logs, quit.

#### 1.5 Panel window and visual style
1. Create the main panel with navigation: Chat, Practice, Notes, Progress, Settings.
2. Define colours, type, spacing and light and dark themes in one place.
3. Build the shared pieces: buttons, inputs, dialogs, and empty, loading and error states.
4. Keyboard navigation and visible focus from the start.
5. Use fonts packed with the app, and correct shortcuts for each system.

#### 1.6 Backup and restore
1. Back up the database daily, keeping the last seven copies.
2. Restore from a backup in settings, with a check that it is valid first.

#### 1.7 Platform layer
1. One shared interface for: walking area, tray or menu bar, notifications, start at login, microphone permission, key storage and file locations.
2. One implementation each for Windows, Mac and Linux.
3. When a feature is unavailable, hide it or offer the alternative with a clear message.

**Done when:** the app starts, survives a restart with settings kept, opens the panel, rejects a malformed message, restores a backup, and all automatic checks pass on all three systems.

---

### Phase 2: The character on the desktop

**Goal:** a Quibbit you enjoy having around, before it has any intelligence.
**Files:** `assets/character/`, `src/renderer/pet/`, `src/main/windows/pet-window.ts`

#### 2.1 Design
1. Draw three original concepts as small pixel characters.
2. **You choose one.**
3. Fix its palette, proportions and personality notes.

#### 2.2 Animation set
1. Movement: idle, blink, walk, turn, sit, sleep, picked up, dropped.
2. Conversation: listening, thinking, talking.
3. Feelings: happy, celebrating, confused, encouraging.
4. Helper: holding a note, "time's up" alert.
5. Pack them into one image with a map file, so a new character can be added without code changes.

#### 2.3 Behaviour
1. Build a clear state system
   a. Each state lists where it can go next.
   b. Priority order: reminder, conversation, being dragged, idle play.
2. Movement
   a. Walk along the top of the taskbar or Dock and turn at the edges.
   b. Handle taskbar or Dock position and auto-hide, scaling, monitor changes and sleep/wake.
3. Interaction
   a. Click to talk, drag to move, right-click for the menu.
   b. A keyboard shortcut to open the panel.

#### 2.4 Good manners
1. Quiet mode: stays still and silent.
2. Never takes keyboard focus while you are typing.
3. Adjustable size and activity level, and a reduced-motion option.
4. Slow the animation when idle or on battery.
5. On systems that block window movement, Quibbit sits in one place and still animates.

**Done when:** it runs for one hour within the CPU target, never blocks clicks outside its body, returns after a monitor change, and you like the look.

---

### Phase 3: Notes, to-dos and reminders

**Goal:** useful every day, with no AI needed.
**Files:** `src/features/reminders/`, `src/features/notes/`, `src/renderer/panel/notes/`

#### 3.1 Notes and to-dos
1. Create, edit, search and delete notes.
2. Create, tick off, reorder and delete to-dos.
3. Undo for deletes.
4. Friendly empty, loading and error screens.

#### 3.2 Reminder engine
1. Save the due time in UTC along with your time zone.
2. Schedule
   a. Keep one timer for the next due reminder.
   b. Recheck after wake, clock change and app start.
3. Repeat options: daily, weekdays, weekly.
4. When due
   a. Mark it as due before showing it, so a crash cannot lose it.
   b. Quibbit walks out with a speech bubble, plus a system notification as backup.
   c. Offer Done, Snooze 10 minutes, or Later today.
   d. If you are talking to Quibbit, wait for a pause of up to 30 seconds, then tell you.
   e. In quiet mode, show the system notification without movement or sound.
5. Missed while off: show them together at the next start.
6. Option to start when you log in. Explain that **reminders cannot appear while Quibbit is closed**.
7. Closing the panel keeps Quibbit in the tray. Only Quit stops it.
8. Set up what each system needs for notifications (app identity on Windows, permission on Mac), and test them in the installed app.
9. List, edit and cancel upcoming reminders.

#### 3.3 Understanding typed requests
1. Recognise reminder requests with rules and `chrono-node` first, so it works offline.
2. Settle unclear times
   a. "Two o'clock" said at 10 AM means 2 PM today.
   b. Said at 3 PM, it suggests 2 PM tomorrow and asks.
   c. Past times are never saved silently.
3. Create the note and reminder together, in one step that fully succeeds or fully fails.
4. Repeat it back: "Today at 2:00 PM, project meeting with your teammate", with Undo and Edit.
5. Offer an earlier nudge, such as 10 minutes before.

**Done when:** at least 60 reminder phrases pass at the A3 target; tests cover sleep, restart, missed, repeat and time-zone change; and your two o'clock example works with Wi-Fi off.

---

### Phase 4: Text chat, local and online

**Goal:** talk by typing, using whichever model you choose.
**Files:** `src/ai/`, `src/features/conversation/`, `src/renderer/panel/chat/`, `evals/`

#### 4.1 Model connections
1. One shared interface: list models, check health, stream a reply, return structured data, cancel.
2. Built-in local AI (the default for "On this laptop")
   a. Suggest a model from the laptop speed test, with its size and expected speed.
   b. Download in the background with progress, pause, resume, disk check and checksum.
   c. Load when needed and unload when idle.
   d. Use the graphics chip when it helps, and fall back to the processor by itself.
3. Ollama connection (optional, under Advanced)
   a. Detect not installed, not running, or model missing, with a clear fix for each.
   b. Download a chosen model from inside Quibbit, with size, progress and cancel.
   c. Accept only this laptop's address by default.
4. OpenAI-compatible connection
   a. OpenRouter preset, plus a custom secure address for others.
   b. Load the free model list live, because it changes.
   c. Ask OpenRouter to use only providers that do not collect data. If that leaves no free model, explain and let you decide.

#### 4.2 Keys and privacy
1. Connect to OpenRouter
   a. One button opens the browser. You sign in and approve there; Quibbit never sees your password.
   b. Use the secure sign-in flow OpenRouter documents (PKCE), with a temporary address on this laptop.
   c. Pick a suitable free model automatically. Changing it is optional.
   d. Entering a key by hand stays available for other services, under Advanced.
   e. Test, disconnect and delete.
2. First-time online notice: what is sent, to whom, and what never is.
3. Show the Local or Online badge in every conversation.
4. Block resume, source and memory text online until allowed.
5. Give every request a time limit and a maximum size.

#### 4.3 Limits and failures
1. Handle no internet, bad key, limit reached, slow reply and unusable reply separately.
2. Show today's free usage. OpenRouter's limit is 20 requests a minute and 50 a day, or 1,000 after buying $10 of credits. Failed calls count too.
3. Retry a limited number of times. Offer to switch model; never switch silently.

#### 4.4 Conversation
1. Write Quibbit's personality: warm, curious, brief, honest about being an AI.
2. Replies of one to three spoken-style sentences, with natural follow-up questions.
3. Keep long chats manageable by summarising older parts.
4. Conversation history: search, reopen, delete, and automatic removal if chosen.
5. Casual mode saves corrections until the end, or on request.
6. If you mention something serious or distressing, respond with care, stop correcting English, and suggest real support.

#### 4.5 Actions from chat
1. Allowed actions only: add a note, to-do or reminder; start practice.
2. Rules try first; the model handles what they miss.
3. Check every proposed action, then show the confirmation from 3.3.
4. Deleting always needs your click.

#### 4.6 Quality tests
1. Build at least 40 cases: normal, unclear, very long, off-topic, and attempts to trick it through pasted text.
2. Record a baseline score for each supported model.
3. Re-run on every prompt or model change.

**Done when:** the same chat works on the built-in AI, Ollama and OpenRouter; built-in mode works on a laptop where Ollama was never installed; online mode works with no local model; connecting online needs no copied key; with Wi-Fi off, local mode still works; no network request leaves in local mode; and the quality baseline is recorded.

---

### Phase 5: Voice conversation

**Goal:** a natural spoken conversation.
**Files:** `src/speech/`, `src/features/conversation/turns.ts`, `scripts/get-models.ts`

#### 5.1 Speech models
1. Pack the smallest suitable speech models inside the installer, so voice works offline from the first launch.
2. Offer better models as optional downloads, with size, progress, pause and resume.
3. Verify the checksum before use.
4. Check disk space first, and allow removal in settings.
5. Suggest speech and AI models from the laptop speed test in A10, and explain why.
6. If replies stay slow, suggest a lighter setup. Never change it silently.

#### 5.2 Listening
1. Ask for microphone permission at first use, explain why, and show how to turn it on later. Then choose a microphone and test its level.
2. Two ways to talk
   a. **Press to talk:** hold a key or the button.
   b. **Conversation:** start once and speak freely until you end it. It also ends after a long silence.
3. Keep word times and pause lengths for the coach.
4. Show the words as text, and let you fix a mishearing.

#### 5.3 Speaking
1. Start speaking after the first full sentence, without waiting for the whole reply.
2. Match the talking animation to the sound.
3. Voice, speed and volume settings. Text is always shown too.

#### 5.4 Natural turns
1. Wait longer when you seem to be mid-thought. Learners need thinking time.
2. Let you interrupt: stop speaking and listen at once.
3. Stop Quibbit hearing itself through the speakers.
4. Show "thinking" immediately, so a wait never feels like a freeze.

#### 5.5 Failures
1. Handle no microphone, permission blocked, device unplugged, noisy room and nothing heard.
2. Restart the speech process if it crashes. Fall back to typing if it crashes repeatedly.

#### 5.6 Optional recording
1. Off by default. When on, replay your own attempt beside the improved version.
2. Store on the laptop only, delete after the period you choose, and offer "delete all recordings".

**Done when:** a 10-minute conversation completes without a crash, interruption works, response times meet the Phase 0 targets, your spoken two o'clock example creates the right reminder, and the microphone is provably off outside a session.

---

### Phase 6: English coach and interview prep

**Goal:** the feature that improves your English.
**Files:** `src/features/coach/`, `src/features/coach/lessons/`, `src/features/documents/`, `src/renderer/panel/prep/`

#### 6.1 Starting check
1. A short first session: introduce yourself, describe your day, explain something you know.
2. Set a starting level for each skill.
3. You can skip it or change the levels.

#### 6.2 Practice styles

| Style | What it expects |
|---|---|
| Casual | Natural flow, everyday words, light correction |
| Interview | Clear structure, specific examples, professional wording |
| Explain a topic | Definition, how it works, example, summary |
| Workplace | Updates, meetings, polite disagreement |

Each style has its own checklist, tone and follow-up questions, stored as data so new ones are easy to add.

#### 6.3 The practice loop
1. **Choose** a topic and style.
2. **Brief**
   a. Short explanation at your level.
   b. Three to five points to cover, plus useful words and phrases.
   c. A suggested opening, middle and ending.
   d. If no source was given, label it "AI-written, check important facts".
3. **Read**, then hide the brief or keep only the key points visible.
4. **Speak** in your own words.
5. **Feedback**
   a. One real strength.
   b. At most two fixes, each showing your sentence beside a better one, with the reason.
   c. Points you missed.
   d. Whether you understood the topic: correct, partly correct, or missing, with the brief or source as evidence.
6. **Retry** straight away and compare the two attempts.
7. **Follow-up** questions, as an interviewer would ask.
8. **Finish** with one thing to practise next.
9. **Text practice** uses the same loop. Pace, pauses and spoken fluency are marked "not measured", never guessed.
10. A starter library of topics for each style, plus any topic you type or say.
11. Save your place, so an interrupted session can continue.

#### 6.4 Fundamentals lessons
Feedback shows a problem; these short lessons fix it. Each is two to five minutes: a tip, an example, then you try.
1. **Pace and pauses:** read aloud with marked pauses, then speak freely at the same pace.
2. **Fillers:** replace "um" with a silent pause; short timed answers.
3. **Sentence formation:** build one clear sentence, then join two, then a short paragraph.
4. **Wording:** swap vague or repeated words; choose casual or professional versions.
5. **Fluency:** say the same answer three times, a little shorter each time.
6. **Structure**
   a. Opening: say the main point first.
   b. Middle: connect ideas with linking phrases.
   c. Ending: finish with a clear closing line.
   d. Interview answers: situation, task, action, result.
7. Quibbit suggests the lesson that matches your weakest skill. You can choose another.

#### 6.5 Measuring the fundamentals

| Skill | How it is judged | Shown as |
|---|---|---|
| Pace | Words per minute from audio timing | Measured |
| Pauses | Count and length, separating natural sentence breaks from mid-phrase gaps | Measured |
| Fillers | "um", "uh", "like", "you know", "kind of" from the transcript | Approximate |
| Sentence formation | Model finds errors; each must quote your exact words | AI opinion |
| Wording | Repetition is counted; better choices are suggested by the model | Mixed |
| Fluency | Restarts, repeats and long gaps combined | Approximate |
| Structure | Checklist: clear start, connected middle, clear ending | AI opinion |

1. Calculate every number in code, never by asking the model.
2. Discard any correction whose quoted words are not in your transcript.
3. Do not count a likely mishearing against you. Let you dismiss any correction.
4. Do not treat an Indian English usage or accent as an error. Offer a note only when an international listener might misunderstand.

#### 6.6 Levels
1. Five levels per skill. Focus on fundamentals first: pace and pauses, sentences, wording, fluency, then structure.
2. Move up after meeting the target in three of the last four sessions. Ease off after three difficult ones.
3. Higher levels mean shorter briefs, less visible help, longer answers and tougher follow-ups.
4. Always tell you why the level changed.

#### 6.7 Resume and sources
1. Import PDF, DOCX or text by choosing or dropping a file.
2. Read it in the separate process, with size, page and time limits.
3. Explain clearly when a PDF is a scan with no readable text.
4. Show the extracted text for you to correct.
5. Create questions from your real experience and an optional job description.
6. Point to the exact section used. If the source does not cover something, say so.
7. Never invent experience you did not list.
8. Delete a document and everything derived from it.

#### 6.8 Coach quality tests
1. At least 50 sample answers with known problems, including correct answers that must **not** be "fixed".
2. Score missed errors, false corrections and invented quotes.
3. Test hostile text hidden inside a resume.
4. Any model below the pass mark is labelled "chat only", not offered for coaching.

**Done when:** the full prompt chaining example works by voice and by text; every fundamental has a working lesson; interview and casual feedback clearly differ; a resume question points to its source; measured pauses match a hand-checked sample; and the chosen model passes the quality tests.

---

### Phase 7: Memory, progress and personality

**Goal:** it feels like it knows you, and gives you a reason to return.
**Files:** `src/features/memory/`, `src/renderer/panel/progress/`

#### 7.1 Memory
1. Remember useful facts: name, goals, upcoming events, topics practised.
2. Ask before saving anything sensitive.
3. View, edit and delete memories, or turn memory off.
4. Use a memory only when relevant: "How did the project meeting go?"

#### 7.2 Progress
1. Trend for each skill, with measured and AI-judged results shown separately.
2. Your repeated mistakes, and practice built from them.
3. Before-and-after examples of your own answers.
4. A short weekly summary.

#### 7.3 Personality
1. Reactions to effort and milestones.
2. Two-minute practice option for busy days.
3. Small surprises: seasonal looks, new idle animations.
4. No guilt, no streak loss, and a daily limit on uninvited messages.

#### 7.4 Gentle habit
1. An optional practice time you choose, using the Phase 3 reminders.
2. A suggested next session based on your weakest skill.

**Done when:** it recalls a fact in a later session, deleting that fact really removes it, progress numbers match the stored attempts, and one week of your own use gives a list of what to improve.

---

### Phase 8: Hardening

**Goal:** dependable and safe enough to give to others.
**Files:** `tests/`, `src/renderer/panel/diagnostics/`, `docs/security-review.md`, fixes where problems are found

#### 8.1 Reliability
1. Force each failure on purpose: kill the speech process, crash the AI engine, stop Ollama, cut Wi-Fi mid-download, fill the disk, sleep mid-conversation.
2. Run for eight hours and check for memory growth.
3. Test on low free memory and on a slow processor. Unload models when idle.
4. Test Bluetooth headsets, several monitors, high-resolution screens, battery mode and different time formats.

#### 8.2 Security review
1. Check every rule in A6 with a test or inspection.
2. Review messages, file import, downloads, key storage and AI actions.
3. Scan packages for known vulnerabilities and the full git history for secrets.
4. Record network traffic to prove local mode sends nothing out.

#### 8.3 Debugging tools
1. A diagnostics page: app version, models, speech, storage and last errors.
2. A timing view for each voice turn: listening, transcribing, thinking, speaking.
3. "Copy diagnostic report" with personal content removed.

#### 8.4 Accessibility and data control
1. Full keyboard use, screen reader labels, contrast and captions.
2. Export all your data and import it on another laptop.
3. Delete everything with one confirmed action, including models, recordings and keys.

**Done when:** every forced failure recovers or explains itself, no serious security finding is open, and the full test suite passes.

---

### Phase 9: Packaging and GitHub release

**Goal:** anyone can install it on Windows, Mac or Linux, and you can show it as your work.
**Files:** `electron-builder.yml`, `README.md`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, `SECURITY.md`, `docs/user-guide.md`

#### 9.1 Installer
1. Build the installers automatically. None may need Node or Python.
   a. Windows: `.exe`, no admin rights needed.
   b. Mac: `.dmg` for Apple Silicon and Intel.
   c. Linux: `.AppImage` and `.deb`.
2. First launch, led by Quibbit itself
   a. Quibbit walks in and says hello.
   b. One question: "On this laptop" (private, downloads a model) or "Online" (faster start, sends text out). The better choice for this laptop is marked.
   c. Ask for the microphone, with "Not now" available.
   d. Try a first reminder together.
   e. Every step can be skipped and finished later.
3. Uninstall asks whether to keep your data.
4. Test on a clean account on each supported system, with no developer tools or Ollama present.
5. Watch at least three people who have never seen Quibbit install and use it **without help**. Fix every place they stop.
6. Signing
   a. Mac: sign and notarise with a paid Apple Developer account. **Without it, macOS blocks or warns about the app**, so it would not be an easy install.
   b. Windows: without a certificate, users may see an unknown publisher warning.
   c. If unsigned, explain the steps in the README and publish checksums.

#### 9.2 Documentation
1. README: what it is, demo clip, features, install, privacy, limits.
2. User guide and troubleshooting.
3. Architecture and "how to add a character, model or practice style".
4. Credits and licences for every package, model and asset.

#### 9.3 GitHub
1. Choose a licence for your code. MIT is recommended.
2. Check the name again: trademarks, domain, GitHub.
3. Review the files and history for private data, recordings or keys.
4. Create the repository, push and publish version 1.0.0. **Each needs your explicit go-ahead.**
5. Add issue templates and a security contact page.

#### 9.4 After release
1. A "Check for updates" button that contacts GitHub only when you press it, so local mode still sends nothing by itself.
2. Test upgrading from the previous version with real data kept.
3. Update Electron and other packages regularly, because Electron includes a browser that needs security fixes.
4. If a release is bad: withdraw it, point to the previous installer, and restore the automatic pre-upgrade backup.

**Done when:** a clean account installs and completes a reminder, a chat and a practice session using only the guide.

---

## Part C: Cross-cutting

### C1. Test coverage

| Area | Unit | Integration | Real app | By hand |
|---|---|---|---|---|
| Reminder times and repeats | Yes | Yes | Yes | |
| Sleep, wake, missed reminders | Yes | Yes | | Yes |
| Character states and clicks | Yes | | Yes | Yes |
| Provider failures and limits | Yes | Yes, with a fake server | Yes | |
| Privacy rules | Yes | Yes | Yes | |
| Speech measurements | Yes, with known audio | Yes | | Yes |
| AI quality | | Quality test sets | | Sample review |
| Resume import | Yes | Yes, with damaged and hostile files | Yes | |
| Upgrade and database migration | Yes | Yes | Yes | |

### C1b. Commands to create in Phase 1

| Command | Purpose |
|---|---|
| `npm run dev` | Run Quibbit while developing |
| `npm run check` | Types, lint and unit tests |
| `npm run test:app` | Tests in the real app |
| `npm run eval` | AI quality tests (from Phase 4) |
| `npm run bench` | Speed and memory measurements (from Phase 0) |
| `npm run package` | Build the installer for the current system |

### C1c. Final acceptance walkthrough

Version 1 is finished only when all of these pass on the installed app, on a real machine for each "supported" system:

1. Install on a clean account with nothing else installed, and reach a working reminder in five clicks or fewer.
2. Drag Quibbit, let it walk, and click through the empty space around it.
3. Say "set a reminder for two o'clock, I have a meeting with my teammate about the project". The note and reminder appear, and the alert arrives on time.
4. Restart the laptop past a due reminder and see it reported as missed.
5. Have a 10-minute casual voice chat about your day, with one interruption.
6. Practise prompt chaining: brief, speak, feedback, retry, follow-up.
7. Do an interview session from a resume and see where each question came from.
8. Turn Wi-Fi off and repeat 3, 5 and 6 in local mode, on a laptop strong enough for it.
9. Remove the local model and repeat 5 and 6 in online mode, connected by browser sign-in.
10. View progress, delete a memory, export the data, then delete everything.

### C2. Risks

| Risk | Level | Response |
|---|---|---|
| Local replies too slow for natural talk | High | Measured first in Phase 0; short replies, early speech, online option |
| 16 GB memory shared with your other apps | High | Small models, unload when idle, low-memory warning |
| Small models give wrong corrections | High | Quality pass mark, exact quotes required, dismiss button |
| Speech-to-text drops "um" and "uh" | Medium | Measure in Phase 0; label as approximate; rely more on pauses |
| Free online models change or run out | Medium | Live model list, usage counter, any compatible service |
| Speech library fails once packaged | Medium | Packaged test in Phase 0, with a fallback |
| Built-in AI engine crashes or uses too much memory | High | Kept apart from the character and reminders; tested in Phase 0; fallback ready |
| Installer becomes large because voice models are inside | Low | Smallest models only; better ones are optional |
| Names or technical words are mispronounced | Medium | Tested in Phase 0; editable pronunciation list |
| A library or model licence blocks release | Medium | Licence recorded in Phase 0 and checked again in 9.2 |
| Local data read by someone using your computer account | Low | Stated clearly; disk encryption advice; delete options |
| Works on Windows but breaks on Mac or Linux | High | Automatic checks on all three from Phase 1; one platform layer; real Mac testing |
| No Mac to test on | High | Borrow or rent one; otherwise release the Mac version as Beta |
| Weak laptops cannot run local AI | High | First-launch speed test, online AI, typing-first setup |
| Character becomes annoying | Medium | Quiet mode, activity setting, daily limit |
| Scope is large for one person | High | Each phase is usable alone; stop after any of them |

### C3. Order and rollback

- Phases 0 and 1 come first. Phase 2 needs 1, and 3 needs 2 for its alerts.
- Phase 5 needs 4. Phase 6 needs 5 for voice, though its text parts can start after 4.
- Phases 7 to 9 follow 6.
- Each phase is a separate branch, so it can be undone alone. Database changes are backed up first.

### C4. Costs

- Local use: free.
- OpenRouter free models: free within limits; the $10 credit purchase is optional.
- **Apple Developer account** (yearly fee, needed for an easy Mac install). Check the current price before paying.
- Optional: Windows signing certificate and domain name.

### C5. Decisions needed from you

| When | Decision | Recommendation |
|---|---|---|
| Now | Approve this plan | Start with Phase 0 |
| Phase 0 | Model downloads and final choices | Based on measured results |
| Phase 0 | A Mac to test on | Borrow one with Apple Silicon |
| Phase 2 | Character design | Choose from three concepts |
| Phase 5 | Quibbit's voice | Choose from samples |
| Phase 9 | Pay for Apple signing | Yes, if you want Mac users to install it easily |
| Phase 9 | Licence, public or private, release | MIT, public after the security review |

---

## Findings

All read on 2026-12-26.

- **Laptop (measured):** Intel Core Ultra 7 255H, 15.4 GB RAM with 2.5 GB free at the time, no NVIDIA GPU, 197.7 GB free disk. Node 26.15.1, Python 3.12.10 and Ollama 0.40.26 installed.
- **CrisperWhisper is excluded.** Its code is MIT, but the model weights are non-commercial: [v1 is CC-BY-NC-4.0](https://huggingface.co/nyralabs/CrisperWhisper) and [v2 medium is non-commercial research](https://huggingface.co/nyralabs/CrisperWhisper2.0_medium).
- **Whisper tends to drop fillers:** [paper](https://arxiv.org/abs/2408.16589v1).
- **`sherpa-onnx-node` 2.0.4** is Apache-2.0 and lists builds for Windows, Mac and Linux, on Intel/AMD and ARM: [npm](https://www.npmjs.com/package/sherpa-onnx-node). Use inside packaged Electron is **unconfirmed**; tested in 0.3.
- **sherpa-onnx licensing:** the GPL component eSpeak NG was [removed for version 2.0](https://github.com/k2-fsa/sherpa-onnx/issues/3731), and the maintainer states it has [no GPL dependencies](https://github.com/k2-fsa/sherpa-onnx/issues/4257). Pronunciation now comes from a word list or an outside tool.
- **Electron systems:** Windows 10 or newer, macOS Ventura (13) or newer, and major Linux distributions, on Intel/AMD and ARM: [README](https://github.com/electron/electron#platform-support).
- **Linux Wayland desktops** do not let apps read or set their own window position: [documentation](https://www.electronjs.org/docs/latest/api/base-window). Running through XWayland is a possible workaround, tested in 0.5.
- **Mouse forwarding** for click-through windows is Windows and Mac only: [documentation](https://www.electronjs.org/docs/latest/api/base-window).
- **Ollama on Intel Macs** uses only the processor; Apple Silicon also uses the graphics chip: [documentation](https://docs.ollama.com/macos).
- **Mac signing and notarisation:** [documentation](https://www.electronjs.org/docs/latest/tutorial/code-signing).
- **Built-in AI engine:** `node-llama-cpp` 3.22.5 is MIT, has builds for Windows, Mac and Linux, and documents Electron use: [guide](https://node-llama-cpp.withcat.ai/guide/electron). The guide allows it only in the main process, not in app windows; whether a separate helper process works is **unconfirmed** and tested in 0.4.
- **Local model files:** [Qwen3.5 2B](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF), [Qwen3.5 4B](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF) and [Gemma 4 E2B](https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF).
- **Speech model sizes (compressed):** smallest English Kokoro 103 MB; Whisper tiny.en 118 MB, base.en 209 MB, small.en 636 MB: [voices](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models), [listening](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models).
- **OpenRouter browser sign-in** supports apps on your own computer, with no key to copy: [documentation](https://openrouter.ai/docs/guides/overview/auth/oauth).
- **Key storage:** Electron's `safeStorage` uses Windows DPAPI, and its documentation points to the asynchronous functions: [documentation](https://www.electronjs.org/docs/latest/api/safe-storage). DPAPI does not protect keys from other programs running under your own Windows account.
- **Windows notifications** need a Start Menu shortcut with an app identity: [documentation](https://www.electronjs.org/docs/latest/tutorial/notifications).
- **Model licences:** [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), [Whisper small.en](https://huggingface.co/openai/whisper-small.en) and [Gemma 4 E2B](https://huggingface.co/google/gemma-4-E2B-it) are Apache-2.0; [Smart Turn v3](https://huggingface.co/pipecat-ai/smart-turn-v3) is BSD-2-Clause.
- **OpenRouter free limits:** [documentation](https://openrouter.ai/docs/api_reference/limits). It listed 14 free models, including Gemma 4 26B and 31B: [model list](https://openrouter.ai/api/v1/models).
- **OpenRouter privacy controls:** [data collection settings](https://openrouter.ai/docs/guides/privacy/data-collection).
- **Click-through windows:** [Electron documentation](https://electronjs.org/docs/latest/tutorial/custom-window-interactions).
- **Electron security checklist:** [documentation](https://www.electronjs.org/docs/latest/tutorial/security).
- **Freelingo is AGPL-3.0:** learn from its ideas, do not copy its code: [repository](https://github.com/ArtCC/freelingo).

## Errors encountered

| Error | Attempt | Resolution |
|---|---|---|
| "No lexicon available" from the voice; unknown words skipped, "project" heard as "product" | Kokoro's own data folder | sherpa-onnx 2 ignores eSpeak data. Own pronunciation step in `src/speech/phonemes.ts`, with the official word list |
| Built-in AI gave no reply for 55 s on the processor, and 2 to 5 s delays on graphics | Default threads, then Vulkan | All 16 threads is the slow case. Six threads answers in 0.15 s. Small models use the processor, larger ones the graphics chip |
| PDF import failed inside the app only | pdf.js defaults | It does not recognise Electron helpers. It is now given its worker code directly |
| Package was 1.7 GB and held the whole project | Exclude list under `win:` | A list there adds everything. All exclusions are now in the top-level `files` |
| Packaged AI could not start, yet tests passed | Excluded `node-llama-cpp/llama` | It needs a file from there. Tests now fail if any reply is an error card |
| Otter talked over the user who spoke just before its reply | Checking only for speech that starts during playback | `voice.ts` also checks when playback begins |
| App tests failed with a sleeping otter | Suspecting the new code | The laptop had not been touched for over five minutes, so the otter rightly slept. Tests now pretend that someone is there (`tests/app/launch.ts`) |
| Start-up entry pointed to a folder that does not exist | Adding quotes around the path | Electron adds its own. Checked by running exactly what Windows stored |
| Settings wider than a phone-sized window, only sometimes | Testing before device names loaded | Grid columns must use `minmax(0, …)`. The test now adds a long name every time |
| Talk buttons sometimes stayed open | Trusting the last mouse event | `pet.ts` also checks the real pointer position |
| `spawn EPERM` starting `Quibbit.exe` and building the installer | Build and run on this laptop | Defender rule 01443614 (blocks new, unknown programs), set by an IT administrator. **Do not work around it.** Ask IT, or build and test elsewhere |
| Helpers stayed in memory after a chat, with every test passing | A five-minute timer set only after a successful reply | A reply that is stopped early ends as an error, so the timer was never set. It now sits in `finally` in `helpers.ts`. Test: "gives the memory of voice and AI back" in `care.spec.ts`, with timers sped up 20 times |
| 8.8 s before the first sound of a fixed reply | Sending the whole reply to the voice at once | `voice.ts` sends one sentence at a time. Now about 1.8 s |
| The ball could not be grabbed near the otter | Looking only at the ball's own code | The otter's window lay over the ball's and took the press. `pet.ts` `order()` keeps the ball in front after every time the otter comes forward |
| Held ball did not wake it after "go to sleep", with the unit test passing | Checking the ball after what it was told to do | The ball is now checked before a strong wish, in `behaviour.ts` `advance()`. App test: "wakes up when you hold the ball next to it" |
