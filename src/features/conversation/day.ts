/**
 * Turns "I have a few calls to make and need to go out for shopping" into separate things to do, for planning a day.
 * People answer "what is on your plate" in one breath, so the words around each thing have to go.
 */
import { itemsIn } from './todos.ts';

const DO = 'make|do|send|write|finish|buy|pay|attend|clean|fix|read|submit|prepare|return|visit|call|check|review|complete|get|cook|wash|pack|answer|reply to|join|give|take', upper = (s: string) => s && s[0]!.toUpperCase() + s.slice(1);
/** Says that there is work, but not which. */
const EMPTY = /^(?:(?:some|a few|few|many|a lot of|lots of|lot of|several|couple of|my|the|more|other|\d+) )*(?:tasks?|things?|works?|stuff|to-?dos?|jobs?)(?: (?:to|i (?:need|have) to) (?:do|finish|complete|get done))?$/i;
function plain(part: string): string {
  let t = part.trim().replace(/^(?:(?:and|then|also|so|well|um+|first|next|today|tomorrow|okay|ok|plus|maybe|after that)\b[\s,]*)+/i, '').replace(/^(?:(?:i|we)(?:'ve| have|'ll| will)?(?: also| still)? )?(?:have got|have|got|need|want|must|should|gotta|there(?:'s| is| are))(?: to)?\s+/i, '').replace(/^to\s+/i, '').replace(/[\s.!]+$/, '');
  if (EMPTY.test(t)) return ''; const m = new RegExp(`^(?:(a|an|the|some|my|a few|few|a couple of|couple of|several|many|\\d+|two|three|four|five) )?(.{2,40}?) to (${DO})$`, 'i').exec(t); if (m) t = `${m[3]} ${m[1] ? `${/^(?:few|couple of)$/i.test(m[1]) ? `a ${m[1]}` : m[1]} ` : ''}${m[2]}`;
  return t.replace(/^go(?:ing)? (?:out )?(?:for|to do) (?:the |some )?(shopping|groceries|grocery shopping|a walk|a run|lunch|dinner)\b/i, (_m, w: string) => (/^groc/i.test(w) ? 'buy groceries' : /^shop/i.test(w) ? 'go shopping' : `go for ${w}`));
}
export function dayItems(said: string): string[] {
  const parts = said.replace(/[’‘]/g, "'").split(/\s*[,;\n]\s*|\.\s+|\s+(?:and|then|also|plus)\s+(?=(?:(?:i|we)\b|need|have|want|must|then|also|to|a |some|few|\d|(?:two|three|four|five|six|several|many)\b|the|my|go|call|buy|pay|make|do|send|write|finish|clean|fix|cook|pick|meet|attend|visit|get|check|submit|prepare|return|email|wash|study|read|work|book|order))/i).map(plain).filter(Boolean);
  return parts.length ? itemsIn(parts.join(', ')).filter((i) => !EMPTY.test(i)).map(upper).slice(0, 12) : [];
}
/** "I have tasks to do, a few calls to make and need to go shopping", said outside of a plan. */
export const listsWork = (said: string): boolean => /^(?:(?:so|ok|okay|well|today|tomorrow|and|yes)[\s,]+)*(?:i|we)(?:'ve got| have| got| need)\b.*\bto (?:do|make|send|finish|write|pay|buy|attend)\b/i.test(said) && !/\?|\b(?:because|but|if|you|had to|no idea|nothing)\b/i.test(said) && said.split(/\s+/).length <= 45;
