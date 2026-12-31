/** Who writes down what was said: the best one, and the next one only when it has to. */
import { expect, it } from 'vitest';
import { Listeners, type Listener } from '../../src/speech/listeners.ts';

const sound = new Float32Array(10), set = (first: () => string, second: () => string = () => 'second', open: () => void = () => {}) => {
  const opened: string[] = [], told: string[] = [], one = (name: string, hear: () => string, start: () => void): Listener => ({ name, open: () => { opened.push(name); start(); return hear; } });
  return { opened, told, l: new Listeners([one('a', first, open), one('b', second, () => {})], (n, why) => told.push(`${n} ${why}`)) };
};
it('uses the first one, and never opens the second without a need', () => { const { l, opened, told } = set(() => 'hello'); expect(l.begin()).toBe('a'); expect(l.hear(sound, 3)).toBe('hello'); expect(l.hear(sound, 3)).toBe('hello'); expect(opened).toEqual(['a']); expect(told).toEqual([]); });
it('takes the second for good when the first cannot start', () => { const { l, opened, told } = set(() => 'x', undefined, () => { throw new Error('file is missing'); }); expect(l.begin()).toBe('b'); expect(l.hear(sound, 3)).toBe('second'); expect(opened).toEqual(['a', 'b']); expect(told[0]).toContain('missing'); });
it('loses no sentence when the first breaks, and does not try it again', () => { let n = 0; const { l, told } = set(() => { n++; throw new Error('broke'); }); l.begin(); expect(l.hear(sound, 3)).toBe('second'); expect(l.hear(sound, 3)).toBe('second'); expect(n).toBe(1); expect(told).toHaveLength(1); });
it('asks the second about long speech without words, not about a cough, and goes back to the first', () => { let say = ''; const { l, opened } = set(() => say); l.begin(); expect(l.hear(sound, 0.5)).toBe(''); expect(opened).toEqual(['a']); expect(l.hear(sound, 3)).toBe('second'); say = 'back'; expect(l.hear(sound, 3)).toBe('back'); });
it('lets another one go first when asked, with the usual one behind it', () => { const { l, opened } = set(() => 'usual'); expect(l.begin('b')).toBe('b'); expect(opened).toEqual(['b']); expect(l.hear(sound, 3, 'b')).toBe('second'); expect(l.hear(sound, 3)).toBe('usual'); const broken = set(() => 'usual', () => { throw new Error('no'); }); expect(broken.l.hear(sound, 3, 'b')).toBe('usual'); });
it('says so when none works, and accepts that nothing was said', () => { const bad = () => { throw new Error('no'); }; const { l } = set(bad, bad); l.begin(); expect(() => l.hear(sound, 3)).toThrow('No listener'); expect(set(() => '', () => '').l.hear(sound, 3)).toBe(''); });
