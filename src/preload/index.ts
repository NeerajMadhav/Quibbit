/** The only bridge between a window and the app: named calls and named events, nothing else. */
import { contextBridge, ipcRenderer } from 'electron';

const bridge = {
  call: (name: string, input?: unknown) => ipcRenderer.invoke('call', String(name), input),
  on: (name: string, listener: (data: unknown) => void) => { const channel = `event:${String(name)}`, run = (_e: unknown, data: unknown) => listener(data); ipcRenderer.on(channel, run); return () => { ipcRenderer.removeListener(channel, run); }; },
};
contextBridge.exposeInMainWorld('quibbit', bridge);
