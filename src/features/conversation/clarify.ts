/**
 * Asks instead of guessing when a request is missing its most important part.
 * `then` is put in front of the next message, so "remind me" followed by "call mum at five" becomes one full request.
 */
import { oddRepeat } from '../reminders/parse.ts';

export interface Question { say: string; options?: string[]; then?: string }
const VAGUE = /^(?:something|this|that|it|things?|stuff|one|an? (?:thing|item))$/i;
export function clarify(text: string, first: boolean): Question | null {
  const t = text.trim().replace(/[’‘]/g, "'").replace(/[.!?]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|please|can you|could you|would you|quibbit)[, ]+)+/i, '').replace(/[, ]+please$/i, ''); if (t.split(/\s+/).length > 14) return null; let m;
  if (oddRepeat(t)) return { say: 'I can repeat a reminder every day, weekday, week or month. For anything else, tell me the next time, like “remind me in 2 hours”. Water, stretching and eye breaks can come as often as you like.' };
  // A time that does not exist, or has passed. The rest of the request is kept.
  if (/\bremind/i.test(t) && (m = /\b(?:at|by|for) ((?:2[4-9]|[3-9]\d):\d\d|\d{1,2}:[6-9]\d)\b/i.exec(t))) { const what = t.replace(m[0], '').replace(/\s+/g, ' ').trim(); return { say: `There is no ${m[1]} on my clock. What time do you mean?`, then: what }; }
  if (/\bremind/i.test(t) && (m = /\b(?:on )?(?:the )?((?:30|31)(?:st|th)?)(?: of)? (february|feb)\b|\b(?:on )?(february|feb) ((?:30|31)(?:st|th)?)\b|\b(?:on )?(?:the )?(31(?:st)?)(?: of)? (april|june|september|november)\b|\b(?:on )?(april|june|september|november) (31(?:st)?)\b/i.exec(t))) return { say: 'That day isn’t in the calendar. Which day do you mean?', then: t.replace(m[0], '').replace(/\s+/g, ' ').trim() };
  if (/^(?:(?:set|start) )?(?:a |the )?timer$/i.test(t)) return { say: 'Sure! For how long?', then: 'set a timer for' };
  if (/^remind me (?:(?:yesterday|last (?:week|month|night)|\d+ (?:minutes?|hours?|days?) ago)\b.*|(?!about\b).*\b(?:yesterday|last (?:week|month|night)|\d+ (?:minutes?|hours?|days?) ago))$/i.test(t) && !/\b(?:tomorrow|today|tonight|in \d+|at \d+)\b/i.test(t)) return { say: 'That time has already gone by. When should I remind you?', then: t.replace(/ ?\b(?:yesterday|last (?:week|month|night)|\d+ (?:minutes?|hours?|days?) ago)\b/i, '') };
  if (/^(?:reminders?|alarm|remind me|(?:set|create|make|add)(?: me)? (?:a|another|the)? ?(?:new )?(?:reminder|alarm)|remind me (?:of|about) (?:something|it|this|that))(?: for me)?$/i.test(t)) return { say: 'Sure! What should I remind you about, and when?', then: 'remind me to' };
  if (/^(?:(?:add|put)(?: (?:something|an? (?:item|thing|task)|this|it))? (?:to|on) (?:my |the )?(?:to-?do )?(?:list|to-?dos?)|(?:add|create|make)(?: me)? (?:a |an )?(?:new )?(?:to-?do|task))$/i.test(t)) return { say: 'What should I add to your list?', then: 'add to-do' };
  if (/^(?:take|make|write|add|create|save)(?: me)? (?:a |down a )?(?:quick |new )?note$|^(?:note|write) (?:this|it|something)(?: down)?$/i.test(t)) return { say: 'I’m ready. What should I write down?', then: 'take a note:' };
  if (/^(?:i need |i want )?(?:some )?help(?: me)?$/i.test(t)) return { say: 'Of course. What would help you most right now?', options: ['Practise English', 'Plan something', 'I’m stressed', 'Set a reminder'] };
  if (/^practi[cs]e(?: english| speaking)?$/i.test(t)) return { say: 'Lovely! What shall we practise?', options: ['Practise for an interview', 'Quiz me', 'Ask me a question'] };
  if (/^plan something$/i.test(t)) return { say: 'I like plans! What do you want to get done?', then: 'help me plan' };
  if ((m = /^(?:help me|i need (?:your |some )?help) (?:with|on) (?:my |the |a |an )?(.{3,60})$/i.exec(t)) && !/\b(?:english|interview|practi[cs]e|grammar)\b/i.test(m[1]!)) return VAGUE.test(m[1]!) ? { say: 'Happy to help! What is it about?', then: 'help me with' } : { say: `Happy to help with your ${m[1]}. What do you need first?`, options: [`Plan ${m[1]}`, `Practise ${m[1]}`, 'I want to talk'] };
  if (/^i (?:have|'ve got) (?:a|this) (?:problem|issue|question|doubt)$|^i need (?:some |your )?advice$|^can i ask (?:you )?(?:something|a question)$/i.test(t)) return { say: 'I’m listening. What happened, and what would a good result look like?' };
  if (/^i (?:can't|cannot|don't know how to) decide$|^help me (?:to )?(?:decide|choose)$/i.test(t)) return { say: 'Let’s look at it together. What are your two best options, and what matters most to you?' };
  if (first && /^(?:do|fix|change|send|make|open|delete|finish) (?:it|that|this)$/i.test(t)) return { say: 'I want to get it right. What exactly should I do?' };
  return null;
}
