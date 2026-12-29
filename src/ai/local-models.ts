/**
 * Finds model files already on this laptop and downloads new ones safely.
 * Every download has a fixed address and checksum; a file that does not match is deleted.
 */
import { createHash } from 'node:crypto';
import { closeSync, createReadStream, createWriteStream, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statfsSync, statSync } from 'node:fs';
import { homedir, totalmem } from 'node:os';
import { basename, join } from 'node:path';
import { finished } from 'node:stream/promises';
import { once } from 'node:events';
import { withIdleLimit } from './provider.ts';
import { readable } from '../shared/errors.ts';
import type { DownloadProgress, LocalModel } from '../shared/types.ts';

export interface CatalogEntry { id: string; label: string; url: string; bytes: number; sha256: string; note: string; minMemoryGb: number }
export const catalog: CatalogEntry[] = [
  { id: 'qwen3.5-2b', label: 'Qwen3.5 2B', minMemoryGb: 8, note: 'Good balance for most laptops', bytes: 1_280_835_840, sha256: 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223', url: 'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf' },
  { id: 'qwen3.5-4b', label: 'Qwen3.5 4B', minMemoryGb: 16, note: 'Better answers, slower', bytes: 2_740_937_888, sha256: '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4', url: 'https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-Q4_K_M.gguf' },
  { id: 'gemma-4-e2b', label: 'Gemma 4 E2B', minMemoryGb: 16, note: "Google's small open model", bytes: 3_106_738_272, sha256: '740185b21d22ceb83a11c3aa62ad5842ef32c70f6096d756bbee85a1e4ec34b8', url: 'https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF/resolve/0314792d7f1f7e229411f620751375812bb9faf2/gemma-4-E2B-it-Q4_K_M.gguf' },
];

/** Under this size a model can chat, but its language corrections are not reliable enough to show. */
const BASIC_UNDER = 1_000_000_000;

/** Files Ollama already downloaded can be opened directly, without Ollama running. */
export function ollamaFiles(root = process.env.OLLAMA_MODELS ?? join(homedir(), '.ollama', 'models')): LocalModel[] {
  const found: LocalModel[] = [], base = join(root, 'manifests', 'registry.ollama.ai', 'library');
  const folders = (p: string) => { try { return readdirSync(p); } catch { return []; } };
  for (const name of folders(base)) for (const tag of folders(join(base, name))) {
    try {
      const layer = (JSON.parse(readFileSync(join(base, name, tag), 'utf8')) as { layers: { mediaType: string; digest: string; size: number }[] }).layers.find((l) => l.mediaType === 'application/vnd.ollama.image.model');
      if (!layer || !/^sha256:[a-f0-9]{64}$/.test(layer.digest) || /embed/i.test(name)) continue;
      const path = join(root, 'blobs', layer.digest.replace(':', '-'));
      if (existsSync(path)) found.push({ id: `ollama/${name}:${tag}`, label: `${name} ${tag}`, path, bytes: layer.size, installed: true, basic: layer.size < BASIC_UNDER, note: 'Already on this laptop' });
    } catch { /* An unreadable entry is simply not offered. */ }
  }
  return found;
}

/** The one kind of model file the built-in AI can open. Checked by its first letters, not by its name. */
export function isModelFile(path: string): boolean { let f = -1; try { const head = Buffer.alloc(4); f = openSync(path, 'r'); readSync(f, head, 0, 4, 0); return head.toString('latin1') === 'GGUF'; } catch { return false; } finally { if (f >= 0) closeSync(f); } }
/** Files the person added. One that was moved or deleted is simply not offered. */
const ownFiles = (paths: string[]): LocalModel[] => paths.flatMap((path) => { try { const bytes = statSync(path).size; return [{ id: `file/${path}`, label: basename(path).replace(/\.gguf$/i, ''), path, bytes, installed: true, basic: bytes < BASIC_UNDER, note: 'Your own file' }]; } catch { return []; } });

export function localModels(folder: string, ollamaRoot?: string, own: string[] = []): LocalModel[] {
  return [...catalog.map((c) => {
    const path = join(folder, `${c.id}.gguf`);
    return { id: c.id, label: c.label, path, bytes: c.bytes, installed: existsSync(path) && statSync(path).size === c.bytes, basic: false, note: totalmem() / 1e9 < c.minMemoryGb * 0.93 ? `${c.note}. May be slow on this laptop` : c.note };
  }), ...ownFiles(own), ...ollamaFiles(ollamaRoot)].sort((a, b) => Number(b.installed) - Number(a.installed));
}

async function sha256(path: string): Promise<string> { const h = createHash('sha256'); for await (const c of createReadStream(path)) h.update(c as Buffer); return h.digest('hex'); }

export class Downloader {
  private abort: AbortController | null = null; private folder: string; private report: (p: DownloadProgress) => void; private entries: CatalogEntry[];
  constructor(folder: string, report: (p: DownloadProgress) => void, entries = catalog) { this.folder = folder; this.report = report; this.entries = entries; }
  get busy(): boolean { return this.abort !== null; }
  pause(): void { this.abort?.abort(); }

  /** Continues a partial file when there is one. Resolves true only after the checksum matches. */
  async fetch(id: string): Promise<boolean> {
    if (this.abort) throw new Error('A download is already running.');
    const entry = this.entries.find((e) => e.id === id); if (!entry) throw new Error('Unknown model.');
    mkdirSync(this.folder, { recursive: true });
    const target = join(this.folder, `${id}.gguf`), part = `${target}.part`;
    let have = existsSync(part) ? statSync(part).size : 0;
    const disk = statfsSync(this.folder), free = disk.bavail * disk.bsize;
    if (free < entry.bytes - have + 1e9) throw new Error(`Not enough disk space. This needs ${((entry.bytes - have + 1e9) / 1e9).toFixed(1)} GB free.`);
    const abort = (this.abort = new AbortController());
    const say = (state: DownloadProgress['state'], error?: string) => this.report({ id, received: have, total: entry.bytes, state, ...(error ? { error } : {}) });
    const limit = withIdleLimit(abort.signal, 60_000);
    try {
      if (have > entry.bytes) { rmSync(part); have = 0; }
      if (have < entry.bytes) {
        const response = await fetch(entry.url, { signal: limit.signal, headers: have ? { range: `bytes=${have}-` } : {} });
        if (!response.ok || !response.body) throw new Error(`The download server answered ${response.status}. Please try again later.`);
        if (response.status !== 206) have = 0;
        const file = createWriteStream(part, { flags: have ? 'a' : 'w' }), closed = finished(file); let told = 0; closed.catch(() => {}); // Reported below, at the next write.
        try {
          for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
            limit.alive(); if (file.errored) throw file.errored; have += chunk.length; if (have > entry.bytes) throw new Error('The file is larger than expected.');
            if (!file.write(chunk)) await once(file, 'drain');
            if (Date.now() - told > 400) { told = Date.now(); say('running'); }
          }
        } finally { file.end(); await closed; }
      }
      limit.done(); // Checking a large file is quiet, but not stuck.
      if (have < entry.bytes) throw new TypeError('cut off');
      if (have !== entry.bytes || (await sha256(part)) !== entry.sha256) { rmSync(part, { force: true }); have = 0; throw new Error('The file did not match its checksum, so I deleted it. Please try again.'); }
      renameSync(part, target); say('done'); return true;
    } catch (error) {
      if (abort.signal.aborted) { say('paused'); return false; }
      // What already arrived is kept, so trying again continues from there.
      const e = error as Error & { code?: string }; say('failed', limit.timedOut() || (e.constructor !== Error && !e.code) ? 'The download stopped. Check your internet, then press Continue.' : readable(e)); return false;
    } finally { limit.done(); this.abort = null; }
  }
}
