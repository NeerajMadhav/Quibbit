/** Starts Quibbit: one copy only, character first, then everything else. */
import { palette } from '../shared/colors.ts';
import { app, BrowserWindow, dialog, globalShortcut, Menu, nativeImage, nativeTheme, powerMonitor, screen, Tray } from 'electron';
import { join } from 'node:path';
import { Core } from './core.ts';
import { builtAt, outdated, refresh } from './fresh.ts';
import { handlers, listen, type Shell } from './handlers.ts';
import { Keys } from './keys.ts';
import { log, openLog } from './log.ts';
import { front, isMac, OPEN, openedByHand, prepare, trayIcon } from './platform.ts';
import { registerScheme, serveFiles, Windows } from './windows.ts';

import { AWAKE, clock } from '../shared/awake.ts';
import { readable } from '../shared/errors.ts';
import { jobTitle, ran } from '../features/jobs/programs.ts';
import type { Job } from '../shared/types.ts';
import { one } from '../shared/words.ts';

type Page = Parameters<Shell['openPanel']>[0];

registerScheme(); prepare();
if (!app.requestSingleInstanceLock()) app.quit(); else start().catch((error: Error) => {
  // Without this, Quibbit would keep running with nothing to see.
  log('error', 'start-failed', { message: error.message }); dialog.showErrorBox('Quibbit could not start', 'Your data was not changed. Restart your computer, then try again. The log in Quibbit’s data folder says what went wrong.'); app.exit(1);
});

const FRESH = '--fresh', CHECK = '--check-code';
/** Only from the project folder, not in development mode, and not in tests, which build by themselves. `FRESH` means it was just built, so a wrong clock can never make it start again and again. */
const fromFolder = () => !app.isPackaged && !process.env.ELECTRON_RENDERER_URL && (!app.commandLine.hasSwitch('user-data-dir') || process.argv.includes(CHECK)), changedCode = () => fromFolder() && outdated(app.getAppPath());
/** The build this copy runs. Something else, such as `npm run build`, may make a newer one meanwhile. */
const mine = builtAt(app.getAppPath()), newerBuild = () => fromFolder() && builtAt(app.getAppPath()) > mine;
const again = () => app.relaunch({ args: [...process.argv.slice(1).filter((a) => a !== FRESH), FRESH] });
/** Builds changed code, with a small note on the screen, because this takes some seconds. Returns true when the new version takes over. */
async function renew(): Promise<{ over: boolean; failed: boolean }> {
  if (process.argv.includes(FRESH) || !changedCode()) return { over: false, failed: false };
  const note = new BrowserWindow({ width: 340, height: 90, frame: false, resizable: false, skipTaskbar: true, focusable: false, alwaysOnTop: true, backgroundColor: '#eff6f4', webPreferences: { javascript: false } }); void note.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent('<body style="margin:0;height:100vh;display:grid;place-items:center;font:15px Segoe UI,system-ui,sans-serif;color:#12302f">Getting your newest otter ready…</body>')}`).catch(() => {});
  const problem = await refresh(app.getAppPath()); log(problem ? 'error' : 'info', problem ? 'build-failed' : 'built', problem ? { message: problem } : {}); if (!problem) { again(); app.exit(0); return { over: true, failed: false }; }
  note.destroy(); return { over: false, failed: true };
}

async function start(): Promise<void> {
  process.on('uncaughtException', (e) => log('error', 'uncaught', { name: e.name, message: e.message, stack: e.stack?.split('\n').slice(1, 4).join(' ') })); process.on('unhandledRejection', (e) => log('error', 'unhandled', { message: e instanceof Error ? e.message : 'unknown' }));
  await app.whenReady(); openLog(join(app.getPath('userData'), 'logs')); log('info', 'start', { version: app.getVersion(), platform: process.platform });
  // The otter stays until the user quits. Set before the first small window closes, because without this the app would end with it.
  app.on('window-all-closed', () => {});
  const { over, failed } = await renew(); if (over) return;
  serveFiles(); const windows = new Windows(); windows.guard(); let tray: Tray | null = null, quitting = false, leaving = false, fromDesktop = false;

  let core!: Core;
  const openPanel = (page: Page) => {
    if (page === 'chat') core?.getReady();
    if (windows.panel) { if (windows.panel.isMinimized()) windows.panel.restore(); front(windows.panel); windows.emit('panel.page', page); return; }
    const win = windows.create('panel', { ...fitting(), minWidth: 340, minHeight: 460, title: core.settings.petName, autoHideMenuBar: true, icon: icon(), backgroundColor: palette(core.settings.color).bg[nativeTheme.shouldUseDarkColors ? 1 : 0] }); if (!isMac) win.setMenu(null); // On a Mac the menu is not in the window, and copy and paste need it.
    win.once('ready-to-show', () => { front(win); windows.emit('panel.page', page); });
    // Closing the window keeps the otter, because reminders ring only while it runs. Who wants something else chooses it in Settings.
    win.on('close', (e) => {
      if (leaving || !fromDesktop || !core.settings.onboarded || core.settings.closing === 'keep') { fromDesktop = false; return; }
      if (core.settings.closing === 'quit') { app.quit(); return; }
      e.preventDefault(); void dialog.showMessageBox(win, { type: 'question', message: `Close ${core.settings.petName} completely?`, detail: 'I can stay on your desktop without this window. Reminders ring only while I am running, and I show the missed ones when I come back.', buttons: ['Close completely', 'Keep the otter', 'Cancel'], defaultId: 0, cancelId: 2, checkboxLabel: 'Always do this', checkboxChecked: false }).then(({ response, checkboxChecked }) => {
        if (response === 2) return; if (checkboxChecked) core.update({ closing: response === 0 ? 'quit' : 'keep' }); if (response === 0) app.quit(); else { fromDesktop = false; if (!win.isDestroyed()) win.close(); }
      });
    });
  };
  try { core = new Core(windows, openPanel); } catch (error) { log('error', 'start-failed', { message: (error as Error).message }); dialog.showErrorBox('Quibbit could not open its data', 'Your files were not changed. Check that the disk is not full, then start Quibbit again.'); app.exit(1); return; }

  const talk = () => { if (!core.settings.onboarded) return openPanel('chat'); if (core.voice.state === 'off') void core.voice.start('chat'); else { core.chat.stop(); core.voice.stop(); } };
  /** Shows the otter and its buttons, without opening a window. */
  const greet = () => { if (!core.settings.onboarded) return openPanel('chat'); core.pet.show(); core.pet.react('wave', 2.5); core.pet.attend(); core.getReady(); core.pet.say(one(['I’m right here!', 'Reporting for duty!', 'You rang?', 'Here I am! What’s up?', 'Splash! Hello.', 'Ready when you are.']), [], 4); };
  /** Brings the window up on the page it was left on. Pressed again while it is in front, it goes out of the way. */
  const summon = () => { const p = windows.panel; if (!p) return openPanel('chat'); if (p.isFocused()) { p.minimize(); return; } if (p.isMinimized()) p.restore(); front(p); core.getReady(); };
  const fixIt = () => void core.fixCopied().catch((e: unknown) => { log('warn', 'fix-copied', { message: (e as Error).message }); core.pet.say(readable(e)); });
  const keys = new Keys(globalShortcut, { openKeys: summon, talkKeys: talk, fixKeys: fixIt }), hint = (k: string) => (k ? { accelerator: k, registerAccelerator: false } : {});
  /** The programs that run now, the likeliest first. Looking takes a second or two. */
  const programs = async () => {
    core.pet.say('Let me see what is running…', [], 6); let list: Job[]; try { list = await core.programs(); } catch (error) { core.pet.say(readable(error)); return; }
    const on = core.jobs.watched, all = [...on, ...list.filter((j) => !on.some((w) => w.pid === j.pid))], line = (j: Job) => ({ label: `${jobTitle(j)}  (${ran(Date.now() - j.started)})`.replace(/&/g, '&&'), type: 'checkbox' as const, checked: on.includes(j), click: () => core.watch(j) });
    Menu.buildFromTemplate([{ label: 'Tell me when this ends:', enabled: false }, ...all.slice(0, 14).map(line), ...(all.length > 14 ? [{ label: 'More programs', submenu: all.slice(14).map(line) }] : [])]).popup();
  };
  const awake = () => { const { keepAwake: on, awakeUntil: until } = core.settings; return { label: on && until ? `No sleep (until ${clock(until)})` : on ? 'No sleep (on)' : 'No sleep', submenu: AWAKE.map(([id, label]) => ({ label, type: 'checkbox' as const, checked: id === 'off' ? !on : id === 'on' && on && !until, click: () => core.keepAwake(id) })) }; };
  const menu = () => Menu.buildFromTemplate([
    { label: core.voice.state === 'off' ? `Talk to ${core.settings.petName}` : 'Stop talking', ...hint(core.settings.talkKeys), click: talk }, { label: core.voice.state !== 'off' && core.voice.target === 'along' ? 'Stop listening along' : 'Listen along (computer and room)', click: () => { if (core.voice.state !== 'off' && core.voice.target === 'along') core.voice.stop(); else void core.voice.start('along'); } }, { label: 'Things I can do', click: () => { openPanel('chat'); if (core.settings.onboarded) void core.send('What tricks can you do?'); } }, { label: 'Breathe with me', click: () => core.careDone('calm') }, { label: core.focus.session ? 'End focus or quiet time' : `Focus for ${core.settings.focusMinutes} minutes`, click: () => void core.send(core.focus.session ? 'stop the timer' : `focus for ${core.settings.focusMinutes} minutes`) }, { label: 'I drank water', click: () => core.careDone('water') }, { type: 'separator' }, { label: 'Open chat', ...hint(core.settings.openKeys), click: () => openPanel('chat') }, { label: 'Practise English', click: () => openPanel('practice') }, { label: 'Notes and reminders', click: () => openPanel('notes') }, { label: 'My reports', click: () => openPanel('progress') }, { label: 'History', click: () => openPanel('history') }, { type: 'separator' },
    { label: 'Fix the English I copied', ...hint(core.settings.fixKeys), click: fixIt }, { label: 'Tell me when it’s done…', click: () => void programs() }, awake(), { label: 'Quiet mode', type: 'checkbox', checked: core.settings.quiet, click: () => core.update({ quiet: !core.settings.quiet }) }, { label: core.pet.visible ? 'Hide the otter' : 'Show the otter', click: () => core.pet.toggle() }, { label: 'Settings', click: () => openPanel('settings') }, { type: 'separator' }, { label: `Quit ${core.settings.petName}`, click: () => app.quit() },
  ]);
  const close = () => { if (!quitting) { quitting = true; core.close(); } };
  listen(windows, handlers(core, windows, { openPanel, /* Electron gives back a window here, which cannot be sent to a page. */ menu: () => void menu().popup(), talk, keys, restart: () => { quitting = true; app.relaunch(); app.exit(0); } }));

  core.pet.open(); core.begin();
  try { tray = new Tray(trayIcon(icon())); tray.setToolTip('Quibbit'); tray.on('click', greet); tray.on('right-click', () => tray?.popUpContextMenu(menu())); if (process.platform === 'linux') tray.setContextMenu(menu()); } catch (error) { log('warn', 'no-tray', { message: (error as Error).message }); }
  keys.begin(core.settings);
  if (!core.settings.onboarded) openPanel('chat');
  const stale = () => core.chat.say('There is newer code, but it has a mistake, so I kept the last version that works. The log says what is wrong.', null, false); if (failed) stale();
  if (core.damaged) core.chat.say('My data file was damaged, so I went back to the last good backup. The damaged file is still in my folder.', null, false);

  // Screens and graphics need a moment after waking, so it looks again a little later.
  const locked = () => powerMonitor.getSystemIdleState(60) === 'locked', back = (gently = false) => { if (quitting) return; core.pet.back(gently); keys.retry(); }, backSoon = () => { for (const wait of [1500, 6000, 20_000]) setTimeout(() => { if (!locked()) back(true); }, wait); };
  powerMonitor.on('suspend', () => core.voice.stop());
  powerMonitor.on('lock-screen', () => { core.voice.stop(); core.pet.lock(true); }); powerMonitor.on('unlock-screen', () => { back(); backSoon(); core.reminders.check(); core.look(); }); powerMonitor.on('resume', () => { if (!locked()) back(); backSoon(); core.reminders.check(); core.look(); });
  screen.on('display-added', backSoon); screen.on('display-removed', backSoon); app.on('child-process-gone', (_e, d) => { if (d.type === 'GPU' && d.reason !== 'clean-exit') { log('warn', 'graphics-gone', { reason: d.reason }); backSoon(); } });
  // Signing in starts many programs at once, and one of them may cover it or hold its keys for a moment.
  backSoon();
  const fromShortcut = (args: string[]) => args.includes(OPEN); if (fromShortcut(process.argv) || openedByHand()) { fromDesktop = true; openPanel('chat'); }
  let renewing = false;
  /** The shortcut was tapped while an older version is running: it makes way for the new one, but never in the middle of a talk. */
  const makeWay = async () => { if (renewing || core.voice.state !== 'off') return; const changed = changedCode(); if (!changed && !newerBuild()) return; renewing = true; core.pet.say('I have an update! Back in a few seconds.', [], 8); const problem = changed ? await refresh(app.getAppPath()) : null; log(problem ? 'error' : 'info', problem ? 'build-failed' : changed ? 'built' : 'newer-build', problem ? { message: problem } : {}); renewing = false; if (problem) return stale(); quitting = true; core.close(); again(); app.exit(0); };
  app.on('second-instance', (_e, args) => { greet(); if (fromShortcut(args)) void makeWay(); if (fromShortcut(args)) { fromDesktop = true; openPanel('chat'); } }); app.on('before-quit', () => { leaving = true; }); app.on('activate', () => { greet(); if (isMac) { fromDesktop = true; openPanel('chat'); } });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); close(); });
}

/** A comfortable size that always fits the screen, however small. */
function fitting(): { width: number; height: number } { const { width, height } = screen.getPrimaryDisplay().workAreaSize; return { width: Math.min(980, Math.round(width * 0.92)), height: Math.min(720, Math.round(height * 0.88)) }; }
function icon(): Electron.NativeImage { return nativeImage.createFromPath(join(__dirname, '../../resources/icon.png')); }
