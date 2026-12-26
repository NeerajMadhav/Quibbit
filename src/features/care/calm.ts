/**
 * Stress relief that works without any AI: kind words, a breathing guide and small jokes.
 * The breathing pattern is "cyclic sighing": two breaths in, one long breath out. In a Stanford trial it lifted mood more than meditation did.
 * This is comfort from a friend, not treatment. Signs of real danger are handled earlier, in the conversation service.
 */
import type { PetMood } from '../../shared/types.ts';

export type Heavy = 'stressed' | 'sad' | 'tired' | 'angry' | 'nervous';
const FEEL: [Heavy, RegExp][] = [
  ['nervous', /\b(?:nervous|anxious|worried|scared|afraid|panick?ing|freaking out)\b/], ['stressed', /\b(?:stressed|stressful|stress|overwhelmed|pressure|too much work|burn(?:ed|t) out|burnout|can't cope|can't focus)\b/],
  ['sad', /\b(?:(?:shouted|yelled|screamed|laughed) at me|insulted me|humiliated me|made fun of me|ignored me|broke up with me|feel(?:ing)? like (?:quitting|crying|giving up)|lost my job|got fired|(?:died|passed away)(?: (?:today|yesterday|last \w+))?[.! ]*$)\b/],
  ['angry', /\b(?:angry|frustrated|frustrating|annoyed|irritated|fed up|so mad)\b/], ['sad', /\b(?:sad|lonely|upset|heartbroken|depressed|feeling (?:down|low)|cried|crying|(?:bad|rough|hard|terrible|awful|tough) (?:day|week))\b/], ['tired', /\b(?:exhausted|tired|sleepy|drained|worn out|no energy)\b/],
];
const SELF = /\b(?:i'm|i am|i feel|i felt|i've|i have|i was|i can't|i got|i had|feeling|my|me|today)\b/, NOT = /\b(?:not|no longer|never|isn't|wasn't|don't feel|used to|less)\b/;
/** What weighs on the person, if they say so about themselves. */
export function heavy(text: string): Heavy | null { const t = text.toLowerCase().replace(/[’‘]/g, "'"); if (NOT.test(t) || /\b(?:what|how|why) (?:is|does|do|to)\b/.test(t) || !(SELF.test(t) || t.split(/\s+/).length <= 3)) return null; return FEEL.find(([, r]) => r.test(t))?.[0] ?? null; }

const KIND: Record<Heavy, string[]> = {
  stressed: ['That sounds like a lot to carry. You don’t have to do it all this minute.', 'Oof, that’s a heavy load. Let’s put it down for one minute.', 'I hear you. One small thing at a time is enough.'],
  sad: ['I’m sorry it feels heavy today. I’m right here with you.', 'That sounds hard. Thank you for telling me.', 'Come sit with me for a bit. You’re not alone.'],
  tired: ['You’ve done a lot. Being tired is your body asking for care.', 'Rest is part of the work too. Let’s slow down a little.', 'You sound worn out. Be gentle with yourself today.'],
  angry: ['That would bother me too. It’s okay to feel cross.', 'Ugh, how annoying. Let’s blow some of that steam out.', 'I get it. Let’s take a breath before the next step.'],
  nervous: ['Feeling nervous means you care about it. Let’s calm those butterflies.', 'That flutter is just your body getting ready. I’m with you.', 'Take your time. You’ve handled hard things before.'],
};
export const kind = (h: Heavy, turn: number): string => KIND[h][turn % KIND[h].length]!;
export const COMFORT = ['Breathe with me', 'Make me smile', 'I want to talk'];

/** "help me relax", "breathe with me for 3 minutes". Returns minutes, from 1 to 5. */
export function wantsCalm(text: string): number | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').trim(); if (t.split(/\s+/).length > 14) return null;
  if (!/\b(?:breathe with me|breathing (?:exercise|break|with you)|deep breaths?|(?:help me|let me|let's|lets|i (?:want|need) to|can we|make me) (?:to )?(?:relax|calm down|breathe|de-?stress|unwind|chill)|calm me down|relax me|meditat\w*|stress relief)\b/.test(t) || /\b(?:what|why|don't)\b/.test(t)) return null;
  const n = /\b(\d|one|two|three|four|five) ?min/.exec(t)?.[1]; return n ? Math.max(1, Math.min(5, { one: 1, two: 2, three: 3, four: 4, five: 5 }[n] ?? Number(n))) : 1;
}
export interface Breath { say: string; seconds: number; full: number }
/** One round takes 12 seconds. `full` is how full the lungs are at the end of the step. */
export const ROUND: Breath[] = [{ say: 'Breathe in slowly, through your nose…', seconds: 4, full: 0.75 }, { say: 'One more little sip of air…', seconds: 1.8, full: 1 }, { say: 'And a long, slow breath out…', seconds: 6.2, full: 0 }];
export const AFTER = ['Well done. Your shoulders look softer already.', 'Lovely. Keep a bit of that calm with you.', 'That was nice. Come back any time you need it.'];

const JOKES = ['Why don’t otters use tables? They already have a tummy!', 'What do you call an otter who tells the truth? Otterly honest.', 'Why did the computer go to the doctor? It had a virus!', 'I told my rock a joke. It didn’t laugh, but it was a tough crowd.', 'What is an otter’s favourite kind of meeting? A short one, near fish.', 'Why was the calendar so tired? It had too many dates.', 'Sea otters hold hands when they sleep, so they don’t drift apart. That one is true!', 'What did the ocean say to the otter? Nothing, it just waved.', 'Why did the scarecrow get a promotion? He was outstanding in his field.', 'My to-do list has one item: float. I’m doing great.'];
export const wantsJoke = (text: string): boolean => /\b(?:joke|make me (?:laugh|smile)|cheer me up|something funny)\b/i.test(text) && text.split(/\s+/).length <= 12 && !/\b(?:explain|told|no jokes?|not a joke|don'?t)\b/i.test(text);
export const joke = (turn: number): { text: string; mood: PetMood } => ({ text: JOKES[turn % JOKES.length]!, mood: turn % 2 ? 'giggle' : 'juggle' });
