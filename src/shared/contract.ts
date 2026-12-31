/**
 * The only messages windows may send to the main process, each with a schema.
 * Why: windows are treated as untrusted, so every call is checked before any code acts on it.
 */
import { z } from 'zod';
import { lookIds, thingIds } from './looks.ts';
import { moveMoods } from './steps.ts';
import { fits } from './keys.ts';
import { OTTER_VOICE } from './body.ts';
import { colorIds } from './colors.ts';
import type { Murmur } from './sounds.ts';
import type * as T from './types.ts';

const id = z.number().int().positive();
/** Invisible control characters break files and lists, so they are dropped. New lines and tabs stay. */
const visible = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
const free = (max: number) => z.string().max(max).transform(visible);
const text = (max: number) => free(max).pipe(z.string().trim().min(1, 'Use at least one letter or number.'));
/** Past the year 2100 is a slip of the keyboard. */
const LATEST = Date.UTC(2100, 0, 1);
const kinds = ['all', 'chat', 'reminder', 'todo', 'note', 'practice', 'lesson', 'memory', 'document', 'play', 'care', 'focus', 'reflect'] as const;
const none = z.undefined();
/** From and until are moments. `until` itself no longer counts. */
const moment = z.number().int().min(0).max(LATEST).optional(), range = { from: moment, until: moment };
const style = z.enum(['casual', 'interview', 'explain', 'workplace']);
const skill = z.enum(['pace', 'fillers', 'sentences', 'wording', 'fluency', 'structure']);
const repeat = z.enum(['none', 'daily', 'weekdays', 'weekly', 'monthly']);

/** Names go into the AI's instructions, so they may only hold characters that names use. */
const plainName = (max: number) => z.string().trim().max(max).regex(/^[\p{L}\p{M}\p{N} .'’-]*$/u, 'Use only letters, numbers and spaces in a name.');

/** Off, or at least ten minutes apart. */
const every = z.number().int().max(240).refine((n) => n === 0 || n >= 10);

const keys = z.string().max(60).refine(fits, 'Use two of Ctrl, Alt and Shift with a letter or number.');
/** An address on this computer and nowhere else. */
export const HERE = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{2,5})?(?:\/[\w./-]*)?$/i;
export const settingsSchema = z.object({
  petName: plainName(24).min(1, 'Use at least one letter for the name.'), name: plainName(60), onboarded: z.boolean(), mode: z.enum(['local', 'online']), localEngine: z.enum(['builtin', 'ollama', 'server']),
  localModel: z.string().max(500), ollamaModel: z.string().max(120), serverModel: z.string().max(200), onlineBackup: z.boolean(),
  // What is private goes to this address, so it must be this computer.
  serverUrl: z.string().max(200).refine((u) => u === '' || HERE.test(u), 'Use an address on this computer, such as http://localhost:1234/v1'),
  onlineBaseUrl: z.string().max(300).refine((u) => /^https:\/\/[^\s@]+$/.test(u), 'Use a secure address starting with https://'),
  onlineModel: z.string().max(160), onlineConsent: z.boolean(), shareDocumentsOnline: z.boolean(), shareMemoryOnline: z.boolean(), onlineNoCollection: z.boolean(),
  speakReplies: z.boolean(), voice: z.number().int().min(0).max(OTTER_VOICE), speed: z.number().min(0.7).max(1.3), volume: z.number().min(0).max(1), microphone: z.string().max(300),
  room: z.enum(['general', 'practice', 'talk']), autoRoom: z.boolean(), linkTalks: z.boolean(),
  quiet: z.boolean(), activity: z.enum(['sleepy', 'calm', 'normal', 'playful', 'hyper', 'auto']), size: z.union([z.literal(1), z.literal(2), z.literal(2.5), z.literal(3), z.literal(4)]), theme: z.enum(['system', 'light', 'dark']), color: z.enum(colorIds),
  keepAwake: z.boolean(), awakeUntil: z.number().int().min(0).max(8.64e15), hideShared: z.boolean(), quietCalls: z.boolean(), startAtLogin: z.boolean(), desktopShortcut: z.boolean(), closing: z.enum(['ask', 'keep', 'quit']), openKeys: keys, talkKeys: keys, fixKeys: keys, useMemory: z.boolean(), keepDays: z.union([z.literal(0), z.literal(30), z.literal(90)]),
  aiFirst: z.boolean(), water: every, waterGoal: z.number().int().min(1).max(20), move: every, eyes: every, lateNudge: z.boolean(), posture: every, hands: every, walk: every, lunch: z.number().int().refine((n) => n === 0 || (n >= 11 && n <= 15)), saver: z.enum(['auto', 'on', 'off']), headsUp: z.union([z.literal(0), z.literal(5), z.literal(10), z.literal(15), z.literal(30)]), focusMinutes: z.number().int().min(5).max(180), about: z.string().max(9000), sounds: z.boolean(), look: z.enum(['normal', 'season', ...lookIds]), things: z.partialRecord(z.enum(lookIds), z.array(z.enum(thingIds)).max(25)), alwaysReady: z.boolean(),
  replyLength: z.enum(['short', 'normal', 'long']), roam: z.enum(['all', 'sides', 'floor']), starts: z.union([z.literal(0), z.literal(2), z.literal(5)]), compact: z.enum(['off', 'big', 'month', 'week']), storageLimit: z.union([z.literal(50), z.literal(100), z.literal(250)]),
}) satisfies z.ZodType<T.Settings>;

export const defaultSettings: T.Settings = {
  petName: 'Quibbit', name: '', onboarded: false, mode: 'local', localEngine: 'builtin', localModel: '', ollamaModel: '', serverUrl: '', serverModel: '', onlineBackup: false,
  onlineBaseUrl: 'https://openrouter.ai/api/v1', onlineModel: '', onlineConsent: false, shareDocumentsOnline: false, shareMemoryOnline: false, onlineNoCollection: true,
  speakReplies: true, voice: OTTER_VOICE, speed: 1, volume: 0.9, microphone: '',
  quiet: false, activity: 'normal', size: 3, theme: 'system', color: 'river', startAtLogin: true, desktopShortcut: true, closing: 'keep', openKeys: 'CommandOrControl+Shift+N', talkKeys: 'CommandOrControl+Shift+Space', fixKeys: 'CommandOrControl+Alt+G', useMemory: true, keepDays: 0,
  room: 'general', autoRoom: true, linkTalks: false,
  aiFirst: false, water: 60, waterGoal: 8, move: 45, eyes: 0, lateNudge: true, posture: 90, hands: 0, walk: 0, lunch: 13, headsUp: 10, focusMinutes: 15, saver: 'auto', about: '', sounds: true, look: 'normal', things: {}, alwaysReady: false, keepAwake: false, awakeUntil: 0, hideShared: true, quietCalls: true, replyLength: 'normal', roam: 'all', starts: 2, compact: 'big', storageLimit: 100,
};

export const calls = {
  'settings.get': none, 'settings.update': settingsSchema.omit({ about: true }).partial().strict(),
  'notes.list': z.object({ search: z.string().max(200) }), 'notes.save': z.object({ id: id.optional(), title: text(200), text: free(20_000) }),
  'notes.delete': z.object({ id }), 'todos.list': none, 'todos.add': z.object({ text: text(500) }), 'todos.toggle': z.object({ id }),
  'todos.edit': z.object({ id, text: text(500) }), 'todos.move': z.object({ id, direction: z.enum(['up', 'down']) }), 'todos.delete': z.object({ id }),
  'reminders.list': none, 'reminders.save': z.object({ id: id.optional(), message: text(300), dueAt: z.number().int().positive().max(LATEST, 'Use a date before the year 2100.'), repeat }),
  'reminders.act': z.object({ id, action: z.enum(['done', 'snooze', 'later', 'tonight', 'cancel']) }), 'undo': none,
  'chat.history': none, 'chat.send': z.object({ text: text(20_000) }), 'chat.stop': none, 'chat.shown': z.object({ on: z.boolean() }), 'chat.clear': none, 'paths.list': none, 'paths.make': z.object({ topic: text(200), style }), 'paths.tick': z.object({ id, step: z.number().int().min(0).max(20), done: z.boolean() }), 'paths.remove': z.object({ id }), 'chat.corrections': none,
  'practice.topics': none, 'practice.add': z.object({ topic: text(200), style }), 'practice.remove': z.object({ id }), 'practice.fresh': z.object({ style }), 'insights.get': z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]) }), 'practice.start': z.object({ topic: text(200), style, documentId: id.optional() }),
  'practice.current': none, 'practice.submit': z.object({ text: text(12_000) }), 'practice.finish': none, 'practice.hear': z.object({ what: z.enum(['example', 'polished']) }), 'practice.dismiss': z.object({ attemptId: id, said: z.string().max(500) }),
  'lesson.get': z.object({ skill }), 'lesson.submit': z.object({ skill, text: text(6000) }),
  'progress.get': none, 'progress.setLevel': z.object({ skill, level: z.number().int().min(1).max(5) }),
  'memory.list': none, 'memory.save': z.object({ id: id.optional(), fact: text(300) }), 'memory.delete': z.object({ id }), 'memory.clear': none,
  'memory.dismiss': z.object({ what: z.enum(['habit', 'subject']), key: text(100) }),
  'reviews.list': none, 'reviews.save': z.object({ id: id.optional(), front: text(300), back: text(300) }), 'reviews.delete': z.object({ id }), 'progress.dismiss': z.object({ better: text(500) }),
  'documents.list': none, 'documents.import': z.object({ kind: z.enum(['resume', 'source', 'job']) }), 'documents.add': z.object({ name: text(120), kind: z.enum(['resume', 'source', 'job']), text: text(200_000) }), 'documents.text': z.object({ id }),
  'documents.update': z.object({ id, text: text(200_000) }), 'documents.delete': z.object({ id }),
  'engine.status': none, 'engine.localModels': none, 'engine.onlineModels': none, 'engine.connect': none, 'engine.setKey': z.object({ key: z.string().trim().min(8, 'Use the whole key.').max(400, 'Use only the key itself.').regex(/^[\x21-\x7E]+$/, 'Use the whole key, without spaces.') }),
  'engine.disconnect': none, 'engine.hasKey': none, 'engine.download': z.object({ id: z.string().max(80) }), 'engine.pauseDownload': none, 'engine.findModels': z.object({ address: z.string().trim().min(2, 'Type the address first.').max(200) }), 'engine.addFile': none, 'engine.forgetFile': z.object({ id: z.string().max(500) }), 'engine.usage': none,
  'voice.start': z.object({ target: z.enum(['chat', 'practice', 'lesson', 'along']) }), 'voice.finishTurn': none, 'voice.stop': none, 'voice.state': none, 'voice.sample': z.object({ voice: z.number().int().min(0).max(OTTER_VOICE) }),
  'audio.chunk': z.instanceof(Float32Array).refine((a) => a.length > 0 && a.length <= 8192), 'audio.played': z.object({ turn: z.number().int() }), 'audio.failed': z.object({ reason: z.string().max(300) }),
  'pet.stroke': none, 'pet.compose': z.object({ on: z.boolean() }), 'pet.menu': none, 'keys.state': none, 'keys.pause': z.object({ on: z.boolean() }), 'pet.drag': z.object({ phase: z.enum(['start', 'end']) }), 'pet.hover': z.object({ over: z.boolean() }), 'pet.ready': none, 'pet.show': z.object({ thing: z.enum(thingIds) }), 'pet.act': z.object({ mood: z.enum(moveMoods) }), 'ball.ready': none, 'ball.drag': z.object({ phase: z.enum(['start', 'end']) }),
  'panel.open': z.object({ page: z.enum(['chat', 'practice', 'notes', 'history', 'progress', 'settings']) }),
  'history.list': z.object({ search: z.string().max(200), kind: z.enum(kinds), offset: z.number().int().min(0).max(1_000_000), ...range }), 'history.delete': z.object({ key: z.string().regex(/^[am]\d{1,15}$/) }), 'history.clear': none,
  'history.download': z.object({ search: z.string().max(200), kind: z.enum(kinds), format: z.enum(['csv', 'txt']), ...range }),
  'diary.list': z.object({ offset: z.number().int().min(0).max(1_000_000), ...range }), 'diary.download': z.object({ format: z.enum(['csv', 'txt']), ...range }), 'diary.clear': none,
  'care.act': z.object({ what: z.enum(['water', 'move', 'both', 'walk', 'lunch', 'later', 'calm', 'stop', 'keep', 'ready', 'earlier', 'show', 'copy']) }), 'care.today': none, 'focus.get': none, 'focus.start': z.object({ minutes: z.number().int().min(5).max(180) }), 'focus.stop': none, 'about.get': none, 'about.save': z.object({ text: free(20_000) }), 'about.copyPrompt': none,
  'report.get': z.object({ period: z.enum(['day', 'week', 'month']) }), 'report.download': z.object({ period: z.enum(['day', 'week', 'month']) }), 'storage.info': none, 'storage.shorten': none,
  'growth.get': none, 'growth.teach': z.object({ say: text(200), kind: z.enum(['say', 'do']), does: text(2000) }), 'growth.forget': z.object({ id }), 'system.usage': none, 'system.clean': none,
  'data.export': none, 'data.import': none, 'data.backups': none, 'data.restore': z.object({ name: z.string().regex(/^quibbit-[\w-]+\.db$/) }), 'data.deleteAll': none,
  'diagnostics.get': none, 'diagnostics.openLogs': none, 'app.checkUpdate': none,
} as const;

export type CallName = keyof typeof calls;
export type CallInput<N extends CallName> = z.infer<(typeof calls)[N]>;

export interface Results {
  'settings.get': T.Settings; 'settings.update': T.Settings; 'notes.list': T.Note[]; 'notes.save': T.Note; 'todos.list': T.Todo[]; 'reminders.list': T.Reminder[]; 'reminders.save': T.Reminder;
  'undo': string | null; 'chat.history': T.ChatMessage[]; 'paths.list': T.LearningPath[]; 'paths.make': T.LearningPath; 'chat.corrections': T.Correction[]; 'practice.topics': { topic: string; style: T.StyleId; mine?: boolean; /** Added by the person, so it can be removed. */ id?: number }[]; 'practice.fresh': string[]; 'insights.get': T.Insights; 'diary.list': T.Diary; 'diary.download': string | null; 'diary.clear': boolean; 'documents.add': T.DocumentInfo;
  'practice.start': T.PracticeSession; 'practice.current': T.PracticeSession | null; 'practice.submit': T.Feedback; 'practice.finish': { summary: string; changes: string[] };
  'lesson.get': Lesson; 'lesson.submit': { passed: boolean; message: string; measurement: T.Measurement };
  'progress.get': Progress; 'memory.list': T.Learned; 'memory.clear': boolean; 'reviews.list': T.ReviewItem[]; 'documents.list': T.DocumentInfo[]; 'documents.import': T.DocumentInfo | null; 'documents.text': string;
  'engine.status': T.EngineStatus; 'engine.localModels': T.LocalModel[]; 'engine.findModels': T.LocalModel[]; 'engine.addFile': string | null; 'engine.onlineModels': { id: string; name: string; free: boolean }[]; 'engine.connect': T.EngineStatus; 'engine.hasKey': boolean;
  'engine.usage': { today: number; limit: number }; 'voice.state': { state: T.VoiceState; target: T.VoiceTarget };
  'history.list': { items: T.HistoryItem[]; total: number }; 'history.clear': boolean; 'history.download': string | null; 'care.today': T.CareToday; 'focus.get': T.FocusState; 'focus.start': T.FocusState; 'focus.stop': T.FocusState; 'about.get': { fields: { label: string; value: string }[]; prompt: string }; 'about.save': { found: number; removed: number }; 'report.get': T.Report; 'report.download': string | null; 'storage.info': T.StorageInfo; 'growth.get': T.Growth; 'system.usage': T.Usage; 'system.clean': number; 'keys.state': T.KeyState; 'storage.shorten': number | null; 'data.export': string | null; 'data.import': boolean; 'data.backups': { name: string; at: number }[]; 'diagnostics.get': string; 'app.checkUpdate': string;
}
export type CallResult<N extends CallName> = N extends keyof Results ? Results[N] : void;

export interface Lesson { skill: T.SkillId; title: string; minutes: number; tip: string; example: { before: string; after: string }; task: string }
export interface Progress { skills: T.SkillLevel[]; sessions: number; minutes: number; weekly: string; mistakes: { said: string; better: string; count: number }[]; suggestion: { skill: T.SkillId; reason: string }; before?: string; after?: string }

export interface Events {
  'settings': T.Settings; 'data.changed': 'notes' | 'todos' | 'reminders' | 'memory' | 'documents' | 'chat' | 'progress' | 'history' | 'care' | 'diary' | 'growth'; 'panel.page': 'chat' | 'practice' | 'notes' | 'history' | 'progress' | 'settings';
  'chat.message': T.ChatMessage; 'chat.partial': { text: string }; 'chat.idle': null; 'practice.feedback': T.Feedback; 'focus.state': T.FocusState;
  'voice.state': { state: T.VoiceState; target: T.VoiceTarget }; 'voice.heard': { text: string; target: T.VoiceTarget }; 'voice.level': number; /** A voice begins or ends, not only noise. */ 'voice.speech': boolean; 'voice.problem': string;
  'audio.capture': { on: boolean; device: string; /** Also what the computer plays. */ system?: boolean }; 'audio.play': { turn: number; pcm: Float32Array; rate: number; text: string; last: boolean; /** Starts with a soft otter sound. */ coo: boolean }; 'audio.stop': null; 'audio.duck': boolean; 'audio.chirp': Murmur; /** The own sound and effect of a thing, a trick or something saved. See shared/sounds.ts. */ 'pet.effect': { name: string; sound: boolean };
  'pet.mood': { mood: T.PetMood; facing: 1 | -1; side: T.Side; /** What it wears and what is in the air, by id. */ wear: string[]; /** The toy it plays with. */ thing: string | null }; /** Its foot meets the ball now. */ 'pet.kick': null; 'ball.look': { live: boolean; angle: number; scale: number }; 'pet.bubble': T.Bubble | null; 'pet.config': { scale: number; name: string; saving: boolean }; 'pet.tools': boolean; /** Where the pointer is in its window, told while the otter moves. */ 'pet.pointer': { x: number; y: number }; 'pet.place': { x: number; /** Its words go under it, because it is near the top. */ below: boolean }; /** Said by the computer's own voice. */ 'audio.speak': { turn: number; text: string; last: boolean; speed: number }; 'pet.breath': { full: number; seconds: number }; /** Hidden or locked away, so drawing can stop. */ 'pet.rest': boolean; 'engine.download': T.DownloadProgress;
}
export type EventName = keyof Events;
