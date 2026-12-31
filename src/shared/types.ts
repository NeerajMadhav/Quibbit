/** Plain data shapes shared by the main process and the windows. No logic lives here. */

export type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
export type ReminderState = 'scheduled' | 'due' | 'done' | 'cancelled';
export interface Note { id: number; title: string; text: string; createdAt: number; updatedAt: number }
export interface Todo { id: number; text: string; done: boolean; position: number; createdAt: number }
export interface Reminder { id: number; message: string; dueAt: number; repeat: Repeat; state: ReminderState; noteId: number | null }

export type StyleId = 'casual' | 'interview' | 'explain' | 'workplace';
export type SkillId = 'pace' | 'fillers' | 'sentences' | 'wording' | 'fluency' | 'structure';
export type VoiceState = 'off' | 'listening' | 'thinking' | 'speaking';
/** `along` hears the computer and the room, writes it down, and never acts on it. */
export type VoiceTarget = 'chat' | 'practice' | 'lesson' | 'along';

export interface ChatCard { type: 'reminder' | 'note' | 'todo' | 'practice' | 'choice' | 'problem' | 'report'; id?: number; title: string; detail?: string; options?: string[]; action?: 'settings' | 'retry' }
export interface ChatMessage { id: number; role: 'user' | 'assistant'; text: string; at: number; card?: ChatCard | null; via?: string | null; room?: Room }
/** General is for everything, practice has a mentor, and in a talk it only listens and talks like a friend. */
export type Room = 'general' | 'practice' | 'talk';
export interface LearningPath { id: number; topic: string; style: StyleId; steps: { title: string; done: boolean }[] }

export interface Correction { said: string; better: string; why: string; from: 'rule' | 'model' }

export interface BriefPoint { label: string; keywords: string[] }
export interface Brief {
  topic: string; summary: string; points: BriefPoint[]; phrases: string[]; opening: string; ending: string; followUps: string[];
  origin: 'library' | 'model' | 'document' | 'outline'; source?: string;
}

export interface SpeechTiming { seconds: number; speechSeconds: number; pauses: number[] }
export interface Measurement {
  words: number; wordsPerMinute: number | null; pauses: number | null; longPauses: number | null; longestPause: number | null;
  fillers: { word: string; count: number }[]; fillerTotal: number; fillersPerHundred: number;
  repeatedWords: { word: string; count: number }[]; vagueWords: string[]; restarts: number; averageSentence: number;
  structure: { opening: boolean; middle: boolean; ending: boolean };
}
export type SkillScores = Partial<Record<SkillId, number>>;
export interface Feedback {
  attemptId: number; transcript: string; measurement: Measurement; scores: SkillScores;
  strength: string; fixes: { title: string; detail: string; said?: string; better?: string }[];
  corrections: Correction[]; points: { label: string; covered: boolean }[];
  comparison: string[]; followUp: string | null; judgedBy: 'measured' | 'measured+model'; /** The same answer with corrections applied and fillers removed. */ polished?: string; lesson: SkillId | null;
}
export interface PracticeSession { id: number; topic: string; style: StyleId; level: number; brief: Brief; attempts: Feedback[]; finished: boolean }
export interface SkillLevel { skill: SkillId; level: number; recent: number[]; change?: string | null }

export interface Memory { id: number; fact: string; source: string; createdAt: number }
/** Something learned from what the person does. */
export interface Habit { key: string; text: string }
/** Everything the otter has learned by itself. `noticing` are subjects it has heard about, but not often enough yet to be sure. */
export interface Learned { facts: Memory[]; habits: Habit[]; noticing: { word: string; days: number }[]; /** Days a subject must come back before it counts. */ sure: number }
export interface ReviewItem { id: number; front: string; back: string; dueAt: number; step: number; steps: number }
export interface DocumentInfo { id: number; name: string; kind: 'resume' | 'source' | 'job'; sections: number; createdAt: number }

export interface EngineStatus { ok: boolean; provider: 'builtin' | 'ollama' | 'server' | 'online'; label: string; problem?: string; /** It is chosen, but its last answer failed, for example because Ollama is closed. Gone with the next good answer. */ trouble?: string; fix?: 'download' | 'connect' | 'start-ollama' | 'settings'; basic: boolean }
export interface LocalModel { id: string; label: string; path: string; bytes: number; installed: boolean; basic: boolean; note: string; /** The address of the app that runs it. */ server?: string }
export interface DownloadProgress { id: string; received: number; total: number; state: 'running' | 'paused' | 'done' | 'failed'; error?: string }
export interface TurnTiming { listen: number; transcribe: number; firstWord: number; firstSound: number }

export interface Settings {
  /** Which part of the chat is open. */ room: Room; /** Goes to the fitting part by itself. */ autoRoom: boolean; /** What is said in a talk may be used everywhere else. */ linkTalks: boolean;
  petName: string; name: string; onboarded: boolean; mode: 'local' | 'online'; localEngine: 'builtin' | 'ollama' | 'server'; localModel: string; ollamaModel: string;
  /** Another model app on this computer, such as LM Studio. */ serverUrl: string; serverModel: string; /** Goes online when no model on this computer can answer. */ onlineBackup: boolean;
  onlineBaseUrl: string; onlineModel: string; onlineConsent: boolean; shareDocumentsOnline: boolean; shareMemoryOnline: boolean; onlineNoCollection: boolean;
  speakReplies: boolean; voice: number; speed: number; volume: number; microphone: string;
  quiet: boolean; /** `auto` follows the day, see features/pet/levels.ts. */ activity: 'sleepy' | 'calm' | 'normal' | 'playful' | 'hyper' | 'auto'; size: 1 | 2 | 2.5 | 3 | 4; /** Colour theme of every window, see shared/colors.ts. */ color: import('./colors.ts').ColorId; /** Light or dark windows. `system` does what the computer does. */ theme: 'system' | 'light' | 'dark'; startAtLogin: boolean; desktopShortcut: boolean; /** What closing the window opened from the desktop does: ask, keep the otter, or stop everything. */ closing: 'ask' | 'keep' | 'quit'; /** Keyboard shortcuts for every app, see keys.ts. Empty is off. */ openKeys: string; talkKeys: string; fixKeys: string; useMemory: boolean; keepDays: 0 | 30 | 90;
  /** Minutes between care reminders. 0 is off. */
  water: number; waterGoal: number; move: number; eyes: number; lateNudge: boolean; posture: number; hands: number; walk: number; /** The hour of lunch, 0 is off. */ lunch: number; /** Minutes before a reminder to say "get ready", 0 is off. */ headsUp: 0 | 5 | 10 | 15 | 30; /** Minutes the Focus button starts with. */ focusMinutes: number; /** Saves battery: `auto` does so while it runs on battery. */ saver: 'auto' | 'on' | 'off';
  /** Optional facts the user pasted, one "Label: value" per line. */
  /** How the otter is dressed. `season` changes with the time of year. */ look: 'normal' | 'season' | Look; /** The things chosen for each look, by id. A look that is missing has its first set. */ things: Partial<Record<Look, string[]>>;
  /** On: the AI answers everything open. Off: checked answers come first, and the AI only helps when there is none. */ aiFirst: boolean;
  about: string; sounds: boolean; /** Keeps voice and AI loaded: quicker first reply, much more memory. */ alwaysReady: boolean; /** The screen and the computer do not go to sleep by themselves. */ keepAwake: boolean; /** When that ends by itself, 0 is never. */ awakeUntil: number; /** Not in the picture that others see of a shared screen. */ hideShared: boolean; /** Silent while another program uses the microphone. */ quietCalls: boolean;
  replyLength: 'short' | 'normal' | 'long'; /** Which edges of the screen it may walk on. */ roam: 'all' | 'sides' | 'floor'; /** How often a day it may start a chat by itself. */ starts: 0 | 2 | 5;
  /** When old chats are replaced by short digests, and the size in MB that triggers it. */ compact: 'off' | 'big' | 'month' | 'week'; storageLimit: 50 | 100 | 250;
}

/** What the character's speech bubble shows. Buttons let the user answer without opening a window. */
export interface BubbleButton { label: string; do: 'send' | 'undo' | 'talk' | 'type' | 'open' | 'care'; value?: string }
export interface Bubble { type: 'say' | 'reminder' | /** A corrected text, with the reasons in `detail`. */ 'fix'; id?: number; title: string; detail?: string; buttons?: BubbleButton[] }

/** A running program someone waits for. `busy` is its processor time in seconds. */
export interface Job { pid: number; name: string; script: string; started: number; busy: number }

export type HistoryKind = 'chat' | 'reminder' | 'todo' | 'note' | 'practice' | 'lesson' | 'memory' | 'document' | 'play' | 'care' | 'focus' | 'reflect';
/** `until` is null when no timer runs. `today` is minutes of focus since midnight. */
export interface FocusState { until: number | null; quiet: boolean; on: string; today: number; minutes: number }
export interface CareToday { water: number; goal: number; breaks: number; /** Minutes since the last break. */ sitting: number }
export type ReportPeriod = 'day' | 'week' | 'month';
export interface Report { period: ReportPeriod; from: number; until: number; /** Two to four sentences, also spoken. */ say: string; facts: { label: string; text: string; /** Compared with the period before. */ was?: 'up' | 'down' | 'same' }[]; topics: string[]; good: string[]; better: { said: string; better: string }[]; tip: string }
export interface Taught { id: number; say: string; kind: 'say' | 'do'; does: string; used: number }
export interface Growth { level: number; levels: number; name: string; points: number; from: number; next: { at: number; name: string; gives: string } | null; days: number; /** What it does because of the levels so far. */ can: string[]; likes: string[]; phrases: Taught[]; /** What it knows about this person, and does with it. */ understands: string[]; /** What it changed by itself because of what works for you. */ adapts?: string[] }
/** Shares are percent of the whole processor. Null means it has not been measured long enough. */
export interface Usage { now: number | null; average: number | null; since: number; memory: number; battery: boolean; saving: boolean; free: number; storage: { name: string; bytes: number; note: string }[] }
export interface StorageInfo { bytes: number; messages: number; digests: number }
/** One thing the otter did, from start to end. */
export interface Deed { id: number; at: number; until: number; what: string; detail: string }
export interface Diary { items: Deed[]; total: number; /** Seconds for each thing it did in this time, most first. */ sums: { what: string; seconds: number; times: number }[] }
export interface Range { from?: number | undefined; until?: number | undefined }
/** What the person's own data says about them. Every line comes with the number it is based on. */
export interface Insight { title: string; detail: string }
export interface Insights { days: number; /** Enough to say something? */ enough: boolean; /** Two or three sentences, also for the chat. */ say: string; tiles: { label: string; text: string; note?: string }[]; strengths: Insight[]; improve: Insight[]; next: Insight[]; /** What happened on each day, oldest first. */ daily: { day: number; chat: number; practice: number; care: number; done: number }[] }
export interface HistoryItem { key: string; at: number; kind: HistoryKind; title: string; detail: string }

export type PetMood = 'idle' | 'sit' | 'sleep' | 'yawn' | 'groom' | 'walk' | 'run' | 'crawl' | 'climb' | 'jump' | 'slide' | 'swing' | 'drag' | 'fall' | 'roll' | 'juggle' | 'eat' | 'dance' | 'swim'
  | 'happy' | 'love' | 'giggle' | 'wave' | 'curious' | 'grumpy' | 'dizzy' | 'confused' | 'listen' | 'think' | 'talk' | 'celebrate' | 'encourage' | 'alert' | 'note' | 'drink' | 'stretch' | 'breathe' | 'work'
  | 'proud' | 'shy' | 'surprised' | 'excited' | 'sad' | 'bored' | 'hug' | 'cool' | 'sing' | 'read' | 'relieved' | 'peek' | 'hang' | 'ball' | 'snow' | 'play' | 'ready' | 'reach' | 'hold' | 'season'
  | 'watch' | 'music' | 'phone' | 'write' | 'game';
/** See shared/looks.ts. */
export type Look = 'winter' | 'spring' | 'summer' | 'rainy' | 'autumn' | 'festive';
/** The edge of the screen its paws are on. */
export type Side = 'floor' | 'left' | 'right' | 'top';
/** How the otter feels overall. It comes from its needs, not from a script. */
export type Feeling = 'calm' | 'playful' | 'sleepy' | 'lonely' | 'curious' | 'grumpy' | 'happy';

export type KeyName = 'openKeys' | 'talkKeys' | 'fixKeys';
/** Whether each keyboard shortcut really works now. */
export type KeyState = Record<KeyName, boolean>;
