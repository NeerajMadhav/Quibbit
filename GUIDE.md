# Guide: set up, run and change Quibbit

What Quibbit is and does is in [PRODUCT.md](PRODUCT.md). This page is only about using it.

| You are | Read |
|---|---|
| New, and it is not installed yet | [Part 1](#1-start-it-for-the-first-time), then [part 2](#2-the-first-five-minutes) |
| New, and the otter is already on the screen | [Part 2](#2-the-first-five-minutes). The same is inside the app: Settings, How to use me |
| Using it every day | [Part 3](#3-every-day): everything you can say |
| Stuck | [Part 9](#9-when-something-is-wrong) |

- [1. Start it for the first time](#1-start-it-for-the-first-time)
- [2. The first five minutes](#2-the-first-five-minutes)
- [3. Every day](#3-every-day)
- [4. All settings](#4-all-settings)
- [5. Choose the AI](#5-choose-the-ai)
- [6. Tell it about yourself](#6-tell-it-about-yourself)
- [7. Files, folders and environment variables](#7-files-folders-and-environment-variables)
- [8. Commands for developers](#8-commands-for-developers)
- [9. When something is wrong](#9-when-something-is-wrong)

## 1. Start it for the first time

You do this once. It takes about 10 minutes, mostly downloading.

**What you need:** about 2 GB of free disk space, 8 GB of memory (16 GB is comfortable), and internet for the setup. No key, account or settings file is needed.

The steps are the same on Windows, Mac and Linux. Type each line in a terminal, press Enter, and wait until it is finished before the next one. On a Mac the terminal is the app called Terminal; read [On a Mac](#on-a-mac) as well. Only Windows was tested on a real computer so far.

**Step 1. Install Node.js.** Get version 24 or newer from [nodejs.org](https://nodejs.org) and install it with the standard choices. Then open a new terminal and check it. The number must be 24 or higher.

```powershell
node -v
```

**Step 2. Get the project.** With Git, run the line below. Without Git, open [the GitHub page](https://github.com/NeerajMadhav/Quibbit), choose Code, Download ZIP, and unpack it. Put it where it can stay, because the shortcut and the start with your computer point to this folder.

```powershell
git clone https://github.com/NeerajMadhav/Quibbit.git
```

**Step 3. Open a terminal in the project folder.** On Windows 11, right-click the folder and choose "Open in Terminal". Or use `cd` with the folder's name.

```powershell
cd Quibbit
```

**Step 4. Install what the app needs.**

```powershell
npm install
```

**Step 5. Fetch the speech files.** About 355 MB, once. Skip this if the `models` folder already has `tinyasr`, `whisper` and `kokoro` in it.

```powershell
npm run models
```

**Step 6. Start it.**

```powershell
npm start
```

The otter appears at the bottom of your screen, a short welcome page opens, and a Quibbit shortcut appears on your desktop. You do not have to make it: every start checks, and adds it when it is missing. On a Mac, the shortcut comes only with the installed app.

**Did it work?** You see the otter, a grey ball near it, and the welcome page. If not, look in [part 9](#9-when-something-is-wrong).

If you have an installer from a Releases page instead, open it and skip all of the above.

### On a Mac

Do steps 1 to 6 first. Then make Quibbit a real Mac app. Only as an app can it put its shortcut on the desktop and start by itself when you sign in.

**1. Build it.** This takes a few minutes, and makes a file for the kind of Mac you are on (Apple chip or Intel).

```powershell
npm run package
```

**2. Install it.** Quit the otter that runs now. Open the `.dmg` file in the `release` folder, and drag Quibbit into **Applications**. Start it from there, not from the `.dmg`.

**3. If the Mac does not want to open it,** because it has no paid Apple certificate: open System Settings, Privacy & Security, scroll down to Security, and choose **Open Anyway**. The button is there for about an hour after you tried. Do this only for a Quibbit that you built yourself or got from its GitHub page.

**4. Allow what it asks for:** the microphone, so you can talk to it; notifications, for reminders; and the Desktop folder, for its shortcut. If you said no to the microphone, turn it on in System Settings, Privacy & Security, Microphone, then close and open Quibbit.

What is different on a Mac:

- Quibbit has no icon in the Dock. You find it by the otter, by its small icon in the menu bar at the top, or by opening the app again.
- Use `Cmd` where this guide says `Ctrl`, and `Option` where it says `Alt`. `Cmd+Shift+N` is also a new folder in Finder, so choose other keys if you use that.
- It cannot see other windows. So it does not climb them, and does not notice a call or a full-screen film. The otter stays out of full-screen apps anyway.
- "Listen along" hears the room, not the Mac itself. Turn the speakers up a little.
- Newer Macs may show the otter when you share your screen. Hide it first if that matters.
- New code is not picked up by the installed app. Build and install it again.

### Always there, day and night

Quibbit runs all the time, and starts by itself when you sign in. It rests only while the computer is asleep, locked or off, and is back when you unlock it. You can always reach it by the otter, the ball, `Ctrl+Shift+N`, the desktop shortcut, or its icon near the clock (on a Mac, in the menu bar).

### Start, close and restart it later

| You want to | Do this |
|---|---|
| Start it | Tap the Quibbit shortcut on the desktop. It also starts by itself when you sign in |
| Bring it to the front | Tap the shortcut again. It never runs twice |
| Close it completely | Right-click the otter, then Quit |
| Restart it | Quit, then tap the shortcut |
| Start it after changing or updating the code | Tap the shortcut. It sees that the code is newer, gets it ready in a few seconds and starts again by itself. If the new code has a mistake, the last version that works stays |
| Get a newer version | Quit, then run `git pull` and `npm install`, one at a time, and tap the shortcut |

A changed or newer version is noticed when Quibbit starts and when you tap the shortcut. While you are talking to it by voice, it waits.

### Remove it

1. Want to keep your data? First use Settings, Data and help, Export everything.
2. In Settings, Otter, turn off "Start when the computer starts" and "Shortcut on the desktop".
3. To remove your data as well: Settings, Data and help, Delete everything. This cannot be undone.
4. Right-click the otter, then Quit.
5. Delete the project folder. If you used an installer, remove Quibbit like any other app instead.

What is left is a small data folder. Where it is, is in [part 7](#7-files-folders-and-environment-variables).

Closing the terminal in which you ran `npm start` can close the otter too. Started from the shortcut, it needs no terminal.

## 2. The first five minutes

![The welcome page](docs/images/welcome.png)

1. **Name your otter**, or keep "Quibbit". You can add your own name.
2. **Choose where it thinks.** "On this laptop" is private and works without internet. If you already have a model in Ollama, it is found by itself. Otherwise download one there. "Online" is explained in [part 5](#5-choose-the-ai).
3. Finish the page. Everything else is optional.
4. **Click the grey ball** on the floor. It turns red, the microphone is on, and the otter comes over to listen. Say "Remind me in ten minutes to stretch". Click the ball again to turn the microphone off. When it hears no words for 2 minutes, it turns the microphone off by itself. The system may ask for microphone permission the first time.
5. **Tap the otter** to see Talk, Type, Focus and Open. **Focus** starts a quiet time: 15 minutes at first, and − and + change it. The button then counts down. Tap it again to stop. It remembers your last length, which is also in Settings. **Drag** it, throw it, or stroke it with the pointer. **Right-click** it for the menu.
6. **Pick up the otter or the ball whenever you like**, also while it runs, climbs, sleeps, talks or reminds you. Press, carry, and let go. **Hold the ball near the otter** and it plays, at any hour, also in quiet mode, in a focus session, or when it was asleep. It makes no sound then.
7. **Call it** with "Come here", or by clicking the ball. Usually it runs over. Now and then it says no, more often when it is tired or was poked a lot. It still listens, and you can carry it. Call again and it comes.

![Grey ball: microphone off](docs/images/ball-off.png) ![Red ball: microphone on](docs/images/ball-on.png)

### Your first day

1. Tap "New here? See how to use me" in the empty chat, or open Settings, How to use me. It has ten cards of things the otter can do, such as Jump and Climb: tap one and it does it. Below are six small steps, and most have a **Try it** button.
2. Set one real reminder and add two things to your list.
3. Chat for five minutes about your day. Mistakes are welcome.
4. Open **Practice**, choose a topic, and explain it by voice.
5. In the evening, say "Let's look back on my day".

From now on it comes back by itself when you sign in to your computer. Keep the project folder where it is, because that is where it starts from. You can turn this off in Settings.

**Turn it off:** right-click the otter, then Quit.

**Open it from the desktop:** the first start puts a Quibbit shortcut on your desktop. One tap starts it with its window. If it already runs, the tap brings it to the front. Closing that window keeps the otter on the desktop. To close everything, right-click the otter, then Quit. Reminders ring only while it runs, and missed ones are shown when it comes back. Change both under Settings, Otter.

## 3. Every day

**Just say it.** Everything it can do, you can ask for in your own words, by voice or in the chat. No fixed commands to learn, and no AI needed for it. More examples are in the app under Settings, How to use me. Several things in one sentence work too: "Turn on no sleep, be quiet during calls and remind me at 6 to call mum."

| To | Say, for example |
|---|---|
| Keep the computer awake | "Turn on no sleep for 2 hours", "The screen can sleep" |
| Know when a job ends | "Tell me when my program is done" |
| Fix copied English | "Fix the English I copied" |
| Check the computer | "How much battery is left?", "How much memory is free?" |
| Learn a topic in order | "Make a plan to learn about system design" |
| Stay private | "Hide me from screen sharing", "Be quiet during my calls" |
| Change the kind of chat | "Switch to conversation mode", "Start practice mode", "Go back to general" |

Deleting a chat or its memory always asks you first.

**Three kinds of chat**

| Tab | For |
|---|---|
| **General** | Questions, reminders, lists, tricks, small talk |
| **Practice** | It asks, you answer. It tells you one thing to improve, then asks the next question |
| **Conversation** | A friend who listens. No English corrections. It says back what it understood, and gives ideas only when you want them. Say "just listen" and it stops asking |

It changes between them by itself, also when you talk straight to the otter: something heavy opens Conversation, a topic to practise opens Practice. Turn that off under Settings, About you, "Switch by itself". What you say in Conversation stays there. It is not used for memory, history, reports or practice, unless you turn on "Connect Conversation with the rest". The otter is a good listener, not a doctor. When someone is in danger, it says where to find real help.

**Its day is like yours.** It eats around breakfast, lunch and dinner, washes and stretches more in the morning, watches films in the evening and sleeps long at night. A book or a film takes a few minutes, and after you talk to it, it usually goes back to what it was doing. Its diary is under History.

**You see that it hears you.** While the microphone is on, bars move above the otter and in the chat. They turn coloured when it hears a voice. Flat bars mean no sound arrives. In Conversation it waits longer when you stop to think.

**Any topic, step by step.** On the Practice page, type a topic and choose "Plan it step by step". You get the steps in order, from the basics to the hard parts, and each one is ticked when you have practised it.

**Without an AI.** If the AI is missing or does not answer, the chat shows a warning at the top. Reminders, lists, notes, settings, practice paths, corrections and Conversation go on working. Only open questions get simpler answers.

**It is always there.** The otter and its ball come back by themselves after the lock screen, sleep, a restart or a shutdown. On the lock screen itself nothing can show, and reminders that rang meanwhile appear when you are back. If you quit it, or do not see it, tap the shortcut.

**It keeps out of your way.** When you type or scroll in any app and the otter is in the way, it waits a moment, walks slowly to a place just beside your work, and stays there quietly. The ball rolls there too. It starts no small talk meanwhile. After about 40 quiet seconds it goes on with its own life. Put it down somewhere yourself and it stays there. It never reads your keys or your text: it only knows that the computer is being used while the pointer rests.

**It uses your windows (Windows only).** Now and then it climbs the line of a split screen, holds on to the side of a window, sits on top of one, or jumps from one to the next. It keeps off the window you work in. Say "climb" to see it. During a full-screen film, game or presentation it goes away, and comes back afterwards or when a reminder is due. For this it reads only where windows are, never their titles or what is in them, and nothing is stored or sent.

**Presentations (Windows only).** While something fills a screen, a reminder makes no sound and says only "You have a reminder". The words come when the full screen ends, or at once if you press **Show it**.

**Calls (Windows only).** While another program uses the microphone, the otter does not speak, makes no sound and starts no chat. Reminders still show, silently. If you talk to it then, it answers in writing.

**Sharing your screen.** You see the otter, but Teams, Zoom, Meet and other programs that capture the screen do not get it. Your own screenshots leave it out too. The right-click menu can still be seen while it is open. It works on Windows 10 (version 2004) and later. Newer Macs can still show it, and Linux always does.

**Fix the English you copied.** Copy a sentence in any app, such as an email or a Teams message, and press `Ctrl+Alt+G`. The otter shows the corrected text and why, and nothing else opens. Press **Copy it**, then paste. The mistakes count in your progress, but the text itself is not kept. It reads the clipboard only when you press the keys, and leaves passwords and keys alone. With a very small AI model it finds only common mistakes. A bigger model finds more. An online model sees the text only if you allowed documents to be shared online. Bold text and colours are lost when you paste.

**Tell me when it's done.** Right-click the otter, choose **Tell me when it's done…** and tick a running program, such as a training or an agent. You get a notice when it ends. It cannot know whether the job went well. The list is read only when you ask, and shows program and script names, never the rest of a command.

**Before a long job breaks.** It warns you when memory stays almost full, when less than 5 GB of disk is left, and when the battery reaches 20, 10 and 5 percent while No sleep is on.

Three keyboard shortcuts work in every app (on a Mac, use `Cmd` instead of `Ctrl`):

- `Ctrl+Shift+N` opens Quibbit, ready to type. Press it again to put the window away.
- `Ctrl+Shift+Space` turns the microphone on or off.
- `Ctrl+Alt+G` corrects the text you copied.

Change or turn off each under Settings, Otter, Keyboard shortcuts: click one and press the keys you want, such as `Ctrl+Alt+N`. A few keys that the system needs are refused, and it tells you. While Quibbit runs, its shortcut wins over the same keys in other programs. `Ctrl+Shift+N` is also a private window in Chrome and Edge, and a new folder in File Explorer, so choose other keys if you use those.

The window has six pages: **Chat, Notes, Practice, Progress, History, Settings**. At the top right are the way back and the switch between light and dark.

- **Practice:** press "New ideas" for fresh topics, or type your own and choose "Keep for later". The AI helps where it can. The small one on your laptop asks a question about what you said. A bigger model also writes briefs, finds more mistakes and invents topics. Without any AI, practice still works with fixed rules and checked briefs.
- **Progress:** your day, and insights: what you are good at, what holds you back, and what to do next. They count your chats, voice, practice, to-dos, water and play.
- **History:** filter by date, also from one day to another. The tab with the otter's name shows what the otter did, for the last 30 days. Both can be downloaded.

A long answer beside the otter can be scrolled, and stays while the pointer rests on it.

You can say or type all of these.

| You want to | Say or type |
|---|---|
| Set a reminder | "Remind me at 5 to call mum" |
| Do several things | "Remind me at 5 to call mum, and add milk, eggs and tea to my list" |
| Use several times or days | "Remind me at 8 am and 8 pm to take pills", "Remind me every Monday and Wednesday at 7 am to run", "Remind me every month on the 1st at 9 to pay rent" |
| Set a timer | "Set a timer for 10 minutes" |
| Just mention a plan | "I have a meeting at 2 tomorrow", "Dentist friday 10am", "We're having dinner on saturday at 7". It saves the reminder and tells you |
| Change a plan | "The dentist got moved to 11", "The dentist is cancelled". Right after setting one, "Make it 3" works too |
| Make a list bit by bit | "I need to create a to-do list". Then talk or type, in any mix, until you say "that's all" |
| Say it all at once | "Today I need to do laundry, clean the kitchen and pay rent", "Todo buy stamps" |
| Hear what is saved | "What are my reminders?", "What's on my list?", "Show my notes", "Do I have any reminders, to-dos or notes?" |
| Bring something up | "Bring up the reminder about the office meeting at 2", "Do I have anything at 2 o'clock?", "Is there anything about the client?", "Did I finish the invoice?" |
| Ask about practice | "How is my practice going?", "What did I practise last?", "What should I practise?", "What are my levels?", "What mistakes do I make?" |
| Teach it your words | "When I say good night, say sleep well", "When I say shopping day, add milk to my list", "What have I taught you?", "Are you growing?" |
| Tick off or change | "Mark milk as done", "Change the dentist reminder to 6 PM" |
| Change a to-do | "Change milk to bread on my list", or after mentioning something, "Add this to my list" |
| Remove something | "Cancel the reminder about mum", "Remove milk from my list". It asks first |
| Write a note | "Take a note: the budget is due on Friday" |
| Take something back | "Undo that", or the Undo button |
| Practise English | "Help me practise for an interview", "Practise explaining recursion", "Quiz me", "Word of the day" |
| See your mistakes | "Any mistakes?" |
| Change the colours | "Blue theme", "Change the theme to purple", "Default theme" |
| Hear the computer too | "Listen along", "Listen to this video" |
| Try its actions | "What tricks can you do?", "List all the actions", then tap one or say it: "Climb", "Jump", "Run", "Dance", "Swing", "Slide", "Roll over", "Juggle", "Swim", "Watch a film", "Listen to music", "Play video games", "Check your phone", "Write in your diary", "Do some work". Also under **Things I can do** when you right-click the otter |
| Use the AI more or less | "Turn on AI", "Turn off AI", or the **AI on / AI off** button in the chat |
| Go on where you stopped | "Where were we?", "Let's continue where we left off". Works after closing the app or restarting the laptop too |
| See your patterns | "What patterns do you see?", "What are my habits?" |
| Ask anything | "What is an API?", "Tell me 5 things about prompt engineering", "What is the capital of Australia?", "I have a doubt in Python loops". After an answer, press **Tell me more** for the next part |
| Focus | "Focus for 25 minutes on my essay", "How much time is left?", "Stop the timer" |
| Not be disturbed | "Don't disturb me for an hour", "I'm in a meeting", "You can talk now" |
| Look back on the day | "Let's look back on my day" |
| Start something hard | "Help me plan my presentation" |
| Feel better | "I'm stressed", "Breathe with me", "Tell me a joke" |
| Ask about earlier chats | "What did we talk about yesterday?", "What did I say about the budget?" |
| Teach it something | "Remember that my demo is on Friday", "Forget about my demo", "What do you know about me?" |
| Ask what it said before | "What did you say for my previous question?", "What did you say before that?" |
| Get insights | "What am I good at?", "What should I improve?" |
| Get a report | "Give me my weekly report", "How was my month?", "What did I do today?" |
| Change the voice | "Speak slower", "Be louder", "Text only", "Answer in voice" |
| Change the answers | "Keep it short", "Longer answers" |
| Change the otter | "Stay at the bottom", "Walk on the bottom and sides", "Use all four sides", "I'll call you Mochi", "Dance", "Climb", "Swing", "Play with the ball", "Build a snowman", "Show me your kite", "Put on your hat", "Take off your hat" |
| Save battery | "Save battery", "Battery saver off" |
| Keep the screen and computer awake for a long job | "Don't let my computer sleep", "Keep my computer awake for 2 hours", "The screen can sleep". Or right-click the otter, then No sleep |
| Move to a new laptop | "Export everything", "I got a new laptop" |
| Ask about English | "Is this correct: I have went there", "Say it better: I want leave tomorrow", "How to pronounce comfortable", "How do you spell necessary?", "Explain present perfect tense", "How do I say no politely?" |
| Find or fix something | "Find my note about wifi", "Cancel it", "Bring it back", "Another one", "What did I just say?", "What did I say wrong?" |
| Ask about the otter | "What can you do?", "How do you work?", "How reliable are you?", "Is my data private?" |
| Change a break reminder | "Remind me to drink water every 2 hours", "Stop reminding me to move" |

A finished to-do, a finished list, a reminder, a lesson, a quiz and focus time are each celebrated in their own way. Every look, toy and little friend has its own moves too.

**Listen along** (the button above the chat, or right-click the otter) hears what your computer plays and the room together, such as a video, a lecture or a call. The words appear while they are said. Press **Stop listening** for the main points, then ask "What did they say about the budget?", or save it all as a note. It only writes down what it hears and never acts on it, so a video that says "remind me" sets nothing. The sound is never recorded, and the full text is gone after a restart unless you save it. The main points stay in the chat. **Ask people first before you listen to a call with them.** Hearing the computer works on Windows. On Mac and Linux it hears the room only, and says so.

While you read the chat, long answers stay there, and only short words show above the otter. When you are doing something else, it shows the beginning, with **Read all** for the rest.

The small built-in AI can be wrong about facts it was not given. For harder questions choose a bigger one in [part 5](#5-choose-the-ai).

Every reminder comes twice: "get ready" ten minutes before, and again at the exact time. One set shortly before gets five minutes, or only the exact time. Alarms and timers ring only on time. Change it under Settings, About you.

Reminders can repeat every day, weekday, week or month. For anything else, such as every two hours, the otter says so instead of setting a wrong one.

You can send the next message while it is still answering. It answers them in order. "Stop" ends the current answer.

## 4. All settings

Open them from the otter's right-click menu. They are in five groups: **Otter**, **AI**, **Voice**, **About you** (also breaks and documents), and **Data and help**. Every change is saved at once.

| Setting | Choices | At the start |
|---|---|---|
| **AI on this laptop** | Any model found or downloaded | Best one that fits your memory |
| **I understand, allow online chat** | On, off | Off |
| Only use companies that don't keep or train on my messages | On, off | On |
| Let online models see my documents | On, off | Off |
| Let online models see what you remember about me | On, off | Off |
| **Speak replies** | On: text and voice. Off: text only | On |
| Voice | The otter's own small voice, ten human voices, or the computer's voice (fastest) | Otter |
| Speaking speed, volume, microphone | | 1.0, 0.9, system default |
| Length of answers | Short, normal, more detail | Normal |
| **How active** | Sleepy, calm, normal, playful, hyperactive, or "Follows my day" | Normal |
| Size | Extra small, small, mini medium, medium, large | Medium |
| Light or dark | The button at the top right of the window | Like your system |
| Where it walks | All four sides, bottom and sides, only the bottom | All four sides |
| Starts a chat by itself | Never, at most 2 or 5 times a day | At most 2 |
| Colour theme | 12 themes: River, Black, White, Red, Orange, Gold, Green, Sky, Blue, Purple, Pink, Brown. Changes every window and the otter's speech bubble at once | River |
| Quiet mode | Sits still and silent. Reminders still show, and it still plays when you hold the ball near it | Off |
| Look | Normal, or one of six: Winter, Spring, Summer, Rainy, Autumn, Celebration. Each has 40 things, eight for each place, and you choose which ones it uses. Every place also has **None**. "Follow the season" changes the look with the date and the place where you live | Normal |
| Small sounds | Every thing, trick and saved item has its own sound. The otter never makes one just to get attention | On |
| Keyboard shortcuts | Open Quibbit, the microphone on or off, and fix the English you copied, from any app | `Ctrl+Shift+N`, `Ctrl+Shift+Space`, `Ctrl+Alt+G` |
| Hide me when I share my screen | You see the otter, others do not | On |
| Quiet during calls | Silent while another program uses the microphone (Windows) | On |
| Shortcut on the desktop | Opens Quibbit with one tap | On |
| Closing the window opened from the shortcut | Keeps the otter, asks, or closes everything | Keeps the otter |
| Always ready to talk | Keeps voice and AI loaded, about 1 GB | Off |
| No sleep | Keeps the screen and computer awake, for example while a training or an agent runs. It is also in the menu when you right-click the otter, where you choose 1 hour, 4 hours, until 7 in the morning, or until you turn it off. It goes on after a restart. Closing the lid or choosing Sleep still puts the computer to sleep. Your screen stays open for others too, so lock it when you leave | Off |
| Start when the computer starts | On, off | On |
| **Drink water** | Off, or every 30 to 120 minutes | Every hour, 8 glasses |
| Get up and move | Off, or every 30 to 90 minutes | Every 45 minutes |
| Rest your eyes | Off, or every 20 to 40 minutes | Off |
| Check my posture, stretch my hands, go outside for a walk | Off, or how often | Posture every 90 minutes, the others off |
| Lunch | Off, or a time | Around 1 PM |
| **Get ready before a reminder** | Off, or 5, 10, 15 or 30 minutes before | 10 minutes before |
| **Battery saver** | When on battery, always, never | When on battery |
| Remind me to rest when it is late | On, off | On, after 11 PM |
| **Remember things about me** | On, off | On |
| Keep chats for | Until deleted, 90 or 30 days | Until deleted |
| Shorten old chats | At 50, 100 or 250 MB, every month, every week, never | At 100 MB |

**Want it as quiet as possible?** Set "Starts a chat by itself" to Never, "Where it walks" to the bottom, "How active" to Calm, and "Speak replies" off.

"Shorten old chats" and "Keep chats for" are different. Shortening keeps the topics and your most important sentences of each day, so the otter can still remember them. "Keep chats for" deletes everything older.

## 5. Choose the AI

| Choice | How |
|---|---|
| A model you already have in Ollama | Settings, AI, AI on this laptop, Use. Ollama does not need to run |
| Your own model file | Settings, AI, "Add your own model", Choose file. Any `.gguf` file works |
| LM Studio, Jan, llama.cpp, KoboldCpp or GPT4All | Start the server in that app. Its models then show up in Settings, AI, AI on this laptop. Press Use |
| Any other model app on this computer | Settings, AI, "Add your own model": type its address, such as `localhost:1234`, and press Find models. The app must work like OpenAI's |
| A better local model | Settings, AI, AI on this laptop, Download (1.3 to 3.1 GB). It can pause and continue |
| Free online models | Settings, AI, AI online: allow it, press "Connect with OpenRouter" and sign in in your browser |
| Another online service that works like OpenAI's | Settings, AI, AI online, "Use another service or paste a key" |

Your key is encrypted by your system and is never written to a file you could share by accident. What you type or say is sent as text to the online service. Recordings, notes and reminders never are.

It adapts to the model by itself, also in the middle of a chat. A small one gets short, simple instructions, checked answers for common questions, and every sentence is checked before you see it. A bigger one gets more of the chat, longer answers and freer talk. Models that think first get room for it, and a model that refuses the usual form is asked again in a simpler one.

A very small model, such as `qwen2.5:0.5b`, answers quickly but can state wrong facts. Reminders, notes, reports, times, dates and sums never depend on it.

### AI on, AI off

The button at the top of the chat decides how often the AI is used. It uses the model you chose, on this laptop or online.

- **AI off** (the start): the otter answers by itself, and uses the AI only when it has no answer. This is faster and lighter.
- **AI on**: the AI answers every open question. Reminders, lists, dates and sums always stay with the otter, because it must get those right.
- Say "that is wrong" after an answer, and it works the answer out again.
- An AI that is not used leaves the memory by itself: after about 2 minutes with AI off, 8 minutes with AI on. "Always ready to talk" keeps the built-in one loaded. A few model apps decide this for themselves.
- When online fails, the model on this laptop answers. The other way round happens only if you allow it: Settings, AI, "Go online when no model here can answer".

## 6. Tell it about yourself

This is optional and takes two minutes.

1. Settings, About you, **Copy the prompt**.
2. Paste it into an AI tool that knows you, such as ChatGPT, Gemini or Claude. If it knows you, it writes your profile at once. If not, it asks a few questions first. Answer them.
3. Copy the finished profile, paste it into the box, and press **Save**.

It covers your work, skills, projects, English, goals, coming events, interests, daily routine, what stresses and relaxes you, and how you like to be spoken to. You can also write lines yourself, such as `Goals: speak calmly in meetings`. Passwords, e-mail addresses and long numbers are left out by themselves.

### Add your own text

Under Settings, About you, Documents, press **Write or paste text** for anything it should ask you about, or add a file.

### Teach it

- Say "When I say …, say …" or "When I say …, do …".
- Or press **Improve this answer** under its last answer in the chat and write a better one.
- When it does not understand you and you say it in another way, it remembers what the first words meant. Say "undo" if that was wrong.

Everything you taught it is on the Progress page, under "How well I understand you", and can be forgotten there.

### What it learns by itself

You don't have to do anything for this. Open **Settings, About you, What I've learned about you** to see it. It is closed until you click it:

- **Facts** from what you say, such as your work and what you like. You can add, edit and forget them.
- **From what you do**: when you usually focus or practise, how much water you drink, and which of its suggestions you like. It then suggests those more often.
- **Your usual times**: set a gym reminder at 7 PM twice, and it suggests 7 PM the next time you name none.
- **What you put off**: if you often answer "later" to water or moving, it waits a bit longer, never more than half as long again. "Tell me earlier" on a get-ready reminder changes that time for good.
- **What you enjoy**: tricks and toys you ask for come more often.
- **Not sure yet**: subjects you have mentioned on two days. On the third day they count as an interest. Remove a wrong one with ×.

A habit appears after at least four different days, so this list is short in the first week. "Forget" on a fact can be undone. "Forget everything" cannot. Turn off "Remember things about me" to stop learning.

### Change or delete anything

| What | Where |
|---|---|
| Notes, to-dos, reminders | Notes page: Edit or Delete |
| Words and sentences that come back for practice | Progress page: Add, Edit or Delete |
| A mistake you no longer want to see | Progress page: Remove |
| One line of a chat, or one entry | History page: Delete |

After a delete, press **Undo** in the message at the bottom. Undo brings back only the most recent deletion. Removing a mistake from your list cannot be undone.

## 7. Files, folders and environment variables

**You do not need an `.env` file.** All choices are in Settings.

| Your data | Where |
|---|---|
| Windows | `%APPDATA%\Quibbit` |
| macOS | `~/Library/Application Support/Quibbit` |
| Linux | `~/.config/Quibbit` |

Inside it: `quibbit.db` (all your data), `backups` (one a day, the newest seven), `models` (AI models you downloaded) and `logs`. 
### Move to another computer

1. On the old one, open Settings, Data and help, and press **Export everything**. Save the file on a USB stick or in your cloud folder.
2. Install Quibbit on the new one. On the first page, press **Import everything** and pick the file. Later it is under Settings, Data and help.
3. It shows what is in the file and asks. What is there now is saved as a backup first. Then it restarts, with everything you had.

The file holds chats, notes, to-dos, reminders, practice, documents, settings and all that it learned. Not in it: downloaded AI models, your online sign-in, and the microphone choice. **Anyone who has the file can read it**, so keep it safe. If it comes from a newer Quibbit, update the other one first.

### Battery and storage

Settings, Data and help shows how much of the processor, memory and disk Quibbit uses. **Clean up** removes temporary files, never your own data. No program can read its own battery use in watts, so it shows processor use, which is what drains a battery. The battery saver makes the otter calmer and loads the AI only when you write or talk. Reminders always work.

These variables exist, and all of them are optional:

| Variable | Use |
|---|---|
| `OLLAMA_MODELS` | Where your Ollama models are, if you moved them. The same name Ollama uses |
| `XDG_CONFIG_HOME` | Linux only: where the start-up entry goes |
| `ELECTRON_RENDERER_URL` | Set by `npm run dev` by itself |
| `QUIBBIT_APP` | Tests: run them against a packaged `app.asar` |
| `QUIBBIT_EXE` | Tests: run the packaged program itself |
| `SHOTS` | Tests: a folder for screenshots |

`--user-data-dir=<folder>` starts a separate copy with its own empty data. That copy never changes how your computer starts.

## 8. Commands for developers

| Command | What it does |
|---|---|
| `npm start` | Builds and runs the app |
| `npm run dev` | Runs it and reloads the windows when you change them |
| `npm run check` | Type check and unit tests |
| `npm run test:app` | Drives the real app, with recorded speech as the microphone |
| `npm run package` | Builds an installer in `release` |
| `npm run models` | Fetches the speech files |
| `npm run icons -- sheet.png` | Draws the icons, and every pose on one sheet |

How the code is organised, and how to add things, is in [docs/architecture.md](docs/architecture.md).

## 9. When something is wrong

| What you see | What to do |
|---|---|
| The ball is in the way, or far off | Drag it somewhere else, or throw it. The ball always stays on top, so you can take it even from under a sleeping otter. Hold it near a sleeping otter and it wakes up to play. If the otter keeps running after it, set "How active" to Calm in Settings. You can also tap the otter and press Talk |
| The ball does not turn red | Allow the microphone in your system's privacy settings (on a Mac, then close and open Quibbit), then pick it under Settings, Voice |
| "I didn't catch that" again and again | Turn off a loud fan, TV or music, because noise is what it mishears most. Check under Settings, Voice that the right microphone is chosen; a headset is best. Soft and fast speech are fine. It understands spoken English only |
| It writes but does not speak | Turn on "Speak replies" and turn off Quiet mode |
| It is silent during a call | It hears that another program uses the microphone. Turn off "Quiet during calls" under Settings, Otter, if you want its voice |
| `Ctrl+Alt+G` does nothing | Another program may use these keys. Settings, Otter, Keyboard shortcuts says so. Choose others there |
| The otter is missing in my screenshot | Turn off "Hide me when I share my screen" under Settings, Otter |
| Answers start slowly | Choose "Computer's voice", plug in the charger, or turn on "Always ready to talk" |
| "AI not ready" | Choose or download a model in Settings |
| It says wrong things | Use a bigger local model or an online one |
| The otter is gone | Click its icon near the clock (on a Mac, in the menu bar at the top), or start Quibbit again. Starting twice only brings it back |
| It is in the way | Drag it elsewhere, or say "I'm in a meeting" |
| `npm` or `node` is not recognised | Install Node.js (part 1, step 1), then open a new terminal |
| PowerShell says running scripts is disabled | Type `npm.cmd` instead of `npm`, for example `npm.cmd start` |
| I changed something, but it looks the same | Tap the desktop shortcut. If a message says the new code has a mistake, run `npm start` to see it |
| The shortcut is missing or opens nothing | Quit, run `npm start` once in the project folder. If you moved the folder, delete the old shortcut first |
| It did not come back after a restart | The project folder was moved, or the setting is off. Run `npm start` once |
| Windows blocks `Quibbit.exe` or the installer | It is not signed, and work laptops often block unknown programs. Ask whoever manages the laptop. `npm start` does not need the installer |
| You want to go back to earlier data | Settings, Data and help, Restore an automatic backup |

For anything else, open Settings, Data and help, **Show diagnostics**. It lists versions, timings and recent errors, and contains nothing you said.
