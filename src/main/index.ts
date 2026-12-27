/** Starts Quibbit: one copy only, character first, then everything else. */
import { app, dialog, globalShortcut, Menu, nativeImage, powerMonitor, screen, Tray } from 'electron';
import { join } from 'node:path';
import { Core } from './core.ts';
import { handlers, listen, type Shell } from './handlers.ts';
import { Keys } from './keys.ts';
import { log, openLog } from './log.ts';
import { OPEN, prepare } from './platform.ts';
import { registerScheme, serveFiles, Windows } from './windows.ts';

type Page = Parameters<Shell['openPanel']>[0];

registerScheme(); prepare();
if (!app.requestSingleInstanceLock()) app.quit(); else start().catch((error: Error) => {
  // Without this, Quibbit would keep running with nothing to see.
  log('error', 'start-failed', { message: error.message }); dialog.showErrorBox('Quibbit could not start', 'Your data was not changed. Restart your computer, then try again. The log in Quibbit’s data folder says what went wrong.'); app.exit(1);
});

async function start(): Promise<void> {
  process.on('uncaughtException', (e) => log('error', 'uncaught', { name: e.name, message: e.message, stack: e.stack?.split('\n').slice(1, 4).join(' ') })); process.on('unhandledRejection', (e) => log('error', 'unhandled', { message: e instanceof Error ? e.message : 'unknown' }));
  await app.whenReady(); openLog(join(app.getPath('userData'), 'logs')); log('info', 'start', { version: app.getVersion(), platform: process.platform });
  serveFiles(); const windows = new Windows(); windows.guard(); let tray: Tray | null = null, quitting = false, leaving = false, fromDesktop = false;

  let core!: Core;
  const openPanel = (page: Page) => {
    if (page === 'chat') core?.getReady();
    if (windows.panel) { if (windows.panel.isMinimized()) windows.panel.restore(); windows.panel.show(); windows.panel.focus(); windows.emit('panel.page', page); return; }
    const win = windows.create('panel', { ...fitting(), minWidth: 340, minHeight: 460, title: core.settings.petName, autoHideMenuBar: true, icon: icon(), backgroundColor: '#eef4f2' }); win.setMenu(null);
    win.once('ready-to-show', () => { win.show(); windows.emit('panel.page', page); });
    // Opened from the desktop, it behaves like any program: closing the window can close all of it. Reminders need it running, so that is their choice.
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
  const greet = () => { if (!core.settings.onboarded) return openPanel('chat'); core.pet.show(); core.pet.react('wave', 2.5); core.pet.attend(); core.getReady(); core.pet.say("I'm right here!", [], 4); };
  /** Brings the window up on the page it was left on. Pressed again while it is in front, it goes out of the way. */
  const summon = () => { const p = windows.panel; if (!p) return openPanel('chat'); if (p.isFocused()) { p.minimize(); return; } if (p.isMinimized()) p.restore(); p.show(); p.focus(); core.getReady(); };
  const keys = new Keys(globalShortcut, { openKeys: summon, talkKeys: talk }), hint = (k: string) => (k ? { accelerator: k, registerAccelerator: false } : {});
  const menu = () => Menu.buildFromTemplate([
    { label: core.voice.state === 'off' ? `Talk to ${core.settings.petName}` : 'Stop talking', ...hint(core.settings.talkKeys), click: talk }, { label: 'Breathe with me', click: () => core.careDone('calm') }, { label: core.focus.session ? 'End focus or quiet time' : 'Focus for 25 minutes', click: () => void core.send(core.focus.session ? 'stop the timer' : 'focus for 25 minutes') }, { label: 'I drank water', click: () => core.careDone('water') }, { type: 'separator' }, { label: 'Open chat', ...hint(core.settings.openKeys), click: () => openPanel('chat') }, { label: 'Practise English', click: () => openPanel('practice') }, { label: 'Notes and reminders', click: () => openPanel('notes') }, { label: 'My reports', click: () => openPanel('progress') }, { label: 'History', click: () => openPanel('history') }, { type: 'separator' },
    { label: 'Quiet mode', type: 'checkbox', checked: core.settings.quiet, click: () => core.update({ quiet: !core.settings.quiet }) }, { label: core.pet.visible ? 'Hide the otter' : 'Show the otter', click: () => core.pet.toggle() }, { label: 'Settings', click: () => openPanel('settings') }, { type: 'separator' }, { label: `Quit ${core.settings.petName}`, click: () => app.quit() },
  ]);
  const close = () => { if (!quitting) { quitting = true; core.close(); } };
  listen(windows, handlers(core, windows, { openPanel, /* Electron gives back a window here, which cannot be sent to a page. */ menu: () => void menu().popup(), talk, keys, restart: () => { quitting = true; app.relaunch(); app.exit(0); } }));

  core.pet.open(); core.begin();
  try { tray = new Tray(icon().resize({ width: 32, height: 32 })); tray.setToolTip('Quibbit'); tray.on('click', greet); tray.on('right-click', () => tray?.popUpContextMenu(menu())); if (process.platform === 'linux') tray.setContextMenu(menu()); } catch (error) { log('warn', 'no-tray', { message: (error as Error).message }); }
  keys.begin(core.settings);
  if (!core.settings.onboarded) openPanel('chat');
  if (core.damaged) core.chat.say('My data file was damaged, so I went back to the last good backup. The damaged file is still in my folder.', null, false);

  powerMonitor.on('resume', () => core.reminders.check()); powerMonitor.on('unlock-screen', () => core.reminders.check()); powerMonitor.on('suspend', () => core.voice.stop());
  powerMonitor.on('lock-screen', () => { core.voice.stop(); core.pet.lock(true); }); for (const e of ['unlock-screen', 'resume'] as const) powerMonitor.on(e as 'resume', () => { core.pet.lock(false); core.look(); });
  const fromShortcut = (args: string[]) => args.includes(OPEN); if (fromShortcut(process.argv)) { fromDesktop = true; openPanel('chat'); }
  app.on('second-instance', (_e, args) => { greet(); if (fromShortcut(args)) { fromDesktop = true; openPanel('chat'); } }); app.on('before-quit', () => { leaving = true; }); app.on('activate', greet);
  app.on('window-all-closed', () => { /* The otter stays until the user quits. */ }); app.on('will-quit', () => { globalShortcut.unregisterAll(); close(); });
}

/** A comfortable size that always fits the screen, however small. */
function fitting(): { width: number; height: number } { const { width, height } = screen.getPrimaryDisplay().workAreaSize; return { width: Math.min(980, Math.round(width * 0.92)), height: Math.min(720, Math.round(height * 0.88)) }; }
function icon(): Electron.NativeImage { return nativeImage.createFromPath(join(__dirname, '../../resources/icon.png')); }
