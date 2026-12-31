/**
 * Things the app can do, asked for in plain English: "please don't let my laptop sleep tonight", "tell me when the training is done".
 * Only fixed rules decide this, never a model, so it works without any AI and nothing is ever claimed that did not happen.
 * A sentence has to ask for it. "My laptop went to sleep in the meeting" is a story and stays one.
 */
import { severalRequests } from './split.ts';
import { clock, untilIn } from '../../shared/awake.ts';
import type { Settings } from '../../shared/types.ts';

export type Room = Settings['room'];
export type Command =
  | { do: 'set'; change: Partial<Settings>; say: string } | { do: 'say'; say: string }
  | { do: 'room'; room: Room } | { do: 'watch'; name: string; /** Asked with "tell me when", so it deserves an answer even when nothing by that name runs. */ sure: boolean } | { do: 'fix' } | { do: 'hide' } | { do: 'show' } | { do: 'status'; what: 'battery' | 'memory' | 'disk' }
  | { do: 'mic' } | { do: 'clear' } | { do: 'forget' } | { do: 'ai'; where: 'online' | 'local' } | { do: 'focus'; minutes: number } | { do: 'unfocus' }
  | { do: 'plan'; topic: string; interview: boolean } | { do: 'topics'; topics: string[] };
export interface Heard { found: Command[]; /** What is left of the message, which may hold another request. */ rest: string }

const POLITE = /^(?:(?:hey|hi|hello|ok|okay|alright|so|and|also|then|please|now|just|well|actually|oh|yes|yeah|um|uh|quickly|kindly|maybe|you can(?= (?:turn|switch|stop|put|start|close|go back|use|disable|enable)\b)|can you|could you|would you|will you|can u|i want you to|i need you to|i'd like you to|i would like you to|i want to|i'd like to|i would like to|i need to|can i|could i|can we|could we|make sure(?: that)?|go ahead and|let's|lets|help me(?: to)?|it would be (?:great|nice) if you (?:can|could)|do me a favor and|do me a favour and) )+/;
const ENDS = /(?: (?:please|for me|right now|now|thanks|thank you|again|okay|ok|will you|can you|today|a bit|buddy))+$/;
export const plainly = (text: string): string => text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,;:"“”]+/g, ' ').replace(/\s+/g, ' ').trim().replace(POLITE, '').replace(ENDS, '').trim();

const MACHINE = "(?:(?:my|the|this|your) )?(?:screen|computer|laptop|pc|system|display|machine)", MODE = "(?:the |my )?(?:(?:no|know|know?t|non|never)[- ]?sleep|stay[- ]awake|keep[- ]awake|awake)(?: mode| option| thing)?";
const TURN = '(?:turn|switch|put|set|start|enable|activate|use)', OFF = '(?:turn|switch|stop|end|disable|deactivate|cancel|put)';
const NO_SLEEP = new RegExp(`^(?:${TURN}(?: it)?(?: on| in| to| into)? ${MODE}(?: on)?|(?:go |be )?(?:in|into|on) ${MODE}|${MODE}(?: on)?|(?:don't|do not|never|not) (?:let |allow |want )?${MACHINE} (?:to )?(?:go(?:ing)? to |fall(?:ing)? a|goes to )?sleep|(?:stop|prevent) ${MACHINE} (?:from )?(?:going to )?sleep(?:ing)?|(?:keep|leave) ${MACHINE} (?:awake|on|running|active|alive)|${MACHINE} (?:doesn't|does not|should not|shouldn't|must not|won't|never|can't) (?:go to |fall a|goes to )?sleeps?)\\b`);
const MAY_SLEEP = new RegExp(`^(?:${OFF}(?: it)?(?: off| out of)? ${MODE}(?: off)?|${MODE} off|(?:let )?${MACHINE} (?:can|may|should) (?:go to )?sleep|let ${MACHINE} (?:go to )?sleep|go back to normal sleep)\\b`);

/** What a person calls a job that runs, without its name. */
const JOB = /^(?:(?:my|the|this|that|a) )?(?:(?:long|current|running|background|whole) )?(?:program|programme|training|script|job|task|process|build|download|app|agent|agents|code|command|install(?:ation)?|update|render(?:ing)?|export|upload|test|tests|it|everything)(?: (?:run|job|script|program))?$/;
/** These end too, but the computer cannot see it. */
const HUMAN = /\b(?:meeting|call|class|lesson|break|lunch|dinner|movie|film|match|game|day|week|sale|exam|interview|rain|focus|session|time|timer|he|she|they|you|i|we|mom|dad|food|water|laundry|oven)\b/;
const DONE = '(?:is |are |has |have |gets? )?(?:done|over|finish(?:es|ed)?|ends?|ended|stops?|stopped|completes?|completed|complete|ready)';

const SWITCHES: [RegExp, keyof Settings, string, string][] = [
  [/(?:hide|hidden|hiding).{0,20}\b(?:screen ?shar\w*|shar\w+ (?:my |the )?screen|presentation|shared screens?)|(?:show|visible).{0,24}\b(?:screen ?shar\w*|shar\w+ (?:my |the )?screen|presentation|shared screens?)/, 'hideShared', 'Okay. Others won’t see me when you share your screen.', 'Okay. Others can see me when you share your screen.'],
  [/(?:quiet|silent|silence|talk|speak|mute).{0,16}\b(?:in|during|on|while) (?:my |a |the )?(?:calls?|meetings?)\b/, 'quietCalls', 'Okay, I stay silent while you are in a call.', 'Okay, I may talk during calls too.'],
  [/\b(?:start|open|launch|begin)\b.{0,24}\b(?:with|when|as soon as|after|on|at) (?:my |the )?(?:computer|laptop|pc|system|windows|login|startup|start up|boot)\b/, 'startAtLogin', 'Okay, I’ll be here whenever the computer starts.', 'Okay, I only start when you open me.'],
  [/\b(?:desktop shortcut|shortcut (?:on|to|from) (?:my |the )?desktop|desktop icon)\b/, 'desktopShortcut', 'Done. The shortcut is on your desktop.', 'Okay, no shortcut on the desktop.'],
  [/\balways (?:be )?ready\b/, 'alwaysReady', 'Okay, I stay ready, so I answer sooner. It uses about 1 GB of memory.', 'Okay, I give the memory back when we don’t talk.'],
  [/^(?:(?:don't|do not|never|stop|start|always|you (?:can|may)) )(?:remember(?:ing)?|learn(?:ing)?) (?:(?:new|any|more) )*(?:(?:things?|anything|stuff|facts?) )?(?:about me|from (?:me|our chats?))$|^(?:turn|switch) (?:on|off) (?:your |the )?memory$|^(?:turn |switch )?(?:your |the )?memory (?:on|off)$/, 'useMemory', 'Okay, I’ll remember what you tell me about yourself.', 'Okay, I won’t remember new things about you.'],
  [/\b(?:switch|change|shift|move)\w* (?:between )?(?:modes?|rooms?|tabs?)? ?(?:by yourself|automatically|on your own)\b|\bauto(?:matic)?[- ]?(?:switch|shift)\w*\b/, 'autoRoom', 'Okay, I switch between General, Practice and Conversation by myself.', 'Okay, I only switch when you say so.'],
  [/\b(?:connect|link|share|use)\b.{0,24}\b(?:our |my |the )?(?:conversations?|talks|private talks?)\b.{0,24}\b(?:rest|everything|other|general|memory|practice)\b/, 'linkTalks', 'Okay. What you tell me in Conversation may help me everywhere else too.', 'Okay. What you tell me in Conversation stays there.'],
];
const NEGATIVE = /^(?:don't|do not|never|stop|disable|(?:turn|switch) off|no|remove|delete|disconnect|unlink|quit)\b|\b(?:off|visible)$|^show\b|^you (?:can|may) (?:talk|speak|show|be visible)/;
/** A wish starts with one of these. A story starts with someone or something. */
const ORDER = /^(?:turn|switch|set|start|stop|don't|do not|never|no|hide|show|stay|be|keep|make|create|put|add|remove|delete|open|launch|remember|learn|always|connect|link|share|use|disable|enable|mute|you (?:can|may|should)|only|disconnect|unlink|auto\w*|change|move|quit|your memory|memory)\b/;

const ROOMS: [RegExp, Room][] = [
  [/^(?:(?:turn|switch|change|go|move|start|open|use|set|put|enter|be|get)(?: (?:it|me|us|back|over|on|to|in|into))* )?(?:the |a |your )?(?:conversation|friend|friendly|listener|listening|casual talk|heart to heart|just talk)(?: (?:mode|room|tab))(?: on)?$/, 'talk'],
  [/^(?:be|become|act like|be like) (?:my|a) (?:good |best |close |real )?(?:friend|listener|buddy)(?: (?:today|tonight|for a while|and listen(?: to me)?|for a moment))*$|^(?:have|start) (?:a |some )?(?:(?:real|good|proper|casual|nice|normal|little|quick) )*(?:conversation|talk|heart to heart|chat)(?: with (?:me|you))?$|^(?:talk|only talk|simply talk)(?: (?:with|to) (?:me|you))?(?: (?:for a (?:while|bit|minute)|like friends|casually|about (?:life|my day|something personal)))*$|^(?:someone|somebody) (?:to|who) (?:listen|talk to|listens?)(?: to(?: me)?)?$|^(?:i )?(?:just |only |really )*(?:want|need) (?:someone|somebody) (?:to |who )?(?:listens?|talk)(?: to)?(?: me)?$|^(?:listen to me|share something(?: (?:personal|with you))?|tell you something(?: personal)?|get something off my chest|vent(?: a (?:bit|little))?)$/, 'talk'],
  [/^(?:(?:turn|switch|change|go|move|start|open|use|set|put|enter|get)(?: (?:it|me|us|back|over|on|to|in|into))* )?(?:the |a |your )?(?:practi[cs]e|practi[cs]ing|teacher|mentor|coach|coaching|english)(?: (?:mode|room))(?: on)?$|^(?:be|become|act like) (?:my|a|an) (?:(?:english|speaking|good) )*(?:teacher|mentor|coach|tutor)$/, 'practice'],
  [/^(?:(?:turn|switch|change|go|move|get|come|set)(?: (?:it|me|us|back|over|to|in|into))* )?(?:the |a |your )?(?:general|normal chat|usual|regular|everyday)(?: (?:mode|room|tab|chat))?$|^(?:leave|end|stop|exit|close|quit|get (?:me )?out of|get out from|turn off|switch off) (?:the |this )?(?:conversation|practi[cs]e|friend|mentor)(?: (?:mode|room))$/, 'general'],
];
const topicOf = (t: string): string => t.replace(/^(?:(?:about|on|for|the|a|an|my|to|learn|learning|study|studying|explain|explaining|speak|speaking|talk|talking|practi[cs]e|understand|how to (?:speak|talk) about) )+/, '').replace(/ (?:step by step|in order|from (?:zero|scratch|the (?:beginning|start|basics))|for (?:a |an |the |my )?beginners?|in (?:a )?(?:structured|ordered|clear|good) (?:way|order|manner))\b.*$/, '').trim();

/** One clause, already plain. `whole` is the full message, which may name the time. */
function one(t: string, whole: string, s: Settings, now: number): Command | null {
  if (!t || t.split(' ').length > 24) return null; let m;
  if (/^(?:is|are) (?:the )?(?:no sleep|keep awake)(?: mode)? (?:on|off|active|enabled|running)$|^(?:will|does|is|can) (?:my |the |this )?(?:screen|computer|laptop|pc) (?:stay(?:ing)? awake|(?:go to |going to )?sleep)$|^how long (?:is|will) .{0,20}(?:no sleep|awake)\b/.test(t)) return { do: 'say', say: !s.keepAwake ? 'No sleep is off, so the screen can sleep as usual. Say “turn on no sleep” to change that.' : `No sleep is on${s.awakeUntil ? ` until ${clock(s.awakeUntil, now)}` : ' until you turn it off'}.` };
  if (MAY_SLEEP.test(t)) return { do: 'set', change: { keepAwake: false, awakeUntil: 0 }, say: 'Okay, the screen can sleep again.' };
  if (NO_SLEEP.test(t)) { const until = untilIn(whole, now); return { do: 'set', change: { keepAwake: true, awakeUntil: until }, say: until ? `Okay, no sleep until ${clock(until, now)}. After that the screen can sleep again.` : 'Okay, no sleep. The screen and computer stay awake until you say “the screen can sleep”. Closing the lid still puts it to sleep.' }; }
  if ((m = new RegExp(`^(?:tell|let|inform|notify|alert|ping|call|remind|wake)(?: me)?(?: know| up)? (?:when|once|as soon as|after|if) (.{2,60}?) ${DONE}$`).exec(t)) || (m = /^(?:watch|keep an eye on|monitor)(?: over)? (.{2,60}?)(?: and (?:tell|let|notify) me\b.*)?$/.exec(t))) {
    const name = m[1]!.trim(), sure = !/^(?:watch|keep an eye|monitor)/.test(t); if (JOB.test(name)) return { do: 'watch', name: '', sure }; if (HUMAN.test(name)) return null;
    // "Watch a film" is a wish for the evening. A program has a name without "a" in front.
    return /^(?:a|an|some|me|out|this|that|my back)\b/.test(name) ? null : { do: 'watch', name: name.replace(/^(?:my|the) /, '').replace(/ (?:program|script|job|process|app|training)$/, ''), sure };
  }
  if (/^(?:fix|correct|check|improve|mend|look at|proofread|polish) (?:(?:the|my|this|that|what|whatever) )*(?:(?:english|text|sentence|message|mail|email|e-mail|writing|paragraph|grammar|words|one|thing|it) )?(?:(?:that|which|in|on|from|of) )*(?:i(?:'ve| have)? (?:just )?copied|copied (?:text|sentence|message|english|one)|(?:my |the )?clipboard)$/.test(t)) return { do: 'fix' };
  for (const [re, room] of ROOMS) if (re.test(t)) return { do: 'room', room };
  if (ORDER.test(t)) for (const [re, key, on, off] of SWITCHES) if (re.test(t)) { const yes = key === 'hideShared' && /\b(?:don't|do not|never) (?:show|be visible)/.test(t) ? true : key === 'quietCalls' && /^(?:don't|do not|never|no|stop) (?:talk|speak)/.test(t) ? true : !NEGATIVE.test(t); return { do: 'set', change: { [key]: yes } as Partial<Settings>, say: yes ? on : off }; }
  if (/^(?:hide|hide yourself|go away(?: for (?:a )?(?:while|bit|now|moment|minute))?|disappear|get out of (?:the|my) way|leave (?:the|my) (?:screen|desktop)|don't show yourself)$/.test(t)) return { do: 'hide' };
  if (/^(?:show yourself|come back(?: here)?|appear|come out)$/.test(t)) return { do: 'show' };
  if (/\b(?:battery|charge)\b/.test(t) && /^(?:what(?:'s| is)|how (?:much|full|is)|check|tell me|do i have|is)\b/.test(t) && !/\b(?:saver|saving|mean|made|car|phone|does|work)\b/.test(t)) return { do: 'status', what: 'battery' };
  if (/^(?:how much|check|what(?:'s| is)|is|do i have|tell me).{0,24}\b(?:memory|ram)\b.{0,24}\b(?:free|left|used|usage|full|available|using|status)$|^(?:what|which) (?:app|program|thing)s? (?:is|are|uses?) (?:using )?(?:the )?(?:most |so much |all (?:the |my )?)?(?:memory|ram)$|^(?:memory|ram) (?:status|usage)$|^why is (?:my |the )?(?:computer|laptop|pc) (?:so |this )?slow$/.test(t)) return { do: 'status', what: 'memory' };
  if (/^(?:how much|check|what(?:'s| is)|is|do i have).{0,24}\b(?:disk|storage|drive)\b(?! (?:do you|are you)).{0,20}\b(?:free|left|space|full|available|status)$/.test(t)) return { do: 'status', what: 'disk' };
  if (/^(?:turn|switch) off (?:the |my |your )?(?:microphone|mic)$|^(?:microphone|mic) off$|^(?:mute|close) (?:the |my )?(?:microphone|mic)$|^stop (?:the )?(?:microphone|mic|recording|hearing me)$/.test(t)) return { do: 'mic' };
  if (/^(?:clear|delete|erase|empty|wipe|reset) (?:the |this |our |my |all (?:the |our |my )?)?(?:chat|chats|conversation|messages|chat history)$/.test(t)) return { do: 'clear' };
  if (/^(?:forget|delete|erase|clear) (?:everything|all)(?: (?:that )?you (?:know|remember|learned|learnt|have)(?: (?:about|from|on) me)?| about me| i told you)$|^(?:clear|erase|delete|wipe) your memory(?: (?:of|about) me)?$/.test(t)) return { do: 'forget' };
  if ((m = /^(?:use|switch to|change to|go to|go|turn on|connect to|talk with|answer with)(?: the| your)? (online|local|offline|cloud|internet|on[- ]device|private)(?: (?:ai|model|mode|brain|chat|one))?$/.exec(t))) return { do: 'ai', where: /online|cloud|internet/.test(m[1]!) ? 'online' : 'local' };
  if ((m = /^(?:remind|tell|warn|notify) me (\d{1,2}|five|ten|fifteen|thirty) min(?:ute)?s? (?:before|earlier than|ahead of) (?:my |the |all |every |each |a )*(?:reminders?|meetings?|events?|everything|it)$/.exec(t)) || (m = /^(?:set|change|make) (?:the |my )?(?:early warning|heads up|early reminder)s? (?:to |at )?(\d{1,2}) min(?:ute)?s?$/.exec(t))) { const n = { five: 5, ten: 10, fifteen: 15, thirty: 30 }[m[1]!] ?? Number(m[1]), near = [5, 10, 15, 30].reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)); return { do: 'set', change: { headsUp: near as Settings['headsUp'] }, say: `Okay, I tell you ${near} minutes before each reminder.${near === n ? '' : ' That is the closest I can do.'}` }; }
  if ((m = /^(?:set|change|make) (?:the |my )?(?:focus|focus time|focus length|focus sessions?|focus timer)(?: time)? (?:to|be|at) (\d{1,3})(?: ?min(?:ute)?s?)?(?: long)?$/.exec(t)) && +m[1]! >= 5 && +m[1]! <= 180) return { do: 'set', change: { focusMinutes: +m[1]! }, say: `Okay, focus sessions are ${+m[1]!} minutes now. Say “focus” to start one.` };
  if ((m = /^(?:start|begin|do|run|open|set) (?:a |an |my |the |another )?(?:(\d{1,3})[- ]min(?:ute)? )?(?:focus|pomodoro|deep work)(?: (?:session|time|mode|timer|block))?(?: (?:for|of) (\d{1,3}|an?|one|two|half an) ?(min(?:ute)?s?|hours?))?$/.exec(t))) { const n = m[1] ?? m[2], many = n ? ({ a: 1, an: 1, one: 1, two: 2, 'half an': 0.5 }[n] ?? Number(n)) * (/^h/.test(m[3] ?? '') ? 60 : 1) : s.focusMinutes; return { do: 'focus', minutes: Math.max(5, Math.min(180, Math.round(many))) }; }
  if (/^(?:stop|end|finish|cancel|quit) (?:focusing|focussing|concentrating|the focus|my focus|focus)$/.test(t)) return { do: 'unfocus' };
  // A structured way through a topic.
  if ((m = /^(?:make|create|prepare|build|give|write|plan|design|set up|draw up|get)(?: (?:me|us))? (?:a |an |the |some )?(?:(?:structured|ordered|full|complete|proper|detailed|step by step|clear|simple|good|study|learning|practi[cs]e|speaking) )*(?:plan|path|course|roadmap|outline|curriculum|syllabus|schedule|steps|list of (?:topics|steps|things)|topics)(?: (?:to|for|about|on|of|that|which|i|can|should|so))* (.{2,80})$/.exec(t)) || (m = /^(?:prepare|teach|train|coach)(?: me)? (?:(?:for|on|about|in) )?(.{2,80}?) (?:step by step|in order|from (?:zero|scratch|the (?:beginning|start|basics))|in (?:a )?(?:structured|ordered) (?:way|order|manner))$/.exec(t)) || (m = /^(?:learn|study|prepare)(?: about)? (.{2,60}?) (?:for|before) (?:my |an |the |a )?(?:job )?interview$/.exec(t)) || (m = /^(?:learn|study)(?: about)? (.{2,60}?) (?:step by step|in order|from (?:zero|scratch))$/.exec(t))) {
    const interview = /\binterviews?\b/.test(t), topic = topicOf(m[1]!).replace(/\b(?:job )?interviews?\b/, '').replace(/^(?:an?|my|the|for) | (?:for|in|my|an?|the)$/g, '').trim();
    // "Make a plan for tomorrow" is about the day, not about a topic.
    if (topic.length > 1 && !/^(?:me|my|today|tomorrow|tonight|day|the day|week|weekend|month|morning|evening|trip|party|birthday|dinner|lunch|it|this|that|do|buy|get)\b|\b(?:today|tomorrow|tonight|trip|party|shopping|groceries)\b/.test(topic)) return { do: 'plan', topic, interview };
  }
  return null;
}
/** Adds several practice topics at once. Read from the original words, because capitals and commas matter. */
function several(text: string): Command | null {
  const m = /^(?:(?:please|can you|could you|ok|okay|and|also) )*(?:add|save|put|keep) (?:the topics? |these(?: topics)?:? )?(.{3,400}?) (?:to|in|into|as) (?:my |the )?(?:practi[cs]e(?: topics?| list| page)?|topics)[.! ]*$/i.exec(text.trim()); if (!m) return null;
  const parts = m[1]!.split(/\s*(?:,|;|\n)\s*(?:and )?|\s+and\s+/i).map((x) => x.replace(/^["“]|["”]$/g, '').trim()).filter((x) => x.length > 1); return parts.length > 1 && parts.length <= 12 && parts.every((x) => x.split(/\s+/).length <= 6) ? { do: 'topics', topics: parts.map((x) => x[0]!.toUpperCase() + x.slice(1)) } : null;
}
/** Everything in the message that the app can do at once, and what is left of it. */
/** "Turn off no sleep, be quiet in calls and remind me at 6 to call mum": each part is a request of its own, with its own time. Anything less clear is read as one sentence. */
function parted(text: string, s: Settings, now: number): Heard | null {
  const parts = text.split(/\s*[,;.!?]+\s+(?:(?:and|then|also|plus)\s+)*|\s+(?:and|then|also|plus)\s+(?:(?:then|also)\s+)*/i).map((p) => p.trim()).filter(Boolean); if (parts.length < 2 || parts.length > 8) return null;
  const found: Command[] = [], rest: string[] = []; for (const p of parts) { const own = plainly(p), c = rest.length ? null : one(own, own, s, now); if (c) found.push(c); else rest.push(p); }
  // Commands come first, then something to save. In any other order the words may belong together, as in "remind me to cook and watch Netflix".
  if (!found.length || (!rest.length && found.length < 2)) return null; if (!rest.length) return { found, rest: '' };
  const left = rest.join(' and '); return SAVES.test(left) && severalRequests(left, now).length ? { found, rest: left } : null;
}
const SAVES = /^(?:please )?(?:remind me|wake me|set (?:me )?(?:an?|the) (?:reminder|alarm)|add|put|(?:take|make|write) (?:me )?a note|note (?:down|that)|write down)\b/i;
export function commandsIn(text: string, s: Settings, now = Date.now()): Heard {
  const none = { found: [], rest: text }; if (text.length > 400) return none; const list = several(text); if (list) return { found: [list], rest: '' };
  const whole = plainly(text), chain = parted(text, s, now); if (chain) return chain;
  const all = one(whole, whole, s, now); if (all) return { found: [all], rest: '' };
  const parts = text.split(/(?:[.!?,;]+\s+|\s+(?:and then|and also|and|then|so|but|because)\s+)/i).map((x) => x.trim()).filter(Boolean); if (parts.length < 2 || parts.length > 8) return none;
  const found: Command[] = [], rest: string[] = []; for (const p of parts) { const c = one(plainly(p), whole, s, now); /* In a longer story "come back" or "go away" is not meant for the otter. */ if (c && !['hide', 'show', 'clear', 'forget', 'plan'].includes(c.do) && !(c.do === 'watch' && !c.sure)) found.push(c); else rest.push(p); }
  return found.length ? { found, rest: rest.join(', ') } : none;
}
