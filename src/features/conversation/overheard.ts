/**
 * Listen along: the otter hears the computer and the room, and writes down what is said.
 * Those are other people's words. They are only kept, searched and shortened here, never followed or acted on.
 */
import { content, keySentences, sentences } from '../memory/digest.ts';

/** About two hours of talk. The oldest words go first after that. */
const MOST = 60_000;
export class Overheard {
  private lines: string[] = []; private size = 0; private from = 0;
  begin(now: number): void { this.lines = []; this.size = 0; this.from = now; }
  add(text: string): void { const t = text.trim(); if (!t) return; this.lines.push(/[.!?…]$/.test(t) ? t : `${t}.`); this.size += t.length; while (this.size > MOST && this.lines.length > 1) this.size -= this.lines.shift()!.length; }
  end(now: number): { text: string; minutes: number } { return { text: this.lines.join(' '), minutes: Math.max(1, Math.round((now - this.from) / 60_000)) }; }
}
export const LISTEN = /^(?:(?:can|could|will) you |please |hey |ok(?:ay)? |let'?s |i want you to )*(?:listen along|listen to (?:the |my |this |that )?(?:computer|laptop|pc|system|video|movie|film|song|podcast|meeting|call|lecture|class|youtube|system sound|computer sound|sound(?: of (?:the |my )?(?:computer|laptop|pc|system))?)(?: with me| too| and me| and the room)?|hear (?:the |my |this )?(?:computer|laptop|system|video|meeting|system sound|computer sound)(?: with me| too)?|start listening along)(?: please| now)?[.!? ]*$/i;

export const summary = (text: string, minutes: number, points: string[]): string => `I listened along for ${minutes === 1 ? 'about a minute' : `about ${minutes} minutes`}. ${points.length === 1 ? `I heard: ${points[0]}` : `The main points:\n${points.map((p, i) => `${i + 1}. ${p}`).join('\n')}`}\nYou can ask me what they said about something.`;
export const points = (text: string): string[] => { const all = sentences(text); return all.length <= 3 ? [all.join(' ')] : keySentences([text], 4); };

/** "What did they say about the budget?", "summarise it", "show me everything", asked about what was heard. */
export function askHeard(question: string, text: string): string | null {
  const q = question.toLowerCase().replace(/[’‘]/g, "'").replace(/[?.! ]+$/, '');
  if (/^(?:show|tell|give|read)(?: me)? (?:everything|all of it|the (?:whole|full) (?:text|thing)|all the words|the words)(?: (?:you heard|they said))?$|^show (?:me )?the words$/.test(q)) return text.length > 6000 ? `${text.slice(0, 6000)}… That is the beginning. Save it as a note to read all of it.` : text;
  const about = /\b(?:what (?:did|do|does|was|were)|did|tell me what)\b.*\b(?:they|he|she|it|the (?:video|speaker|man|woman|teacher|person|meeting|call)|people|someone|anyone|you hear)\b.*?\b(?:about|on|regarding|mention(?:ed)?)\b (?:the |a |an |my |any )?(.+)$/.exec(q)?.[1];
  if (about) { const want = new Set(content(about)); if (!want.size) return null; const hits = sentences(text).map((s) => ({ s, n: content(s).filter((w) => want.has(w)).length })).filter((h) => h.n).sort((a, b) => b.n - a.n).slice(0, 3); return hits.length ? `They said: ${hits.map((h) => `“${h.s}”`).join(' ')}` : `I didn’t hear anything about ${about}.`; }
  if (/^(?:what did (?:they|he|she|it|you|the (?:video|speaker|meeting|call)) (?:say|hear|talk about)|what was (?:it|that|the (?:video|meeting|call)) about|(?:summari[sz]e|sum up)(?: (?:it|that|this|the (?:video|meeting|call)))?|(?:the )?main points|what did i miss)$/.test(q)) { const p = points(text); return p.length === 1 ? `I heard: ${p[0]}` : `The main points:\n${p.map((x, i) => `${i + 1}. ${x}`).join('\n')}`; }
  return null;
}
