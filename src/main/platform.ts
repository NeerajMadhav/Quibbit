/** The only place that knows how Windows, macOS and Linux differ. */
import { app, systemPreferences, type BrowserWindow } from 'electron';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { log } from './log.ts';

export const isMac = process.platform === 'darwin', isLinux = process.platform === 'linux';

export function prepare(): void {
  if (process.platform === 'win32') app.setAppUserModelId('app.quibbit.desktop'); // Notifications need this on Windows.
  if (isMac) app.dock?.hide();
}

/** Keeps the character above other windows, on every desktop where the system allows it. */
export function float(win: BrowserWindow): void {
  win.setAlwaysOnTop(true, isMac ? 'floating' : 'screen-saver');
  if (!process.platform.startsWith('win')) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
}

/** Clicks beside the character must reach whatever is behind it. */
export function clickThrough(win: BrowserWindow, through: boolean): void { if (!isLinux) win.setIgnoreMouseEvents(through, { forward: true }); }
/** Linux cannot pass mouse movement through a window, so the window is cut to the character's shape instead. */
export function shape(win: BrowserWindow, areas: Electron.Rectangle[]): void { if (isLinux) win.setShape(areas); }

export async function microphoneAllowed(): Promise<boolean> { return isMac ? systemPreferences.askForMediaAccess('microphone') : true; }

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

/** Lets the character's window take the keyboard while its message box is open, and give it back afterwards. */
export function typing(win: BrowserWindow, on: boolean): void { win.setFocusable(on); win.setSkipTaskbar(true); if (on) { win.focus(); win.webContents.focus(); } float(win); }
export const reducedMotion = (): boolean => systemPreferences.getAnimationSettings().prefersReducedMotion;

/** Speech files ship with the app; language models are downloaded into the user's own data folder. */
export const speechModels = () => { const beside = join(dirname(app.getAppPath()), 'models'); return app.getAppPath().endsWith('.asar') ? beside : join(app.getAppPath(), 'models'); };
