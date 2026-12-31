/**
 * How often a window may ask for something, and what may run only once at a time.
 * Why: a stuck button, a key held down or a misbehaving window must not fill the disk, use up online quota or slow the laptop.
 * Every call has to be placed in a group here, or the code does not compile, so a new call cannot be forgotten.
 */
import type { CallName } from '../shared/contract.ts';

/** Most calls in one minute. A person never gets near these. `stop` has no limit, because stopping must always work. */
const PER_MINUTE = { ask: 40, connect: 20, file: 20, write: 240, read: 3000, live: 3000, stop: Infinity };
type Group = keyof typeof PER_MINUTE;

const group: Record<CallName, Group> = {
  'chat.send': 'ask', 'practice.start': 'ask', 'practice.submit': 'ask', 'lesson.submit': 'ask', 'practice.hear': 'ask', 'voice.sample': 'ask', 'voice.start': 'ask',
  'engine.connect': 'connect', 'engine.setKey': 'connect', 'engine.download': 'connect', 'engine.findModels': 'connect', 'engine.addFile': 'connect', 'engine.forgetFile': 'write', 'engine.onlineModels': 'write', 'app.checkUpdate': 'connect',
  'practice.fresh': 'ask', 'paths.make': 'ask', 'paths.tick': 'write', 'paths.remove': 'write', 'paths.list': 'read', 'practice.add': 'write', 'practice.remove': 'write', 'documents.add': 'write', 'insights.get': 'read', 'diary.list': 'read', 'diary.download': 'file', 'diary.clear': 'file',
  'documents.import': 'file', 'data.export': 'file', 'data.import': 'file', 'data.restore': 'file', 'data.deleteAll': 'file', 'history.download': 'file', 'report.download': 'file', 'diagnostics.openLogs': 'file', 'diagnostics.get': 'file', 'storage.shorten': 'file', 'history.clear': 'file', 'memory.clear': 'file',
  'settings.update': 'write', 'notes.save': 'write', 'notes.delete': 'write', 'todos.add': 'write', 'todos.toggle': 'write', 'todos.edit': 'write', 'todos.move': 'write', 'todos.delete': 'write', 'reminders.save': 'write', 'reminders.act': 'write', 'undo': 'write', 'chat.clear': 'write', 'chat.shown': 'write', 'practice.finish': 'write', 'practice.dismiss': 'write',
  'progress.setLevel': 'write', 'progress.dismiss': 'write', 'memory.save': 'write', 'memory.delete': 'write', 'memory.dismiss': 'write', 'reviews.save': 'write', 'reviews.delete': 'write', 'history.delete': 'write', 'documents.update': 'write', 'documents.delete': 'write', 'about.save': 'write', 'about.copyPrompt': 'write', 'care.act': 'write', 'focus.start': 'write', 'focus.stop': 'stop', 'panel.open': 'write', 'pet.menu': 'write', 'pet.show': 'write', 'pet.act': 'write',
  'settings.get': 'read', 'notes.list': 'read', 'todos.list': 'read', 'reminders.list': 'read', 'chat.history': 'read', 'chat.corrections': 'read', 'practice.topics': 'read', 'practice.current': 'read', 'lesson.get': 'read', 'progress.get': 'read', 'memory.list': 'read', 'reviews.list': 'read', 'documents.list': 'read', 'documents.text': 'read', 'history.list': 'read', 'care.today': 'read', 'focus.get': 'read', 'about.get': 'read', 'report.get': 'read', 'storage.info': 'read', 'growth.get': 'read', 'system.usage': 'read', 'growth.teach': 'write', 'growth.forget': 'write', 'system.clean': 'file', 'data.backups': 'read',
  'engine.status': 'read', 'engine.localModels': 'read', 'engine.hasKey': 'read', 'engine.usage': 'read', 'keys.state': 'read', 'voice.state': 'read',
  'audio.chunk': 'live', 'pet.stroke': 'live', 'pet.ready': 'live', 'ball.ready': 'live', 'pet.compose': 'live',
  'chat.stop': 'stop', 'voice.stop': 'stop', 'voice.finishTurn': 'stop', 'audio.played': 'stop', 'audio.failed': 'stop', 'engine.pauseDownload': 'stop', 'engine.disconnect': 'stop', 'pet.drag': 'stop', 'ball.drag': 'stop', 'pet.hover': 'stop', 'keys.pause': 'stop',
};
/** A second click must not open a second dialog, or score the same answer twice. */
const ONCE = new Set<CallName>(['documents.import', 'data.export', 'data.import', 'data.restore', 'data.deleteAll', 'history.download', 'diary.download', 'diary.clear', 'practice.fresh', 'paths.make', 'report.download', 'storage.shorten', 'system.clean', 'history.clear', 'memory.clear', 'practice.submit']);

export class Limits {
  private recent = new Map<string, number[]>(); private running = new Set<CallName>(); private now: () => number;
  constructor(now: () => number = Date.now) { this.now = now; }
  /** Returns what to tell the person when the call must wait, or null when it may run. Call `done` after it ran. */
  start(from: string, name: CallName): string | null {
    if (this.running.has(name)) return 'I am still busy with that. One moment.';
    const kind = group[name], most = PER_MINUTE[kind];
    if (most !== Infinity) {
      const now = this.now(), key = `${from}:${kind}`, list = (this.recent.get(key) ?? []).filter((t) => now - t < 60_000 && t <= now); this.recent.set(key, list);
      if (list.length >= most) { const wait = Math.max(1, Math.ceil((60_000 - (now - list[0]!)) / 1000)); return `That was a lot at once. Try again in ${wait === 1 ? 'a second' : `${wait} seconds`}.`; }
      list.push(now);
    }
    if (ONCE.has(name)) this.running.add(name); return null;
  }
  done(name: CallName): void { this.running.delete(name); }
}
