/** The only place that knows how Windows, macOS and Linux differ. */
import { app, nativeImage, shell, systemPreferences, type BrowserWindow } from 'electron';
import { chmodSync, existsSync, lstatSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { log } from './log.ts';

export const isMac = process.platform === 'darwin', isLinux = process.platform === 'linux';

export function prepare(): void {
  if (process.platform === 'win32') app.setAppUserModelId('app.quibbit.desktop'); // Notifications need this on Windows.
  if (isMac) app.dock?.hide();
}

/** A Mac makes a program active when its window is clicked, which would take the keyboard from whatever someone is writing in. A panel does not. */
export const aside: Electron.BrowserWindowConstructorOptions = isMac ? { type: 'panel' } : {};
/** Brings a window in front to type in. A Mac leaves the window of a program without a Dock icon behind the others, unless the program asks. */
export function front(win: BrowserWindow): void { win.show(); if (isMac) app.focus({ steal: true }); win.focus(); }

/** Keeps the character above other windows, on every desktop where the system allows it. */
export function float(win: BrowserWindow): void {
  win.setAlwaysOnTop(true, isMac ? 'floating' : 'screen-saver');
  // Without the last option a Mac turns Quibbit into a normal program each time, so its Dock icon comes back and the otter blinks.
  if (!process.platform.startsWith('win')) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true });
}

/** Clicks beside the character must reach whatever is behind it. */
export function clickThrough(win: BrowserWindow, through: boolean): void { if (!isLinux) win.setIgnoreMouseEvents(through, { forward: true }); }
/** Linux cannot pass mouse movement through a window, so the window is cut to the character's shape instead. */
export function shape(win: BrowserWindow, areas: Electron.Rectangle[]): void { if (isLinux) win.setShape(areas); }

/** Only a Mac asks for each program. Every way to start talking goes through this, see main/voice.ts. */
export const askMicrophone = isMac ? () => systemPreferences.askForMediaAccess('microphone') : undefined;
/** Opened by hand on a Mac, where the icon passes nothing along. Coming back by itself after signing in is not that. */
export const openedByHand = (): boolean => isMac && app.isPackaged && !app.commandLine.hasSwitch('user-data-dir') && !app.getLoginItemSettings().wasOpenedAtLogin;
/** The small picture near the clock. A Mac draws it in its real size, and its menu bar is only 24 points high. */
export function trayIcon(full: Electron.NativeImage): Electron.NativeImage {
  if (!isMac) return full.resize({ width: 32, height: 32 });
  const small = nativeImage.createEmpty(); for (const scaleFactor of [1, 2]) small.addRepresentation({ scaleFactor, dataURL: full.resize({ width: 18 * scaleFactor, height: 18 * scaleFactor, quality: 'best' }).toDataURL() }); return small;
}

/** The command that brings the otter back after signing in. Run from its project folder, it is Electron plus that folder. No quotes here: Electron adds its own on Windows, and doubled ones stop it from starting. */
export const loginCommand = () => ({ path: process.execPath, args: [...(app.isPackaged ? [] : [app.getAppPath()]), '--at-login'] });
/** Comes back by itself when the computer starts. Linux has no such call, so it gets the standard autostart file instead. */
export function startAtLogin(on: boolean): void {
  // A copy with its own data folder is a test, and must not change how this computer starts.
  if (app.commandLine.hasSwitch('user-data-dir')) return;
  // macOS can only register a real app. From the project folder it would open a bare Electron window instead.
  if (process.platform === 'darwin' && !app.isPackaged) return;
  const { path, args } = loginCommand();
  try {
    if (!isLinux) { app.setLoginItemSettings({ openAtLogin: on, path, args, name: 'Quibbit' }); return; }
    const folder = join(process.env.XDG_CONFIG_HOME || join(app.getPath('home'), '.config'), 'autostart'), file = join(folder, 'quibbit.desktop');
    if (!on) return rmSync(file, { force: true }); mkdirSync(folder, { recursive: true }); writeFileSync(file, `[Desktop Entry]\nType=Application\nName=Quibbit\nExec="${process.env.APPIMAGE ?? path}" ${args.map((a) => `"${a}"`).join(' ')} --ozone-platform=x11\nX-GNOME-Autostart-enabled=true\n`);
  } catch (error) { log('warn', 'start-at-login', { message: (error as Error).message }); }
}

/** Told to a copy that was started from the desktop, so it opens its window as well. */
export const OPEN = '--open';
/** Puts Quibbit on the desktop when it is not there yet, or takes it away. One tap starts it, and brings it to the front when it already runs. */
export function desktopShortcut(on: boolean): void {
  // A copy with its own data folder is a test, and must leave the real desktop alone.
  if (app.commandLine.hasSwitch('user-data-dir')) return; if (isMac && !app.isPackaged) return;
  try {
    const target = process.env.APPIMAGE ?? process.execPath, folder = app.getAppPath(), file = join(app.getPath('desktop'), isMac ? 'Quibbit' : isLinux ? 'quibbit.desktop' : 'Quibbit.lnk'); let there = existsSync(file) || Boolean(lstatSync(file, { throwIfNoEntry: false }));
    // Something of the same name that is not ours is never touched: on a Mac ours is a link, elsewhere the ending says it.
    if (!on) { if (there && (!isMac || lstatSync(file).isSymbolicLink())) rmSync(file, { force: true }); return; }
    // Opened from the download itself, a Mac runs a copy at a place that is gone later, so a link to it would be dead.
    if (isMac && !app.isInApplicationsFolder()) return;
    if (isMac && there && !existsSync(file) && lstatSync(file).isSymbolicLink()) { rmSync(file, { force: true }); there = false; }
    if (there) return; const icon = join(folder, 'resources', isLinux ? 'icon.png' : 'icon.ico'), args = [...(app.isPackaged ? [] : [`"${folder}"`]), OPEN].join(' ');
    if (isMac) symlinkSync(join(dirname(process.execPath), '..', '..'), file);
    else if (isLinux) { writeFileSync(file, `[Desktop Entry]\nType=Application\nName=Quibbit\nExec="${target}" ${args} --ozone-platform=x11\n${app.isPackaged ? '' : `Icon=${icon}\n`}Terminal=false\n`); chmodSync(file, 0o755); }
    else if (!shell.writeShortcutLink(file, 'create', { target, args, cwd: dirname(target), description: 'Your otter: talk, notes, to-dos and reminders', appUserModelId: 'app.quibbit.desktop', ...(app.isPackaged ? {} : { icon, iconIndex: 0 }) })) throw new Error('not written');
    log('info', 'desktop-shortcut');
  } catch (error) { log('warn', 'desktop-shortcut', { message: (error as Error).message }); }
}

/** Lets the character's window take the keyboard while its message box is open, and give it back afterwards. */
export function typing(win: BrowserWindow, on: boolean): void {
  // A Mac leaves the keyboard with the window even when it may no longer have it.
  const give = isMac && !on && win.isFocused(); win.setFocusable(on); if (give) { win.blur(); win.showInactive(); }
  win.setSkipTaskbar(true); if (on) { win.focus(); win.webContents.focus(); } float(win);
}
export const reducedMotion = (): boolean => systemPreferences.getAnimationSettings().prefersReducedMotion;

/** Speech files ship with the app; language models are downloaded into the user's own data folder. */
export const speechModels = () => { const beside = join(dirname(app.getAppPath()), 'models'); return app.getAppPath().endsWith('.asar') ? beside : join(app.getAppPath(), 'models'); };
