/**
 * Short guided talks: looking back on a day, and turning a wish into a first step with a time.
 * Each asks one question at a time and can be stopped with "never mind". Pure functions: the conversation service does what they decide.
 * Why these two: noticing good things and "when it is X, I will do Y" plans are among the better tested small exercises.
 */
export type Flow = { kind: 'checkin'; step: 0 | 1 | 2; mood: number; good: string } | { kind: 'plan'; step: 0 | 1 | 2; goal: string; first: string } | { kind: 'day'; when: 'today' | 'tomorrow'; /** Things that still need a time. */ left: string[]; asked: boolean };
export type Result = { do: 'checkin'; mood: number; good: string; next: string } | { do: 'plan'; goal: string; first: string; when: string } | { do: 'day'; said: string; when: 'today' | 'tomorrow' };
export interface Turn { flow: Flow | null; say: string; options?: string[]; result?: Result }

export const MOODS = ['Great', 'Good', 'Okay', 'Low', 'Very low'];
const FEEL: [RegExp, number][] = [[/\b(?:very (?:low|bad|sad)|awful|terrible|horrible|worst|miserable)\b/i, 1], [/\b(?:not (?:so |very |too |that )?(?:good|great|well)|low|bad|sad|tired|stress\w*|hard|rough|difficult|tough|exhaust\w*|down)\b/i, 2], [/\b(?:okay|ok|fine|so-so|average|normal|alright|not bad)\b/i, 3], [/\b(?:great|amazing|awesome|excellent|fantastic|wonderful|best|super)\b/i, 5], [/\b(?:good|nice|happy|well|better|productive|calm)\b/i, 4]];
export const moodOf = (t: string): number | null => (/\bnot bad\b/i.test(t) ? 3 : FEEL.find(([r]) => r.test(t))?.[1] ?? (/^[1-5]$/.test(t.trim()) ? Number(t) : null));
const tidy = (t: string) => t.trim().replace(/\s+/g, ' ').replace(/[.!]+$/, '').slice(0, 300), none = (t: string) => /^(?:nothing|no|none|nope|skip|not (?:really|now)|i don'?t know|idk)[.! ]*$/i.test(t.trim());

/** "Let's look back on my day", "help me plan my presentation". */
export function wantsFlow(text: string): Flow | null {
  const t = text.trim().replace(/[’‘]/g, "'"); if (t.split(/\s+/).length > 18 || /^(?:what|why|how)\b/i.test(t)) return null;
  if (/\b(?:(?:daily|evening) (?:reflection|review|check-?in)|reflect (?:with me|on my day)|look(?:ing)? back on (?:my|the) day|(?:three|my|some|share) good things|good things (?:exercise|today|from today|about today)|(?:gratitude|thankful) (?:exercise|time|practice|check)|mood check|(?:let's|can we|do a|start a|i want to) (?:do a )?check-?in|end my day|wrap up my day)\b/i.test(t)) return { kind: 'checkin', step: 0, mood: 3, good: '' };
  const p = /\b(?:help me (?:to )?plan|^(?:(?:can|could) you |please )?plan(?= (?:my|the|for|this|today|tomorrow)\b)|(?:let's|can we|i want to|i need to) plan|make (?:me )?a plan (?:for|to|about)|plan with me|help me (?:start|get started (?:with|on))|i have a (?:new )?goal)\b[:,]?\s*(.*)$/i.exec(t); if (p && /^(?:for )?(?:(?:my|the|this) )?(?:whole |entire )?(?:day|today|tomorrow|morning|afternoon|evening|tasks?|work ?day|schedule)(?: (?:today|tomorrow|please|for me|for (?:today|tomorrow)))*[.!? ]*$/i.test(p[1]!)) return { kind: 'day', when: /tomorrow/i.test(p[1]!) ? 'tomorrow' : 'today', left: [], asked: false };
  return p ? { kind: 'plan', step: 0, goal: tidy(p[1]!.replace(/^(?:for|to|about|on|with)\s+/i, '')), first: '' } : null;
}
export function begin(f: Flow): Turn {
  if (f.kind === 'day') return { flow: { ...f, asked: true }, say: `Let’s do it! What is on your plate ${f.when}? Tell me everything in one go, in any order. I’ll sort it.` };
  if (f.kind === 'checkin') return { flow: f, say: 'Let’s look back for a minute. How was today?', options: MOODS };
  return f.goal && !/^(?:something|it|this|that|a goal|my goal)$/i.test(f.goal) ? { flow: { ...f, step: 1 }, say: `Good idea: ${f.goal.replace(/\bmy\b/gi, 'your')}. What is the very first small step? Something you could do in ten minutes.` } : { flow: { ...f, goal: '' }, say: 'I like plans! What do you want to get done?' };
}
export function next(f: Flow, text: string): Turn {
  if (f.kind === 'day') return { flow: null, say: '', result: { do: 'day', said: text, when: f.when } };
  if (f.kind === 'checkin') {
    if (f.step === 0) { const mood = moodOf(text) ?? 3; return { flow: { ...f, mood, step: 1 }, say: `${mood <= 2 ? 'I’m sorry it was a hard one. Thank you for telling me.' : mood === 3 ? 'An okay day is still a day done.' : 'I love that!'} Tell me up to three good things from today. Tiny ones count.` }; }
    if (f.step === 1) { const good = none(text) ? '' : tidy(text); return { flow: { ...f, good, step: 2 }, say: `${good ? 'Those are worth keeping.' : 'That’s okay. Some days are like that.'} What is the one thing that matters most tomorrow?`, options: ['Nothing for now'] }; }
    const later = none(text) || /^nothing for now/i.test(text) ? '' : tidy(text); return { flow: null, say: `${later ? 'It’s on your list, so your head can let go of it.' : 'Then tomorrow can surprise you.'} ${f.mood <= 2 ? 'Be kind to yourself tonight. Shall we breathe for a minute?' : 'Rest well!'}`, ...(f.mood <= 2 ? { options: ['Breathe with me'] } : {}), result: { do: 'checkin', mood: f.mood, good: f.good, next: later } };
  }
  if (f.step === 0) return begin({ ...f, goal: tidy(text) || 'this' });
  if (f.step === 1) return { flow: { ...f, first: tidy(text.replace(/^(?:i (?:will|can|could|should|need to|have to|want to)|i'll|maybe|to|first,?)\s+/i, '')), step: 2 }, say: 'Nice and small! When will you do it? A clear time makes it much more likely to happen.', options: ['In 10 minutes', 'Tomorrow at 9 am', 'No time yet'] };
  return { flow: null, say: '', result: { do: 'plan', goal: f.goal, first: f.first, when: /^no\b/i.test(text) || none(text) ? '' : tidy(text) } };
}

/** One small thing a day that makes life better for the person or someone near them. */
const DARES = ['Thank one person today, and tell them exactly what for.', 'Before you answer in your next talk, wait one second. People feel heard.', 'Do the task you are avoiding, but only for five minutes.', 'Send a kind message to someone you have not spoken to in a while.', 'In your next conversation, ask one more question before you share your view.', 'Put your phone in another room for the next 30 minutes.', 'Say no to one small thing that does not matter today.', 'Write tomorrow’s most important task on your list before you stop working.', 'Go outside for ten minutes, without headphones.', 'When something goes wrong today, say what you would tell a good friend.', 'Give one honest compliment, out loud.', 'Finish one thing before you open the next.'];
export const wantsDare = (text: string): boolean => /\b(?:give me a (?:small |daily )?challenge|daily challenge|challenge me|(?:make|help) me (?:be |become )?a better person|how can i be better|good habit)\b/i.test(text) && text.split(/\s+/).length <= 12;
export const dare = (turn: number): string => DARES[Math.abs(turn) % DARES.length]!;
