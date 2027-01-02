/** Builds the services once and connects them. This file wires; the rules live in src/features. */
import { app, clipboard, nativeTheme, Notification, powerMonitor } from 'electron';
import { totalmem } from 'node:os';
import { join } from 'node:path';
import { defaultSettings, settingsSchema } from '../shared/contract.ts';
import type { BubbleButton, ChatMessage, FocusState, Settings, Job, SpeechTiming, StyleId, VoiceTarget, PetMood } from '../shared/types.ts';
import { ModelRouter } from '../ai/router.ts';
import { ollama, online, server } from '../ai/providers/http.ts';
import { Downloader, localModels } from '../ai/local-models.ts';
import { dailyBackup, openDatabase, transaction, type Db, type Row } from '../storage/database.ts';
import { ReminderService } from '../features/reminders/service.ts';
import { NoteService } from '../features/notes/service.ts';
import { MemoryService } from '../features/memory/service.ts';
import { DocumentService } from '../features/documents/service.ts';
import { CoachService } from '../features/coach/service.ts';
import type { Page } from '../features/conversation/service.ts';
import { ConversationService } from '../features/conversation/service.ts';
import { HistoryService } from '../features/history/service.ts';
import { CareService, nudgeLine, welcomeBack, type CareRequest, type Nudge } from '../features/care/service.ts';
import { FEELS, type Murmur } from '../shared/sounds.ts';
import { FocusService, type FocusRequest } from '../features/focus/service.ts';
import { DiaryService } from '../features/pet/diary.ts';
import { lasted } from '../shared/files.ts';
import { lively, one } from '../shared/words.ts';
import { TopicService } from '../features/coach/topics.ts';
import { PathService } from '../features/coach/paths.ts';
import type { Command } from '../features/conversation/commands.ts';
import { AnswerCache } from '../ai/cache.ts';
import { parseAbout } from '../features/memory/about.ts';
import { InsightService } from '../features/insight/service.ts';
import { HabitService, type Offer } from '../features/memory/habits.ts';
import { ArchiveService } from '../features/memory/archive.ts';
import { ReportService } from '../features/report/service.ts';
import { AFTER, ROUND } from '../features/care/calm.ts';
import { Vault } from './security/vault.ts';
import { BuiltinModel } from './helpers.ts';
import { Meter, trim } from './power.ts';
import { GrowthService } from '../features/growth/bond.ts';
import { VoiceService } from './voice.ts';
import { Pet } from './pet.ts';
import { log } from './log.ts';
import { readable } from '../shared/errors.ts';
import { chosen, lookNow, thing } from '../shared/looks.ts';
import { mended } from '../speech/turns.ts';
import { stayAwake } from './awake.ts';
import { awakeFor, clock, type AwakeChoice } from '../shared/awake.ts';
import { fix, unfit } from '../features/writing/fix.ts';
import { choices, hungriest, jobTitle, ran } from '../features/jobs/programs.ts';
import { Jobs, running } from './jobs.ts';
import { freeMemory, Health, roomNow } from './health.ts';
import { askMicrophone, desktopShortcut, isMac, speechModels, startAtLogin } from './platform.ts';
import { Overheard } from '../features/conversation/overheard.ts';
import type { Windows } from './windows.ts';

export class Core {
  readonly folder = app.getPath('userData'); readonly db: Db; readonly damaged: string | null; settings: Settings;
  readonly paths: PathService; readonly vault: Vault; readonly answers: AnswerCache; readonly builtin = new BuiltinModel(() => this.settings.alwaysReady && !this.saving, () => this.aiRest); readonly care: CareService; readonly router: ModelRouter; readonly downloads: Downloader; readonly notes: NoteService; readonly memory: MemoryService; readonly documents: DocumentService; readonly reminders: ReminderService; readonly coach: CoachService; readonly chat: ConversationService; readonly voice: VoiceService; readonly pet: Pet; readonly history: HistoryService; readonly focus: FocusService; readonly archive: ArchiveService; readonly habits: HabitService; readonly reports: ReportService; readonly diary: DiaryService; readonly insights: InsightService; readonly topics: TopicService;
  readonly growth: GrowthService; readonly meter = new Meter(); readonly jobs: Jobs; private health = new Health();
  /** The newest spoken answer, so a lesson can be judged with its real timing. */
  heard: { text: string; timing: SpeechTiming } | null = null; private housekeeping: ReturnType<typeof setInterval>;

  private windows: Windows;
  constructor(windows: Windows, openPanel: (page: Page) => void) {
    this.windows = windows;
    this.openPanel = openPanel;
    const opened = openDatabase(this.folder), { emit } = windows; this.db = opened.db; this.damaged = opened.damaged; this.settings = this.readSettings(); const settings = () => this.settings;
    this.vault = new Vault(this.folder);
    this.router = new ModelRouter({ settings, key: () => this.vault.get(), builtin: (path) => this.builtin.provider(path), ollama: (m) => ollama(m, undefined, this.aiRest), server: (base, m) => server(base, m, this.aiRest), online: (s, key) => online({ base: s.onlineBaseUrl, model: s.onlineModel, key, noCollection: s.onlineNoCollection, onRequest: () => this.countRequest() }), modelPath: (id) => this.model(id) });
    this.downloads = new Downloader(join(this.folder, 'models'), (p) => { emit('engine.download', p); if (p.state === 'done') this.update({ localModel: p.id, mode: 'local', localEngine: 'builtin' }); });
    this.notes = new NoteService(this.db); this.memory = new MemoryService(this.db); this.history = new HistoryService(this.db); this.growth = new GrowthService(this.db); this.care = new CareService(this.history, { pace: (w) => (this.settings.useMemory ? this.growth.pace(w) : 1), answered: (w, yes) => { if (this.settings.useMemory) { this.growth.answered(w, yes); this.emit('data.changed', 'growth'); } } }); this.archive = new ArchiveService(this.db); this.habits = new HabitService(this.db); this.reports = new ReportService(this.db); this.diary = new DiaryService(this.db); this.insights = new InsightService(this.db); this.paths = new PathService(this.db, this.router); this.topics = new TopicService(this.db, this.router); this.answers = new AnswerCache(this.db); nativeTheme.themeSource = this.settings.theme; this.focus = new FocusService((s) => this.focusOver(s.kind, s.minutes, s.on)); this.documents = new DocumentService(this.db); this.coach = new CoachService(this.db, this.router, this.documents);
    this.voice = new VoiceService({ models: speechModels(), settings, allowed: askMicrophone, emit: (name, data) => { emit(name, data); if (name === 'voice.state') { this.pet.config(); this.tellCall((data as { state: string }).state); } if (name === 'voice.level') this.pet.loud = data as number; if (name === 'voice.problem') this.pet.say(data as string); }, heard: (text, timing, target) => void this.onHeard(text, timing, target), interrupted: () => this.chat.stop(), unclear: (times) => this.unclear(times), along: (on) => this.along(on), paused: (seconds) => this.nod(seconds), hushed: () => this.calls });
    this.pet = new Pet(windows, settings, () => this.voice.state); this.pet.onDeed = (mood, side, toy) => this.diary.saw(mood, side, toy); this.pet.behaviour.onCatch = () => { if (!this.focus.session) this.chirp('happy'); }; this.pet.onCall = () => { if (this.calls) this.voice.hush(); }; this.jobs = new Jobs(this.db, (job, seen) => this.jobOver(job, seen));
    this.reminders = new ReminderService(this.db, (due, missed) => {
      emit('data.changed', 'reminders'); const began = Date.now();
      // Let a sentence finish, but never hold a reminder back for more than 30 seconds.
      const show = () => { if ((this.voice.state === 'speaking' || this.voice.state === 'thinking') && Date.now() - began < 30_000) { setTimeout(show, 500); return; }
        const open = due.filter((d) => { try { return this.reminders.get(d.id).state === 'due'; } catch { return false; } }); if (!open.length) return; this.pet.alert(open); this.effect(open.every((r) => r.message === 'Your time is up') ? 'timer' : 'ring'); log('info', 'reminder-shown', { count: open.length, missed, lateMs: Date.now() - open[0]!.dueAt });
        if (this.shy) this.notice('You have a reminder'); else for (const r of open.slice(0, 3)) this.notice(missed ? 'You missed this' : `${this.settings.petName} has a reminder`, r.message);
        // During a focus session, a call or a presentation it shows the reminder without a sound.
        if (!this.still) this.voice.say(`${missed ? 'While I was away, you had' : 'Reminder'}: ${open.map((r) => r.message).slice(0, 3).join('. ')}.`, true); };
      show();
    }, () => Date.now(), { minutes: () => this.settings.headsUp, show: (soon, minutes, must) => {
      // It waits for a quiet moment, but not for long. Behind the lock screen nobody would see it.
      const talking = this.voice.state === 'speaking' || this.voice.state === 'thinking'; if (this.pet.locked || (!must && (talking || (this.pet.visible && !this.pet.free)))) return false;
      const what = soon.map((r) => r.message).slice(0, 3).join(', '), when = `${minutes} minute${minutes === 1 ? '' : 's'}`, line = one([`In ${when}: ${what}. Get ready!`, `Almost time! ${what}, in ${when}.`, `Heads-up: ${what}, in ${when}.`], this.nudges++);
      // Others may be looking. The reminder itself comes later, with everything it says.
      if (this.pet.shown) { this.notice('You have a reminder soon'); return true; }
      this.pet.react('ready', 4); this.pet.say(line, [{ label: 'I’m ready', do: 'care', value: 'ready' }, ...(this.settings.headsUp < 30 ? [{ label: 'Tell me earlier', do: 'care' as const, value: 'earlier' }] : [])], 60); this.effect('ring'); log('info', 'heads-up-shown', { count: soon.length, minutes });
      if (this.shy) this.notice('You have a reminder soon'); else this.notice(`In ${when}`, what);
      if (!this.still) this.voice.say(line, true); return true;
    } });
    this.chat = new ConversationService({ db: this.db, reminders: this.reminders, notes: this.notes, memory: this.memory, router: this.router, settings, out: {
      message: (m) => { emit('chat.message', m); if (m.role === 'assistant') { this.lastTalk = Date.now(); this.pet.behaviour.company(); const b = above(m.text, this.reading); this.pet.say(b.text, b.text && !this.reading ? [...answers(m), ...(b.cut ? [{ label: 'Read all', do: 'open' as const, value: 'chat' }] : [])] : []); const c = m.card?.type; if (c === 'reminder' || c === 'note' || c === 'todo') { this.pet.react('note', 2.5); this.effect(c); } else if (c === 'problem') this.pet.react('confused', 3); } },
      focus: (r) => this.focusSaid(r), adjust: (change) => { this.update(change); },
      partial: (text) => { emit('chat.partial', { text }); this.pet.say(above(text, this.reading).text); }, idle: () => { this.pet.busy = false; emit('chat.idle', null); this.voice.idle(); }, changed: (kind) => emit('data.changed', kind), speak: (text, last) => this.voice.say(text, last),
      listen: (on) => { const now = this.voice.state !== 'off' && this.voice.target === 'along'; if (on) void this.voice.start('along').catch((e) => this.emit('voice.problem', readable(e))); else if (now) this.voice.stop(); return now; },
      practice: (topic, interview) => void this.startPractice(topic, interview),
      run: (c) => this.run(c), path: async (topic, interview) => { const p = await this.paths.make(topic, interview ? 'interview' : 'explain'); emit('data.changed', 'progress'); return p; }, session: () => this.coach.session(), cleared: () => emit('data.changed', 'chat'), come: () => this.pet.come('pointer') ?? 'Coming!', open: (page) => this.openPanel(page), topic: (t) => { try { this.topics.add(t, 'explain'); } catch { /* It is there already. */ } emit('data.changed', 'progress'); }, diary: () => { const { sums } = this.diary.list(0, { from: new Date().setHours(0, 0, 0, 0) }), l = sums.filter((x) => x.seconds >= 20).slice(0, 4).map((x) => `${x.what[0]!.toLowerCase()}${x.what.slice(1)} for ${lasted(x.seconds)}`); return l.length ? `Busy day! I ${l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]}. You can see all of it under History.` : 'Not much yet. I only just woke up!'; }, perform: (mood, thing) => this.act(mood, thing), effect: (name) => this.effect(name), face: (mood, kind) => { if (mood === 'celebrate') this.pet.cheer(kind ?? 'news', kind === 'list' ? 6 : 4); else { this.pet.react(mood, 3); const noise = FEELS[mood]; if (noise && !this.settings.speakReplies) this.chirp(noise); } }, feeling: () => this.pet.behaviour.feeling, rename: (petName) => { this.update({ petName }); },
      care: (r) => this.careSaid(r), breathe: (minutes) => this.breathe(minutes), mistake: (turn) => this.coach.ownMistake(turn), failed: (e) => log('error', 'answer-failed', { name: (e as Error)?.name, code: (e as { code?: string })?.code ?? '' }) } });
    this.pet.busy = false; this.housekeeping = setInterval(() => this.tidy(), 6 * 3_600_000);
    this.emit = emit;
  }
  private emit: Windows['emit']; private openPanel: (page: Page) => void; private lastTalk = 0; private lastIdea = Date.now(); private lastOffer: Offer | null = null; private offer: { key: Offer; until: number; yes: string[] } | null = null; private taps = 0; private lastPlay = 0; private chatter: ReturnType<typeof setInterval> | null = null; private carer: ReturnType<typeof setInterval> | null = null; private breath: ReturnType<typeof setTimeout> | null = null; private nudges = 0; private startedOn = ''; private started = 0; private sending = 0;

  /** Another program uses the microphone, most likely for a call. */
  private get calls(): boolean { return this.settings.quietCalls && this.pet.inCall; }
  /** Other people may see the screen, so a notice of the system says no details. */
  private get shy(): boolean { return this.pet.shown || this.calls; }
  /** Not a sound now: a focus session, a call or a presentation. */
  private get still(): boolean { return Boolean(this.focus.session) || this.shy; }
  private notice(title: string, body = ''): void { if (!Notification.isSupported()) return; const n = new Notification({ title, body, silent: this.still }); n.on('click', () => { if (!this.pet.visible) this.pet.toggle(); }); n.show(); }
  /** News that must not be missed, such as a job that ended. The notice comes at once. The words wait until someone is there to read them, but not longer than they are true. */
  private tell(line: string, o: { title: string; plain: string; mood: PetMood; still?: () => boolean; hours?: number }): void {
    const until = Date.now() + (o.hours ?? 24) * 3_600_000; this.notice(o.title, this.shy ? o.plain : line); if (!this.still) { this.effect('ring'); if (this.voice.state === 'off') this.voice.say(line, true); }
    const show = () => { if (Date.now() > until || o.still?.() === false) return; if (!this.pet.free || this.pet.shown || powerMonitor.getSystemIdleTime() > 60) { this.waiting = setTimeout(show, 3000); return; } this.pet.react(o.mood, 4); this.pet.say(line, [], 45); }; show();
  }
  private waiting: ReturnType<typeof setTimeout> | null = null;
  /** Said once in each call, or it would look broken that no voice answers. */
  private toldCall = 0;
  private tellCall(state: string): void { if (state !== 'listening' || !this.calls || this.voice.target === 'along' || Date.now() - this.toldCall < 3_600_000) return; this.toldCall = Date.now(); this.pet.say('Another program uses the microphone, so I’ll answer in writing.', [], 6); }

  /** Corrects what they copied in any app. Nothing opens, and the app they write in keeps the keyboard. */
  private fixing: AbortController | null = null; private better = ''; private fixed = '';
  async fixCopied(): Promise<void> {
    if (!this.settings.onboarded) return this.openPanel('chat'); this.fixing?.abort(); const c = (this.fixing = new AbortController()), show = (title: string, seconds: number) => this.pet.present({ type: 'say', title }, seconds);
    // Password managers mark what nobody else should read.
    const secret = (await Promise.all(['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore', 'org.nspasteboard.ConcealedType'].map((f) => clipboard.has(`electron application/osclipboard;format="${f}"`)))).some(Boolean), text = secret ? '' : await clipboard.readText(); if (c.signal.aborted) return; const why = secret ? 'That was copied as a secret, so I did not read it.' : unfit(text); if (why) return show(why, 7);
    const wait = setTimeout(() => show('Let me read that…', 20), 400); let r; try { r = await fix(text, this.router, AbortSignal.any([c.signal, AbortSignal.timeout(15_000)])); } finally { clearTimeout(wait); } if (c.signal.aborted) return;
    if (r.text.trim() === text.trim()) return show(r.rules ? 'I found no common mistakes. Nice!' : 'That is correct already. Nice!', 7);
    this.better = r.text; this.pet.present({ type: 'fix', title: r.text.trim(), detail: r.changes.slice(0, 3).map((x) => `“${x.said}” → “${x.better}”. ${x.why}`).join('\n') || 'I made the wording a little smoother.', buttons: [{ label: 'Copy it', do: 'care', value: 'copy' }] }, 90);
    // Pressed twice for the same text is still one mistake. Only the few wrong words are kept, never the text.
    if (text === this.fixed) return; this.fixed = text; const put = this.db.prepare("INSERT INTO corrections (said, better, why, origin, at, context) VALUES (?,?,?,?,?,'writing')"); for (const x of r.changes) put.run(x.said, x.better, x.why, x.from, Date.now()); this.emit('data.changed', 'progress'); log('info', 'text-fixed', { changes: r.changes.length, rules: r.rules });
  }

  /** What was asked for in plain words and needs the computer. Rules decided on it, never a model. */
  private async run(c: Command): Promise<{ say: string; options?: string[] } | null> {
    if (c.do === 'watch') {
      const all = await this.programs(), key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), hit = c.name ? all.find((j) => key(jobTitle(j)) === key(c.name)) ?? all.find((j) => ` ${key(jobTitle(j))} `.includes(` ${key(c.name)} `)) : undefined;
      if (hit) { if (!this.jobs.watched.some((j) => j.pid === hit.pid)) this.jobs.watch(hit); return { say: `Okay! I’ll tell you when ${jobTitle(hit)} ends.` }; }
      if (!c.sure) return null; const names = [...new Set(all.map(jobTitle))].slice(0, 5); return { say: c.name ? `I can’t see “${c.name}” running. Is it one of these?` : 'Sure! Which one do you mean?', options: names.map((n) => `Tell me when ${n} is done`) };
    }
    if (c.do === 'fix') { setTimeout(() => void this.fixCopied().catch((e: Error) => { log('warn', 'text-fix', { message: e.message }); this.pet.say(readable(e)); }), 1200); return { say: 'Reading what you copied. The answer comes up above my head.' }; }
    if (c.do === 'hide') { setTimeout(() => { if (this.pet.visible) this.pet.toggle(); }, 3000); return { say: `Okay, I’ll hide. Click my icon ${isMac ? 'at the top of your screen' : 'near the clock'}, or say “show yourself”, and I’m back.` }; }
    if (c.do === 'show') { this.pet.show(); return { say: this.pet.come('pointer') ?? 'Here I am!' }; }
    if (c.do === 'mic') { this.voice.stop(); return { say: 'The microphone is off. Click my ball when you want to talk.' }; }
    if (c.do === 'focus') return { say: this.focusSaid({ do: 'focus', minutes: c.minutes, on: '' }) }; if (c.do === 'unfocus') return { say: this.focusSaid({ do: 'end' }) };
    if (c.do === 'ai') {
      if ((this.settings.mode === 'online') === (c.where === 'online')) return { say: c.where === 'online' ? 'I use the online AI already.' : 'I use the AI on this computer already. Nothing leaves it.' };
      // Going online needs a consent and a key that were given in Settings. Words in a chat never replace those.
      const s = await this.router.status(c.where); if (!s.ok) { this.openPanel('settings'); return { say: `That one is not ready yet. ${s.problem ?? ''} I opened Settings for you.`.replace(/ {2,}/g, ' ') }; }
      this.update({ mode: c.where }); return { say: c.where === 'online' ? `Okay, I use ${s.label} online now. What we write goes to that service.` : `Okay, back to ${s.label} on this computer. Nothing leaves it.` };
    }
    if (c.do === 'status') {
      if (c.what === 'battery') { const n = await this.windows.battery().catch(() => null); return { say: n === null ? 'I can’t read the battery here.' : `The battery is at ${n}%${powerMonitor.isOnBatteryPower() ? ', and no charger is connected.' : ', and it is plugged in.'}` }; }
      if (c.what === 'disk') { const free = roomNow().disk / 1e9; if (!Number.isFinite(free)) return { say: 'I can’t read the disk here.' }; return { say: `${Math.round(free)} GB of the disk are free.${free < 5 ? ' That is little. Empty the bin, or delete big files.' : ''}` }; }
      const top = await running().then((all) => hungriest(all, process.pid), () => null), free = freeMemory() / 1e9; return { say: `${free.toFixed(1)} of ${Math.round(totalmem() / 1e9)} GB of memory are free.${top ? ` ${top.name} uses the most, about ${(top.memory / 1e9).toFixed(1)} GB.` : ''}${free < 1.5 ? ' That is little, so close what you don’t need.' : ''}` };
    }
    return null;
  }
  /** A small sign that it still listens, while they stop to think in a longer story. Only seen, never heard, so it cannot cut anyone off. */
  private nodded = 0;
  private nod(seconds: number): void { if (seconds < 5 || Date.now() - this.nodded < 12_000) return; this.nodded = Date.now(); this.pet.react('listen', 3); this.pet.say(['Mm-hm…', 'I’m with you…', 'Go on…'][Math.floor(Date.now() / 1000) % 3]!, [], 2); }

  /** What runs now and could be waited for. Asked only when someone wants to choose. */
  async programs(): Promise<Job[]> { return choices(await running(), process.pid); }
  watch(job: Job): void {
    if (this.jobs.watched.some((j) => j.pid === job.pid)) { this.jobs.unwatch(job.pid); this.pet.say(`Okay, I stopped watching ${jobTitle(job)}.`, [], 5); return; }
    try { this.jobs.watch(job); this.pet.react('ready', 3); this.pet.say(`Okay! I’ll tell you when ${jobTitle(job)} ends.`, [], 6); } catch (error) { this.pet.say(readable(error)); }
  }
  private jobOver(job: Job, seen: boolean): void {
    const name = jobTitle(job), long = ran(Date.now() - job.started); log('info', 'job-over', { seen }); this.history.add('reminder', 'A program ended', seen ? `${name}, after ${long}` : `${name}, while I was closed`); this.emit('data.changed', 'history');
    this.tell(seen ? `${name} has ended after ${long}. Have a look at how it went.` : `${name} ended while I was closed. Have a look at how it went.`, { title: 'A program has ended', plain: '', mood: 'happy' });
  }

  /** Twice a minute: is there still room for a long job? */
  private room(now: number): void {
    const what = this.health.look(roomNow(), now); if (!what) return; this.health.told(what, now); log('warn', 'low-room', { what });
    if (what === 'disk') { this.tell('Your disk is almost full. Less than 5 GB is left, and a long job could stop. Empty the bin, or delete big files you don’t need.', { title: 'The disk is almost full', plain: '', mood: 'confused' }); return; }
    // It gives back its own memory first.
    if (!this.pet.busy) this.builtin.release();
    void running().then((all) => hungriest(all, process.pid), () => null).then((top) => this.tell(`The computer is almost out of memory, and a long job could stop. ${top && top.memory > 1e9 ? `${top.name} uses the most, about ${(top.memory / 1e9).toFixed(1)} GB. ` : ''}Close what you don’t need.`, { title: 'Memory is almost full', plain: '', mood: 'confused', hours: 0.2 }));
  }
  /** While No sleep holds the computer awake, an empty battery is what ends a job. */
  private async charge(): Promise<void> {
    if (!powerMonitor.isOnBatteryPower()) { this.health.drained(100, true); return; } if (!this.settings.keepAwake) return;
    const level = await this.windows.battery(); if (level === null) return; const step = this.health.drained(level, false); if (step === null) return; this.health.warned(step); log('info', 'battery-low', { level });
    this.tell(`Only ${level}% battery left, and No sleep is on. Plug in the charger, so your job doesn’t stop.`, { title: 'Plug in the charger', plain: `${level}% battery left`, mood: 'confused', still: () => powerMonitor.isOnBatteryPower(), hours: 1 });
  }

  /** A tap always gets a reaction and the Talk and Type buttons. It never opens a window, except to finish the first welcome. */
  tapped(): void {
    if (!this.settings.onboarded) { this.pet.react('wave', 3); this.openPanel('chat'); return; }
    if (this.voice.state === 'speaking') { this.chat.stop(); this.voice.hush(); this.voice.idle(); }
    if (this.breath) { this.endBreathing(); return; } this.getReady();
    const { mood, line } = this.pet.tap(); if (!this.pet.telling) this.pet.say(line, [], 4); this.chirp(FEELS[mood] ?? 'happy');
    // A burst of taps is one entry in the history, not twenty.
    if (++this.taps >= 5 && Date.now() - this.lastPlay > 600_000) { this.lastPlay = Date.now(); this.taps = 0; this.history.add('play', 'Played together', 'Lots of tickles'); this.emit('data.changed', 'history'); }
  }
  /** A click on the ball. The otter comes to it and listens there. */
  async microphone(): Promise<void> {
    if (this.voice.state !== 'off') return this.voice.stop();
    this.accepted('talk'); const no = this.pet.come('ball'); if (no) this.pet.say(`${no} I can hear you from here.`); try { await this.voice.start('chat'); } catch (error) { this.pet.say(readable(error)); }
  }
  /** Whatever they ask for or stroke it for, it does more often from now on. */
  private enjoyed(what: string): void { if (this.settings.useMemory && this.growth.enjoyed(what)) this.grown(); }
  private grown(): void { this.pet.behaviour.favour = this.settings.useMemory ? this.growth.favour() : {}; this.pet.behaviour.bond = this.growth.level; this.emit('data.changed', 'growth'); }
  /** Once a minute: did something bring them closer? */
  private grow(): void {
    try { const up = this.growth.count(), quiet = this.settings.quiet || this.voice.state !== 'off' || this.still || !this.pet.free; if (!up) return; this.grown(); log('info', 'grew', { friendship: this.growth.level }); if (quiet) return; this.pet.cheer('growth', 6); this.effect('festive.confetti'); this.pet.say(`We are ${up.name.toLowerCase()} now! ${up.gives}.`, [{ label: 'Show me', do: 'open', value: 'progress' }]); } catch (error) { log('warn', 'grow', { message: (error as Error).message }); }
  }
  /** Fewer pictures and big moves, and nothing loaded ahead of time. */
  get saving(): boolean { return this.settings.saver === 'on' || (this.settings.saver === 'auto' && powerMonitor.isOnBatteryPower()); }
  private stroking = { at: 0, what: '' };
  stroked(): void { const mood = this.pet.behaviour.mood, what = this.pet.behaviour.thing ?? mood; /* One long stroke counts once. */ if (Date.now() - this.stroking.at > 60_000 && mood !== 'love') { this.stroking = { at: Date.now(), what }; this.enjoyed(what); } this.pet.stroke(); this.chirp('love'); }
  /** At most one noise in two seconds, so a long stroke is not a long squeak. */
  private lastChirp = 0;
  private chirp(kind: Murmur): void { if (Date.now() - this.lastChirp > 2000 && !this.settings.quiet && !this.shy && this.settings.sounds && this.voice.state === 'off') { this.lastChirp = Date.now(); this.emit('audio.chirp', kind); } }

  /** The own sound and effect of a thing, a trick or something saved. While it listens, it makes no sound, because it would hear itself. */
  /** A to-do is done. The last one on the list is worth more. */
  finished(): void { this.pet.cheer(this.notes.todos().some((t) => !t.done) ? 'todo' : 'list', this.notes.todos().some((t) => !t.done) ? 4 : 6); }
  /** Does a trick or plays with a toy, with its sound, because someone asked for it. */
  act(mood: PetMood, thing?: string): void { this.enjoyed(thing ?? mood); this.pet.perform(mood, thing); this.effect(thing ?? mood); }
  effect(name: string): void { this.emit('pet.effect', { name, sound: this.settings.sounds && !this.settings.quiet && !this.still && this.voice.state !== 'listening' }); }

  /** Now and then it starts a conversation itself, about something real. Never often, never in quiet or calm mode, never while the user is away. */
  /** The open question it already offered to go on with, so it does not ask twice. */
  private askedAgain = '';
  idea(now = Date.now()): { key: Offer; text: string; buttons: BubbleButton[] } | null {
    const next = this.reminders.list().find((r) => r.state === 'scheduled' && r.dueAt - now < 90 * 60_000), open = this.notes.todos().filter((t) => !t.done), choices: { key: Offer; text: string; buttons: BubbleButton[] }[] = [];
    if (next) choices.push({ key: 'reminders', text: `Coming up at ${new Date(next.dueAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: ${next.message}.`, buttons: [{ label: 'See reminders', do: 'open', value: 'notes' }] });
    if (open.length) choices.push({ key: 'todos', text: open.length === 1 ? `One thing is left on your list: ${open[0]!.text}.` : `${open.length} things are on your list. First one: ${open[0]!.text}.`, buttons: [{ label: 'See my list', do: 'open', value: 'notes' }] });
    const learn = this.chat.reviews.waiting(now); if (learn) choices.push({ key: 'review', text: learn === 1 ? 'One thing you learned is ready to come back. Quick check?' : `${learn} things you learned are ready to come back. Quick check?`, buttons: [{ label: 'Quiz me', do: 'send', value: 'quiz me' }] });
    if (new Date(now).getHours() >= 17 && !this.db.prepare('SELECT 1 FROM checkins WHERE at>=?').get(new Date(now).setHours(0, 0, 0, 0))) choices.push({ key: 'reflect', text: 'Shall we look back on your day for a minute?', buttons: [{ label: 'Okay', do: 'send', value: 'Let’s look back on my day' }] });
    if (this.settings.useMemory) {
      const again = this.habits.again(now)[0], usual = this.habits.routine(now); if (again) choices.push({ key: 'repeat', text: `${again.text}. Shall I make it repeat?`, buttons: [{ label: 'Yes, repeat it', do: 'send', value: again.say }] });
      if (usual) choices.push({ key: 'routine', text: usual.text, buttons: [usual.say === 'practice' ? { label: usual.label, do: 'open', value: 'practice' } : { label: usual.label, do: 'send', value: usual.say === 'focus' ? `focus for ${this.settings.focusMinutes} minutes` : usual.say }] });
    }
    const open1 = this.chat.openThread(); if (open1 && open1 !== this.askedAgain) { this.askedAgain = open1; return { key: 'chat', text: `We were in the middle of something: ${above(open1, false).text}`, buttons: [{ label: 'Go on', do: 'send', value: 'Let’s continue where we left off' }] }; }
    choices.push({ key: 'chat', text: 'Shall we chat for two minutes? I like hearing about your day.', buttons: [{ label: 'Talk', do: 'talk' }, { label: 'Type', do: 'type' }] }, { key: 'quiz', text: 'Quick game? I say a wrong sentence, and you fix it.', buttons: [{ label: 'Play', do: 'send', value: 'quiz me' }] }, { key: 'word', text: 'I know a nice new word. Want to hear it?', buttons: [{ label: 'Tell me', do: 'send', value: 'word of the day' }] });
    return this.habits.choose(choices, this.lastOffer);
  }
  /** They used something it had just suggested, so that suggestion was welcome. */
  accepted(what: string): void { const o = this.offer; if (!o || Date.now() > o.until || !o.yes.includes(what)) return; this.offer = null; this.habits.took(o.key); this.emit('data.changed', 'memory'); }
  private maybeChat(): void {
    const now = Date.now(), s = this.settings; if (!s.onboarded || s.quiet || s.activity === 'calm' || s.activity === 'sleepy' || this.voice.state !== 'off' || !this.pet.quietNow || !this.pet.visible || this.pet.mind.focused || this.breath || powerMonitor.getSystemIdleTime() > 120 || now - this.lastTalk < 40 * 60_000 || now - this.lastIdea < 50 * 60_000 || this.still) return;
    // Only a few times a day, and silently: a bubble can be ignored, a sound cannot.
    const day = new Date(now).toDateString(); if (day !== this.startedOn) { this.startedOn = day; this.started = 0; } if (this.started >= s.starts) return;
    const i = this.idea(now); if (!i) return; this.lastIdea = now; this.started++; this.lastOffer = i.key; if (s.useMemory) { this.habits.offered(i.key); this.offer = { key: i.key, until: now + 90_000, yes: i.buttons.map((b) => (b.do === 'send' || b.do === 'open' ? `${b.do}:${b.value}` : b.do)) }; } this.pet.react('wave', 2.5); this.pet.say(i.text, i.buttons);
  }

  /** Looks after the person at the desk. Runs twice a minute, which costs nothing. */
  look(now = Date.now(), idle = powerMonitor.getSystemIdleTime()): void {
    const s = this.settings, hold = !s.onboarded || s.quiet || this.voice.state !== 'off' || Boolean(this.breath) || this.still || !this.pet.free, m = this.care.tick(now, idle, s, hold, idle < 2); this.focus.check(now);
    this.pet.mind = { focused: m.focused, battery: this.saving }; this.pet.save(this.saving); this.meter.sample(now);
    if (s.keepAwake && s.awakeUntil && now >= s.awakeUntil) { this.update({ keepAwake: false }); if (!hold) this.pet.say('No sleep is over. The screen can sleep again.', [], 8); } this.room(now); void this.charge().catch((e: Error) => log('warn', 'battery', { message: e.message }));
    if (m.back !== null) { this.emit('data.changed', 'care'); if (!hold && m.back >= 10) { this.lastIdea = now; if (this.growth.level >= 2 && !this.saving) this.pet.come('pointer'); else this.pet.react('wave', 3); this.pet.say(welcomeBack(m.back, this.nudges++)); } } else if (m.nudge) this.nudge(m.nudge, now);
  }
  private nudge(n: Nudge, now: number): void {
    const buttons: Record<Nudge, BubbleButton[]> = { water: [{ label: 'I drank', do: 'care', value: 'water' }, { label: 'Later', do: 'care', value: 'later' }], move: [{ label: 'I moved', do: 'care', value: 'move' }, { label: 'Later', do: 'care', value: 'later' }], both: [{ label: 'Did both', do: 'care', value: 'both' }, { label: 'Later', do: 'care', value: 'later' }], eyes: [], posture: [], hands: [], walk: [{ label: 'I went', do: 'care', value: 'walk' }, { label: 'Later', do: 'care', value: 'later' }], lunch: [{ label: 'I ate', do: 'care', value: 'lunch' }, { label: 'Soon', do: 'care', value: 'later' }], late: [{ label: 'Breathe with me', do: 'care', value: 'calm' }, { label: 'Soon', do: 'care', value: 'later' }] };
    this.lastIdea = now; this.pet.react(({ water: 'drink', move: 'stretch', both: 'stretch', eyes: 'curious', late: 'yawn', posture: 'proud', hands: 'stretch', walk: 'walk', lunch: 'eat' } as const)[n], 12); this.pet.say(nudgeLine(n, this.care.today(now, this.settings).sitting, this.nudges++), buttons[n], buttons[n].length ? 60 : 22); log('info', 'care-nudge', { kind: n });
  }
  /** An answer to a nudge, or the same thing from the menu. */
  careDone(what: 'water' | 'move' | 'both' | 'walk' | 'lunch' | 'later' | 'calm' | 'stop' | 'keep' | 'ready' | 'earlier' | 'show' | 'copy'): void {
    if (what === 'show') return this.pet.reveal(); if (what === 'copy') { if (!this.better) return; void clipboard.writeText(this.better).then(() => `Copied. Paste it with ${isMac ? 'Cmd' : 'Ctrl'}+V.`, () => 'I could not copy it. Please try again.').then((title) => this.pet.present({ type: 'say', title }, 4)); return; }
    if (what === 'earlier') { const next = ({ 0: 10, 5: 10, 10: 15, 15: 30, 30: 30 } as const)[this.settings.headsUp]; this.update({ headsUp: next }); this.pet.say(`Good to know! From now on I’ll tell you ${next} minutes before.`, [], 5); return; }
    if (what === 'ready') { this.pet.react('happy', 2); this.pet.say(one(['Great! I’ll ring when it’s time.', 'Perfect. I’ll call you when it’s time.', 'You’ve got this!'], this.nudges++), [], 4); return; }
    if (what === 'lunch') { this.care.ate(); this.pet.react('eat', 5); this.pet.say('Good! I’m having fish.', [], 5); this.emit('data.changed', 'care'); this.emit('data.changed', 'history'); return; }
    if (what === 'keep') { this.pet.say('Okay, same as before.', [], 3); return; }
    if (what === 'calm') return this.breathe(1); if (what === 'stop') return this.endBreathing();
    if (what === 'later') { const often = this.care.later(); if (often) { const m = Math.min(240, this.settings[often] * 2), words = m % 60 ? `${m} minutes` : m === 60 ? 'hour' : `${m / 60} hours`; this.pet.say('I think I ask too often. Shall I ask less?', [{ label: `Every ${words}`, do: 'send', value: `remind me to ${often === 'water' ? 'drink water' : 'move'} every ${words}` }, { label: 'Turn it off', do: 'send', value: `stop reminding me to ${often === 'water' ? 'drink water' : 'move'}` }, { label: 'Keep it', do: 'care', value: 'keep' }]); return; } this.pet.say('Okay, I’ll ask again in a bit.', [], 3); return; }
    if (what !== 'water') this.care.moved(what === 'walk' ? 'A walk outside' : ''); let line = what === 'walk' ? 'Fresh air! I can smell it from here.' : 'Lovely! Your body says thank you.'; if (what === 'water' || what === 'both') { const n = this.care.drank(), goal = this.settings.waterGoal; line = n === goal ? `That’s ${n}! You reached today’s goal.` : `Cheers! ${n} of ${goal} today.`; if (n === goal) this.pet.cheer('water', 5); else this.pet.react('drink', 4); } else this.pet.react('happy', 3);
    this.pet.say(line, [], 4); this.emit('data.changed', 'care'); this.emit('data.changed', 'history');
  }
  private careSaid(r: CareRequest): string {
    const s = this.settings; if (r.do === 'today') { const t = this.care.today(Date.now(), s); return `Today you had ${t.water} of ${t.goal} glasses of water and ${t.breaks} ${t.breaks === 1 ? 'break' : 'breaks'}. ${t.sitting < 2 ? 'You just had a break.' : `You’ve been at the desk for ${t.sitting} minutes.`}`; }
    if (r.do === 'set') { this.update({ [r.what]: r.minutes }); const name = { water: 'drink water', move: 'get up and move', eyes: 'rest your eyes', posture: 'check your posture', hands: 'stretch your hands', walk: 'go for a short walk' }[r.what]; return r.minutes ? `Done! I’ll remind you to ${name} every ${r.minutes % 60 ? `${r.minutes} minutes` : r.minutes === 60 ? 'hour' : `${r.minutes / 60} hours`} while you’re here.` : `Okay, I won’t remind you to ${name} any more.`; }
    this.emit('data.changed', 'care'); if (r.do === 'moved') { this.care.moved(); this.pet.react('stretch', 4); return 'Great! Your back and your eyes needed that.'; }
    const n = this.care.drank(); if (n === s.waterGoal) this.pet.cheer('water', 5); else this.pet.react('drink', 4); return n >= s.waterGoal ? `Cheers! That’s ${n} today, and your goal is done.` : `Cheers! That’s ${n} of ${s.waterGoal} today.`;
  }

  /** The chat page is open in the window. */
  chatShown = false;
  /** They are reading the chat itself, so the otter does not repeat long answers above its head. */
  private get reading(): boolean { const w = this.windows.panel; return this.chatShown && w !== null && !w.isDestroyed() && w.isVisible() && !w.isMinimized() && w.isFocused(); }
  focusState(): FocusState { const s = this.focus.session; return { until: s?.until ?? null, quiet: s?.kind === 'hush', on: s?.on ?? '', today: this.history.focused(new Date().setHours(0, 0, 0, 0)), minutes: this.settings.focusMinutes }; }
  /** From the Focus button. It starts with the same minutes next time. */
  focusStart(minutes: number): FocusState { if (this.focus.session) return this.focusState(); if (minutes !== this.settings.focusMinutes) this.update({ focusMinutes: minutes }); this.pet.say(this.focusSaid({ do: 'focus', minutes, on: '' })); this.pet.react('ready', 4); return this.focusState(); }
  focusStop(): FocusState { if (this.focus.session) this.pet.say(this.focusSaid({ do: 'end' })); return this.focusState(); }
  /** Starts or ends a focus session or a quiet time. The otter keeps still and silent until it is over. */
  private focusSaid(r: FocusRequest): string {
    const left = (n: number) => (n >= 60 && n % 60 === 0 ? (n === 60 ? 'an hour' : `${n / 60} hours`) : n === 1 ? 'one minute' : `${n} minutes`), open = this.focus.session;
    if (r.do === 'left') return open ? `${left(this.focus.left())[0]!.toUpperCase()}${left(this.focus.left()).slice(1)} left.` : 'No timer is running. Say “focus for 25 minutes” to start one.';
    if (r.do === 'end') { const s = this.focus.end(); this.hush(false); this.emit('focus.state', this.focusState()); if (s?.kind === 'focus') { const done = s.minutes - Math.max(0, Math.floor((s.until - Date.now()) / 60_000)); if (done >= 5) this.focused(done, s.on); return done >= 5 ? `Well done. That was ${left(done)} of focus.` : 'Okay, focus is over.'; } return s ? 'I’m back! How did it go?' : 'I’m here, and free to talk.'; }
    this.focus.start(r.do, r.minutes, r.do === 'focus' ? r.on : ''); this.emit('focus.state', this.focusState()); setTimeout(() => { if (this.focus.session) this.hush(true); }, 6000);
    return r.do === 'focus' ? `Okay, ${left(r.minutes)}${r.on ? ` for ${r.on}` : ''}. I’ll stay quiet, and tell you when it is time for a break.` : `Okay, not a sound for ${left(r.minutes)}. Say “you can talk” to end it sooner.`;
  }
  private hush(on: boolean): void { this.pet.hushed = on; if (on && this.voice.state === 'off') this.pet.say(''); }
  private focused(minutes: number, on: string): void { this.history.add('focus', 'Focus session', `${minutes} minutes${on ? `: ${on}` : ''}`); this.emit('focus.state', this.focusState()); this.emit('data.changed', 'history'); this.emit('data.changed', 'progress'); }
  private focusOver(kind: 'focus' | 'hush', minutes: number, on: string): void {
    this.hush(false); if (kind === 'hush') return void this.emit('focus.state', this.focusState()); this.focused(minutes, on); this.pet.cheer('focus', 6); this.pet.say(`${minutes} minutes done! Stand up, look far away and breathe.`, [{ label: 'Breathe with me', do: 'care', value: 'calm' }, { label: 'One more', do: 'send', value: `focus for ${minutes} minutes${on ? ` on ${on}` : ''}` }], 60); this.chirp('happy');
  }

  /** Breathes together with the user. The otter's tummy, the words and the timing are one guide. */
  breathe(minutes: number): void {
    this.endBreathing(false); this.pet.show(); const steps = Array.from({ length: Math.round((minutes * 60) / ROUND.reduce((n, r) => n + r.seconds, 0)) }, () => ROUND).flat(), aloud = this.voice.state === 'off' && this.settings.speakReplies && !this.settings.quiet; let i = 0;
    const step = () => {
      const b = steps[i]; if (!b) { this.endBreathing(false); const line = AFTER[this.nudges++ % AFTER.length]!; this.pet.react('love', 4); this.pet.say(line); if (aloud) this.voice.say(line, true); this.history.add('care', 'Took a calm moment', minutes === 1 ? 'One minute of slow breathing' : `${minutes} minutes of slow breathing`); this.emit('data.changed', 'history'); return; }
      this.pet.react('breathe', b.seconds + 2, true); this.pet.say(b.say, [{ label: 'Stop', do: 'care', value: 'stop' }], b.seconds + 2); this.emit('pet.breath', { full: b.full, seconds: b.seconds });
      // Words only for the first round. After that, silence is calmer.
      if (aloud && i < ROUND.length) this.voice.say(b.say.replace('…', '.'), true); i++; this.breath = setTimeout(step, b.seconds * 1000);
    };
    this.breath = setTimeout(step, 1200);
  }
  private endBreathing(tell = true): void { if (!this.breath) return; clearTimeout(this.breath); this.breath = null; if (tell) { this.voice.hush(); this.pet.react('happy', 2); this.pet.say('Okay. Even a few breaths help.', [], 3); } }

  /** It heard a voice but not the words. Asking again beats answering a guess. */
  private unclear(times: number): void {
    const line = times === 1 ? 'Sorry, I didn’t catch that. Can you say it again?' : times === 2 ? 'Hmm, still not clear. Try a little slower, close to the microphone.' : 'It’s hard to hear you right now. You can type to me instead.';
    this.pet.react('confused', 3, true); this.pet.say(line, times > 1 ? [{ label: 'Type', do: 'type' }] : []); if (this.voice.state !== 'off') this.voice.say(line, true);
  }
  /** They asked to hear something, so silence needs a reason. */
  mayTalk(): void { if (this.calls) throw new Error('Another program uses the microphone, so I stay silent. You can change that under Settings, Otter.'); }
  /** Reads a longer text aloud, such as an example answer. */
  read(text: string): void { this.mayTalk(); const s = this.settings; if (s.quiet || !s.speakReplies) throw new Error('Turn on “Speak replies” and turn off quiet mode to hear me.'); this.voice.hush(); this.voice.say(text, true); }

  /** No sleep in the menu. It says what changes, because nothing else would show it. */
  keepAwake(choice: AwakeChoice): void { const next = awakeFor(choice); this.update(next); this.pet.say(next.keepAwake ? `I’ll keep the screen and computer awake${next.awakeUntil ? ` until ${clock(next.awakeUntil)}` : ''}.${powerMonitor.isOnBatteryPower() ? ' Plug in the charger, please.' : ' Just leave the lid open.'}` : 'Okay, the screen can sleep again.', [], 5); }
  begin(): void {
    if (this.settings.awakeUntil && Date.now() >= this.settings.awakeUntil) this.update({ keepAwake: false }); stayAwake(this.settings.keepAwake); void this.jobs.resume().catch((e: Error) => log('warn', 'jobs', { message: e.message }));
    this.carer = setInterval(() => this.look(), 30_000); this.look();
    this.chatter = setInterval(() => { this.maybeChat(); this.keepDiary(); this.grow(); }, 60_000); this.grown();
    lively(Math.random); this.reminders.start(); this.tidy(); desktopShortcut(this.settings.desktopShortcut); if (this.settings.onboarded) startAtLogin(this.settings.startAtLogin);
    // Voice and AI load when the user turns to the otter, not at start, so an idle otter stays light.
    if (this.settings.onboarded) setTimeout(() => { if (this.settings.alwaysReady && !this.saving) this.warm(); this.arrived(); const f = this.reminders.followUp(); if (f) this.chat.say(`How did it go: ${f.message.replace(/^./, (c) => c.toLowerCase()).replace(/\bmy\b/gi, 'your')}?`, null, false); }, 4000);
  }
  private keepDiary(): void { try { this.diary.save(); this.emit('data.changed', 'diary'); } catch (error) { log('warn', 'diary', { message: (error as Error).message }); } }
  /** The user is about to talk or type, so get ready while they reach for it. */
  /** On battery it waits for the first message, because loading a model costs more than anything else here. */
  getReady(): void { if (this.settings.onboarded && !this.settings.quiet && !this.saving) this.warm(); }
  private warm(): void { if (freeMemory() < 1.5e9) { log('info', 'warm-skipped', { freeMb: Math.round(freeMemory() / 1e6) }); return; } this.voice.warm(); if (this.settings.aiFirst || this.settings.alwaysReady) this.warmModel(); }
  /** Used only now and then, it leaves the memory sooner. */
  private get aiRest(): number { return this.settings.aiFirst ? 8 : 2; }
  /** Practice has begun. The model loads while they read the brief and speak, so its question about the answer comes at once. */
  thinkSoon(): void { if (freeMemory() > 1.5e9) this.warmModel(); }
  private warmModel(): void { const m = this.settings.mode === 'local' && this.settings.localEngine === 'builtin' ? this.model(this.settings.localModel) : null; if (m) void this.builtin.warm(m.path).catch((e: Error) => log('warn', 'warm-failed', { message: e.message })); }

  async send(text: string): Promise<void> { this.accepted(`send:${text}`); this.endBreathing(false); this.voice.hush(); this.sending++; this.pet.busy = true; this.pet.config(); try { await this.chat.handle(text); } finally { if (--this.sending === 0) { this.pet.busy = false; this.pet.config(); } } }
  private async onHeard(text: string, timing: SpeechTiming, target: VoiceTarget): Promise<void> {
    this.heard = { text, timing };
    if (target === 'lesson') return; if (target === 'along') return this.overheard.add(text);
    try { if (target === 'practice') await this.submitPractice(text, timing); else { /* What was just said out loud replaces an unfinished answer. */ this.chat.stop(); await this.send(mended(text, this.settings.petName)); } } catch (error) { const message = readable(error); log('error', 'turn-failed', { name: (error as Error).name }); this.emit('voice.problem', message); this.pet.busy = false; this.voice.idle(); }
  }
  private overheard = new Overheard();
  private along(on: boolean): void {
    this.windows.hearsComputer = on; if (on) { this.overheard.begin(Date.now()); this.pet.react('listen', 4); this.pet.say('I’m listening along with you. I only write down the words, and I never act on them.', [], 8); return; }
    const { text, minutes } = this.overheard.end(Date.now()); this.chat.heard(text, minutes);
  }
  async submitPractice(text: string, timing: SpeechTiming | null) {
    this.pet.busy = true; this.pet.config();
    try { const f = await this.coach.submit(text, timing); this.pet.busy = false; this.emit('practice.feedback', f); this.emit('data.changed', 'progress'); const good = f.points.filter((p) => p.covered).length >= f.points.length * 0.7; if (good) this.pet.cheer('practice', 6); else this.pet.react('encourage', 3.5); this.pet.say(f.strength); this.voice.say(`${f.strength}${f.fixes[0] ? ` One thing to try: ${f.fixes[0].title.toLowerCase()}.` : ''}`, true); return f; } finally { this.pet.busy = false; this.pet.config(); }
  }
  /** New ideas for a topic, from their own interests, projects and skills when there are any. */
  freshTopics(style: StyleId): Promise<string[]> { const { Interests: i = '', Projects: p = '', Skills: s = '' } = parseAbout(this.settings.about).fields; return this.topics.fresh(style, `${i};${p.split(';').map((x) => x.split(/[:(,–]/)[0]).join(';')};${s}`.split(/[;,]/).map((x) => x.trim().replace(/[.]+$/, '')).filter((x) => x.length > 2 && x.length < 50), this.router.allows('memory')); }
  private async startPractice(topic: string, interview: boolean): Promise<void> { try { const step = this.paths.step(topic); await this.coach.start(step?.title ?? topic, step?.style ?? (interview ? 'interview' : 'explain')); this.emit('data.changed', 'progress'); } catch (error) { this.emit('voice.problem', readable(error)); } }

  /** An empty id means "choose for me": the best model already on this laptop that fits its memory. */
  /** The first start after everything was brought in from another computer. */
  private arrived(): void { const r = this.db.prepare("SELECT value FROM settings WHERE key='arrived'").get(); if (!r) return; this.db.prepare("DELETE FROM settings WHERE key='arrived'").run(); this.pet.cheer('news', 4); this.chat.say(`I’m here, with everything we had before!${this.model(this.settings.localModel) || this.settings.mode === 'online' || this.settings.localEngine !== 'builtin' ? '' : ' Only the AI model is missing on this computer. Choose one under Settings, AI.'}`, null, false); }
  /** Model files the person added. Kept apart from the settings, because only the file window may add one. */
  get modelFiles(): string[] { try { const r = this.db.prepare("SELECT value FROM settings WHERE key='modelFiles'").get(), v: unknown = r ? JSON.parse(String(r.value)) : []; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } }
  set modelFiles(paths: string[]) { this.db.prepare("INSERT INTO settings (key, value) VALUES ('modelFiles',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify([...new Set(paths)].slice(-20))); }
  models() { return localModels(join(this.folder, 'models'), undefined, this.modelFiles); }
  model(id: string): { path: string; basic: boolean; label: string } | null {
    const installed = this.models().filter((m) => m.installed); const chosen = installed.find((m) => m.id === id); if (chosen) return chosen;
    return installed.filter((m) => m.bytes < totalmem() * 0.35).sort((a, b) => b.bytes - a.bytes)[0] ?? null;
  }

  private readSettings(): Settings {
    const saved: Record<string, unknown> = {}; for (const r of this.db.prepare('SELECT * FROM settings').all() as Row[]) try { saved[r.key] = JSON.parse(r.value); } catch { /* Falls back to the default below. */ }
    // Files from before the six looks also date from before its own voice. Voice 7 was the standard then, so it becomes the new standard once.
    if (saved.look === undefined && saved.voice === 7) saved.voice = defaultSettings.voice;
    // Before there were six looks, there was only a winter hat.
    if (saved.look === undefined && (saved.winter === 'on' || saved.winter === 'season')) saved.look = saved.winter === 'on' ? 'winter' : 'season';
    // One bad value must not reset all the others.
    const out: Record<string, unknown> = { ...defaultSettings }; for (const key of Object.keys(defaultSettings) as (keyof Settings)[]) { const r = settingsSchema.shape[key].safeParse(saved[key]); if (r.success) out[key] = r.data; } return out as unknown as Settings;
  }
  update(change: Partial<Settings>): Settings {
    // A time that was set for an earlier No sleep must not end this one.
    if (change.keepAwake !== undefined && change.awakeUntil === undefined) change = { ...change, awakeUntil: 0 };
    // Saved first and used after, so what is on screen is always what is stored.
    const before = this.settings, after = settingsSchema.parse({ ...before, ...change }), put = this.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
    transaction(this.db, () => { for (const k of Object.keys(change) as (keyof Settings)[]) put.run(k, JSON.stringify(after[k])); }); this.settings = after;
    // A key belongs to one service. It must never be sent to a different address.
    if (before.onlineBaseUrl !== this.settings.onlineBaseUrl) this.vault.clear();
    if (this.settings.onboarded && (before.startAtLogin !== this.settings.startAtLogin || !before.onboarded)) startAtLogin(this.settings.startAtLogin);
    if (before.saver !== after.saver) this.pet.save(this.saving); if (before.useMemory !== after.useMemory) this.grown();
    if (before.keepAwake !== after.keepAwake) { stayAwake(after.keepAwake); log('info', 'keep-awake', { on: after.keepAwake }); }
    if (before.room !== after.room) this.voice.patient();
    if (before.theme !== after.theme) nativeTheme.themeSource = after.theme;
    if (before.desktopShortcut !== this.settings.desktopShortcut) desktopShortcut(this.settings.desktopShortcut);
    // What was just put on, or the new look, shows itself. A toy is shown when it starts to play with it.
    if (before.look !== after.look) this.effect(`look.${after.look}`); else { const look = lookNow(after.look), was = look ? chosen(before, look) : [], added = look ? chosen(after, look).filter((id) => !was.includes(id) && thing(id)?.kind !== 'toy') : []; if (added.length === 1) this.effect(added[0]!); }
    if (this.settings.mode === 'online' || this.settings.localEngine !== 'builtin') this.builtin.stop(); else if (before.mode !== this.settings.mode || before.localEngine !== this.settings.localEngine || before.localModel !== this.settings.localModel) this.warmModel();
    if (this.settings.aiFirst !== before.aiFirst) { if (this.settings.aiFirst) this.getReady(); else this.builtin.release(); }
    if ((this.settings.quiet && !before.quiet) || (after.quietCalls && !before.quietCalls && this.calls)) this.voice.hush(); if (this.settings.alwaysReady && !before.alwaysReady) this.warm(); if (this.settings.onboarded && !before.onboarded) { this.warm(); this.pet.react('happy', 3); }
    this.emit('settings', this.settings); this.pet.config(); return this.settings;
  }

  private today = () => new Date().toISOString().slice(0, 10); // OpenRouter resets its free limit at midnight UTC.
  private countRequest(): void { this.db.prepare('INSERT INTO usage (day, requests) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET requests=requests+1').run(this.today()); }
  usage(): { today: number; limit: number } { return { today: (this.db.prepare('SELECT requests FROM usage WHERE day=?').get(this.today()) as Row | undefined)?.requests ?? 0, limit: 50 }; }
  /** Daily upkeep. Each part stands alone, so a full disk that stops the backup does not stop the cleaning up. */
  private tidy(): void {
    const part = (name: string, work: () => void) => { try { work(); } catch (error) { log('error', 'tidy-failed', { part: name, message: (error as Error).message }); } };
    part('backup', () => dailyBackup(this.db, this.folder)); part('memory', () => this.memory.fade()); part('answers', () => this.answers.tidy(this.settings.keepDays)); part('diary', () => this.diary.prune()); part('trim', () => trim(this.db));
    part('shorten', () => { const made = this.archive.tidy(this.settings); if (made) { log('info', 'chats-shortened', { messages: made }); this.emit('data.changed', 'chat'); } });
    part('old', () => { if (!this.settings.keepDays) return; const old = Date.now() - this.settings.keepDays * 86_400_000; this.history.prune(old); this.archive.prune(old); this.db.prepare('DELETE FROM messages WHERE at < ?').run(old); });
  }
  close(): void { this.pet.onDeed = null; try { this.diary.save(); } catch { /* Only a few minutes of its diary are lost. */ } this.focus.end(); this.jobs.stop(); this.fixing?.abort(); if (this.waiting) clearTimeout(this.waiting); clearInterval(this.housekeeping); if (this.carer) clearInterval(this.carer); if (this.breath) clearTimeout(this.breath); if (this.chatter) clearInterval(this.chatter); this.reminders.stop(); this.chat.stop(); this.downloads.pause(); this.voice.shutdown(); this.builtin.stop(); this.pet.stop(); this.db.close(); }
}

/** The same choices the chat page offers, as buttons beside the otter. */
/** What fits above its head. Long text belongs in the chat: there the bubble shows only the beginning, and nothing at all while the chat is being read. */
export function above(text: string, reading: boolean): { text: string; cut: boolean } {
  if (reading) return { text: text.length <= 60 && !text.includes('\n') ? text : '', cut: false }; if (text.length <= 180 && !text.includes('\n')) return { text, cut: false };
  const line = text.split('\n')[0]!, first = (/^.{20,170}?[.!?](?=\s|$)/.exec(line)?.[0] ?? (line.length <= 170 ? line : `${line.slice(0, 150).replace(/\s+\S*$/, '')}…`)).trim(); return { text: first, cut: first.length < text.length };
}
function answers(m: ChatMessage): BubbleButton[] {
  const c = m.card; if (!c) return [];
  if (c.type === 'choice') { const l = c.options ?? [], most = l.length > 5 ? 4 : 5; /* A long list belongs in the chat. */ return [...l.slice(0, most).map((o) => ({ label: o, do: 'send' as const, value: o })), ...(l.length > most ? [{ label: 'See all', do: 'open' as const, value: 'chat' }] : [])]; } if (c.type === 'practice') return [{ label: 'Open the brief', do: 'open', value: 'practice' }]; if (c.type === 'report') return [{ label: 'See the full report', do: 'open', value: 'progress' }];
  if (c.type === 'problem') return c.action === 'settings' ? [{ label: 'Open Settings', do: 'open', value: 'settings' }] : []; return [{ label: 'Undo', do: 'undo' }];
}
