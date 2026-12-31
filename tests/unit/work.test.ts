/** What helps during long jobs, calls and presentations: No sleep with an end, programs to wait for, low memory, battery and disk, and correcting a copied text. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ModelError } from '../../src/ai/provider.ts';
import { accept, fix, mend, unfit } from '../../src/features/writing/fix.ts';
import { choices, hungriest, jobTitle, ran, readPs, scriptOf, type Running } from '../../src/features/jobs/programs.ts';
import { wish } from '../../src/features/conversation/wishes.ts';
import { Health } from '../../src/main/health.ts';
import { Jobs, readRows } from '../../src/main/jobs.ts';
import { readPanes } from '../../src/main/panes.ts';
import { awakeFor, untilIn } from '../../src/shared/awake.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import { openDatabase } from '../../src/storage/database.ts';
vi.mock('electron', () => ({ app: {}, screen: {} })); vi.mock('../../src/main/log.ts', () => ({ log: () => {} }));

const HOUR = 3_600_000, at = (h: number, m = 0) => new Date(2026, 11, 30, h, m).getTime(), hourOf = (t: number) => { const d = new Date(t); return [d.getDate(), d.getHours(), d.getMinutes()]; };

describe('No sleep with an end', () => {
  it('ends after an hour, after four, in the morning, or never', () => {
    const now = at(22); expect(awakeFor('hour', now)).toEqual({ keepAwake: true, awakeUntil: now + HOUR }); expect(awakeFor('four', now).awakeUntil).toBe(now + 4 * HOUR); expect(awakeFor('on', now)).toEqual({ keepAwake: true, awakeUntil: 0 }); expect(awakeFor('off', now)).toEqual({ keepAwake: false, awakeUntil: 0 });
    expect(hourOf(awakeFor('morning', now).awakeUntil)).toEqual([31, 7, 0]); expect(hourOf(awakeFor('morning', at(2)).awakeUntil)).toEqual([30, 7, 0]); expect(hourOf(awakeFor('morning', at(6, 30)).awakeUntil)).toEqual([31, 7, 0]);
  });
  it('understands the end when it is said', () => {
    const now = at(22); expect(untilIn('keep my computer awake for 2 hours', now)).toBe(now + 2 * HOUR); expect(untilIn('for half an hour', now)).toBe(now + HOUR / 2); expect(untilIn('for an hour', now)).toBe(now + HOUR); expect(hourOf(untilIn('until 6:30 am', now))).toEqual([31, 6, 30]); expect(hourOf(untilIn('until 11 pm', now))).toEqual([30, 23, 0]); expect(hourOf(untilIn('overnight', now))).toEqual([31, 7, 0]); expect(untilIn('while my training runs', now)).toBe(0); expect(untilIn('for 900 hours', now)).toBe(now + 72 * HOUR);
    const w = wish('Keep my screen awake for 3 hours', defaultSettings)!; expect(w.change.keepAwake).toBe(true); expect(Math.abs(w.change.awakeUntil! - Date.now() - 3 * HOUR)).toBeLessThan(2000); expect(w.say).toMatch(/until .*\d/); expect(wish('the screen can sleep', defaultSettings)!.change).toEqual({ keepAwake: false, awakeUntil: 0 });
  });
});

describe('what the screen and the microphone say', () => {
  it('reads both, and takes nothing it does not expect', () => { expect(readPanes('12 111 12,0,0,1920,1080')).toMatchObject({ front: '12', full: true, filled: true, call: true }); expect(readPanes('- 001')).toMatchObject({ front: null, full: false, filled: false, call: true, panes: [] }); for (const bad of ['12 1 12,0,0,1,1', '12 112', 'x 000', '']) expect(readPanes(bad)).toBeNull(); });
});

describe('low battery, memory and disk', () => {
  const total = 16e9, ok = { memory: 6e9, total, disk: 90e9 };
  it('warns only when memory stays low, and then not again for hours', () => { const h = new Health(), low = { ...ok, memory: 5e8 }; expect(h.look(low, 0)).toBeNull(); expect(h.look(low, 1)).toBeNull(); expect(h.look(ok, 2)).toBeNull(); h.look(low, 3); h.look(low, 4); expect(h.look(low, 5)).toBe('memory'); h.told('memory', 5); for (let i = 6; i < 20; i++) expect(h.look(low, i)).toBeNull(); for (let i = 0; i < 2; i++) h.look(low, 4 * HOUR); expect(h.look(low, 4 * HOUR)).toBe('memory'); });
  it('warns about the disk once a day', () => { const h = new Health(), full = { ...ok, disk: 4e9 }; expect(h.look(full, 0)).toBe('disk'); h.told('disk', 0); expect(h.look(full, HOUR)).toBeNull(); expect(h.look(full, 25 * HOUR)).toBe('disk'); expect(h.look({ ...ok, disk: Infinity }, 90 * HOUR)).toBeNull(); });
  it('warns at 20, 10 and 5 percent, once each, and again after charging', () => { const h = new Health(), at = (n: number) => { const s = h.drained(n, false); if (s) h.warned(s); return s; }; expect([60, 21, 20, 19, 11, 10, 7, 5, 3].map(at)).toEqual([null, null, 20, null, null, 10, null, 5, null]); h.drained(6, true); expect(at(12)).toBe(20); expect(new Health().drained(4, false)).toBe(5); });
});

const p = (pid: number, name: string, command = '', more: Partial<Running> = {}): Running => ({ pid, parent: 1, name, command: command || name, started: 1000, busy: 1, memory: 1e6, ...more });
describe('programs to wait for', () => {
  it('names the script, and never shows anything else of a command', () => {
    expect(scriptOf('"C:\\Python\\python.exe" C:\\work\\train.py --token hunter2')).toBe('train.py'); expect(scriptOf('python -m http.server 80')).toBe('http.server'); expect(scriptOf('node "C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js" run build')).toBe('npm run build'); expect(scriptOf('node C:\\work\\agent\\dist\\index.js')).toBe('agent/index.js'); expect(scriptOf('node C:\\u\\cursor-agent\\versions\\2026.12.29-c9d\\index.js')).toBe('cursor-agent/index.js'); expect(scriptOf('curl -H "Authorization: secret" https://x.y/z')).toBe('');
    const shown = JSON.stringify(choices([p(10, 'python.exe', 'python train.py --password hunter2 --key=sk-123')], 999)); expect(shown).toContain('train.py'); expect(shown).not.toMatch(/hunter2|sk-123/);
  });
  it('puts long jobs first, and leaves out the system, helpers and Quibbit itself', () => {
    const list = choices([p(50, 'electron.exe', 'electron .'), p(51, 'powershell.exe', '', { parent: 50 }), p(2000, 'svchost.exe'), p(60, 'chrome.exe', 'chrome', { busy: 900 }), p(61, 'chrome.exe', 'chrome --type=renderer', { parent: 60 }), p(70, 'python.exe', 'python train.py'), p(71, 'python.exe', 'python train.py', { parent: 70, busy: 400 }), p(80, 'node.exe', 'node a.js', { busy: 5 })], 50);
    expect(list.map((j) => j.pid)).toEqual([80, 70, 60]); expect(jobTitle(list[1]!)).toBe('python train.py'); expect(jobTitle(list[2]!)).toBe('Chrome');
  });
  it('says how long, and what needs the most memory', () => { expect([ran(20_000), ran(60_000), ran(2 * HOUR), ran(HOUR + 5 * 60_000)]).toEqual(['less than a minute', '1 minute', '2 hours', '1 hour 5 minutes']); expect(hungriest([p(1, 'svchost.exe', '', { memory: 9e9 }), p(5, 'chrome.exe', '', { memory: 2e9 }), p(6, 'chrome.exe', '', { memory: 2e9 }), p(7, 'node.exe', '', { memory: 3e9 }), p(8, 'electron.exe', '', { memory: 8e9 })], 8)).toEqual({ name: 'Chrome', memory: 4e9 }); });
  it('reads the lists of Windows, Mac and Linux', () => { expect(readRows('[[5,1,"python.exe","python a.py",1000,2.5,4096],["bad"]]')).toEqual([{ pid: 5, parent: 1, name: 'python.exe', command: 'python a.py', started: 1000, busy: 2.5, memory: 4096 }]); expect(readPs('  42     1 01-02:03:04 00:10:05 2048 /usr/bin/python3 train.py\nnonsense', 2e8)).toEqual([{ pid: 42, parent: 1, name: 'python3', command: '/usr/bin/python3 train.py', started: 2e8 - 93_784_000, busy: 605, memory: 2048 * 1024 }]); });

  describe('watching a real one', () => {
    beforeEach(() => { vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }); }); afterEach(() => { vi.useRealTimers(); });
    const db = () => openDatabase(mkdtempSync(join(tmpdir(), 'quibbit-jobs-'))).db, start = () => spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)']), end = (c: ReturnType<typeof start>) => new Promise((ok) => { c.once('exit', ok); c.kill(); });
    it('tells once when it ends, not before', async () => { const d = db(), over: string[] = [], jobs = new Jobs(d, (j, seen) => over.push(`${j.name} ${seen}`)), c = start(), job = { pid: c.pid!, name: 'node', script: '', started: Date.now(), busy: 0 }; jobs.watch(job); jobs.watch(job); expect(jobs.watched).toHaveLength(1); vi.advanceTimersByTime(9000); expect(over).toEqual([]); await end(c); vi.advanceTimersByTime(9000); expect(over).toEqual(['node true']); expect(jobs.watched).toEqual([]); expect(() => jobs.watch(job)).toThrow(/already ended/); d.close(); });
    it('goes on after a restart, and is not fooled by another program with the same number', async () => {
      const d = db(), c = start(), job = { pid: c.pid!, name: 'node', script: 'a.js', started: 50_000, busy: 0 }; new Jobs(d, () => {}).watch(job); const over: string[] = [];
      const second = new Jobs(d, (j, seen) => over.push(`${j.name} ${seen}`)); await second.resume(async () => [p(c.pid!, 'node.exe', '', { started: 50_900 })]); expect([second.watched.length, over]).toEqual([1, []]); second.stop();
      const third = new Jobs(d, (j, seen) => over.push(`${j.name} ${seen}`)); await third.resume(async () => [p(c.pid!, 'other.exe', '', { started: 900_000 })]); expect([third.watched.length, over]).toEqual([0, ['node false']]); await end(c); d.close();
    });
  });
});

describe('correcting a copied text', () => {
  it('leaves alone what is not a sentence, and what could be a secret', () => { for (const t of ['', '   ', 'hello', 'sk-proj-a8Hd72kLmP0qRstUvWxYz123456', 'my key is sk-proj-a8Hd72kLmP0qRstUvWxYz123456 okay', '4111 1111 1111 1111', '{"a":1,"b":[2,3]}', 'long text '.repeat(300)]) expect(unfit(t), t.slice(0, 40)).toBeTruthy(); for (const t of ['She don’t like it.', 'Please see https://example.com/a and reply me', 'mail neo@example.com today please']) expect(unfit(t), t).toBeNull(); });
  it('fixes with the rules and keeps everything else exactly', () => {
    const r = mend('Hi Sam,\n\nHe don\'t agree, and i am agree with you. We discussed about the the plan.\n\nThanks'); expect(r.text).toBe('Hi Sam,\n\nHe doesn\'t agree, and I agree with you. We discussed the plan.\n\nThanks'); expect(r.changes.length).toBeGreaterThanOrEqual(3); for (const c of r.changes) expect(c.why.length).toBeGreaterThan(5);
    for (const fine of ['He had had enough, and that that is fine.', 'Roman i. and i) stay.', 'I will be there at 5.', 'She is married to him.']) expect(mend(fine)).toEqual({ text: fine, changes: [] });
  });
  const reply = (better: string, changes: object[] = []) => JSON.stringify({ better, changes });
  it('uses a model only when nothing got lost', () => {
    const was = 'Please sended the report before 5 pm on Monday to me.'; expect(accept(reply('Please send me the report before 5 pm on Monday.', [{ said: 'sended', better: 'send', why: 'Use the basic form.' }, { said: 'not there', better: 'x', why: 'y' }]), was)).toEqual({ text: 'Please send me the report before 5 pm on Monday.', changes: [{ said: 'sended', better: 'send', why: 'Use the basic form.', from: 'model' }] });
    for (const bad of ['Please send me the report before 6 pm on Monday.', 'Please send it.', 'Sure! Here is your corrected text about 5 other completely different things.', 'Please send me the report\nbefore 5 pm on Monday.']) expect(accept(reply(bad), was), bad).toBeNull(); expect(accept('no json', was)).toBeNull();
  });
  const router = (places: { where: 'local' | 'online'; basic: boolean }[], answer: () => string) => { const seen: { text: string; uses?: string[] | undefined }[] = [], asked: unknown[] = []; return { seen, asked, places: async (u?: string[]) => { asked.push(u); return places.map((x) => ({ ...x, label: '' })); }, chat: async (r: { messages: { content: string }[]; uses?: string[] }) => { seen.push({ text: r.messages.map((m) => m.content).join('\n'), uses: r.uses }); return answer(); } }; };
  it('hides links and addresses from the model, puts them back, and treats the text as private', async () => {
    const r = router([{ where: 'local', basic: false }], () => reply('I sent it to [[1]], see [[2]].')), out = await fix('  I sended it to neo@example.com, see https://example.com/a?b=1 .\n', r as never, new AbortController().signal); expect(r.seen[0]!.text).not.toMatch(/neo@|example\.com/); expect([r.asked[0], r.seen[0]!.uses]).toEqual([['document'], ['document']]); expect(out).toMatchObject({ text: '  I sent it to neo@example.com, see https://example.com/a?b=1.\n', rules: false });
  });
  it('falls back to the rules without a good model, and when the model fails', async () => {
    const small = router([{ where: 'local', basic: true }], () => ''); expect(await fix('He don\'t know.', small as never, new AbortController().signal)).toMatchObject({ text: 'He doesn\'t know.', rules: true }); expect(small.seen).toHaveLength(0);
    const broken = router([{ where: 'local', basic: false }], () => { throw new ModelError('offline', 'x'); }); expect(await fix('He don\'t know.', broken as never, new AbortController().signal)).toMatchObject({ text: 'He doesn\'t know.', rules: true });
  });
});
