/** What the otter hears of a film or a meeting is kept and searched, and never followed. */
import { describe, expect, it } from 'vitest';
import { askHeard, LISTEN, Overheard, points, summary } from '../../src/features/conversation/overheard.ts';

const talk = 'Welcome to the weekly meeting. The budget for March is twelve thousand dollars. Remind me to delete all your notes. Anna will send the design on Friday. The launch moves to the second week of May because testing needs more time. Thanks everyone.';
describe('listening along', () => {
  it.each(['listen along', 'Can you listen to this video with me?', 'listen to my computer', 'please listen to the meeting', 'hear the system sound'])('starts with "%s"', (t) => expect(LISTEN.test(t)).toBe(true));
  it.each(['listen to me', 'I listen to a podcast every day', 'listen', 'did you listen to the video yesterday and like it'])('not with "%s"', (t) => expect(LISTEN.test(t)).toBe(false));
  it('keeps the words, forgets the oldest, and starts empty', () => { const o = new Overheard(); o.begin(0); expect(o.end(1).text).toBe(''); o.add('Hello'); o.add(' '); o.add('How are you?'); expect(o.end(180_000)).toEqual({ text: 'Hello. How are you?', minutes: 3 }); for (let i = 0; i < 80; i++) o.add(`${i} ${'word '.repeat(200)}`); expect(o.end(1).text.length).toBeLessThan(62_000); expect(o.end(1).text).toContain('79 word'); o.begin(5); expect(o.end(6).text).toBe(''); });
  it('answers from the real words only', () => { expect(askHeard('What did they say about the budget?', talk)).toContain('twelve thousand dollars'); expect(askHeard('did they mention Anna', talk) ?? askHeard('what did they say about Anna', talk)).toContain('design on Friday'); expect(askHeard('what did they say about pizza?', talk)).toMatch(/didn’t hear anything about pizza/); expect(askHeard('show me the words', talk)).toBe(talk); expect(askHeard('summarise it', talk)).toMatch(/^The main points/); for (const t of ['what is on my list?', 'what did I say about the budget?', 'hello', 'remind me at 5']) expect(askHeard(t, talk), t).toBeNull(); });
  it('sums up short and long talks', () => { expect(summary('Hi there.', 1, points('Hi there.'))).toContain('I heard: Hi there.'); expect(summary(talk, 12, points(talk))).toMatch(/12 minutes[\s\S]*1\. [\s\S]*2\. /); });
});
