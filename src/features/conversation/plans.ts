/**
 * Hears plans in ordinary talk: "I have a meeting at 2", "dentist friday 10am", "the call got moved to 5".
 * It only turns them into words that the request rules already understand, so a plan is checked and saved like any other reminder.
 * It stays silent when in doubt: habits, the past, questions and other people's plans are talk.
 */
import { ANY_TIME } from '../reminders/parse.ts';

const EVENT = "(?:(?:meeting|appointment|interview|class|exam|test|flight|train|bus|dinner|lunch|breakfast|brunch|party|wedding|presentation|demo|stand-?up|session|lesson|lecture|deadline|date|reservation|event|conference|webinar|match|game|check-?up|surgery|dentist|doctor|workout|movie|concert|trip|shift|review|sync|catch-?up|yoga|gym|birthday|anniversary|training|rehearsal|ceremony|function|viva|orientation|delivery|zoom|call)(?:e?s)?)";
const HAS_EVENT = new RegExp(`\\b${EVENT}\\b`, 'i'), HAS_TIME = new RegExp(ANY_TIME, 'i');
/** Habits, conditions and the past. */
const TALK = /\b(?:always|usually|often|sometimes|never|used to|normally|generally|if|when i|whenever|yesterday|last (?:night|week|month|year|time)|ago|was|were|went|missed|hate|wish|dream(?:ed|t)?)\b/i, HAD = /\b(?:had|been)\b/i;
/** Something you do, clear enough to be on a list or in a reminder. */
export const DOING = '(?:buy|call|phone|ring|pay|email|e-mail|mail|text|message|send|submit|book|clean|fix|finish|complete|write|get|pick up|return|renew|order|wash|cook|study|prepare|cancel|check|post|print|update|review|read|water|feed|walk|visit|meet|take|bring|collect|charge|repair|replace|sign|upload|download|register|apply|schedule|organi[sz]e|arrange|pack|iron|vacuum|mop|sweep|do|make|go to|go for|go|attend|join|start|practi[cs]e|exercise|deposit|withdraw|transfer|reply|respond|drop|install|backup|back up|plan|learn|test|deploy|push|wake up)';
const LEAD = /^(?:(?:so|ok|okay|hey|hi|hello|and|also|well|oh|wait|hmm|anyways?|alright|listen|look|today|right|now|please|yeah|yes|actually|by the way|btw|fyi|just|(?:please )?(?:don'?t|do not) (?:let me )?forget(?: that)?|remember(?: that)?(?= (?:i|my|we|there)\b)|note that|just so you know)\b[\s,.:-]*)+/i;
/** "…, update and set me a reminder": the wish at the end belongs to the plan before it. */
const WISH = /[\s,.;-]*(?:(?:so|and|then|please|can you|could you|will you|just|kindly|also|you can)\b[\s,]*)*(?:(?:update|save|note|add|put|log)(?: (?:it|that|this))?(?: down)?[\s,]*(?:and|then|,)[\s,]*)?(?:(?:set|add|create|make|put|give|keep)(?: up)?(?: me)?(?: an?| the)? (?:reminder|alarm)s?(?: (?:for|about) (?:it|that|this|me|the same))*|remind me(?: (?:about|of) (?:it|that|this))?|(?:save|add|update|note|put|log) (?:it|that|this)(?: down)?(?: (?:to|in|on|as) (?:my |a |the )?(?:calendar|reminders?|schedule|list))?)(?: (?:please|for me|too|as well))*[\s.!]*$/i;
/** What people add after the plan itself: "…and I'm so nervous". */
const REST = /(?:\s*[,.;!]\s*|\s+)(?:(?:and|but|so|because|as)\s+)?(?:i|i'm|i am|it|it's|he|she|they|that's|this is|wish me)\b.*$/i, NERVOUS = /\b(?:nervous|scared|afraid|worried|anxious|stress(?:ed|ful)?|tense|panick\w*|not ready|excited|can'?t wait)\b/i;

export interface Plan { /** The plan as a request the rules can read. */ text: string; /** They also said "remind me", so it may ask for whatever is missing. */ asked: boolean; /** Only a day is known and nobody asked for a reminder. */ feeling: 'nervous' | 'excited' | null }

export function planIn(input: string): Plan | null {
  let t = input.trim().replace(/[’‘]/g, "'"); if (!t || t.length > 260 || /\?\s*$/.test(t) || /^(?:what|when|where|who|why|how|is|are|do|does|did|was|were)\b/i.test(t)) return null;
  const without = t.replace(WISH, ''), asked = without !== t && without.trim().length > 0; t = without.replace(LEAD, '').replace(/[\s.!,]+$/, '');
  if ((!asked && (HAD.test(t) || TALK.test(t))) || t.split(/\s+/).length > 26) return null;
  const more = REST.exec(t.replace(/^(?:i|it|i'm|this is)\b/i, (m) => '_'.repeat(m.length))); let feeling: Plan['feeling'] = null;
  if (more) { const rest = t.slice(more.index); if (NERVOUS.test(rest)) feeling = /excited|can'?t wait/i.test(rest) ? 'excited' : 'nervous'; if (!HAS_TIME.test(rest) || !HAS_EVENT.test(rest)) t = t.slice(0, more.index).trim(); }
  const text = body(t, asked); return text && (asked || HAS_TIME.test(text)) ? { text, asked, feeling } : null;
}

/** "I go to the gym at 6" is a habit. "I need to go at 6" is a plan. */
const MUST = /\b(?:need to|have to|got to|gotta|must|should|supposed to|going to|gonna|will|want to|plan(?:ning)? to)\b|^(?:i|we)'ll\b/i;
function body(t: string, asked: boolean): string | null {
  let m; const event = (rest: string) => (HAS_EVENT.test(rest) ? `remind me about ${rest.replace(/^(?:my|our) /i, '')}` : null);
  if ((m = /^(?:can you |could you )?(?:schedule|arrange|set up|pencil in|add|put|block(?: out| off)?|plan) (.+?)(?: (?:to|on|in) (?:my |the )?(?:calendar|schedule|diary))?$/i.exec(t)) && (HAS_EVENT.test(m[1]!) || /^(?:can you |could you )?block/i.test(t))) return `remind me about ${m[1]!.replace(/^me /i, '')}`;
  // "I have to…", "I need to…": something to do at a time.
  if ((m = new RegExp(`^(?:(?:i|we)(?:'m| am| are|'re|'ve|'ll)? )?(?:need to|have to|got to|gotta|have got to|must|should|supposed to|going to|gonna|will|want to|plan to|planning to)?\\s*(${DOING}\\b.+)$`, 'i').exec(t)) && !/\b(?:you|yourself)\b/i.test(m[1]!) && (asked || MUST.test(t)) && (asked || (/^(?:i|we|need|have|got|gotta|must)\b/i.test(t) && CLOCK_TIME.test(m[1]!)) || (/\b(?:need to|have to|got to|gotta|must)\b/i.test(t) && /\b(?:by|on|before|tomorrow|next)\b/i.test(m[1]!)))) return `remind me to ${m[1]}`;
  if ((m = /^(?:i|we)(?:'ve| have|'ll have| will have| had|'ve got| have got| got| just got| also have| also got)(?: got)?(?: also)? (?!to\b)(.+)$/i.exec(t))) return /^(?:i|we)(?: just)? got (?:a |an |the )?(?:\w+ )?(?:call|email|message|text)\b/i.test(t) && !asked ? null : asked ? `remind me about ${m[1]}` : event(m[1]!);
  if ((m = /^(?:i|we)(?:'m| am|'re| are) (?:also )?(?:having|attending|joining|hosting) (.+)$/i.exec(t))) return event(m[1]!);
  if ((m = /^(?:i|we)(?:'m| am|'re| are) ((?:meeting|seeing|visiting|calling|leaving for|flying to|picking up) .+)$/i.exec(t)) && !/\byou\b/i.test(t) && CLOCK_TIME.test(t)) return `remind me about ${m[1]}`;
  if ((m = /^(?:i|we)(?:'m| am|'re| are|'ll| will)(?: going to)? (?:be (?:at|in)|going to|go to) (?:the |my )?(.+)$/i.exec(t))) return event(m[1]!);
  if ((m = /^(?:my|our|the) (.{2,50}?) (?:is|are) due (.+)$/i.exec(t))) return `remind me about ${m[1]} ${m[2]}`;
  if ((m = /^there(?:'s| is| will be|'ll be) (.+)$/i.exec(t))) return event(m[1]!);
  if ((m = new RegExp(`^((?:(?:my|our|the) .{0,50}?)?\\b${EVENT}(?: with .{2,30}?)?) (?:is|are|starts?|begins?|leaves|departs|arrives|lands|takes off|ends|closes|will be|is going to be|is scheduled(?: for)?|is set for|is booked for|is due|got moved to|was moved to|moved to) (.+)$`, 'i').exec(t))) return `remind me about ${m[1]!.replace(/^(?:my|our|the) /i, '')} ${m[2]}`;
  // "Interview monday 11am", "meeting w/ client 4pm": a note to self, without a verb.
  if (t.split(/\s+/).length <= 10 && HAS_EVENT.test(t) && HAS_TIME.test(t) && !/^(?:i|he|she|they|you|it|his|her|their|your|let'?s|this|that)\b/i.test(t) && !/\b(?:is|are|am|has|have|like|love|want|think|feel|good|bad|great|boring|long|about to|can|could|would)\b/i.test(t)) return `remind me about ${t.replace(/\bw\/\s*/i, 'with ').replace(/^(?:(?:just )?(?:got|have) )?(?:(?:my|our|the|an?) )?/i, '')}`;
  return asked && HAS_TIME.test(t) ? `remind me about ${t.replace(/^(?:my|our|the) /i, '')}` : null;
}
const CLOCK_TIME = /\b(?:at|by|around|from) (?:about )?(?:\d|noon|midnight|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter)|\b\d{1,2}(?::\d\d)? ?(?:am|pm)\b|\bin \d+ (?:min|hour)|\bo'?clock\b/i;

/** What someone says right after a reminder was set, or about one by name. `about` is empty for the last one. */
export type Change = { do: 'move'; about: string; time: string } | { do: 'again'; time: string } | { do: 'cancel'; about: string };
const AGAIN = '(?:i mean|no|oh|wait|sorry|actually|hmm|ok(?:ay)?|please|and|can you|could you|instead)';
export function changeIn(input: string): Change | null {
  const t = input.trim().replace(/[’‘]/g, "'").replace(/[\s.!]+$/, ''); if (/\?$/.test(t) || t.split(/\s+/).length > 14) return null; let m; const time = (s: string) => s.replace(/,? (?:instead|please|not .+|rather)$/i, '').replace(/,? (?:instead|please)$/i, '').trim(), ok = (s: string) => (HAS_TIME.test(s) || /^(?:at )?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i.test(s)) && s.split(/\s+/).length <= 6;
  if ((m = new RegExp(`^(?:${AGAIN}[ ,]+)*(?:make|change|move|shift|push|set|reschedule|postpone) (?:it|that|that one|this|this one)(?: back)?(?: to| at| for| till| until)? (.+)$`, 'i').exec(t)) && ok(time(m[1]!))) return { do: 'move', about: '', time: time(m[1]!) };
  if ((m = /^(?:(?:oh|no|wait|sorry|actually)[ ,]+)*(?:it's|it is|that's|its) (?:actually |now |really )?(?:at )?(.+)$/i.exec(t)) && ok(time(m[1]!)) && /^(?:(?:oh|no|wait|sorry|actually)\b|it'?s (?:actually|now|at)\b)/i.test(t) && /^(?:at )?(?:\d|noon|half|quarter|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)/i.test(m[1]!)) return { do: 'move', about: '', time: time(m[1]!) };
  if ((m = /^(?:no|wait|sorry|actually|oh)[ ,]+(?:(?:no|wait|sorry|actually)[ ,]+)*(?:at )?(\d.*|noon|tomorrow(?: at .+)?)$/i.exec(t)) && ok(time(m[1]!))) return { do: 'move', about: '', time: time(m[1]!) };
  if ((m = /^(?:(?:i mean|can you|please|and|no|sorry|ok(?:ay)?)[ ,]+)*(?:make|change|move|shift|push|reschedule|postpone) (?:the |my )?(.{2,40}?)(?: one)? (?:to|till|until) (.+)$/i.exec(t)) && ok(time(m[2]!)) && !/\b(?:reminder|alarm)\b/i.test(t)) return { do: 'move', about: m[1]!, time: time(m[2]!) };
  if ((m = /^(?:so |and |oh )*(?:my |the |our )?[a-z]+(?: [a-z]+)? (?:has |have |just )?(?:moved|pushed|shifted|changed|postponed) (?:it|that) (?:to|till|until) (.+)$/i.exec(t)) && ok(time(m[1]!))) return { do: 'move', about: '', time: time(m[1]!) };
  if ((m = /^(?:my |the |our )?(.{2,50}?) (?:(?:just )?(?:got|was|has been|is|is now|has|'s been) )?(?:moved|shifted|pushed|postponed|rescheduled|changed|preponed) (?:to|till|until|at) (.+)$/i.exec(t)) && HAS_EVENT.test(m[1]!) && ok(time(m[2]!))) return { do: 'move', about: m[1]!, time: time(m[2]!) };
  // "The meeting is at 5, not 4:30": only with a word that says it was different before.
  if ((m = /^(?:(?:no|wait|actually|sorry|oh)[ ,]+)*(?:my |the |our )(.{2,50}?) is (?:actually |now )?(?:at )?(.+?)(?:,? (?:not|instead of) .+| now| instead)$/i.exec(t)) && HAS_EVENT.test(m[1]!) && ok(m[2]!)) return { do: 'move', about: m[1]!, time: m[2]! };
  if ((m = /^(?:my |the |our )?(.{2,50}?) (?:(?:just )?(?:got|was|has been|is|is now) )(?:cancell?ed|called off|not happening)(?: (?:today|now|tomorrow))?$/i.exec(t)) && HAS_EVENT.test(m[1]!)) return { do: 'cancel', about: m[1]! };
  if ((m = /^(?:(?:and|also|plus|again)[ ,]+)+(?:remind me )?(?:again )?((?:at|on|in|the) .+|tomorrow.*|tonight.*|same time .+)$/i.exec(t)) ?? (m = /^(?:remind me )?(?:again )?(?:at )?(?:the )?(same time .+)$/i.exec(t))) { const w = m[1]!.replace(/,? (?:too|as well|also)$/i, ''); if (ok(w)) return { do: 'again', time: w }; }
  return null;
}
