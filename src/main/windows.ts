/** Creates locked-down windows and serves their files. Windows have no direct access to files, network or Node. */
import { app, BrowserWindow, protocol, session } from 'electron';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import type { EventName, Events } from '../shared/contract.ts';
import { log } from './log.ts';

const SCHEME = 'quibbit', ORIGIN = `${SCHEME}://app`, dev = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self' blob:; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

export function registerScheme(): void { protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }]); }

export function serveFiles(): void {
  const root = resolve(__dirname, '../renderer');
  protocol.handle(SCHEME, async (request) => {
    const file = resolve(root, `.${decodeURIComponent(new URL(request.url).pathname)}`);
    if (!file.startsWith(root + sep) || !TYPES[extname(file)]) return new Response('Not found', { status: 404 });
    try { return new Response(new Uint8Array(await readFile(file)), { headers: { 'content-type': TYPES[extname(file)]!, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' } }); } catch { return new Response('Not found', { status: 404 }); }
  });
}

export class Windows {
  pet: BrowserWindow | null = null; panel: BrowserWindow | null = null; ball: BrowserWindow | null = null;

  /** True only while the person asked it to listen along. */
  hearsComputer = false;
  /** Only the character's window may use the microphone, and nothing else is ever allowed. */
  guard(): void {
    const own = (id: number | undefined) => id !== undefined && [this.pet, this.panel].some((w) => w && !w.isDestroyed() && w.webContents.id === id);
    session.defaultSession.setPermissionRequestHandler((wc, permission, answer, details) => answer((permission === 'display-capture' && wc.id === this.pet?.webContents.id && this.hearsComputer) || permission === 'media' && wc.id === this.pet?.webContents.id && !(details as { mediaTypes?: string[] }).mediaTypes?.includes('video')));
    session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'media' && own(wc?.id));
    // Sound of the computer comes with a picture. The picture is our own small window, never the screen, and it is stopped at once.
    session.defaultSession.setDisplayMediaRequestHandler((request, answer) => { const pet = this.pet && !this.pet.isDestroyed() ? this.pet.webContents.mainFrame : null, ok = this.hearsComputer && process.platform === 'win32' && pet !== null && request.frame?.routingId === pet.routingId && request.frame.processId === pet.processId; try { answer(ok ? { video: pet, audio: 'loopback' } : {}); } catch { /* Refused: the page gets an error. */ } });
    session.defaultSession.on('will-download', (event) => event.preventDefault());
    app.on('web-contents-created', (_e, wc) => { wc.on('will-navigate', (event) => event.preventDefault()); wc.on('will-attach-webview', (event) => event.preventDefault()); wc.setWindowOpenHandler(() => ({ action: 'deny' })); });
  }

  create(kind: 'pet' | 'panel' | 'ball', options: Electron.BrowserWindowConstructorOptions): BrowserWindow {
    const win = new BrowserWindow({ show: false, ...options, webPreferences: { preload: join(__dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required', devTools: !app.isPackaged } });
    this[kind] = win; win.on('closed', () => { if (this[kind] === win) this[kind] = null; });
    const address = dev ? `${dev}/${kind}/index.html` : `${ORIGIN}/${kind}/index.html`; let crashes: number[] = [];
    // A crashed window comes back by itself. One that keeps crashing is left alone, so it cannot use up the processor.
    win.webContents.on('render-process-gone', (_e, d) => { if (d.reason === 'clean-exit' || win.isDestroyed()) return; const now = Date.now(); crashes = [...crashes.filter((t) => now - t < 60_000), now]; log('error', 'window-crashed', { kind, reason: d.reason, times: crashes.length }); if (crashes.length <= 3) setTimeout(() => { if (!win.isDestroyed()) win.webContents.reload(); }, 300 * crashes.length); else if (kind === 'panel') win.destroy(); });
    win.loadURL(address).catch((e: Error) => log('error', 'window-load', { kind, message: e.message }));
    return win;
  }

  /** How full the battery is, in percent. Only pages can ask that on every system. */
  async battery(): Promise<number | null> { const w = this.pet; if (!w || w.isDestroyed() || w.webContents.isLoading()) return null; const n: unknown = await w.webContents.executeJavaScript('navigator.getBattery().then((b) => Math.round(b.level * 100))'); return typeof n === 'number' && n >= 0 && n <= 100 ? n : null; }

  /** Which of our own windows sent a message; null for anything else. */
  sender(event: Electron.IpcMainInvokeEvent): 'pet' | 'panel' | 'ball' | null {
    const url = event.senderFrame?.url ?? '';
    if (event.senderFrame?.parent || !(url.startsWith(`${ORIGIN}/`) || (dev && url.startsWith(`${dev}/`)))) return null;
    return event.sender.id === this.pet?.webContents.id ? 'pet' : event.sender.id === this.panel?.webContents.id ? 'panel' : event.sender.id === this.ball?.webContents.id ? 'ball' : null;
  }

  emit = <N extends EventName>(name: N, data: Events[N]): void => {
    // Sound belongs to the character's window; everything else goes to both.
    for (const w of name.startsWith('ball.') ? [this.ball] : name.startsWith('audio.') || name.startsWith('pet.') ? [this.pet] : [this.pet, this.panel]) if (w && !w.isDestroyed()) w.webContents.send(`event:${name}`, data);
  };
}
