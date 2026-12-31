# How Quibbit is organised

```
otter window ─┐                       ┌─ listening process (voice detection, TinyASR, Whisper)
              ├─ checked calls ─ main ─┼─ speaking process (Kokoro)
panel window ─┘                       ├─ AI process (llama.cpp), or Ollama, LM Studio and other model apps, or online
                                      └─ document process (one per file)
```

The main process owns all data and decisions. Heavy work runs in helper processes, so a crash there cannot stop the otter or a reminder. Helpers restart up to three times in two minutes.

| Folder | What it owns |
|---|---|
| `src/main` | Starting up, windows, security, live voice. `platform.ts` is the only place that knows about Windows, Mac and Linux |
| `src/features` | One folder per ability: reminders, notes, conversation, coach, documents, memory, history, pet (with its diary), care, focus, growth, report, insight. No Electron here, so each can be tested alone |
| `src/ai` | Model connections, prompts, privacy rules (`router.ts`) and safety checks (`guard.ts`) |
| `src/speech` | Listening, speaking, pronunciation and turn-taking |
| `src/storage` | The SQLite file, upgrades and backups |
| `src/renderer` | The otter window and the panel. They only show things and ask |
| `src/shared` | Data shapes and the list of allowed calls (`contract.ts`) |

## How a message is handled

`conversation/service.ts` tries these in order and stops at the first match: distress, safety check, an answer to an open question or guided talk, quiz answer, memory requests, focus, wishes (`wishes.ts`), care, questions about English (`english.ts`), questions about the otter (`self.ts`), small talk (`small.ts`), a missing detail (`clarify.ts`), requests (`split.ts`, one or many), long text (`long.ts`), guided talks (`growth/flows.ts`), recall (`memory/archive.ts`), reports, new name, trick or feeling (`fun.ts`), practice topic, quick game. Only what is left goes to the AI.

`conversation/thread.ts` keeps what the chat was in the middle of (open question, plan, quiz, more to tell) in the `thread` row of the settings table after every message. A restart loads it. After three hours it is put aside until someone says "continue". A question to delete something is never kept.

`conversation/lists.ts` answers requests about saved things (show, tick off, move, remove). `conversation/split.ts` turns one sentence with several times or days into several reminders.

`conversation/plans.ts` hears plans in ordinary talk ("dentist friday 10am") and changes to them ("make it 3"). It only rewrites them as a request that `reminders/parse.ts` reads, so there is one set of time rules. `conversation/todos.ts` cuts what was said into separate to-dos. `ConversationService.organise` uses both and holds the open list. Speech and typing both enter through `chat.send`, so a list can start by voice and go on in the chat. A reminder's note and nudge move and end with it (`ReminderService.keepNote`, `nudgeOf`).

Messages that arrive during an answer wait in line, at most 20. "Stop" and distress never wait.

## How it remembers

| Kind | Where | Kept |
|---|---|---|
| Facts, likes, interests | `memories`, `interests` | At most 300 automatic ones. What you asked it to keep stays |
| Habits and liked suggestions | Counted from `activity`, and `habits` | The last 28 days. Shown after four different days |
| Each day's topics and sentences | `digests` | Daily, joined into weeks after 60 days |
| Full chats | `messages` | Until `archive.tidy` shortens them, by size, week or month |
| Words and mistakes to repeat | `reviews` | Until known after 35 days |

All of it is found by rules in `memory/digest.ts`. No model writes a summary, so none can invent one. The model gets the newest messages, the main sentences from earlier in the chat, one fitting older remark and the facts that fit. Online models get older remarks and facts only with permission.

## How the otter decides

`pet/behaviour.ts` keeps five needs that change all the time: energy, boredom, loneliness, curiosity and annoyance. Each possible action gets a weight from them, and one is picked by chance. Nothing is on a timetable. Feelings lean for a while before they show, and big changes pass through a small pose first, so moods do not jump.

`side` says what it holds on to. Each side has its own choices: the floor in `choose`, walls and the top in `aloftNext`, and tricks you ask for in `trick`. `fits` in `shared/body.ts` is the last check: a feeling that needs two free paws becomes holding on. To add an action for a side, add it there and give it a weight. High up, its words are placed below it. For a real conversation or a reminder it comes down.

`shared/looks.ts` is the list of the six looks and their 40 things each, and decides from the settings, the date and the time zone what it wears now. `renderer/shared/things.ts` holds the drawings, one per thing, under the same id. Both heads call the same hat and scarf functions, so every pose has them. A new thing is one line in each file. `snow` and `play` are stories: their time starts at 0 when the mood begins, unlike the other moods.

## Movement and the ball

`features/pet/typing.ts` notices typing from the system's idle time and the resting pointer, never from keys. `Behaviour.aside` then walks to the place `beside` gives, at most once in 45 seconds, and `pet.ts` rolls the ball there too. `main/panes.ts` asks Windows for window rectangles only, through one small PowerShell helper, and `features/pet/edges.ts` turns them into tops and sides to climb. Without them (Mac, Linux, or not allowed) the otter uses the screen alone.

`renderer/shared/antics.ts` holds what makes each thing its own: how every toy and friend moves, the trail behind each look, the celebrations and the small idle habits. `core.cheer(kind)` picks the celebration, and variants take turns. While Quibbit's window is hidden or behind another, its edge does not count as a ledge, so the otter never stands on air.

`shared/colors.ts` works out every colour of a theme from one hue, and `tests/unit/colors.test.ts` checks that each is readable. `renderer/shared/colors.ts` paints a window with it.

The voice target `along` hears the computer and the room. `windows.ts` allows computer sound only while it runs, and offers the otter's own window as the picture, so the screen is never captured. The words go to `conversation/overheard.ts` and never to the part that handles requests.

`pet/game.ts` holds the rules of the ball game: when it notices the ball, runs, jumps, catches, gets tired and throws back. `Behaviour.together` decides if there is time to play. A talk, a reminder, focus or quiet always comes first.

The main process moves two windows: the otter (`pet/behaviour.ts`) and its ball (`pet/ball.ts`). Each has its own place, speed and weight, and `main/pet.ts` tells each where the other is. The ball's window may only report being pressed and let go (`BALL_MAY` in `main/handlers.ts`). The otter's window draws what is small and quick: the vine's swing (`renderer/pet/swing.ts`) and the soft landing. Sizes and gravity are in one place, `shared/body.ts`. Windows are drawn at a high rate only while something moves. With "reduce motion" on in the system, the ball and the vine stay still.

## Deleting and undo

`take` in `storage/database.ts` removes one row and returns a function that puts it back. The handler gives that to `notes.remember`, so there is one Undo for everything, by button or by voice.

## How care works

`core.ts` looks every 30 seconds and asks `care/service.ts` whether a break, water or eye reminder is due. The service only gets the time and seconds since last input, so every rule can be tested without waiting. `care/calm.ts` holds comfort, jokes and breathing.

## How it stays light

Helpers start when the person turns to the otter and stop after a rest: `REST_AFTER` in `voice.ts`, five minutes in `helpers.ts`. When the otter is hidden or the screen is locked, nothing is drawn.

## How small models are handled

`ai/shape.ts` checks each sentence before it is shown and drops help-desk talk, repeats and talk about being an AI. Times, dates and sums come from `conversation/facts.ts`, never from the model. `tiny()` in `ai/provider.ts` tells very small models by their name or file size, and `router.status().basic` is asked again for every message, so changing the model works at once. `providers/http.ts` repeats a refused request once in a simpler form. `conversation/knowledge.ts` holds checked answers to common questions, used with the small built-in model only. `above()` in `main/core.ts` decides how much of an answer shows over the otter.

## How it finds things

`conversation/find.ts` reads a question (`findRequest`), searches reminders, to-dos, notes, documents, practice and facts (`find`), and says what it found (`tell`). It runs before anything that saves, so a question is never stored as a reminder. When it is not sure that something saved is meant, it speaks up only if it found something. `coach/answers.ts` does the same for practice. A new kind of saved thing needs a name in `Shelf` and one line in `find`.

## How it grows

`growth/bond.ts` counts what really happened, fades favourites over 30 days, keeps taught phrases, and lists what it understands. Growing changes what it knows and does, never its size.

## What it costs

`main/power.ts` measures and cleans up. `core.saving` is the one answer to "save battery now?". Moving its see-through window costs most, so `place` in `main/pet.ts` skips steps nobody can see, and `renderer/shared/paint.ts` skips pictures that did not change.

**Kept answers.** `src/ai/cache.ts` keeps AI answers to general questions, practice briefs and topic ideas in the `answers` table. It never keeps anything with personal words, memories, documents or things that change, such as news. The question is stored as a fingerprint only. An answer used once leaves after 14 days, one used more often after 60, and there are at most 300. Saying "that is wrong", clearing the chat or cleaning up removes them. When no model answers, a kept answer from another model is used, and after that the fixed rules.

**AI in practice.** `ModelRouter.places` lists the models that may answer now, the chosen one first. A small model only asks a question about what was said, checked by `askedAbout`. Briefs, corrections and ideas need a bigger one.

## Add something

- **A practice topic or lesson:** one entry in `src/features/coach/library.ts`.
- **A grammar rule:** one line in `src/features/coach/rules.ts`, plus one wrong and one correct sentence in `tests/unit/coach.test.ts`. It must be nearly always right.
- **Two listeners:** `src/speech/listeners.ts` uses TinyASR (`tinyasr.ts`) for chat and listening along, and Whisper when TinyASR cannot start, breaks, or hears nothing in clear speech. In practice Whisper goes first, because TinyASR always leaves out "um" and "uh", which practice counts. A switch is written to the log as `listener-replaced`, without any words.
- **Hearing:** `src/speech/level.ts` lifts soft voices for the speech detector only, and pauses while the otter speaks. `mended` in `src/speech/turns.ts` corrects common mishearings in spoken chat, never in practice.
- **A keyboard shortcut:** `src/shared/keys.ts` says which keys are allowed, `src/main/keys.ts` registers them, and `src/renderer/panel/Keys.tsx` lets people choose. A new one needs a setting, a name in `KeyName` and its action in `src/main/index.ts`.
- **A sound and effect:** one line in `src/shared/sounds.ts`. `renderer/pet/sounds.ts` plays it and `renderer/shared/effects.ts` draws it, in the thing's own colours. `tests/unit/organise.test.ts` fails when one is missing or used twice.
- **A reminder to look after yourself:** a rule in `src/features/care/service.ts`, its setting in `contract.ts`, and a test in `tests/unit/care.test.ts`.
- **An "About you" field:** one entry in `ABOUT_FIELDS` in `src/features/memory/about.ts`.
- **A mood:** one pose in `src/renderer/shared/otter.ts`, its name in `PetMood`, and when to choose it in `src/features/pet/behaviour.ts`. `npm run icons -- sheet.png` draws every pose on one sheet. Ask first what you would really see from here: `look` turns the head (0 front, 1 partly, 2 from the side), and `AT_WALL` says where it looks on a wall. Draw signs such as "?" with `sign`, so they stay readable when the otter faces left.
- **A guided talk:** its questions in `src/features/growth/flows.ts`, and what to do at the end in `go` in `conversation/service.ts`.
- **A line in the report:** one `add` in `src/features/report/service.ts`.
- **A setting people can say out loud:** one line in `src/features/conversation/wishes.ts`.
- **A trick or quick game:** one entry in `src/features/conversation/fun.ts`.
- **Something new in History:** a database trigger in a new migration, so no code path can forget it.
- **A new character:** another file with the same `drawOtter` function.
- **A local model:** one entry in `src/ai/local-models.ts` with its fixed address, size and checksum.
- **A data change:** append a migration in `src/storage/database.ts`. Never edit an old one.

## When something goes wrong

- **A call from a window** goes through three gates in `main/handlers.ts`: may this window ask it, is the input right (`shared/contract.ts`), and is it too often (`main/limits.ts`). A new call must be placed in a limit group, or the code does not compile.
- **Words for a failure** come from `readable` in `shared/errors.ts`. Throw a plain `Error` with a sentence for the person, or a `ModelError`. Anything else becomes a general sentence, and the details go to the log.
- **Online requests** are paced in `ai/providers/pace.ts`, one pace for each account.
- **Helpers** (AI, listening, speaking) are restarted after a crash, at most three times in two minutes, and ended when they are stuck. Windows that crash reload, at most three times a minute.
- **Stored JSON** is read with `parsed` from `storage/database.ts`, so one bad row never hides the others. Several writes that belong together go in `transaction`.

## Find a problem

Settings, "Show diagnostics" gives versions, voice timings and recent errors. The full log is `quibbit.log`, opened from the same place. Conversation text is never logged.
