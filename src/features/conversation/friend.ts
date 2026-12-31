/**
 * Listening like a friend, without any AI: it says back what mattered in the person's own words, names the feeling, and asks one open question.
 * It does not hurry to fix things. Advice comes when they want it. Signs of real danger are handled before this, in the conversation service.
 */
import { heavy, type Heavy } from '../care/calm.ts';
import { oneNew } from '../../shared/words.ts';
import type { PetMood } from '../../shared/types.ts';

export type Feel = Heavy | 'lonely' | 'happy';
const HURT = /\b(?:blamed|shouted|yelled|screamed|ignored|rejected|insulted|cheated|lied to|betrayed|bullied|laughed at|made fun of|humiliated|left me|dumped|broke up|breakup|divorce\w*|fired|laid off|failed|lost (?:my|the|a|him|her|them)|fight with|fought|argu(?:ed|ment)|hospital|(?:is|was|are|got|very|so|been|fell) (?:sick|ill)|cancer|accident|surgery|passed away|died|funeral|hurt me|hurts|disappointed|heartbroken|guilty|ashamed|regret|useless|worthless|a failure|not good enough|giving up|hopeless)\b/;
const LONELY = /\b(?:lonely|alone|no friends|nobody (?:[a-z]+ ){0,3}(?:cares|listens|understands|talks|calls|asks)|no one (?:[a-z]+ ){0,3}(?:cares|listens|understands|talks|calls|asks|to talk)|left out|homesick|i miss (?!the (?:bus|train|call)))/;
const HAPPY = /\b(?:got the (?:job|offer|role|promotion)|got (?:promoted|selected|engaged|married|accepted|hired|a raise)|i(?:'ve| have)? passed|i won|we won|(?:so|very|really|super) (?:happy|excited|proud|glad)|best day|good news|great news|praised me|finally (?:finished|did|done|made)|i did it|having a baby|am proud|i'm proud)\b/;
/** Hard words about themselves. Saying those back would make them true. */
const HARSH = /\b(?:useless|worthless|stupid|idiot|dumb|ugly|a failure|a loser|a burden|not good enough|wrong to|hate myself|my fault|pathetic|hopeless)\b/, KINDER = ['One hard moment doesn’t decide who you are.', 'I don’t see you that way at all.', 'You’re being much harder on yourself than a friend would be.'];
const MINE = /\b(?:i|i'm|i've|i'd|me|my|myself|we|our|us)\b/, NOT = /\b(?:not|isn't|wasn't|never|no longer|didn't)\b(?! (?:good enough|listen|care))/;
const flat = (t: string): string => t.toLowerCase().replace(/[’‘]/g, "'");
/** What the person feels, when they say it or when what happened says it. */
export function feeling(text: string): Feel | null {
  const t = flat(text); if (/\?\s*$/.test(t) && !MINE.test(t)) return null; if (HAPPY.test(t) && !NOT.test(t)) return 'happy'; if (LONELY.test(t) && MINE.test(t) && !/\b(?:leave|let) me alone\b/.test(t)) return 'lonely'; return heavy(text) ?? (HURT.test(t) && MINE.test(t) ? 'sad' : null);
}

const SWAP: Record<string, string> = { i: 'you', "i'm": 'you’re', "i've": 'you’ve', "i'd": 'you’d', "i'll": 'you’ll', am: 'are', my: 'your', mine: 'yours', me: 'you', myself: 'yourself' };
/** "My manager blamed me in front of everyone" becomes "Your manager blamed you in front of everyone". Null when nothing can be said back well. */
export function mirror(text: string): string | null {
  const parts = flat(text).split(/[.!?\n;]+|,\s*(?:and|but|so|because|then)?\s*|\s+(?:because|and then|but|so(?= (?:i|he|she|they|we|it|my|the)\b))\s+/).map((p) => p.trim().replace(/^(?:(?:and|but|so|well|because|then|also|actually|honestly|basically|like|um|uh|you know|i mean|i think)\s+)+/, '').replace(/\s+(?:and|or|but|so)$/, '')).filter(Boolean);
  const score = (p: string): number => { const n = p.split(/\s+/).length; if (n < 3 || n > 16 || HARSH.test(p) || /\b(?:you|your|yourself|we|us|our|quibbit)\b/.test(p) || !/\b(?:i|i'm|i've|my|me|myself)\b/.test(p) || /^(?:what|who|why|how|when|where|can|could|do|does|did|is|are|please|let|tell|to|in|at|with|for|of|which|that)\b/.test(p)) return 0; return 1 + (HURT.test(p) || HAPPY.test(p) || LONELY.test(p) ? 4 : 0) + (heavy(p) ? 1 : 0) + (/\b(?:me|my)\b/.test(p) ? 1 : 0) + (n > 4 ? 1 : 0); };
  const best = parts.map((p) => ({ p, n: score(p) })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]; if (!best) return null;
  const said = best.p.replace(/\bi was\b/g, 'i were').split(/\s+/).map((w) => SWAP[w] ?? w.replace(/'/g, '’')).join(' ').replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g, (d) => d[0]!.toUpperCase() + d.slice(1)); return `${said[0]!.toUpperCase()}${said.slice(1)}`;
}

const FIRST: Record<Feel, string[]> = {
  sad: ['Oh no. That hurts.', 'Ouch. I’m sorry.', 'That’s really hard.', 'I’m glad you told me.'],
  angry: ['I’d be annoyed too.', 'Ugh. That’s not okay.', 'No wonder you’re cross.'],
  stressed: ['That’s a lot at once.', 'Phew. No wonder you feel it.', 'That sounds heavy.'],
  nervous: ['I get why that makes you nervous.', 'That flutter is real.', 'Of course that worries you.'],
  tired: ['You sound worn out.', 'That takes a lot out of you.', 'No wonder you’re tired.'],
  lonely: ['That’s a heavy feeling.', 'I’m glad you said it.', 'That can feel so quiet and so loud at once.'],
  happy: ['Yes!', 'Wow, that’s wonderful!', 'I’m doing a happy spin right now!'],
};
/** Someone they love is ill or gone. The usual questions would sound cold. */
const CARE = /\b(?:sick|ill|hospital|cancer|accident|surgery|passed away|died|funeral)\b/, WORRY = ['What are you most worried about?', 'When did you last talk?', 'Who is there with them now?', 'And how are you, in all this?'], GRIEF = ['What do you remember most?', 'What were they like?', 'Who is with you now?'];
const ASK: Record<Feel, string[]> = {
  sad: ['What was the hardest part?', 'How are you holding up now?', 'Who was there with you?', 'What do you wish had happened?', 'How long have you been carrying this?'],
  angry: ['What bothered you most about it?', 'What did you want to say in that moment?', 'Has it happened before?', 'What would make it right for you?'],
  stressed: ['Which part weighs the most right now?', 'What has to happen today, and what can wait?', 'When did it start to feel too much?', 'Is anyone sharing the load with you?'],
  nervous: ['What are you most afraid could happen?', 'And if it goes well, what does that look like?', 'When is it?', 'What helped you the last time?'],
  tired: ['When did you last have a real break?', 'What is eating most of your energy?', 'How did you sleep?'],
  lonely: ['When do you feel it most?', 'Who would you like to hear from right now?', 'What did you miss most today?'],
  happy: ['How did you find out?', 'Who did you tell first?', 'How are you going to celebrate?', 'What part makes you the proudest?'],
};
/** For everyday stories, where nothing hurts. */
const CURIOUS = ['How do you feel about it?', 'What’s on your mind about that?', 'How long have you been thinking about it?', 'And what do you make of it?'], THEN = ['What happened next?', 'What was the best part?', 'Who was with you?', 'How did it end?'], PAST = /\b(?:was|were|went|had|did|got|met|came|saw|said|told|made|found|played|visited|worked|bought|yesterday|last \w+|\w{3,}ed)\b/, OPEN = ['Hm, tell me more.', 'Go on, I’m with you.', 'I’m listening.', 'Oh, interesting.'], NOD = ['Mm-hm. I’m here.', 'I hear you.', 'Yeah… go on.', 'I’m listening. No hurry.', 'I’m right here.'];
const IDEAS: [RegExp, string][] = [
  [/\b(?:passed away|died|funeral)\b/, 'There is nothing to fix, and nothing you must feel. One small thing: tell one person who knew them a memory you like. I’d love to hear it too.'],
  [/\b(?:sick|ill|hospital|cancer|accident|surgery)\b/, 'One small thing: call today, even for five minutes. You don’t need the right words, your voice is enough. And ask one person nearby to look in and tell you how it goes.'],
  [/\b(?:manager|boss|colleague|coworker|team|work|office|client|job)\b/, 'For work, one small thing: write down what happened in two or three plain sentences. Then ask for ten calm minutes with them, and start with “I felt…”, not “You always…”. We can practise that talk together.'],
  [/\b(?:exam|test|study|college|school|marks|results?|interview|presentation)\b/, 'One small thing: pick only the first topic and give it 20 minutes. After that, decide about the next one. If you like, we practise it aloud here.'],
  [/\b(?:friend|girlfriend|boyfriend|husband|wife|partner|mom|mum|mother|dad|father|brother|sister|family|parents)\b/, 'One small thing: send them one honest line, like “I didn’t like how that went, can we talk?” You don’t have to solve all of it in one go.'],
  [/\b(?:lonely|alone|miss|homesick)\b/, 'One small thing: write to one person today, even just “I thought of you”. It often feels bigger for them than you expect.'],
  [/\b(?:tired|sleep|exhausted|stress\w*|overwhelmed|too much)\b/, 'One small thing: choose what can wait until tomorrow, and really let it wait. Then ten minutes away from the screen.'],
];
export const CHOICES = ['Just listen', 'Help me with ideas'], FIRST_HELP = ['Breathe with me', 'Make me smile', 'Just listen'];
export interface Around { turn: number; /** The otter's last lines, so it does not repeat itself. */ mine: string[]; /** How often something heavy was said in this talk. */ heavy: number; /** They want to be heard, not asked. */ quiet: boolean; /** Everything they said lately, for ideas that fit. */ said: string }
export interface Answer { say: string; face: PetMood; options?: string[]; /** They chose to be only listened to, or not any more. */ quiet?: boolean }

/** What a friend says to this. Null when it is a question or a request, which others answer better. `always` is for when no AI is there. */
export function attend(text: string, a: Around, always = false): Answer | null {
  const t = flat(text).trim().replace(/[.!, ]+$/, ''), pick = (l: string[]) => oneNew(l, a.turn, a.mine), words = t.split(/\s+/).length;
  if (/^(?:please )?(?:just listen(?: to me)?|only listen|no advice|i don't (?:want|need) (?:any )?(?:advice|solutions|ideas))\b/.test(t)) return { say: 'Okay. No advice, I’m just here. Take all the time you need.', face: 'listen', quiet: true };
  if (/^(?:help me with (?:some )?ideas|(?:so |and |please )*what (?:should|can|do) i do(?: now| about (?:it|that|this))?|(?:give me|i need|any|do you have) (?:some |an? |any )?(?:advice|ideas?|suggestions?)(?: for me)?)\??$/.test(t)) { const idea = IDEAS.find(([re]) => re.test(flat(a.said)))?.[1] ?? 'Let’s make it small. What is one thing about this that is in your hands, even a tiny one? Start there, and leave the rest for tomorrow.'; return { say: idea, face: 'encourage', quiet: false }; }
  if (/\b(?:feel(?:ing)? (?:a (?:bit|little|lot) |much |so much )?better|that help(?:s|ed)|(?:thanks|thank you)(?: so much| a lot)? for (?:listening|being (?:here|there))|good to talk)\b/.test(t)) return { say: pick(['I’m really glad. Thank you for trusting me with it.', 'That makes me happy. Come back whenever it gets heavy, or whenever it’s good.', 'Anytime. I like it when you tell me things.']), face: 'love', quiet: false };
  if (/^(?:i don'?t know(?: (?:what|how|where) to (?:say|start|begin))?|nothing|not sure|idk|hmm+|i don't want to talk about it|it's (?:nothing|complicated))$/.test(t)) return { say: pick(['That’s okay. We can just sit here for a moment.', 'You don’t need the right words. Start anywhere, even in the middle.', 'No hurry. I’m not going anywhere.']), face: 'listen' };
  if (/^i (?:really |just )?(?:don'?t|do not) know what to do(?: any ?more| now)?$/.test(t)) return { say: `${a.quiet ? pick(NOD) : 'You don’t have to know yet. We can look at it together. Do you want ideas, or is it better if I just listen?'}`, face: 'hug', ...(a.quiet ? {} : { options: CHOICES }) };
  const f = feeling(text), ask = (x: Feel): string => pick(x === 'happy' || !CARE.test(t) ? ASK[x] : /\b(?:passed away|died|funeral)\b/.test(t) ? GRIEF : WORRY), back = mirror(text); if (/\?\s*$/.test(t) && !f) return always ? { say: 'I can’t answer that one well right now, and I don’t want to guess. But I’d like to hear what you think about it.', face: 'curious' } : null;
  const face: PetMood = !f ? 'listen' : f === 'happy' ? 'celebrate' : f === 'sad' || f === 'lonely' ? 'hug' : 'love';
  if (a.quiet && f !== 'happy') return { say: pick(NOD), face };
  if (HARSH.test(t) && MINE.test(t)) return { say: `${pick(FIRST.sad)} ${pick(KINDER)} ${a.heavy === 2 ? 'Do you want ideas, or is it better if I just listen?' : pick(ASK.sad)}`, face: 'hug', ...(a.heavy === 2 ? { options: CHOICES } : {}) };
  if (!f && !back) return always || words <= 3 ? { say: pick(words <= 3 ? NOD : OPEN), face } : null;
  if (!f) return { say: `${back}. ${pick(PAST.test(t) && !/\b(?:am|is|are|next|tomorrow|going to|will)\b/.test(t) ? THEN : CURIOUS)}`, face };
  // After a while a friend asks what would help, once.
  if (f !== 'happy' && a.heavy === 2) return { say: `${pick(FIRST[f])} ${back ? `${back}. ` : ''}Do you want ideas, or is it better if I just listen?`, face, options: CHOICES };
  return { ...(f !== 'happy' && a.heavy === 1 ? { options: FIRST_HELP } : {}), say: `${pick(FIRST[f])} ${back ? `${back}${f === 'happy' ? '!' : '.'} ` : ''}${ask(f)}`, face };
}

/** Words that open a talk from the heart, without naming a mode. */
export function wantsTalk(text: string): boolean { return /^(?:please )?(?:just|only) listen(?: to me)?[.! ]*$/i.test(text.trim()) || /^(?:(?:hey|hi|ok|okay|so|well|actually|please)[ ,]+)*(?:can (?:i|we) (?:just )?(?:talk|share something|tell you something|be honest with you)|i (?:just )?(?:want|need) to (?:talk|share something|tell you something|get something off my chest|vent)|i (?:just )?(?:want|need) (?:someone|somebody|a friend)(?: (?:to|who).*)?|are you there for me|do you have (?:a minute|time) for me)\b(?!.* (?:english|topic|interview|presentation))/i.test(text.trim().replace(/[’‘]/g, "'")); }
/** They have finished with a talk or a practice, and want the usual otter back. */
export const wantsOut = (text: string): boolean => /^(?:(?:ok|okay|thanks|thank you|alright|so)[ ,]+)*(?:that(?:'s| is) (?:all|it|enough)(?: for (?:now|today))?|enough (?:talking|practi[cs]e|for today)|let's (?:stop|go back|do something else)|i(?:'m| am) done(?: (?:for (?:now|today)|talking|practi[cs]ing))?|back to normal)[.! ]*$/i.test(text.trim().replace(/[’‘]/g, "'"));
