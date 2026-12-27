/** Hearing people right: soft voices are lifted for the detector, noise is not, and common mishearings are mended. */
import { describe, expect, it } from 'vitest';
import { Leveler } from '../../src/speech/level.ts';
import { clarity, mended } from '../../src/speech/turns.ts';

const tone = (loud: number, at = 0) => Float32Array.from({ length: 512 }, (_, i) => Math.sin((i + at) * 0.2) * loud), top = (w: Float32Array) => w.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
describe('hearing', () => {
  it('lifts a soft voice from its first moment, leaves a normal one alone, and never goes past the limit', () => {
    const l = new Leveler(); for (let i = 0; i < 60; i++) l.lift(tone(0.0004)); expect(top(l.lift(tone(0.02)))).toBeGreaterThan(0.3); const n = new Leveler(), w = tone(0.6); expect(n.lift(w)).toBe(w); for (const v of [0, 1e-9, 1]) expect(top(new Leveler().lift(tone(v)))).toBeLessThanOrEqual(1);
  });
  it('does not lift steady noise, and leaves the sound it was given unchanged', () => { const l = new Leveler(); let out: Float32Array = tone(0.02); for (let i = 0; i < 80; i++) out = l.lift(tone(0.02, i * 512)); expect(top(out)).toBeLessThan(0.03); const w = tone(0.01), was = w.slice(); new Leveler().lift(w); expect(w).toEqual(was); });
  it('goes back to lifting after something loud', () => { const l = new Leveler(); l.lift(tone(0.9)); expect(top(l.lift(tone(0.02)))).toBeLessThan(0.03); for (let i = 0; i < 300; i++) l.lift(tone(0.0003)); expect(top(l.lift(tone(0.02)))).toBeGreaterThan(0.3); });
  it('trusts someone who speaks fast', () => { expect(clarity("I don't think my English is very good.", 1.1).clear).toBe(true); });
  it.each([
    ['Clibbit, dance for me.', 'Quibbit, dance for me.'], ['Hey quibit, how are you?', 'Hey Quibbit, how are you?'], ['Mark Milk has done.', 'Mark Milk as done.'], ['Remind me of 5 to call mum.', 'Remind me at 5 to call mum.'], ['Make it forward.', 'make it four.'], ['Milk, eggs and tea to my list.', 'Add milk, eggs and tea to my list.'],
  ])('mends %s', (heard, meant) => { expect(mended(heard, 'Quibbit').toLowerCase()).toBe(meant.toLowerCase()); });
  it.each(['Quit it.', 'Rabbits are cute.', 'Hey, credit cards are useful.', 'Remind me of 5 things I should do.', 'I made it for my sister.', 'My homework is done.', 'I want to add milk to my list.', 'I went back to my list.', 'What is on my list?', 'I like to look forward.', 'Remind me of my dentist.'])('leaves “%s” alone', (t) => { expect(mended(t, 'Quibbit')).toBe(t); });
  it('leaves words alone when its name is short', () => { expect(mended('Sam, are you there?', 'Pam')).toBe('Sam, are you there?'); });
});
