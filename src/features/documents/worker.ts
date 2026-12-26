/// <reference types="electron" />
/** Reads one PDF, DOCX or text file in its own process, because files from elsewhere may be broken or hostile. */
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const MAX_PAGES = 60, MAX_TEXT = 200_000;

async function read(path: string): Promise<string> {
  const data = await readFile(path), type = extname(path).toLowerCase();
  if (type === '.pdf') {
    if (data.subarray(0, 1024).indexOf('%PDF') < 0) throw new Error('That file is not a real PDF.');
    // pdf.js does not recognise Electron helper processes as Node, so it is given its worker code directly.
    const workerFile: string = 'pdfjs-dist/legacy/build/pdf.worker.mjs';
    (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = await import(workerFile);
    const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdf.getDocument({ data: new Uint8Array(data), isEvalSupported: false, useSystemFonts: true, disableFontFace: true, verbosity: 0 } as any);
    const doc = await task.promise; let text = '';
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES) && text.length < MAX_TEXT; n++) {
      const content = await (await doc.getPage(n)).getTextContent(); text += `[Page ${n}]\n`; let y: number | null = null;
      for (const item of content.items as { str: string; hasEOL: boolean; transform: number[] }[]) {
        if (y !== null && Math.abs(item.transform[5]! - y) > 3 && !text.endsWith('\n')) text += '\n';
        text += item.str; if (item.hasEOL) text += '\n'; y = item.transform[5]!;
      }
      text += '\n';
    }
    await task.destroy(); return text;
  }
  if (type === '.docx') { const mammoth = await import('mammoth'); return (await (mammoth.default ?? mammoth).extractRawText({ buffer: data })).value; }
  if (data.subarray(0, 4096).includes(0)) throw new Error('That does not look like a text file.');
  return data.toString('utf8');
}

process.parentPort.once('message', async ({ data }: { data: { path: string } }) => {
  try {
    const text = (await read(data.path)).replace(/\r/g, '').slice(0, MAX_TEXT);
    if (text.replace(/\[Page \d+\]|\s/g, '').length < 40) throw new Error('I found no readable text. If it is a scan, paste the text into a .txt file instead.');
    process.parentPort.postMessage({ ok: true, text });
  } catch (error) { const m = (error as Error).message; process.parentPort.postMessage({ ok: false, error: /^(?:That|I found)/.test(m) ? m : 'I could not read that file. It may be damaged or protected by a password.' }); }
});
