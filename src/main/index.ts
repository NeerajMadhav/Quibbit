/** Starts Quibbit: one copy only, character first, then everything else. */
import { app, dialog, globalShortcut, Menu, nativeImage, powerMonitor, screen, Tray } from 'electron';
import { join } from 'node:path';
import { Core } from './core.ts';
import { handlers, listen, type Shell } from './handlers.ts';
import { log, openLog } from './log.ts';
import { prepare } from './platform.ts';
import { registerScheme, serveFiles, Windows } from './windows.ts';

type Page = Parameters<Shell['openPanel']>[0];
const TALK = 'CommandOrControl+Shift+Space';

registerScheme(); prepare();
if (!app.requestSingleInstanceLock()) app.quit(); else start().catch((error: Error) => {
  // Without this, Quibbit would keep running with nothing to see.
  log('error', 'start-failed', { message: error.message }); dialog.showErrorBox('Quibbit could not start', 'Your data was not changed. Restart your computer, then try again. The log in Quibbit’s data folder says what went wrong.'); app.exit(1);
});

async function start(): Promise<void> {
  process.on('uncaughtException', (e) => log('error', 'uncaught', { name: e.name, message: e.message, stack: e.stack?.split('\n').slice(1, 4).join(' ') })); process.on('unhandledRejection', (e) => log('error', 'unhandled', { message: e instanceof Error ? e.message : 'unknown' }));
  await app.whenReady(); openLog(join(app.getPath('userData'), 'logs')); log('info', 'start', { version: app.getVersion(), platform: process.platform });
  serveFiles(); const windows = new Windows(); windows.guard(); let tray: Tray | null = null, quitting = false;

  let core!: Core;
  const openPanel = (page: Page) => {
    if (page === 'chat') core?.getReady();
    if (windows.panel) { if (windows.panel.isMinimized()) windows.panel.restore(); windows.panel.show(); windows.panel.focus(); windows.emit('panel.page', page); return; }
    const win = windows.create('panel', { ...fitting(), minWidth: 340, minHeight: 460, title: core.settings.petName, autoHideMenuBar: true, icon: icon(), backgroundColor: '#eef4f2' }); win.setMenu(null);
    win.once('ready-to-show', () => { win.show(); windows.emit('panel.page', page); });
  };
  try { core = new Core(windows, openPanel); } catch (error) { log('error', 'start-failed', { message: (error as Error).message }); dialog.showErrorBox('Quibbit could not open its data', 'Your files were not changed. Check that the disk is not full, then start Quibbit again.'); app.exit(1); return; }

  const talk = () => { if (!core.settings.onboarded) return openPanel('chat'); if (core.voice.state === 'off') void core.voice.start('chat'); else { core.chat.stop(); core.voice.stop(); } };
  /** Shows the otter and its buttons, without opening a window. */
  const greet = () => { if (!core.settings.onboarded) return openPanel('chat'); core.pet.show(); core.pet.react('wave', 2.5); core.pet.attend(); core.getReady(); core.pet.say("I'm right here!", [], 4); };
  const menu = () => Menu.buildFromTemplate([
    { label: core.voice.state === 'off' ? `Talk to ${core.settings.petName}` : 'Stop talking', accelerator: TALK, registerAccelerator: false, click: talk }, { label: 'Breathe with me', click: () => core.careDone('calm') }, { label: core.focus.session ? 'End focus or quiet time' : 'Focus for 25 minutes', click: () => void core.send(core.focus.session ? 'stop the timer' : 'focus for 25 minutes') }, { label: 'I drank water', click: () => core.careDone('water') }, { type: 'separator' }, { label: 'Open chat', click: () => openPanel('chat') }, { label: 'Practise English', click: () => openPanel('practice') }, { label: 'Notes and reminders', click: () => openPanel('notes') }, { label: 'My reports', click: () => openPanel('progress') }, { label: 'History', click: () => openPanel('history') }, { type: 'separator' },
    { label: 'Quiet mode', type: 'checkbox', checked: core.settings.quiet, click: () => core.update({ quiet: !core.settings.quiet }) }, { label: core.pet.visible ? 'Hide the otter' : 'Show the otter', click: () => core.pet.toggle() }, { label: 'Settings', click: () => openPanel('settings') }, { type: 'separator' }, { label: `Quit ${core.settings.petName}`, click: () => app.quit() },
  ]);
  const close = () => { if (!quitting) { quitting = true; core.close(); } };
  listen(windows, handlers(core, windows, { openPanel, menu: () => menu().popup(), talk, restart: () => { quitting = true; app.relaunch(); app.exit(0); } }));

  core.pet.open(); core.begin();
  try { tray = new Tray(icon().resize({ width: 32, height: 32 })); tray.setToolTip('Quibbit'); tray.on('click', greet); tray.on('right-click', () => tray?.popUpContextMenu(menu())); if (process.platform === 'linux') tray.setContextMenu(menu()); } catch (error) { log('warn', 'no-tray', { message: (error as Error).message }); }
  if (!globalShortcut.register(TALK, talk)) log('warn', 'shortcut-taken');
  if (!core.settings.onboarded) openPanel('chat');
  if (core.damaged) core.chat.say('My data file was damaged, so I went back to the last good backup. The damaged file is still in my folder.', null, false);

  powerMonitor.on('resume', () => core.reminders.check()); powerMonitor.on('unlock-screen', () => core.reminders.check()); powerMonitor.on('suspend', () => core.voice.stop());
  powerMonitor.on('lock-screen', () => { core.voice.stop(); core.pet.lock(true); }); for (const e of ['unlock-screen', 'resume'] as const) powerMonitor.on(e as 'resume', () => { core.pet.lock(false); core.look(); });
  app.on('second-instance', greet); app.on('activate', greet);
  app.on('window-all-closed', () => { /* The otter stays until the user quits. */ }); app.on('will-quit', () => { globalShortcut.unregisterAll(); close(); });
}

/** A comfortable size that always fits the screen, however small. */
function fitting(): { width: number; height: number } { const { width, height } = screen.getPrimaryDisplay().workAreaSize; return { width: Math.min(980, Math.round(width * 0.92)), height: Math.min(720, Math.round(height * 0.88)) }; }
function icon(): Electron.NativeImage { return nativeImage.createFromPath(join(__dirname, '../../resources/icon.png')); }
