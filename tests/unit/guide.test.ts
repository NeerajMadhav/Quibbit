/** Every sentence GUIDE.md tells people to say, and every sentence a button sends, must be understood by the rules and never fall through to the AI. */
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/storage/database.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { ModelRouter } from '../../src/ai/router.ts';
import { STEPS } from '../../src/shared/steps.ts';
import { defaultSettings } from '../../src/shared/contract.ts';

const table = readFileSync('GUIDE.md', 'utf8').split('## 3. Every day')[1]!.split('## 4.')[0]!, phrases = table.split('\n').filter((l) => l.startsWith('|')).flatMap((l) => [...l.matchAll(/"([^"]+)"/g)].map((m) => m[1]!));
const buttons = ['Let’s look back on my day', 'focus for 25 minutes', 'stop the timer', 'remind me to drink water every 2 hours', 'remind me to move every 90 minutes', 'stop reminding me to drink water', 'stop reminding me to move', 'quiz me', 'word of the day', 'Breathe with me', 'I want to talk'];
const folder = mkdtempSync(join(tmpdir(), 'quibbit-guide-')), db = openDatabase(folder).db; afterAll(() => { db.close(); rmSync(folder, { recursive: true, force: true }); });

describe('the guide keeps its promises', () => {
  it('has phrases to check', () => expect(phrases.length).toBeGreaterThan(40));
  it.each([...new Set([...phrases, ...buttons, ...STEPS.flatMap((s) => s.say ?? [])])])('%s', async (say) => {
    let asked = 0, did = 0, settings = { ...defaultSettings }; const router = new ModelRouter({ settings: () => defaultSettings, key: async () => null, builtin: () => ({ id: 'builtin', local: true, chat: async () => { asked++; return 'x'; } }), ollama: () => { throw new Error(); }, server: () => { throw new Error(); }, online: () => { throw new Error(); }, modelPath: () => ({ path: 'x', basic: true, label: 'm' }) }), reminders = new ReminderService(db, () => {});
    const act = () => { did++; return 'ok'; }, chat = new ConversationService({ db, reminders, notes: new NoteService(db), memory: new MemoryService(db), router, settings: () => settings, out: { message: (m) => { if (m.role === 'assistant') did++; }, partial: () => {}, idle: () => {}, changed: () => {}, speak: () => {}, practice: act, perform: act, face: () => {}, feeling: () => 'happy', care: act, breathe: act, focus: act, adjust: (s) => { did++; settings = { ...settings, ...s }; }, run: async () => { did++; return { say: 'ok' }; }, mistake: () => null, rename: act, listen: () => false } });
    await chat.handle(say); reminders.stop(); expect(asked).toBe(0); expect(did).toBeGreaterThan(0);
  });
});
