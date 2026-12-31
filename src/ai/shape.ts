/**
 * Keeps replies sensible, whatever the model. Small models repeat themselves, ramble, change speaker or say "as an AI language model".
 * Works sentence by sentence while the reply is being written, so nothing bad is shown or spoken first.
 */
import { one } from '../shared/words.ts';

/** How much answer a message needs. A greeting gets a line, a topic to explain gets room. The setting moves it one step. */
export type Depth = 'short' | 'normal' | 'long' | 'deep';
const DEEP = /\b(?:explain|describe|teach me|walk me through|in (?:more )?(?:detail|depth)|step by step|how (?:do|does|did|is|are|can|to)\b.{4,}|compare|difference between|differences?|pros and cons|advantages|everything about|all about|why (?:do|does|did|is|are|was|were|can't|don't)\b.{6,}|(?:write|tell) (?:me )?(?:a|an|the) (?:\w+ )?(?:story|essay|email|e-mail|letter|speech)|help me understand)\b/i, EXTRA = /\b(?:in (?:more |full )?(?:detail|depth)|step by step|everything about|all about|long answer|essay|teach me)\b/i, BRIEF = /\b(?:in short|briefly|in one (?:line|sentence|word)|short answer|quick(?:ly)?|just tell me)\b/i;
export function depth(message: string, setting: 'short' | 'normal' | 'long'): Depth {
  if (BRIEF.test(message)) return 'short'; if (EXTRA.test(message)) return 'deep'; const words = message.trim().split(/\s+/).length, i = DEEP.test(message) ? 2 : words <= 4 ? 0 : words > 45 ? 2 : 1;
  return (['short', 'normal', 'long', 'deep'] as const)[Math.max(0, Math.min(3, i + (setting === 'short' ? -1 : setting === 'long' ? 1 : 0)))]!;
}

const wordsIn = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
const ROLE = /^\s*(?:user|assistant|human|ai|otter|bot|quibbit|system)\s*:\s*/i;
const BROKEN = /\bas an? (?:ai|artificial intelligence|language model)\b|\bi(?:'m| am) (?:just )?(?:an? )?(?:ai )?(?:language|computer|text)[- ](?:model|program|based)|\b(?:alibaba|qwen|openai|chatgpt|anthropic|google deepmind)\b.*\b(?:created|made|developed|trained)\b|\b(?:created|made|developed|trained) by (?:alibaba|openai|anthropic|google|qwen)\b|\bhow (?:can|may) i (?:assist|help) you(?: today)?\b|\bi(?:'m| am) here to (?:assist|help)\b|\bfeel free to (?:ask|reach|share)\b|\b(?:let me know|just ask|don't hesitate)\b.*\b(?:help|need|questions?|ask)\b|\bif you (?:need|have) (?:any )?(?:more |other |further )?(?:help|questions|assistance|advice)\b.*\b(?:let me know|ask)\b|\bneed (?:any )?assistance\b|\bthe user\b|\b(?:don't|do not|can't|cannot) (?:actually )?(?:have|feel|experience) (?:any |real |human )?(?:emotions?|feelings?)\b/i;

/** Promises it cannot keep, and phrases of a help desk. */
const EMPTY = /\bi(?:'ll| will) (?:make sure|be sure|keep (?:an eye|you|in mind|that in mind)|stay (?:up|tuned)|look into|get back)\b|\bi don't have (?:any )?personal (?:opinions?|feelings?|experiences?|preferences?)\b|\bwhat can i do for you\b|\blet's continue working\b|\bstay up-to-date\b|\bhow can i help\s*\?/i;
/** Only fixed rules set or change anything. A model that says it did is wrong, and the person would rely on it. */
const CLAIM = /\b(?:i'll|i will) (?:be sure to |make sure to |definitely )?(?:let you know|notify you|call you|message you|check back|check in)\b|\bi(?:'ve| have|'ll| will|'m| am)? (?:just |now |already |going to )?(?:set|setting|ma(?:ke|king|de)|put|writ(?:e|ing|ten)|not(?:e|ed|ing)|updat(?:e|ed|ing)|add(?:ed|ing)?|creat(?:e|ed|ing)|sav(?:e|ed|ing)|delet(?:e|ed|ing)|remov(?:e|ed|ing)|cancell?(?:ed|ing)?|schedul(?:e|ed|ing)|sen[dt]|remind(?:ed)?)\b[^.!?]*\b(?:reminders?|alarms?|timers?|lists?|to-?dos?|notes?|calendar|e-?mails?|you (?:at|in|on|to|about|when|tomorrow))\b|\b(?:let's|let me|we can|we'll) (?:set|add|create|save|make|put)\b[^.!?]*\b(?:reminders?|alarms?|timers?|lists?|to-?dos?|notes?|calendar)\b|\b(?:reminder|alarm|timer|note|task) (?:has been|have been|is|was) (?:now )?(?:set|added|saved|deleted|created|removed|cancell?ed)\b|^(?:(?:ok(?:ay)?|sure|done|great|alright|yes)[,.! ]+)*(?:add(?:ed|ing)?|put(?:ting)?|set(?:ting)?|saved?|saving|created?|creating|updated?|updating|removed?|deleted?)\b[^.!?]*\b(?:your|the) (?:to-?do(?:s| list)?|(?:to do |task |shopping |grocery )?list|reminders?|notes?|calendar)\b/i;
export const falseClaim = (t: string): boolean => CLAIM.test(t.replace(/[’‘]/g, "'"));

export class ReplyShaper {
  private kept: string[] = []; private seen: string[]; private most: number; private asked = false; private list: number; private plainly: boolean; done = false;
  /** `said` is the user's message and `before` the last reply. Repeating either is not an answer. */
  /** `list` is how many things were asked for: each line is one, and nothing else stops it. With `plainly` it only answers, and never asks back. */
  constructor(most: number, said: string, before = '', { list = 0, plainly = false } = {}) { this.list = list; this.plainly = plainly; this.most = list ? list + 1 : most; this.seen = [said, ...(before.match(/[^.!?]+[.!?]*/g) ?? [])].map((t) => wordsIn(t).join(' ')).filter((t) => t.split(' ').length > 2); }
  /** Returns the sentence as it may be shown, or null when it should be left out. */
  take(sentence: string): string | null {
    if (this.done) return null; const s = quotes(sentence.replace(ROLE, '').trim()), w = wordsIn(s); if (!w.length) return null;
    if (BROKEN.test(s.replace(/[’‘]/g, "'")) || EMPTY.test(s.replace(/[’‘]/g, "'")) || falseClaim(s) || this.seen.some((x) => same(x, w))) return null;
    const letters = s.match(/\p{L}/gu) ?? []; if (letters.length > 6 && letters.filter((c) => /\p{Script=Latin}/u.test(c)).length < letters.length * 0.5) return null;
    // One question at a time. A second one makes a learner wonder which to answer.
    const question = /\?\s*$/.test(s); if (!this.list && question && (this.asked || (this.plainly && this.kept.length > 0))) return null;
    if (this.list) { const item = /^(?:\d{1,2}[.)]|[-•*])\s/.test(s), n = this.kept.filter((k) => /^\d/.test(k)).length; if (!item && this.kept.length) return null; const line = item ? `${n + 1}. ${s.replace(/^(?:\d{1,2}[.)]|[-•*])\s+/, '')}` : s; this.seen.push(w.join(' ')); this.kept.push(line); if (n + (item ? 1 : 0) >= this.list) this.done = true; return line; } this.asked ||= question;
    const fine = this.plainly && !this.kept.length ? s[0]!.toUpperCase() + s.slice(1) : s; this.seen.push(w.join(' ')); this.kept.push(fine); if (this.kept.length >= this.most || question) this.done = true; return fine;
  }
  get text(): string { return this.kept.join(this.list ? '\n' : ' '); }
  /** Small models often stop after a statement, and then the talk dies. A short question keeps the person speaking, which is the practice. */
  followUp(said: string, turn: number): string | null {
    if (this.plainly || this.asked || !this.kept.length || this.kept.length > 2 || /\?\s*$/.test(said) || /^(?:what|who|where|when|why|how|which|can|could|do|does|is|are|tell|give|explain|please|thanks?|thank you|bye|good ?night)\b/i.test(said.trim()) || said.trim().split(/\s+/).length < 4 || ORDER.test(said)) return null;
    // "What happened next?" only fits a story, told in the past.
    const fit = TOLD.test(said) ? FOLLOW_STORY : FOLLOW, q = one(fit, turn); this.asked = true; this.kept.push(q); return q;
  }
}
/** Whole quotes stay. One that was cut in half by the end of a sentence is closed, or taken away when it stands alone. */
const quotes = (t: string): string => { const inside = t.replace(/^["“]+/, ''), n = (s: string) => (s.match(/["“”]/g) ?? []).length; if (n(t) % 2 === 0) return t === inside || /^["“][^"“”]*["”]$/.test(t) ? t.replace(/^["“]([^"“”]*)["”]$/, '$1') : t; return n(inside) % 2 === 0 ? inside : /["”]$/.test(inside) && n(inside) === 1 ? inside.replace(/["”]$/, '') : `${inside}"`; };
/** Nearly the same words, in any order. */
function same(a: string, b: string[]): boolean { const x = new Set(a.split(' ')), y = new Set(b); if (x.size < 3 || y.size < 3) return a === b.join(' '); let both = 0; for (const w of y) if (x.has(w)) both++; return both / Math.max(x.size, y.size) > 0.85; }

const TOLD = /\b(?:yesterday|last (?:night|week|month|year)|ago|was|were|went|had|did|got|met|came|saw|said|told|shouted|made|found|lost|played|visited|worked|happened)\b/i;
/** Asked to do something, so a question about their life does not fit. */
const ORDER = /^(?:(?:hey|ok|okay|so|and|please|now|just)[ ,]+)*(?:translate|correct|write|check|fix|say|speak|open|play|stop|show|make|find|search|repeat|read|list|name|compare|define|summari[sz]e|help|describe|finish|teach|no|yes)\b/i;
const FOLLOW = ['Tell me a little more!', 'Go on, I’m listening.', 'And what comes next?', 'What makes it important to you?'], FOLLOW_STORY = ['What happened next?', 'How did you feel then?', 'And how did it end?', 'Who else was there?'];
const KEEP_TALKING = ['I’d love to hear more. Can you say a bit more about it?', 'Hmm, that’s interesting. What made you think of that?', 'Tell me more! I’m listening.', 'Oh! And how do you feel about that?', 'Can you give me an example?', 'I see! And what did you do then?', 'Say more, I’m curious now!', 'What is the best part of it for you?'];
/** Used when nothing usable was written. Honest and still friendly. */
const UNSURE = ['Good question! I’m not sure about that one.', 'Hmm, I don’t know that one well enough to answer.', 'I’m not sure, and I don’t want to guess. What do you think?', 'That one is too big for my small head. Can you ask it in another way?', 'I’d only be guessing, and you deserve better. Ask me something else?'];
export const fallback = (turn: number, said = ''): string => /\?\s*$|^(?:(?:okay|ok|so|and|well|please|hey)[ ,]+)*(?:tell me|explain|describe|give me|show me|what|who|where|when|why|how|which|can|could|do|does|did|is|are|will|would|should)\b/i.test(said.trim()) ? one(UNSURE, turn) : one(KEEP_TALKING, turn);
