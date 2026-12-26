/**
 * Finds common spoken-English mistakes with fixed rules, so feedback is right even without a strong model.
 * Each rule must be near-certain: a wrong "correction" harms a learner more than a missed one.
 * Indian English usage and accent are deliberately not treated as errors.
 */
import type { Correction } from '../../shared/types.ts';

type Rule = [RegExp, string | ((...m: string[]) => string), string];
const IRREGULAR: Record<string, string> = { went: 'go', saw: 'see', did: 'do', had: 'have', got: 'get', made: 'make', took: 'take', came: 'come', knew: 'know', thought: 'think', wrote: 'write', told: 'tell', gave: 'give', found: 'find', left: 'leave', spoke: 'speak', built: 'build', learned: 'learn', learnt: 'learn', worked: 'work', used: 'use', finished: 'finish', started: 'start', understood: 'understand', said: 'say', ate: 'eat', bought: 'buy', tried: 'try', wanted: 'want', needed: 'need', liked: 'like', completed: 'complete', joined: 'join' };
const PAST: Record<string, string> = { go: 'gone', went: 'gone', did: 'done', saw: 'seen', wrote: 'written', took: 'taken', gave: 'given', spoke: 'spoken', knew: 'known', ate: 'eaten', began: 'begun', chose: 'chosen' };
const THIRD: Record<string, string> = { go: 'goes', do: 'does', have: 'has', work: 'works', make: 'makes', take: 'takes', need: 'needs', want: 'wants', say: 'says', know: 'knows', use: 'uses', help: 'helps', give: 'gives', like: 'likes', think: 'thinks', live: 'lives', play: 'plays', come: 'comes', look: 'looks', run: 'runs', write: 'writes' };
const keys = (o: object) => Object.keys(o).join('|');
const SINGULAR_AFTER_VERB = 'help|let|make|see|hear|watch|makes|lets|helps|made|saw|did|does|do|can|could|will|would|should|must|may|might|and|if|that|to';

const rules: Rule[] = [
  [new RegExp(`\\b(did(?:n't| not)|did (?:i|you|he|she|it|we|they)) (${keys(IRREGULAR)})\\b`, 'gi'), (_m, a, v) => `${a} ${IRREGULAR[v!.toLowerCase()]}`, 'After “did”, use the basic form of the verb.'],
  [/\b(do(?:es)?n't|do(?:es)? not) (went|saw|had|got|made|took|came|knew|thought|wrote|told|gave|found|spoke)\b/gi, (_m, a, v) => `${a} ${IRREGULAR[v!.toLowerCase()]}`, 'After “do” or “does”, use the basic form of the verb.'],
  [/\b(he|she|it) don't\b/gi, (_m, p) => `${p} doesn't`, 'Use “doesn’t” with he, she and it.'],
  [new RegExp(`(?<!\\b(?:${SINGULAR_AFTER_VERB}|or|than|neither|not) )\\b(he|she) (${keys(THIRD)})\\b(?! (?:to be|and (?:he|she)))`, 'gi'), (_m, p, v) => `${p} ${THIRD[v!.toLowerCase()]}`, 'With he and she, the verb needs an “s” in the present.'],
  [/\b(i|you|we|they) (has|goes|does|wants|needs|likes|thinks|knows|works)\b(?! (?:been|to me))/gi, (_m, p, v) => `${p} ${({ has: 'have', goes: 'go', does: 'do' } as Record<string, string>)[v!.toLowerCase()] ?? v!.slice(0, -1)}`, 'Drop the “s”: it belongs with he, she and it.'],
  [/\bi want (?:a )?job in (your|this|a) (company|team|bank|firm)\b/gi, (_m, a, b) => `I would like to work at ${a} ${b}`, 'In an application, “I would like to” sounds better than “I want”.'],
  [/\b(want|need) leave\b(?= (?:today|tomorrow|on|for|from|next)\b|$)/gi, (_m, v) => `${v} to take leave`, 'We “take” leave.'],
  [/\bme and my (friend|friends|brother|sister|wife|husband|team|colleague|colleagues|family|boss)\b(?= (?!to\b|for\b|at\b|with\b|in\b|on\b)\w)/gi, (_m, w) => `my ${w} and I`, 'When you do something together, say “my friend and I”.'],
  [/\b(we|they|you) was\b/gi, (_m, p) => `${p} were`, 'Use “were” with we, they and you.'],
  [/\b(i) (?:is|are)\b(?! (?:not )?(?:the|a) letter)/gi, (_m, p) => `${p} am`, 'Use “am” with I.'],
  [/\bi am (agree|disagree|believe|think|know|want|need|understand|like)\b(?! that is)/gi, (_m, v) => `I ${v}`, 'This verb does not need “am” before it.'],
  [/\b(he|she) (?:is|was) (agree|disagree)\b/gi, (_m, p, v) => `${p} ${v}s`, '“Agree” is already a verb, so it does not need “is”.'],
  [/\b(have|has|had) (go|went|did|saw|wrote|took|gave|spoke|knew|ate|began|chose)\b(?! (?:to|at) )/gi, (_m, h, v) => `${h} ${PAST[v!.toLowerCase()]}`, 'After “have”, use the past participle.'],
  [/\bmore (better|easier|faster|bigger|smaller|cheaper|stronger|simpler|quicker|older|younger|higher|lower|harder|clearer|worse)\b/gi, (_m, a) => a!, 'This word already means “more”, so “more” is extra.'],
  [/\bmost (best|easiest|fastest|biggest|smallest|cheapest|strongest|simplest|worst|hardest)\b/gi, (_m, a) => a!, 'This word already means “most”.'],
  [/\bdiscuss(ed|ing|es)? about\b/gi, (_m, e = '') => `discuss${e}`, '“Discuss” does not need “about”.'],
  [/\bexplain(ed|ing|s)? (me|him|them|us)\b(?! to)/gi, (_m, e = '', who) => `explain${e} to ${who}`, 'We explain something to a person.'],
  [/\b(?:said) (me|him|them|us) (that)\b/gi, (_m, who, t) => `told ${who} ${t}`, 'Use “told” when you name the listener.'],
  [/\breturn(ed|ing|s)? back\b/gi, (_m, e = '') => `return${e}`, '“Return” already means “come back”.'],
  [/\brepeat(ed|ing|s)? again\b/gi, (_m, e = '') => `repeat${e}`, '“Repeat” already means “again”.'],
  [/\b(informations|advices|equipments|furnitures|homeworks|softwares|feedbacks|knowledges|staffs members|researches papers)\b/gi, (_m, w) => ({ 'staffs members': 'staff members', 'researches papers': 'research papers' } as Record<string, string>)[w!.toLowerCase()] ?? w!.slice(0, -1), 'This noun has no plural form.'],
  [/\b(many|few|these|those) (information|advice|equipment|furniture|homework|software|feedback|knowledge)\b(?! (?:sessions?|items?|tools?|forms?|teams?|companies|engineers?|systems?|packages?|products?|points?|loops?|requests?|assignments?))/gi, (_m, d, w) => `${({ many: 'much', few: 'little', these: 'this', those: 'that' } as Record<string, string>)[d!.toLowerCase()]} ${w}`, 'This noun is uncountable.'],
  [/\b(looking forward) to (meet|hear|work|see|join|speak|talk|learn)\b/gi, (_m, a, v) => `${a} to ${v}${v!.toLowerCase() === 'meet' ? 'ing' : 'ing'}`, 'After “looking forward to”, use the -ing form.'],
  [/\b(interested|experienced|specialised|specialized|involved) (on|at|about)\b/gi, (_m, a) => `${a} in`, 'This word goes with “in”.'],
  [/\b(good|bad|great|excellent) in (coding|speaking|english|math|maths|writing|programming|cooking|sports|communication)\b/gi, (_m, a, b) => `${a} at ${b}`, 'We say “good at” something.'],
  [/\bdepend(s|ed|ing)? (?:of|from) (?!the day)/gi, (_m, e = '') => `depend${e} on `, '“Depend” goes with “on”.'],
  [/\bmarried with (?!children|kids|two|three|a)/gi, 'married to ', 'We say “married to” someone.'],
  [/\b(although|even though)([^.!?]{3,80}), but\b/gi, (_m, a, b) => `${a}${b},`, 'Use “although” or “but”, not both.'],
  [/\b(since|from) (\d+|two|three|four|five|six|seven|eight|nine|ten|many|several) (years|months|weeks|days)\b(?! ago| old| (?:to|until))/gi, (_m, _a, n, u) => `for ${n} ${u}`, 'Use “for” with a length of time.'],
  [/\b(i|we|they) am (working|living|staying) here since\b/gi, (_m, p, v) => `${p} have been ${v} here since`, 'Use “have been” for something that started earlier and continues.'],
  [/\bi am having (an? |two |three |four |many |some |one )(?!(?:good |great |bad |hard |nice |lovely )?(?:time|day|lunch|dinner|breakfast|break|problem|trouble|party|baby|meeting|coffee|tea|chat|look|doubt|issue))/gi, (_m, n) => `I have ${n!.trim()}`, 'For things and people you own or are related to, use “have”.'],
  [/\bi am working ((?:as|in|at)(?: \w+){1,4}) (?:from|since) ((?:the )?(?:last |past )?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten) (?:years?|months?|weeks?))\b/gi, (_m, w, n) => `I have been working ${w} for ${n}`, 'Use “have been” and “for” when something started earlier and continues.'],
  [/\bi am (working|living|staying|learning|studying|using)((?: \w+){0,4}) (for|since) (the (?:last|past)|(?:\d+|two|three|four|five|six|seven|eight|nine|ten) (?:years|months|weeks|days|hours)|\d{4}|january|february|march|april|may|june|july|august|september|october|november|december)\b/gi, (_m, v, mid, f, n) => `I have been ${v}${mid} ${f} ${n}`, 'Use “have been” for something that started earlier and continues.'],
  [/\b(yesterday|last (?:week|month|year|night)),? (i|we|they|he|she) (go|have|make|take|see|do|come|buy|eat|write|speak|build|find|give|tell|leave|learn|finish|start|join|complete|work|use|try)\b/gi, (_m, w, p, v) => `${w} ${p} ${Object.keys(IRREGULAR).find((k) => IRREGULAR[k] === v!.toLowerCase())}`, 'Use the past tense for something that is finished.'],
  [/\b(one of (?:the|my|our|his|her|their)(?: \w+)?) (friend|colleague|project|problem|reason|thing|teammate|challenge|skill|goal)\b(?!s|')/gi, (_m, a, n) => `${a} ${n}s`, 'After “one of”, the noun is plural.'],
  [/\b(can|could|should|must|will|would|might|may) (?:to) (go|do|be|have|make|use|help|work|see|get|take|say|learn|speak|start|try)\b/gi, (_m, a, v) => `${a} ${v}`, 'No “to” is needed after this helping verb.'],
  [/\b(can|could|should|must|will|would|might) (goes|does|has|makes|uses|helps|works|gets|takes|says|learns|speaks)\b/gi, (_m, a, v) => `${a} ${({ goes: 'go', does: 'do', has: 'have' } as Record<string, string>)[v!.toLowerCase()] ?? v!.slice(0, -1)}`, 'After this helping verb, use the basic form.'],
  [/\b(there is) (many|several|two|three|four|five|six|seven|eight|nine|ten|some (?:people|things|problems|issues|reasons))\b(?!-)/gi, (_m, _a, n) => `there are ${n}`, 'Use “there are” with more than one.'],
  [/\b(a) (apple|hour|example|idea|issue|interview|engineer|error|important|interesting|easy|old|agent|application|email|office|answer|opportunity|english|end|architect|internal|external|excellent|amazing|honest)\b/gi, (_m, a, w) => `${a}n ${w}`, 'Use “an” before a vowel sound.'],
  [/\b(an) (user|university|project|company|team|problem|useful|unique|good|new|big|small|developer|manager|meeting|task|customer|system|person)\b/gi, (_m, _a, w) => `a ${w}`, 'Use “a” before a consonant sound.'],
  [/\b(suggest|recommend)(ed|s)? (me|him|them|us) to\b/gi, (_m, v, e = '', who) => `${v}${e} that ${({ me: 'I', him: 'he', them: 'they', us: 'we' } as Record<string, string>)[who!.toLowerCase()]}`, `“Suggest” and “recommend” are followed by “that”.`],
];

/** `said` is always copied exactly from the text, so the learner can find it. */
export function findMistakes(text: string): Correction[] {
  const clean = text.replace(/[’‘]/g, "'"), found: (Correction & { at: number })[] = [];
  for (const [pattern, fix, why] of rules) for (const m of clean.matchAll(pattern)) {
    const better = typeof fix === 'string' ? fix.trim() : fix(...(m as unknown as string[]));
    const said = m[0].trim();
    if (said.toLowerCase() === better.toLowerCase()) continue;
    if (found.some((f) => m.index < f.at + f.said.length && f.at < m.index + said.length)) continue;
    const start = /(?:^|[.!?]\s)$/.test(clean.slice(0, m.index));
    found.push({ said: text.slice(m.index, m.index + m[0].length).trim(), better: start ? better[0]!.toUpperCase() + better.slice(1) : better.replace(/^i\b/, 'I'), why, from: 'rule', at: m.index });
  }
  return found.sort((a, b) => a.at - b.at).map(({ at: _at, ...c }) => c);
}
