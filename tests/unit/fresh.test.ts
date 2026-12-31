/** The shortcut brings in changed code by itself, and never leaves a broken version behind. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { builtAt, outdated, refresh } from '../../src/main/fresh.ts';

let root: string; const at = (p: string) => join(root, p), put = (p: string, text: string, when: number) => { writeFileSync(at(p), text); utimesSync(at(p), when, when); };
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'quibbit-fresh-')); for (const d of ['src/deep', 'out/main', 'out/renderer']) mkdirSync(at(d), { recursive: true }); put('src/deep/a.ts', 'a', 1000); put('package.json', '{}', 1000); put('out/main/index.js', 'old', 2000); put('out/renderer/x.js', 'old', 2000); for (const d of ['src/deep', 'src']) utimesSync(at(d), 1000, 1000); });
afterEach(() => rmSync(root, { recursive: true, force: true }));
it('knows when code is newer than the build', () => { expect(outdated(root)).toBe(false); put('src/deep/a.ts', 'b', 3000); expect(outdated(root)).toBe(true); });
it('tells when the code was built, so a running copy can see a newer build', () => { const before = builtAt(root); expect(before).toBeGreaterThan(0); put('out/main/index.js', 'new', 9000); expect(builtAt(root)).toBeGreaterThan(before); expect(builtAt(at('nowhere'))).toBe(0); });
it('notices a deleted file, a missing build, and leaves an installed app alone', () => { rmSync(at('src/deep/a.ts')); expect(outdated(root)).toBe(true); utimesSync(at('src/deep'), 1000, 1000); expect(outdated(root)).toBe(false); rmSync(at('out/main/index.js')); expect(outdated(root)).toBe(true); rmSync(at('src'), { recursive: true }); expect(outdated(root)).toBe(false); });
it('keeps the new build', async () => { expect(await refresh(root, async () => put('out/main/index.js', 'new', 4000))).toBeNull(); expect(readFileSync(at('out/main/index.js'), 'utf8')).toBe('new'); expect(existsSync(at('out/.before'))).toBe(false); });
it('puts the working version back when the build breaks half-way, and tries again next time', async () => { put('src/deep/a.ts', 'bad', 3000); expect(await refresh(root, async () => { put('out/main/index.js', 'half', 4000); rmSync(at('out/renderer/x.js')); throw new Error('Unexpected token'); })).toBe('Unexpected token'); expect([readFileSync(at('out/main/index.js'), 'utf8'), readFileSync(at('out/renderer/x.js'), 'utf8')]).toEqual(['old', 'old']); expect(outdated(root)).toBe(true); });
it('after a power cut in the middle, builds again and still has the last working version', async () => { mkdirSync(at('out/.before/main'), { recursive: true }); put('out/.before/main/index.js', 'worked', 1500); put('out/main/index.js', 'half', 5000); expect(outdated(root)).toBe(true); await refresh(root, async () => { throw new Error('x'); }); expect(readFileSync(at('out/main/index.js'), 'utf8')).toBe('worked'); });
