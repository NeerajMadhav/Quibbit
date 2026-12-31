/** Answers every call a window can make. Input is checked against the contract before a handler runs. */
import { app, clipboard, dialog, ipcMain, shell } from 'electron';
import { statSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, freemem, release, totalmem } from 'node:os';
import { basename, extname, join } from 'node:path';
import { calls, defaultSettings, type CallInput, type CallName, type CallResult, type Events } from '../shared/contract.ts';
import { isModelFile } from '../ai/local-models.ts';
import { APPS, appName, here, ollamaModels, onlineModels, serverModels } from '../ai/providers/http.ts';
import { adapt, backup, checkBackup, listBackups, replaceDatabase } from '../storage/database.ts';
import { ABOUT_FIELDS, ABOUT_PROMPT, aboutText, ownTopics, onlyQuestions, parseAbout } from '../features/memory/about.ts';
import { OFTEN, yours } from '../features/memory/service.ts';
import { lessons, topics } from '../features/coach/library.ts';
import { connectOpenRouter } from './security/connect.ts';
import { readDocument } from './helpers.ts';
import { readable } from '../shared/errors.ts';
import { Limits } from './limits.ts';
import type { Keys } from './keys.ts';
import { log, logFolder, recentProblems, redact } from './log.ts';
import { microphoneAllowed } from './platform.ts';
import type { Core } from './core.ts';
import type { Windows } from './windows.ts';

type Handlers = { [N in CallName]: (input: CallInput<N>) => CallResult<N> | Promise<CallResult<N>> };
/** The ball only reports what a hand does to it. */
const BALL_MAY: CallName[] = ['ball.ready', 'ball.drag'];
/** The character's window shows bubbles and handles sound, so it may do only that. */
const PET_MAY: CallName[] = ['pet.stroke', 'pet.compose', 'pet.menu', 'pet.drag', 'chat.send', 'chat.stop', 'voice.start', 'undo', 'pet.hover', 'pet.ready', 'audio.chunk', 'audio.played', 'audio.failed', 'reminders.act', 'settings.get', 'voice.state', 'voice.stop', 'panel.open', 'care.act', 'focus.get', 'focus.start', 'focus.stop'];

import { tiny } from '../ai/provider.ts';
import type { LocalModel } from '../shared/types.ts';
import { cleanUp } from './power.ts';
import { checkInput } from '../ai/guard.ts';

export interface Shell { openPanel: (page: Events['panel.page']) => void; menu: () => void; talk: () => void; keys: Keys; restart: () => void }

export function handlers(core: Core, windows: Windows, shellActions: Shell): Handlers {
  const { emit } = windows; let connecting: AbortController | null = null;
  const changed = (kind: Events['data.changed']) => emit('data.changed', kind);
  /** Everything one Undo can bring back. */
  const UNDOABLE: Events['data.changed'][] = ['growth', 'notes', 'todos', 'reminders', 'memory', 'history', 'care', 'progress', 'chat'];
  /** Removes something, and lets the next Undo put it back. */
  const remove = (back: (() => void) | null, label: string, ...kinds: Events['data.changed'][]) => { if (back) core.notes.remember(label, back); kinds.forEach(changed); };
  const box = (options: Electron.MessageBoxOptions) => (windows.panel ? dialog.showMessageBox(windows.panel, options) : dialog.showMessageBox(options));
  const confirm = async (message: string, detail: string, yes: string) => (await box({ type: 'warning', message, detail, buttons: ['Cancel', yes], defaultId: 0, cancelId: 0 })).response === 1;
  /** Asks where to save a file, and writes it. Returns the place, or null when they changed their mind. */
  const saveAs = async (name: string, format: 'csv' | 'txt', text: () => string): Promise<string | null> => {
    const options = { defaultPath: join(app.getPath('documents'), `${core.settings.petName.replace(/[^\p{L}\p{N} -]/gu, '')} ${name} ${new Date().toLocaleDateString('en-CA')}.${format}`), filters: [{ name: format === 'csv' ? 'Spreadsheet' : 'Text', extensions: [format] }] }, r = windows.panel ? await dialog.showSaveDialog(windows.panel, options) : await dialog.showSaveDialog(options); if (r.canceled || !r.filePath) return null;
    try { writeFileSync(r.filePath, text(), 'utf8'); } catch { throw new Error('I could not save there. Is the file open in another app?'); } return r.filePath;
  };
  const fromApp = (base: string, ids: string[]): LocalModel[] => ids.map((id) => ({ id: `${base} ${id}`, label: id, path: '', bytes: 0, installed: true, basic: tiny(id), note: APPS.some((a) => a.name === appName(base)) ? `Runs through ${appName(base)}` : `Runs at ${base.replace(/^https?:\/\//, '')}`, server: base }));
  const pickFree = async () => { const free = (await onlineModels(core.settings.onlineBaseUrl)).filter((m) => m.free); return (free.find((m) => /gemma/i.test(m.id)) ?? free.find((m) => /llama|qwen|mistral/i.test(m.id)) ?? free[0])?.id ?? ''; };

  return {
    'settings.get': () => core.settings,
    'settings.update': (i) => { shellActions.keys.change(i); return core.update(Object.fromEntries(Object.entries(i).filter(([, v]) => v !== undefined))); }, 'keys.state': () => shellActions.keys.state, 'keys.pause': ({ on }) => shellActions.keys.pause(on),
    'notes.list': ({ search }) => core.notes.notes(search), 'notes.save': (i) => { const n = core.notes.saveNote(i); changed('notes'); if (!i.id) core.effect('note'); return n; }, 'notes.delete': ({ id }) => { core.notes.deleteNote(id); changed('notes'); },
    'todos.list': () => core.notes.todos(), 'todos.add': ({ text }) => { core.notes.addTodo(text); changed('todos'); core.effect('todo'); }, 'todos.edit': ({ id, text }) => { core.notes.editTodo(id, text); changed('todos'); }, 'todos.move': ({ id, direction }) => { core.notes.moveTodo(id, direction); changed('todos'); }, 'todos.delete': ({ id }) => { core.notes.deleteTodo(id); changed('todos'); },
    'todos.toggle': ({ id }) => { core.notes.toggleTodo(id); changed('todos'); if (core.notes.todos().find((t) => t.id === id)?.done) { core.finished(); core.effect('tick'); } },
    'reminders.list': () => core.reminders.list(), 'reminders.save': (i) => { const r = core.reminders.save(i); core.pet.answered(r.id); changed('reminders'); changed('notes'); core.effect(i.id ? 'moved' : 'reminder'); return r; },
    'reminders.act': ({ id, action }) => { const was = action === 'cancel' ? core.reminders.get(id) : null; core.reminders.act(id, action); if (was) core.notes.remember('Reminder restored', () => core.reminders.restore(was)); core.pet.answered(id); core.voice.hush(); if (action === 'done') { core.pet.cheer('reminder'); core.effect('tick'); } changed('reminders'); changed('notes'); },
    'undo': () => { const label = core.notes.undo(); UNDOABLE.forEach(changed); core.reminders.check(); if (label) core.effect('undo'); return label; },
    'chat.history': () => core.chat.history(), 'chat.send': ({ text }) => core.send(text), 'chat.shown': ({ on }) => { core.chatShown = on; }, 'chat.stop': () => { core.chat.stop(); core.voice.hush(); core.pet.busy = false; core.voice.idle(); emit('chat.idle', null); }, 'chat.clear': () => { core.chat.clear(core.settings.room); changed('chat'); }, 'chat.corrections': () => core.chat.casualCorrections(),
    'paths.list': () => core.paths.list(), 'paths.make': async ({ topic, style }) => { const p = await core.paths.make(topic, style); changed('progress'); return p; }, 'paths.tick': ({ id, step, done }) => { core.paths.tick(id, step, done); changed('progress'); }, 'paths.remove': ({ id }) => remove(core.paths.remove(id), 'Path restored', 'progress'),
    'practice.topics': () => [...core.topics.own().map((t) => ({ ...t, mine: true })), ...ownTopics(parseAbout(core.settings.about).fields).map((t) => ({ ...t, mine: true })), ...topics.map(({ topic, style }) => ({ topic, style }))], 'practice.add': ({ topic, style }) => { core.topics.add(topic, style); changed('progress'); }, 'practice.remove': ({ id }) => remove(core.topics.remove(id), 'Topic is back', 'progress'), 'practice.fresh': ({ style }) => core.freshTopics(style),
    'practice.hear': ({ what }) => core.read(core.coach.hear(what)), 'practice.start': ({ topic, style, documentId }) => { core.thinkSoon(); return core.coach.start(topic, style, documentId); }, 'practice.current': () => core.coach.session(),
    'practice.submit': ({ text }) => core.submitPractice(text, null), 'practice.finish': () => { const was = core.coach.session(), r = core.coach.finish(); if (was?.attempts.length) core.paths.finished(was.topic); if (r.changes.some((c) => /moved up/.test(c))) core.pet.cheer('practice', 5); else core.pet.react('happy', 3); changed('progress'); return r; }, 'practice.dismiss': ({ attemptId, said }) => { core.coach.dismiss(attemptId, said); changed('progress'); },
    'lesson.get': ({ skill }) => { const { passes: _p, ...lesson } = lessons[skill]; return lesson; }, 'lesson.submit': ({ skill, text }) => { const r = core.coach.lesson(skill, text, core.heard?.text === text ? core.heard.timing : null); r.passed ? core.pet.cheer('lesson', 5) : core.pet.react('encourage', 3); return r; },
    'progress.get': () => core.coach.progress(), 'progress.setLevel': ({ skill, level }) => { core.coach.setLevel(skill, level); changed('progress'); },
    'memory.list': () => ({ facts: core.memory.list().map((m) => ({ ...m, fact: yours(m.fact) })), habits: core.habits.list(), noticing: core.memory.noticing(), sure: OFTEN }),
    'memory.save': ({ id, fact }) => { core.memory.save(id, fact); changed('memory'); }, 'memory.delete': ({ id }) => remove(core.memory.delete(id), 'I remember that again', 'memory'), 'memory.dismiss': ({ what, key }) => { if (what === 'habit') core.habits.forget(key); else core.memory.dismiss(key); changed('memory'); },
    'memory.clear': async () => { if (!(await confirm('Forget everything I learned about you?', 'This removes facts, habits, subjects, my favourite games and what you taught me. Your chats, notes, reminders and practice stay. It cannot be undone.', 'Forget everything'))) return false; core.memory.clear(); core.habits.clear(); core.growth.clear(); core.pet.behaviour.favour = {}; changed('memory'); changed('growth'); return true; },
    'reviews.list': () => core.chat.reviews.list(), 'reviews.save': ({ id, front, back }) => { core.chat.reviews.save(id, front, back, Date.now()); changed('progress'); }, 'reviews.delete': ({ id }) => remove(core.chat.reviews.delete(id), 'Back on the list', 'progress'), 'progress.dismiss': ({ better }) => { core.coach.forgetMistake(better); changed('progress'); },
    'history.delete': ({ key }) => { /* A deleted message must not live on as a kept answer. */ core.answers.clear(); remove(core.history.delete(key), 'Entry restored', 'history', 'chat', 'care', 'progress'); },
    'documents.list': () => core.documents.list(), 'documents.add': ({ name, kind, text }) => { const d = core.documents.add(name, kind, text); changed('documents'); return d; }, 'documents.text': ({ id }) => core.documents.text(id), 'documents.update': ({ id, text }) => { core.documents.update(id, text); changed('documents'); }, 'documents.delete': ({ id }) => { core.documents.delete(id); changed('documents'); changed('progress'); },
    'documents.import': async ({ kind }) => {
      const options: Electron.OpenDialogOptions = { title: 'Choose a document', properties: ['openFile'], filters: [{ name: 'Documents', extensions: ['pdf', 'docx', 'txt', 'md'] }] };
      const pick = windows.panel ? await dialog.showOpenDialog(windows.panel, options) : await dialog.showOpenDialog(options), path = pick.filePaths[0]; if (pick.canceled || !path) return null;
      if (!['.pdf', '.docx', '.txt', '.md'].includes(extname(path).toLowerCase())) throw new Error('Choose a PDF, Word (.docx) or text file.');
      const info = statSync(path); if (!info.isFile()) throw new Error('Choose a file, not a folder.'); if (info.size > 15e6) throw new Error('That file is over 15 MB. Try a smaller one.');
      const doc = core.documents.add(basename(path).slice(0, 120), kind, await readDocument(path)); changed('documents'); return doc;
    },
    'engine.status': () => core.router.status(),
    'engine.localModels': async () => { const list = core.models(), mine = core.settings.serverUrl, bases = [...APPS.map((a) => a.base), ...(mine && !APPS.some((a) => a.base === mine) ? [mine] : [])], [names, ...apps] = await Promise.all([ollamaModels().catch(() => []), ...bases.map((b) => serverModels(b))]); apps.forEach((ids, i) => list.push(...fromApp(bases[i]!, ids))); for (const name of names) if (!list.some((m) => m.id === `ollama/${name}`)) list.push({ id: `ollama/${name}`, label: name, path: '', bytes: 0, installed: true, basic: false, note: 'Runs through Ollama' }); return list; },
    'engine.findModels': async ({ address }) => { const base = here(address); if (!base) throw new Error('Use an address on this computer, such as localhost:1234. For another service, use “AI online”.'); for (const b of /\/v\d+$/.test(base) ? [base] : [`${base}/v1`, base]) { const ids = await serverModels(b, 5000); if (ids.length) return fromApp(b, ids); } throw new Error('I found no model there. Is the app open, its server started, and a model loaded?'); },
    'engine.addFile': async () => {
      const options: Electron.OpenDialogOptions = { title: 'Choose a model file', properties: ['openFile'], filters: [{ name: 'AI model', extensions: ['gguf'] }] }, r = windows.panel ? await dialog.showOpenDialog(windows.panel, options) : await dialog.showOpenDialog(options), path = r.filePaths[0]; if (r.canceled || !path) return null;
      if (path.length > 480) throw new Error('The folder name of that file is too long. Move the file and try again.'); if (!isModelFile(path)) throw new Error('That is not a model I can open. Choose a file that ends in .gguf.');
      core.modelFiles = [...core.modelFiles, path]; core.update({ mode: 'local', localEngine: 'builtin', localModel: `file/${path}` }); return basename(path);
    },
    'engine.forgetFile': ({ id }) => { core.modelFiles = core.modelFiles.filter((p) => `file/${p}` !== id); if (core.settings.localModel === id) core.update({ localModel: '' }); },
    'engine.onlineModels': () => onlineModels(core.settings.onlineBaseUrl), 'engine.hasKey': async () => (await core.vault.get()) !== null, 'engine.usage': () => core.usage(),
    'engine.connect': async () => {
      if (!core.settings.onlineConsent) throw new Error('Read and accept what online mode shares first.');
      connecting?.abort(); const c = (connecting = new AbortController()), timer = setTimeout(() => c.abort(), 5 * 60_000);
      try { const key = await connectOpenRouter((u) => shell.openExternal(u), c.signal); /* Nothing changes until the sign-in worked. */ core.update({ onlineBaseUrl: 'https://openrouter.ai/api/v1' }); await core.vault.set(key); core.update({ mode: 'online', onlineModel: core.settings.onlineModel || (await pickFree()) }); } finally { clearTimeout(timer); if (connecting === c) connecting = null; }
      return core.router.status();
    },
    'engine.setKey': async ({ key }) => { await core.vault.set(key); if (!core.settings.onlineModel) core.update({ onlineModel: await pickFree().catch(() => '') }); }, 'engine.disconnect': () => { core.vault.clear(); core.update({ mode: 'local' }); },
    'engine.download': ({ id }) => { if (core.downloads.busy) throw new Error('A download is already running.'); void core.downloads.fetch(id).catch((e: unknown) => emit('engine.download', { id, received: 0, total: 0, state: 'failed', error: readable(e) })); }, 'engine.pauseDownload': () => core.downloads.pause(),
    'voice.start': async ({ target }) => { if (!(await microphoneAllowed())) throw new Error('Quibbit needs microphone permission. Allow it in System Settings, under Privacy.'); core.accepted('talk'); await core.voice.start(target); }, 'voice.finishTurn': () => core.voice.finishTurn(), 'voice.stop': () => { core.chat.stop(); core.voice.stop(); }, 'voice.state': () => ({ state: core.voice.state, target: core.voice.target }),
    'voice.sample': ({ voice }) => { const s = core.settings; core.update({ voice }); core.voice.hush(); core.mayTalk(); if (s.quiet || !s.speakReplies) throw new Error('Turn on “Speak replies” and turn off quiet mode to hear me.'); core.voice.say(`Hi, I'm ${s.petName}! Shall we have a chat?`, true); },
    'audio.chunk': (pcm) => core.voice.audio(pcm), 'audio.played': ({ turn }) => core.voice.played(turn), 'audio.failed': ({ reason }) => { if (reason === 'no-computer-sound') { log('warn', 'computer-sound', { platform: process.platform }); emit('voice.problem', 'I can’t hear the computer itself here, only the room. Turn the speakers up a little, and I will hear it through the microphone.'); return; } log('warn', 'microphone', { reason }); core.voice.stop(); emit('voice.problem', /denied|NotAllowed/i.test(reason) ? 'I am not allowed to use the microphone. Turn it on in your system privacy settings, or type to me.' : "I can't find a working microphone. Plug one in or pick another in Settings. You can also type."); core.pet.say("I can't hear you yet. Check your microphone, or type to me."); },
    'pet.ready': () => core.pet.ready(), 'pet.show': ({ thing }) => { core.pet.showToy(thing); core.effect(thing); }, 'pet.act': ({ mood }) => { core.pet.show(); core.act(mood); }, 'pet.hover': ({ over }) => core.pet.hover(over), 'pet.drag': ({ phase }) => { if (phase === 'start') core.pet.drag('start'); else if (!core.pet.drag('end')) core.tapped(); }, 'ball.ready': () => core.pet.lookAgain(), 'ball.drag': ({ phase }) => { if (!core.pet.dragBall(phase) && phase === 'end') void core.microphone(); }, 'pet.stroke': () => core.stroked(), 'pet.compose': ({ on }) => { if (on) core.accepted('type'); core.pet.compose(on); }, 'pet.menu': () => shellActions.menu(),
    'history.list': ({ search, kind, offset, from, until }) => core.history.list(search, kind, offset, { from, until }),
    'history.download': ({ search, kind, format, from, until }) => saveAs('history', format, () => core.history.download(search, kind, format, core.settings.petName, { from, until })),
    'diary.list': ({ offset, from, until }) => core.diary.list(offset, { from, until }), 'diary.download': ({ format, from, until }) => saveAs('diary', format, () => core.diary.download({ from, until }, format)),
    'diary.clear': async () => { if (!(await confirm(`Clear ${core.settings.petName}’s diary?`, 'This deletes the list of what the otter did. Your own history stays. It cannot be undone.', 'Clear diary'))) return false; core.diary.clear(); changed('diary'); return true; },
    'insights.get': ({ days }) => core.insights.build(days, core.settings.water ? core.settings.waterGoal : 0),
    'care.act': ({ what }) => core.careDone(what), 'focus.get': () => core.focusState(), 'focus.start': ({ minutes }) => core.focusStart(minutes), 'focus.stop': () => core.focusStop(), 'care.today': () => core.care.today(Date.now(), core.settings),
    'about.get': () => { const { fields } = parseAbout(core.settings.about); return { fields: ABOUT_FIELDS.filter((f) => fields[f]).map((label) => ({ label, value: fields[label]! })), prompt: ABOUT_PROMPT }; }, 'about.copyPrompt': () => clipboard.writeText(ABOUT_PROMPT),
    'about.save': ({ text }) => { const { fields, removed } = parseAbout(text), found = Object.keys(fields).length; if (text.trim() && !found) throw new Error(onlyQuestions(text) ? 'These look like questions from your AI tool. Answer them there first. Then copy the finished profile it writes and paste that here.' : 'I could not find any lines like “Work: teacher”. Copy the prompt again and paste the whole answer.'); core.update({ about: aboutText(fields), ...(fields.Name && !core.settings.name ? { name: fields.Name.slice(0, 60) } : {}) }); return { found, removed }; },
    'history.clear': async () => { if (!(await confirm('Clear the whole history?', 'This deletes the activity list and all chat messages. Your notes, reminders and progress stay. It cannot be undone.', 'Clear history'))) return false; core.chat.clear(); core.history.clear(); changed('chat'); changed('history'); return true; },
    'report.get': ({ period }) => core.reports.build(period),
    'report.download': ({ period }) => saveAs(`${period} report`, 'txt', () => core.reports.text(core.reports.build(period), core.settings.petName)),
    'storage.info': () => core.archive.info(), 'system.usage': () => core.meter.usage(core.folder, core.saving), 'system.clean': async () => { core.answers.clear(); const n = await cleanUp(core.db, core.folder); log('info', 'cleaned', { bytes: n }); return n; },
    'growth.get': () => ({ ...core.growth.info(), adapts: core.settings.useMemory ? (['water', 'move'] as const).filter((w) => core.settings[w] && core.growth.pace(w) > 1).map((w) => `You often put off ${w === 'water' ? 'water' : 'getting up'}, so I ask every ${Math.round(core.settings[w] * core.growth.pace(w))} minutes instead of ${core.settings[w]}`) : [] }),
    'growth.teach': ({ say, kind, does }) => { for (const t of [say, does]) { const v = checkInput(t); if (!v.ok) throw new Error('Please use other words. I can’t learn that one.'); } core.growth.teach(say, kind, does); changed('growth'); },
    'growth.forget': ({ id }) => { const p = core.growth.phrases().find((x) => x.id === id); remove(p && core.growth.unteach(id) ? () => { core.growth.teach(p.say, p.kind, p.does); } : null, 'I know that again', 'growth'); },
    'storage.shorten': async () => { if (!(await confirm('Shorten chats older than a week?', 'I keep the topics and your most important sentences from each day, so I can still remember them. The full messages are deleted. Notes, reminders and progress stay.', 'Shorten'))) return null; const n = core.archive.shorten(Date.now() - 7 * 86_400_000); changed('chat'); changed('history'); return n; },
    'panel.open': ({ page }) => { core.accepted(`open:${page}`); shellActions.openPanel(page); },
    'data.export': async () => { const options = { defaultPath: join(app.getPath('documents'), `quibbit-everything-${new Date().toISOString().slice(0, 10)}.db`), filters: [{ name: 'Quibbit backup', extensions: ['db'] }] }, r = windows.panel ? await dialog.showSaveDialog(windows.panel, options) : await dialog.showSaveDialog(options); if (r.canceled || !r.filePath) return null; const temp = backup(core.db, core.folder, 'export'); try { copyFileSync(temp, r.filePath); } finally { rmSync(temp, { force: true }); } return r.filePath; },
    'data.import': async () => { const options: Electron.OpenDialogOptions = { properties: ['openFile'], filters: [{ name: 'Quibbit backup', extensions: ['db'] }] }, r = windows.panel ? await dialog.showOpenDialog(windows.panel, options) : await dialog.showOpenDialog(options), path = r.filePaths[0]; if (!path) return false;
      const safe = join(core.folder, 'arriving.db'); try {
        // Copied first, so what was checked is exactly what is brought in, also from a USB stick that is pulled out.
        copyFileSync(path, safe); const { counts: c, petName, mode, address } = checkBackup(safe), many = (n: number, one: string, more = `${one}s`) => (n ? `${n.toLocaleString()} ${n === 1 ? one : more}` : ''), inside = [many(c.messages, 'message'), many(c.notes, 'note'), many(c.todos, 'to-do'), many(c.reminders, 'reminder'), many(c.memories, 'fact about you', 'facts about you'), many(c.documents, 'document'), many(c.attempts, 'practice answer')].filter(Boolean).join(', ');
        if (!(await confirm(`Import everything${petName ? ` from ${petName}` : ''}?`, `In this file: ${inside || 'settings only'}. It replaces what is here now, which is saved as a backup first. Quibbit will restart.`, 'Import'))) return false;
        // The microphone and the AI model belong to the old computer. The online sign-in never leaves it, so without one here it starts private.
        const keepsKey = (address ?? defaultSettings.onlineBaseUrl) === core.settings.onlineBaseUrl && (await core.vault.get()) !== null; adapt(safe, ['microphone', 'modelFiles', ...(core.models().some((m) => m.installed) ? [] : ['localModel'])], { arrived: true, onboarded: true, ...(mode === 'online' && !keepsKey ? { mode: 'local' } : {}) }); restore(safe); return true;
      } finally { rmSync(safe, { force: true }); } },
    'data.backups': () => listBackups(core.folder), 'data.restore': async ({ name }) => { if (await confirm('Go back to this backup?', 'Your current data is saved as a backup first. Quibbit will restart.', 'Restore')) restore(join(core.folder, 'backups', name)); },
    'data.deleteAll': async () => { if (!(await confirm('Delete everything Quibbit knows?', 'This removes chats, notes, reminders, documents, progress, backups, logs and your online sign-in from this laptop. It cannot be undone. Downloaded AI models stay.', 'Delete everything'))) return; core.vault.clear(); core.close(); for (const n of ['quibbit.db', 'quibbit.db-wal', 'quibbit.db-shm', 'backups']) rmSync(join(core.folder, n), { recursive: true, force: true }); rmSync(logFolder(), { recursive: true, force: true }); shellActions.restart(); },
    'diagnostics.get': async () => { const s = await core.router.status(), t = core.voice.timings.slice(-5); return redact([`Quibbit ${app.getVersion()} on ${process.platform} ${release()} (${process.arch})`, `Processor: ${cpus()[0]?.model.trim() ?? 'unknown'}, ${cpus().length} threads. Memory: ${(totalmem() / 1e9).toFixed(1)} GB, ${(freemem() / 1e9).toFixed(1)} GB free`, `AI: ${s.provider}, ${s.label}, ${s.ok ? 'ready' : 'not ready'}${core.builtin.graphics ? `, using ${core.builtin.graphics}` : ''}`, ...t.map((x) => `Voice reply: heard in ${x.transcribe} ms, first word ${x.firstWord} ms, first sound ${x.firstSound} ms`), 'Recent problems:', ...(recentProblems().length ? recentProblems() : ['none'])].join('\n')); },
    'diagnostics.openLogs': async () => { await shell.openPath(logFolder()); }, 'app.checkUpdate': () => `You have version ${app.getVersion()}. Automatic checks start once Quibbit has a public release page.`,
  };
  /** Keeps a copy of today's data, so a wrong choice can be reversed. */
  function restore(source: string): void {
    const safe = join(core.folder, 'restoring.db'); let address: string | null;
    // Everything that can go wrong with the file is found out first, while the current data is still open and untouched.
    try { copyFileSync(source, safe); address = checkBackup(safe).address; backup(core.db, core.folder); } catch (error) { rmSync(safe, { force: true }); throw error; }
    // A backup can come from anywhere. The saved key must never go to an address that a file brought in.
    if ((address ?? defaultSettings.onlineBaseUrl) !== core.settings.onlineBaseUrl) core.vault.clear();
    core.close(); try { replaceDatabase(core.folder, safe); } finally { rmSync(safe, { force: true }); shellActions.restart(); }
  }
}

export function listen(windows: Windows, table: Handlers, limits = new Limits()): void {
  ipcMain.handle('call', async (event, name: unknown, input: unknown) => {
    const from = windows.sender(event);
    if (!from || typeof name !== 'string' || !Object.hasOwn(calls, name) || (from !== 'panel' && !(from === 'pet' ? PET_MAY : BALL_MAY).includes(name as CallName))) { log('warn', 'call-refused', { from: from ?? 'unknown', name: String(name).slice(0, 40) }); return { ok: false, error: 'Not allowed.' }; }
    const checked = calls[name as CallName].safeParse(input);
    if (!checked.success) { const m = checked.error.issues[0]?.message ?? ''; return { ok: false, error: m.startsWith('Use ') ? m : 'Please check what you entered.' }; }
    const wait = limits.start(from, name as CallName); if (wait) { log('warn', 'call-limited', { from, name }); return { ok: false, error: wait }; }
    try { return { ok: true, value: await (table[name as CallName] as (i: unknown) => unknown)(checked.data) }; } catch (error) {
      const e = error as Error & { code?: string; errcode?: number }; log('error', 'call-failed', { name, type: e?.name, code: e?.code ?? '', number: e?.errcode ?? '' }); return { ok: false, error: readable(error) };
    } finally { limits.done(name as CallName); }
  });
}
