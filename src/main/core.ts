/** Builds the services once and connects them. This file wires; the rules live in src/features. */
import { app, Notification, powerMonitor } from 'electron';
import { freemem, totalmem } from 'node:os';
import { join } from 'node:path';
import { defaultSettings, settingsSchema } from '../shared/contract.ts';
import type { BubbleButton, ChatMessage, Settings, SpeechTiming, VoiceTarget } from '../shared/types.ts';
import { ModelRouter } from '../ai/router.ts';
import { ollama, online } from '../ai/providers/http.ts';
import { Downloader, localModels } from '../ai/local-models.ts';
import { dailyBackup, openDatabase, transaction, type Db, type Row } from '../storage/database.ts';
import { ReminderService } from '../features/reminders/service.ts';
import { NoteService } from '../features/notes/service.ts';
import { MemoryService } from '../features/memory/service.ts';
import { DocumentService } from '../features/documents/service.ts';
import { CoachService } from '../features/coach/service.ts';
import { ConversationService } from '../features/conversation/service.ts';
import { HistoryService } from '../features/history/service.ts';
import { CareService, nudgeLine, welcomeBack, type CareRequest, type Nudge } from '../features/care/service.ts';
import { FocusService, type FocusRequest } from '../features/focus/service.ts';
import { HabitService, type Offer } from '../features/memory/habits.ts';
import { ArchiveService } from '../features/memory/archive.ts';
import { ReportService } from '../features/report/service.ts';
import { AFTER, ROUND } from '../features/care/calm.ts';
import { Vault } from './security/vault.ts';
import { BuiltinModel } from './helpers.ts';
import { VoiceService } from './voice.ts';
import { Pet } from './pet.ts';
import { log } from './log.ts';
import { readable } from '../shared/errors.ts';
import { chosen, lookNow, thing } from '../shared/looks.ts';
import { mended } from '../speech/turns.ts';
import { desktopShortcut, speechModels, startAtLogin } from './platform.ts';
import type { Windows } from './windows.ts';

export class Core {
  readonly folder = app.getPath('userData'); readonly db: Db; readonly damaged: string | null; settings: Settings;
  readonly vault: Vault; readonly builtin = new BuiltinModel(() => this.settings.alwaysReady); readonly care: CareService; readonly router: ModelRouter; readonly downloads: Downloader; readonly notes: NoteService; readonly memory: MemoryService; readonly documents: DocumentService; readonly reminders: ReminderService; readonly coach: CoachService; readonly chat: ConversationService; readonly voice: VoiceService; readonly pet: Pet; readonly history: HistoryService; readonly focus: FocusService; readonly archive: ArchiveService; readonly habits: HabitService; readonly reports: ReportService;
  /** The newest spoken answer, so a lesson can be judged with its real timing. */
  heard: { text: string; timing: SpeechTiming } | null = null; private housekeeping: ReturnType<typeof setInterval>;

  constructor(windows: Windows, openPanel: (page: 'chat') => void) {
    this.openPanel = openPanel;
    const opened = openDatabase(this.folder), { emit } = windows; this.db = opened.db; this.damaged = opened.damaged; this.settings = this.readSettings(); const settings = () => this.settings;
    this.vault = new Vault(this.folder);
    this.router = new ModelRouter({ settings, key: () => this.vault.get(), builtin: (path) => this.builtin.provider(path), ollama: (m) => ollama(m), online: (s, key) => online({ base: s.onlineBaseUrl, model: s.onlineModel, key, noCollection: s.onlineNoCollection, onRequest: () => this.countRequest() }), modelPath: (id) => this.model(id) });
    this.downloads = new Downloader(join(this.folder, 'models'), (p) => { emit('engine.download', p); if (p.state === 'done') this.update({ localModel: p.id, mode: 'local', localEngine: 'builtin' }); });
    this.notes = new NoteService(this.db); this.memory = new MemoryService(this.db); this.history = new HistoryService(this.db); this.care = new CareService(this.history); this.archive = new ArchiveService(this.db); this.habits = new HabitService(this.db); this.reports = new ReportService(this.db); this.focus = new FocusService((s) => this.focusOver(s.kind, s.minutes, s.on)); this.documents = new DocumentService(this.db); this.coach = new CoachService(this.db, this.router, this.documents);
    this.voice = new VoiceService({ models: speechModels(), settings, emit: (name, data) => { emit(name, data); if (name === 'voice.state') this.pet.config(); if (name === 'voice.level') this.pet.loud = data as number; if (name === 'voice.problem') this.pet.say(data as string); }, heard: (text, timing, target) => void this.onHeard(text, timing, target), interrupted: () => this.chat.stop(), unclear: (times) => this.unclear(times) });
    this.pet = new Pet(windows, settings, () => this.voice.state); this.pet.behaviour.onCatch = () => { if (!this.focus.session) this.chirp('happy'); };
    this.reminders = new ReminderService(this.db, (due, missed) => {
      emit('data.changed', 'reminders'); const began = Date.now();
      // Let a sentence finish, but never hold a reminder back for more than 30 seconds.
      const show = () => { if ((this.voice.state === 'speaking' || this.voice.state === 'thinking') && Date.now() - began < 30_000) { setTimeout(show, 500); return; }
        const open = due.filter((d) => { try { return this.reminders.get(d.id).state === 'due'; } catch { return false; } }); if (!open.length) return; this.pet.alert(open); this.effect(open.every((r) => r.message === 'Your time is up') ? 'timer' : 'ring'); log('info', 'reminder-shown', { count: open.length, missed, lateMs: Date.now() - open[0]!.dueAt });
        if (Notification.isSupported()) for (const r of open.slice(0, 3)) { const n = new Notification({ title: missed ? 'You missed this' : `${this.settings.petName} has a reminder`, body: r.message, silent: Boolean(this.focus.session) }); n.on('click', () => { if (!this.pet.visible) this.pet.toggle(); }); n.show(); }
        // During a focus session or a meeting it shows the reminder without a sound.
        if (!this.focus.session) this.voice.say(`${missed ? 'While I was away, you had' : 'Reminder'}: ${open.map((r) => r.message).slice(0, 3).join('. ')}.`, true); };
      show();
    });
    this.chat = new ConversationService({ db: this.db, reminders: this.reminders, notes: this.notes, memory: this.memory, router: this.router, settings, out: {
      message: (m) => { emit('chat.message', m); if (m.role === 'assistant') { this.lastTalk = Date.now(); this.pet.behaviour.company(); this.pet.say(m.text, answers(m)); const c = m.card?.type; if (c === 'reminder' || c === 'note' || c === 'todo') { this.pet.react('note', 2.5); this.effect(c); } else if (c === 'problem') this.pet.react('confused', 3); } },
      focus: (r) => this.focusSaid(r), adjust: (change) => { this.update(change); },
      partial: (text) => { emit('chat.partial', { text }); this.pet.say(text); }, idle: () => { this.pet.busy = false; emit('chat.idle', null); this.voice.idle(); }, changed: (kind) => emit('data.changed', kind), speak: (text, last) => this.voice.say(text, last),
      practice: (topic, interview) => void this.startPractice(topic, interview),
      come: () => this.pet.come('pointer') ?? 'Coming!', perform: (mood, thing) => { this.pet.perform(mood, thing); this.effect(thing ?? mood); }, effect: (name) => this.effect(name), face: (mood) => this.pet.react(mood, 3), feeling: () => this.pet.behaviour.feeling, rename: (petName) => { this.update({ petName }); },
      care: (r) => this.careSaid(r), breathe: (minutes) => this.breathe(minutes), mistake: (turn) => this.coach.ownMistake(turn), failed: (e) => log('error', 'answer-failed', { name: (e as Error)?.name, code: (e as { code?: string })?.code ?? '' }) } });
    this.pet.busy = false; this.housekeeping = setInterval(() => this.tidy(), 6 * 3_600_000);
    this.emit = emit;
  }
  private emit: Windows['emit']; private openPanel: (page: 'chat') => void; private lastTalk = 0; private lastIdea = Date.now(); private lastOffer: Offer | null = null; private offer: { key: Offer; until: number; yes: string[] } | null = null; private taps = 0; private lastPlay = 0; private chatter: ReturnType<typeof setInterval> | null = null; private carer: ReturnType<typeof setInterval> | null = null; private breath: ReturnType<typeof setTimeout> | null = null; private nudges = 0; private startedOn = ''; private started = 0; private sending = 0;

  /** A tap always gets a reaction and the Talk and Type buttons. It never opens a window, except to finish the first welcome. */
  tapped(): void {
    if (!this.settings.onboarded) { this.pet.react('wave', 3); this.openPanel('chat'); return; }
    if (this.voice.state === 'speaking') { this.chat.stop(); this.voice.hush(); this.voice.idle(); }
    if (this.breath) { this.endBreathing(); return; } this.getReady();
    const { mood, line } = this.pet.tap(); this.pet.say(line, [], 3); this.chirp(mood === 'grumpy' ? 'grumpy' : mood === 'yawn' ? 'sleepy' : 'happy');
    // A burst of taps is one entry in the history, not twenty.
    if (++this.taps >= 5 && Date.now() - this.lastPlay > 600_000) { this.lastPlay = Date.now(); this.taps = 0; this.history.add('play', 'Played together', 'Lots of tickles'); this.emit('data.changed', 'history'); }
  }
  /** A click on the ball. The otter comes to it and listens there. */
  async microphone(): Promise<void> {
    if (this.voice.state !== 'off') return this.voice.stop();
    this.accepted('talk'); const no = this.pet.come('ball'); if (no) this.pet.say(`${no} I can hear you from here.`); try { await this.voice.start('chat'); } catch (error) { this.pet.say(readable(error)); }
  }
  stroked(): void { this.pet.stroke(); this.chirp('happy'); }
  private chirp(kind: 'happy' | 'grumpy' | 'sleepy'): void { if (!this.settings.quiet && this.settings.sounds && this.voice.state === 'off') this.emit('audio.chirp', kind); }

  /** The own sound and effect of a thing, a trick or something saved. While it listens, it makes no sound, because it would hear itself. */
  effect(name: string): void { this.emit('pet.effect', { name, sound: this.settings.sounds && !this.settings.quiet && !this.focus.session && this.voice.state !== 'listening' }); }

  /** Now and then it starts a conversation itself, about something real. Never often, never in quiet or calm mode, never while the user is away. */
  idea(now = Date.now()): { key: Offer; text: string; buttons: BubbleButton[] } | null {
    const next = this.reminders.list().find((r) => r.state === 'scheduled' && r.dueAt - now < 90 * 60_000), open = this.notes.todos().filter((t) => !t.done), choices: { key: Offer; text: string; buttons: BubbleButton[] }[] = [];
    if (next) choices.push({ key: 'reminders', text: `Coming up at ${new Date(next.dueAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: ${next.message}.`, buttons: [{ label: 'See reminders', do: 'open', value: 'notes' }] });
    if (open.length) choices.push({ key: 'todos', text: open.length === 1 ? `One thing is left on your list: ${open[0]!.text}.` : `${open.length} things are on your list. First one: ${open[0]!.text}.`, buttons: [{ label: 'See my list', do: 'open', value: 'notes' }] });
    const learn = this.chat.reviews.waiting(now); if (learn) choices.push({ key: 'review', text: learn === 1 ? 'One thing you learned is ready to come back. Quick check?' : `${learn} things you learned are ready to come back. Quick check?`, buttons: [{ label: 'Quiz me', do: 'send', value: 'quiz me' }] });
    if (new Date(now).getHours() >= 17 && !this.db.prepare('SELECT 1 FROM checkins WHERE at>=?').get(new Date(now).setHours(0, 0, 0, 0))) choices.push({ key: 'reflect', text: 'Shall we look back on your day for a minute?', buttons: [{ label: 'Okay', do: 'send', value: 'Let’s look back on my day' }] });
    choices.push({ key: 'chat', text: 'Shall we chat for two minutes? I like hearing about your day.', buttons: [{ label: 'Talk', do: 'talk' }, { label: 'Type', do: 'type' }] }, { key: 'quiz', text: 'Quick game? I say a wrong sentence, and you fix it.', buttons: [{ label: 'Play', do: 'send', value: 'quiz me' }] }, { key: 'word', text: 'I know a nice new word. Want to hear it?', buttons: [{ label: 'Tell me', do: 'send', value: 'word of the day' }] });
    return this.habits.choose(choices, this.lastOffer);
  }
  /** They used something it had just suggested, so that suggestion was welcome. */
  accepted(what: string): void { const o = this.offer; if (!o || Date.now() > o.until || !o.yes.includes(what)) return; this.offer = null; this.habits.took(o.key); this.emit('data.changed', 'memory'); }
  private maybeChat(): void {
    const now = Date.now(), s = this.settings; if (!s.onboarded || s.quiet || s.activity === 'calm' || this.voice.state !== 'off' || !this.pet.quietNow || !this.pet.visible || this.pet.mind.focused || this.breath || powerMonitor.getSystemIdleTime() > 120 || now - this.lastTalk < 40 * 60_000 || now - this.lastIdea < 50 * 60_000 || this.focus.session) return;
    // Only a few times a day, and silently: a bubble can be ignored, a sound cannot.
    const day = new Date(now).toDateString(); if (day !== this.startedOn) { this.startedOn = day; this.started = 0; } if (this.started >= s.starts) return;
    const i = this.idea(now); if (!i) return; this.lastIdea = now; this.started++; this.lastOffer = i.key; if (s.useMemory) { this.habits.offered(i.key); this.offer = { key: i.key, until: now + 90_000, yes: i.buttons.map((b) => (b.do === 'send' || b.do === 'open' ? `${b.do}:${b.value}` : b.do)) }; } this.pet.react('wave', 2.5); this.pet.say(i.text, i.buttons);
  }

  /** Looks after the person at the desk. Runs twice a minute, which costs nothing. */
  look(now = Date.now(), idle = powerMonitor.getSystemIdleTime()): void {
    const s = this.settings, hold = !s.onboarded || s.quiet || this.voice.state !== 'off' || Boolean(this.breath) || Boolean(this.focus.session) || !this.pet.free, m = this.care.tick(now, idle, s, hold, idle < 2); this.focus.check(now);
    this.pet.mind = { focused: m.focused, battery: powerMonitor.isOnBatteryPower() };
    if (m.back !== null) { this.emit('data.changed', 'care'); if (!hold && m.back >= 10) { this.lastIdea = now; this.pet.react('wave', 3); this.pet.say(welcomeBack(m.back, this.nudges++)); } } else if (m.nudge) this.nudge(m.nudge, now);
  }
  private nudge(n: Nudge, now: number): void {
    const buttons: Record<Nudge, BubbleButton[]> = { water: [{ label: 'I drank', do: 'care', value: 'water' }, { label: 'Later', do: 'care', value: 'later' }], move: [{ label: 'I moved', do: 'care', value: 'move' }, { label: 'Later', do: 'care', value: 'later' }], both: [{ label: 'Did both', do: 'care', value: 'both' }, { label: 'Later', do: 'care', value: 'later' }], eyes: [], late: [{ label: 'Breathe with me', do: 'care', value: 'calm' }, { label: 'Soon', do: 'care', value: 'later' }] };
    this.lastIdea = now; this.pet.react(({ water: 'drink', move: 'stretch', both: 'stretch', eyes: 'curious', late: 'yawn' } as const)[n], 12); this.pet.say(nudgeLine(n, this.care.today(now, this.settings).sitting, this.nudges++), buttons[n], n === 'eyes' ? 22 : 60); log('info', 'care-nudge', { kind: n });
  }
  /** An answer to a nudge, or the same thing from the menu. */
  careDone(what: 'water' | 'move' | 'both' | 'later' | 'calm' | 'stop' | 'keep'): void {
    if (what === 'keep') { this.pet.say('Okay, same as before.', [], 3); return; }
    if (what === 'calm') return this.breathe(1); if (what === 'stop') return this.endBreathing();
    if (what === 'later') { const often = this.care.later(); if (often) { const m = Math.min(240, this.settings[often] * 2), words = m % 60 ? `${m} minutes` : m === 60 ? 'hour' : `${m / 60} hours`; this.pet.say('I think I ask too often. Shall I ask less?', [{ label: `Every ${words}`, do: 'send', value: `remind me to ${often === 'water' ? 'drink water' : 'move'} every ${words}` }, { label: 'Turn it off', do: 'send', value: `stop reminding me to ${often === 'water' ? 'drink water' : 'move'}` }, { label: 'Keep it', do: 'care', value: 'keep' }]); return; } this.pet.say('Okay, I’ll ask again in a bit.', [], 3); return; }
    if (what !== 'water') this.care.moved(); let line = 'Lovely! Your body says thank you.'; if (what !== 'move') { const n = this.care.drank(), goal = this.settings.waterGoal; line = n === goal ? `That’s ${n}! You reached today’s goal.` : `Cheers! ${n} of ${goal} today.`; this.pet.react(n === goal ? 'celebrate' : 'drink', 4); } else this.pet.react('happy', 3);
    this.pet.say(line, [], 4); this.emit('data.changed', 'care'); this.emit('data.changed', 'history');
  }
  private careSaid(r: CareRequest): string {
    const s = this.settings; if (r.do === 'today') { const t = this.care.today(Date.now(), s); return `Today you had ${t.water} of ${t.goal} glasses of water and ${t.breaks} ${t.breaks === 1 ? 'break' : 'breaks'}. ${t.sitting < 2 ? 'You just had a break.' : `You’ve been at the desk for ${t.sitting} minutes.`}`; }
    if (r.do === 'set') { this.update({ [r.what]: r.minutes }); const name = { water: 'drink water', move: 'get up and move', eyes: 'rest your eyes' }[r.what]; return r.minutes ? `Done! I’ll remind you to ${name} every ${r.minutes % 60 ? `${r.minutes} minutes` : r.minutes === 60 ? 'hour' : `${r.minutes / 60} hours`} while you’re here.` : `Okay, I won’t remind you to ${name} any more.`; }
    this.emit('data.changed', 'care'); if (r.do === 'moved') { this.care.moved(); this.pet.react('stretch', 4); return 'Great! Your back and your eyes needed that.'; }
    const n = this.care.drank(); this.pet.react('drink', 4); return n >= s.waterGoal ? `Cheers! That’s ${n} today, and your goal is done.` : `Cheers! That’s ${n} of ${s.waterGoal} today.`;
  }

  /** Starts or ends a focus session or a quiet time. The otter keeps still and silent until it is over. */
  private focusSaid(r: FocusRequest): string {
    const left = (n: number) => (n >= 60 && n % 60 === 0 ? (n === 60 ? 'an hour' : `${n / 60} hours`) : n === 1 ? 'one minute' : `${n} minutes`), open = this.focus.session;
    if (r.do === 'left') return open ? `${left(this.focus.left())[0]!.toUpperCase()}${left(this.focus.left()).slice(1)} left.` : 'No timer is running. Say “focus for 25 minutes” to start one.';
    if (r.do === 'end') { const s = this.focus.end(); this.hush(false); if (s?.kind === 'focus') { const done = s.minutes - Math.max(0, Math.floor((s.until - Date.now()) / 60_000)); if (done >= 5) this.focused(done, s.on); return done >= 5 ? `Well done. That was ${left(done)} of focus.` : 'Okay, focus is over.'; } return s ? 'I’m back! How did it go?' : 'I’m here, and free to talk.'; }
    this.focus.start(r.do, r.minutes, r.do === 'focus' ? r.on : ''); setTimeout(() => { if (this.focus.session) this.hush(true); }, 6000);
    return r.do === 'focus' ? `Okay, ${left(r.minutes)}${r.on ? ` for ${r.on}` : ''}. I’ll stay quiet, and tell you when it is time for a break.` : `Okay, not a sound for ${left(r.minutes)}. Say “you can talk” to end it sooner.`;
  }
  private hush(on: boolean): void { this.pet.hushed = on; if (on && this.voice.state === 'off') this.pet.say(''); }
  private focused(minutes: number, on: string): void { this.history.add('focus', 'Focus session', `${minutes} minutes${on ? `: ${on}` : ''}`); this.emit('data.changed', 'history'); this.emit('data.changed', 'progress'); }
  private focusOver(kind: 'focus' | 'hush', minutes: number, on: string): void {
    this.hush(false); if (kind === 'hush') return; this.focused(minutes, on); this.pet.react('proud', 5); this.pet.say(`${minutes} minutes done! Stand up, look far away and breathe.`, [{ label: 'Breathe with me', do: 'care', value: 'calm' }, { label: 'One more', do: 'send', value: `focus for ${minutes} minutes${on ? ` on ${on}` : ''}` }], 60); this.chirp('happy');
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
  /** Reads a longer text aloud, such as an example answer. */
  read(text: string): void { const s = this.settings; if (s.quiet || !s.speakReplies) throw new Error('Turn on “Speak replies” and turn off quiet mode to hear me.'); this.voice.hush(); this.voice.say(text, true); }

  begin(): void {
    this.carer = setInterval(() => this.look(), 30_000); this.look();
    this.chatter = setInterval(() => this.maybeChat(), 60_000);
    this.reminders.start(); this.tidy(); desktopShortcut(this.settings.desktopShortcut); if (this.settings.onboarded) startAtLogin(this.settings.startAtLogin);
    // Voice and AI load when the user turns to the otter, not at start, so an idle otter stays light.
    if (this.settings.onboarded) setTimeout(() => { if (this.settings.alwaysReady) this.warm(); const f = this.reminders.followUp(); if (f) this.chat.say(`How did it go: ${f.message.replace(/^./, (c) => c.toLowerCase()).replace(/\bmy\b/gi, 'your')}?`, null, false); }, 4000);
  }
  /** The user is about to talk or type, so get ready while they reach for it. */
  getReady(): void { if (this.settings.onboarded && !this.settings.quiet) this.warm(); }
  private warm(): void { if (freemem() < 1.5e9) { log('info', 'warm-skipped', { freeMb: Math.round(freemem() / 1e6) }); return; } this.voice.warm(); this.warmModel(); }
  private warmModel(): void { const m = this.settings.mode === 'local' && this.settings.localEngine === 'builtin' ? this.model(this.settings.localModel) : null; if (m) void this.builtin.warm(m.path).catch((e: Error) => log('warn', 'warm-failed', { message: e.message })); }

  async send(text: string): Promise<void> { this.accepted(`send:${text}`); this.endBreathing(false); this.voice.hush(); this.sending++; this.pet.busy = true; this.pet.config(); try { await this.chat.handle(text); } finally { if (--this.sending === 0) { this.pet.busy = false; this.pet.config(); } } }
  private async onHeard(text: string, timing: SpeechTiming, target: VoiceTarget): Promise<void> {
    this.heard = { text, timing };
    if (target === 'lesson') return;
    try { if (target === 'practice') await this.submitPractice(text, timing); else { /* What was just said out loud replaces an unfinished answer. */ this.chat.stop(); await this.send(mended(text, this.settings.petName)); } } catch (error) { const message = readable(error); log('error', 'turn-failed', { name: (error as Error).name }); this.emit('voice.problem', message); this.pet.busy = false; this.voice.idle(); }
  }
  async submitPractice(text: string, timing: SpeechTiming | null) {
    this.pet.busy = true; this.pet.config();
    try { const f = await this.coach.submit(text, timing); this.pet.busy = false; this.emit('practice.feedback', f); this.emit('data.changed', 'progress'); const good = f.points.filter((p) => p.covered).length >= f.points.length * 0.7; this.pet.react(good ? 'celebrate' : 'encourage', 3.5); this.pet.say(f.strength); this.voice.say(`${f.strength}${f.fixes[0] ? ` One thing to try: ${f.fixes[0].title.toLowerCase()}.` : ''}`, true); return f; } finally { this.pet.busy = false; this.pet.config(); }
  }
  private async startPractice(topic: string, interview: boolean): Promise<void> { try { await this.coach.start(topic, interview ? 'interview' : 'explain'); this.emit('data.changed', 'progress'); } catch (error) { this.emit('voice.problem', readable(error)); } }

  /** An empty id means "choose for me": the best model already on this laptop that fits its memory. */
  model(id: string): { path: string; basic: boolean; label: string } | null {
    const installed = localModels(join(this.folder, 'models')).filter((m) => m.installed); const chosen = installed.find((m) => m.id === id); if (chosen) return chosen;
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
    // Saved first and used after, so what is on screen is always what is stored.
    const before = this.settings, after = settingsSchema.parse({ ...before, ...change }), put = this.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
    transaction(this.db, () => { for (const k of Object.keys(change) as (keyof Settings)[]) put.run(k, JSON.stringify(after[k])); }); this.settings = after;
    // A key belongs to one service. It must never be sent to a different address.
    if (before.onlineBaseUrl !== this.settings.onlineBaseUrl) this.vault.clear();
    if (this.settings.onboarded && (before.startAtLogin !== this.settings.startAtLogin || !before.onboarded)) startAtLogin(this.settings.startAtLogin);
    if (before.desktopShortcut !== this.settings.desktopShortcut) desktopShortcut(this.settings.desktopShortcut);
    // What was just put on, or the new look, shows itself. A toy is shown when it starts to play with it.
    if (before.look !== after.look) this.effect(`look.${after.look}`); else { const look = lookNow(after.look), was = look ? chosen(before, look) : [], added = look ? chosen(after, look).filter((id) => !was.includes(id) && thing(id)?.kind !== 'toy') : []; if (added.length === 1) this.effect(added[0]!); }
    if (this.settings.mode === 'online' || this.settings.localEngine === 'ollama') this.builtin.stop(); else if (before.mode !== this.settings.mode || before.localEngine !== this.settings.localEngine || before.localModel !== this.settings.localModel) this.warmModel();
    if (this.settings.quiet && !before.quiet) this.voice.hush(); if (this.settings.alwaysReady && !before.alwaysReady) this.warm(); if (this.settings.onboarded && !before.onboarded) { this.warm(); this.pet.react('happy', 3); }
    this.emit('settings', this.settings); this.pet.config(); return this.settings;
  }

  private today = () => new Date().toISOString().slice(0, 10); // OpenRouter resets its free limit at midnight UTC.
  private countRequest(): void { this.db.prepare('INSERT INTO usage (day, requests) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET requests=requests+1').run(this.today()); }
  usage(): { today: number; limit: number } { return { today: (this.db.prepare('SELECT requests FROM usage WHERE day=?').get(this.today()) as Row | undefined)?.requests ?? 0, limit: 50 }; }
  /** Daily upkeep. Each part stands alone, so a full disk that stops the backup does not stop the cleaning up. */
  private tidy(): void {
    const part = (name: string, work: () => void) => { try { work(); } catch (error) { log('error', 'tidy-failed', { part: name, message: (error as Error).message }); } };
    part('backup', () => dailyBackup(this.db, this.folder)); part('memory', () => this.memory.fade());
    part('shorten', () => { const made = this.archive.tidy(this.settings); if (made) { log('info', 'chats-shortened', { messages: made }); this.emit('data.changed', 'chat'); } });
    part('old', () => { if (!this.settings.keepDays) return; const old = Date.now() - this.settings.keepDays * 86_400_000; this.history.prune(old); this.archive.prune(old); this.db.prepare('DELETE FROM messages WHERE at < ?').run(old); });
  }
  close(): void { this.focus.end(); clearInterval(this.housekeeping); if (this.carer) clearInterval(this.carer); if (this.breath) clearTimeout(this.breath); if (this.chatter) clearInterval(this.chatter); this.reminders.stop(); this.chat.stop(); this.downloads.pause(); this.voice.shutdown(); this.builtin.stop(); this.pet.stop(); this.db.close(); }
}

/** The same choices the chat page offers, as buttons beside the otter. */
function answers(m: ChatMessage): BubbleButton[] {
  const c = m.card; if (!c) return [];
  if (c.type === 'choice') return (c.options ?? []).map((o) => ({ label: o, do: 'send', value: o })); if (c.type === 'practice') return [{ label: 'Open the brief', do: 'open', value: 'practice' }]; if (c.type === 'report') return [{ label: 'See the full report', do: 'open', value: 'progress' }];
  if (c.type === 'problem') return c.action === 'settings' ? [{ label: 'Open Settings', do: 'open', value: 'settings' }] : []; return [{ label: 'Undo', do: 'undo' }];
}
