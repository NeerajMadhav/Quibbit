/** Tricks, feelings and quick word games. All rules and hand-written, so they are instant and right with any model. */
import { named } from '../../shared/looks.ts';
import type { Feeling, PetMood } from '../../shared/types.ts';
import { one } from '../../shared/words.ts';

const TRICKS: [RegExp, PetMood, string[]][] = [
  [/^(?:(?:do )?you (?:want to|wanna) |let'?s |we (?:can|could) )?(?:(?:build|make)(?: me| us)? a snow ?man|(?:play|go out) in the snow)\b/, 'snow', ['Snow! Wait until you see this.', 'A snowman? Yes! I’ll roll the first ball.']],
  [/\b(?:do a )?(?:jump|hop|leap)\b/, 'jump', ['Boing!', 'Up I go!']], [/\b(?:run|sprint|zoomies|race)\b/, 'run', ['Zoooom!', 'Try to keep up!']], [/\b(?:crawl|sneak)\b/, 'crawl', ['Shh… I’m being sneaky.']], [/\bclimb\b/, 'climb', ['Up, up, up!']],
  [/^(?:let'?s |we (?:can|could) )?watch(?: (?:a|the|some))?(?: (?:movies?|films?|tv|shows?|series|videos?|cartoons?))(?: (?:with me|together))?$/, 'watch', ['Popcorn ready. Shh, it’s starting!', 'Film time! I brought the glasses.']], [/^(?:let'?s |we (?:can|could) )?(?:listen(?:ing)? to|put on your|wear your)(?: (?:some|a|the))? (?:music|songs?|headphones)(?: (?:with me|together))?$/, 'music', ['Headphones on. Oh, I love this one!']],
  [/^(?:check|look at|use|scroll)(?: on| through)? your phone$/, 'phone', ['Only five minutes. Promise.']], [/^(?:write|draw)(?: something)? in your (?:diary|journal|notebook)$/, 'write', ['Dear diary, today was a good day…']], [/^(?:let'?s |we (?:can|could) )?play (?:a |some |your )?(?:video ?games?|computer games?|game ?boy|on your console)(?: (?:with me|together))?$/, 'game', ['Player one is ready!']], [/^(?:do some |do your )?work(?: with me| on your laptop)?$/, 'work', ['Laptop open. Let’s get things done!']],
  [/\bswing\b/, 'swing', ['Wheee! Look at me go!']], [/\bslide\b/, 'slide', ['Belly slide!']], [/\b(?:roll(?: over)?|somersault|flip|spin)\b/, 'roll', ['Round and round!']], [/\bdance\b/, 'dance', ['This is my favourite song!']], [/\bjuggle\b/, 'juggle', ['Otters really do juggle stones. Watch!']],
  [/\b(?:swim|float)\b/, 'swim', ['Ahh, the water is lovely.']], [/\b(?:go to )?(?:sleep|nap|bed)\b/, 'sleep', ['Good night… zzz.']], [/\b(?:eat|have a snack|have a fish|dinner)\b/, 'eat', ['Yum! Fish!']], [/\b(?:wave|say hi|say hello)\b/, 'wave', ['Hello, hello!']], [/\bwalk\b/, 'walk', ['Off for a little stroll.']], [/\b(?:play (?:with )?(?:the |your )?ball|kick (?:the |your )?ball|ball)\b/, 'ball', ['Catch! Oh, it is my microphone too.', 'Goal!']], [/^(?:let's )?(?:play )?catch(?: with me| the ball)?$|\bfetch(?: the ball)?\b/, 'ball', ['Drag my ball near me, or throw it. I’ll catch it!']], [/\b(?:sing|song)\b/, 'sing', ['La la laaa!']], [/\b(?:(?:be|look|act|look so) cool|sunglasses)\b/, 'cool', ['Too cool for the pool.']], [/\bread\b/, 'read', ['Shh, this is the good part.']], [/\b(?:hug|cuddle)\b/, 'hug', ['Biggest otter hug!']], [/\btricks?\b/, 'juggle', ['Watch this! Three stones at once.']],
];
/** Only a clear, short request counts: "can you jump?", not "I had to jump into the meeting". */
export function trick(text: string, name: string): { mood: PetMood; line: string; thing?: string } | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(new RegExp(`\\b${name.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '.')}\\b`, 'u'), ' ').replace(/\s+/g, ' ').trim(); if (t.split(' ').length > 9) return null;
  const ask = /^(?:(?:hey|ok|okay|now|please|come on|quibbit|otter|buddy) )*(?:(?:can|could|will|would) you (?:please )?|(?:i want|i'd like) you to |let's see you |show me (?:a |how you |your )?|try to |do (?:a |the |some )?|go (?:and |to )?|give me a |have a |start )?/.exec(t)![0], rest = ` ${t.slice(ask.length)}`.replace(/ (?:for me|please|now|again|around|over|a bit|a little|once|time|some|best)\b/g, '').trim();
  for (const [re, mood, lines] of TRICKS) { const m = re.exec(rest) ?? (ask.includes('go') ? re.exec(t) : null); if (m && rest.replace(m[0], '').replace(/\b(?:a|the|to|up|down|high|fast|ing|s)\b/g, '').trim() === '') return { mood, line: lines[Math.floor(Math.random() * lines.length)]! }; }
  // "Show me your kite" and "drink hot chocolate" work with every toy, whatever look it wears.
  const toy = named(/^(?:(?:hey|ok|okay|now|please|quibbit|otter) )*(?:(?:can|could|will|would) you (?:please )?|let's |i want you to )?(?:show me|play(?: with)?|use|eat|drink|have|hold|open|fly|blow|light|ride|beat|take)(?: (?:your|the|a|an|some))? (.+?)(?: (?:now|please|for me|again))*$/.exec(t)?.[1] ?? '', true); if (toy) return { mood: 'play', thing: toy.id, line: `Look, my ${toy.name.toLowerCase()}!` };
  return null;
}

/** The best-known actions, as buttons to try. It knows more, but a short list is easier to choose from. */
export const ACTIONS = ['Climb', 'Jump', 'Run', 'Dance', 'Swing', 'Slide', 'Roll over', 'Juggle', 'Swim', 'Play with the ball', 'Watch a film', 'Listen to music'];
/** "What actions can you do?", "list all your tricks". "Show me a trick" asks for one, not for the list. */
export function wantsActions(text: string): boolean {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:hey|ok|okay|so|and|please|can you|could you|quibbit) )+/, ''), it = '(?:actions|tricks|moves|movements|animations)';
  return new RegExp(`^(?:your |all (?:the |your )?|more )?${it}$|^(?:what|which)(?: are| is)?(?: all)?(?: the| your| other| kind of| kinds of)* ${it}(?: (?:are there|(?:that )?(?:can|could|do) (?:you|u|it|the otter) (?:do|take|make|know|have|perform)|(?:that )?(?:you|it|the otter) (?:can|could) (?:do|take|make|perform)|(?:do )?you (?:know|have)|have you got))?$|^(?:list|show|tell|give|name|see)(?: out)?(?: me)?(?: about)?(?: (?:all|the|your|some|of|more|other))* ${it}(?: (?:that )?(?:you|it|the otter) (?:can|could|know|have)(?: (?:do|take|make|perform))?)?$`).test(t);
}

const MORE: Record<Feeling, string[]> = { calm: ['Quiet and content. It’s a good day for floating.', 'Peaceful. My paws are warm.'], playful: ['I could run up this wall right now!', 'So awake! Someone throw a ball!'], sleepy: ['My eyes keep closing. Talk to me, that helps.', 'A little yawny, but I’m listening.'], lonely: ['Better, now that you’re here.', 'I was waiting for you. Now I’m fine.'], curious: ['Curious! I want to know everything about your day.', 'I keep looking around. So much to see!'], grumpy: ['Hmph. A bit cross, but not with you. Well, maybe a little.', 'I need a snack, then I’m nice again.'], happy: ['Great! My whiskers are all up.', 'Happy as an otter with two fish!'] };
const BACK = ['How about you?', 'And you, how are you feeling?', 'How is your day going?', 'And you?'];
const HOW: Record<Feeling, string> = { calm: "I'm nice and calm.", playful: "I'm full of energy! I want to run and slide.", sleepy: "I'm a bit sleepy. A nap sounds good.", lonely: "I was a little lonely, but you're here now.", curious: "I'm curious about everything today!", grumpy: "I'm a tiny bit grumpy. Someone poked me a lot.", happy: "I'm really happy today!" };
export const askedFeeling = (text: string): boolean => /^(?:(?:hey|hi|hello|so|and|okay|ok|well|hiya)[ ,!.]+)*(?:\w+,? )?(?:how are you(?: doing| feeling)?(?: today| now)?|how do you feel(?: today| now)?|how's it going|are you (?:ok|okay|happy|sleepy|tired|sad|bored))[?.! ]*$/i.test(text.replace(/[’‘]/g, "'").trim());
export const feelingLine = (f: Feeling): string => `${one([HOW[f], ...MORE[f]])} ${one(BACK)}`;

/** How the otter's face should answer what someone just told it. */
export function empathy(text: string): PetMood | null {
  const t = text.toLowerCase(), not = /\b(?:not|never|no longer|isn't|wasn't)\b/.test(t);
  if (/\b(?:i (?:got|passed|won|finished|did it|made it|cleared)|promot(?:ed|ion)|got the job|good news|great news)\b/.test(t) && !not) return 'celebrate';
  if (/\b(?:you're|you are|so) (?:so |very |really )?(?:cute|sweet|adorable|pretty|handsome)\b/.test(t) && !not) return 'shy';
  if (/\b(?:guess what|you won't believe|surprise)\b/.test(t)) return 'surprised'; if (/\b(?:i'm (?:so |very |really )?excited|can't wait|looking forward)\b/.test(t) && !not) return 'excited'; if (/\bwhat a relief|i'm relieved|finally over\b/.test(t)) return 'relieved';
  if (/\b(?:sad|upset|nervous|anxious|worried|scared|tired|stressed|lonely|failed|rejected|difficult day|bad day|hard day)\b/.test(t) && !not) return 'love';
  if (/\b(?:thank you|thanks|love you|you're (?:cute|sweet|the best|great)|good (?:boy|girl|otter|job)|well done)\b/.test(t)) return 'love';
  if (/\b(?:haha|hehe|lol|funny|joke)\b/.test(t)) return 'giggle'; if (/^(?:hi|hello|hey|good morning|good evening|good afternoon)\b/.test(t)) return 'wave'; return null;
}

const day = (now: number) => Math.floor(now / 86_400_000);
const WORDS = [['reliable', 'someone or something you can trust to work well', 'She is the most reliable person on our team.'], ['to clarify', 'to make something easier to understand', 'Could you clarify the second point?'], ['brief', 'short, using few words', 'Let me give you a brief update.'], ['to postpone', 'to move something to a later time', 'We postponed the meeting until Friday.'], ['outcome', 'the result of something', 'The outcome was better than we expected.'], ['to achieve', 'to succeed in doing something after effort', 'We achieved our goal two weeks early.'], ['thorough', 'complete, with attention to every detail', 'He wrote a thorough report.'], ['to delegate', 'to give a task to someone else', 'Good leaders delegate and trust their team.'], ['concise', 'short and clear, with no extra words', 'Keep your answer concise.'], ['to anticipate', 'to expect something and prepare for it', 'We anticipated the delay and planned for it.'], ['straightforward', 'easy to understand or do', 'The setup is quite straightforward.'], ['to collaborate', 'to work together on something', 'I collaborate with designers every day.'], ['priority', 'the thing that matters most right now', 'Fixing the login page is our top priority.'], ['to encounter', 'to meet or experience, often a problem', 'We encountered a problem during testing.']];
const IDIOMS = [['on the same page', 'agreeing or understanding in the same way', 'Let’s talk, so we are on the same page.'], ['a piece of cake', 'very easy', 'The test was a piece of cake.'], ['to touch base', 'to talk briefly and share news', 'Let’s touch base on Monday.'], ['the ball is in your court', 'it is your turn to act', 'I sent the offer, so the ball is in their court.'], ['to cut corners', 'to do something badly to save time', 'We never cut corners on safety.'], ['once in a blue moon', 'very rarely', 'I eat dessert once in a blue moon.'], ['to get the hang of it', 'to learn how to do something', 'Keep trying, you will get the hang of it.'], ['under the weather', 'a little ill', 'I’m feeling under the weather today.'], ['to think outside the box', 'to find new and creative ideas', 'This puzzle makes you think outside the box.'], ['better late than never', 'doing it late is better than not at all', 'You finished! Better late than never.']];
const TWISTERS = ['She sells seashells by the seashore.', 'Red lorry, yellow lorry, red lorry, yellow lorry.', 'Fresh fried fish, fish fresh fried.', 'Six slippery seals slid down the slope.', 'A proper copper coffee pot.', 'Three free throws, three thick thumbs.', 'Which wristwatch is a Swiss wristwatch?', 'Betty bought a bit of better butter.'];
const QUESTIONS = ['Would you rather live by the sea or in the mountains, and why?', 'What is one small thing that made you smile this week?', 'If you could learn any skill in one day, what would it be?', 'Describe your perfect weekend in three sentences.', 'What advice would you give yourself five years ago?', 'What is a food everyone should try once? Convince me!', 'Tell me about a person who taught you something important.', 'If you could visit any country tomorrow, where would you go?', 'What do you do when you feel stuck on a problem?', 'What is something people often misunderstand about your work?'];
const ERRORS: [string, RegExp, string][] = [['He go to work by bus.', /\bhe goes to work\b/i, 'He goes to work by bus.'], ['I am agree with you.', /\bi agree with you\b/i, 'I agree with you.'], ['She didn’t went home.', /\bshe did(?:n't| not) go home\b/i, 'She didn’t go home.'], ['There is many people here.', /\bthere are many people\b/i, 'There are many people here.'], ['I have seen him yesterday.', /\bi saw him yesterday\b/i, 'I saw him yesterday.'], ['We discussed about the plan.', /\bwe discussed the plan\b/i, 'We discussed the plan.'], ['He is more taller than me.', /\bhe(?:'s| is) taller than me\b/i, 'He is taller than me.'], ['I look forward to meet you.', /\bi look forward to meeting you\b/i, 'I look forward to meeting you.']];

export interface Game { answer: RegExp; right: string; /** The sentence with the mistake. Then the corrected words alone are enough. */ bad?: string; /** Set when it came from the review list. */ review?: number }
/** A word to bring back in a day. `front` is what will be asked. */
export interface Learned { front: string; back: string }
const bare = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z']+/g)?.map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean) ?? [];
/**
 * Is it right? The whole sentence is, and so is only the part that changes: "not 'go', it needs to be 'goes'".
 * They must name every new word, and may not still use a wrong one, except to say that it is wrong.
 */
export function solved(g: Game, text: string): boolean {
  const said = text.replace(/[’‘]/g, "'"); if (g.answer.test(said)) return true; if (!g.bad) return false;
  const bad = bare(g.bad), right = bare(g.right), fresh = right.filter((w) => !bad.includes(w)), gone = bad.filter((w) => !right.includes(w)), mine = bare(said); if (mine.length > 14) return false;
  if (fresh.length) return fresh.every((w) => mine.includes(w)) && (mine.filter((w) => gone.includes(w)).length === 0 || /\b(?:not|instead|should|needs?|must|wrong|remove|replace|change)\b/i.test(said));
  // Nothing new, only a word too many: "remove about", "no about".
  return gone.length > 0 && /\b(?:remove|without|no|not|drop|delete|extra|wrong|don't need|unnecessary)\b/i.test(said) && gone.some((w) => mine.includes(w));
}
/** A quick exercise that needs no window and no AI. A quiz also returns how to check the next message. */
export function quick(text: string, now: number, turn: number): { say: string; game?: Game; learn?: Learned } | null {
  const t = text.toLowerCase(), at = day(now) + turn; if (t.length > 90) return null;
  if (/\b(?:word of the day|new word|teach me a word|(?:learn|give me|another) (?:a |some )?(?:new )?(?:word|vocabulary)s?)\b/.test(t)) { const [w, m, e] = WORDS[at % WORDS.length]!; return { say: `Today’s word is “${w}”. It means ${m}. For example: ${e} Now you try. Use it in a sentence!`, learn: { front: `word:${m}`, back: w! } }; }
  if (/\b(?:idiom|phrase of the day|teach me (?:a phrase|an expression))\b/.test(t)) { const [w, m, e] = IDIOMS[at % IDIOMS.length]!; return { say: `Here is a good one: “${w}”. It means ${m}. For example: ${e} When could you use it?`, learn: { front: `word:${m}`, back: w! } }; }
  if (/\btongue.?twister\b/.test(t)) return { say: `Say this three times, slowly first and then faster: ${TWISTERS[at % TWISTERS.length]}` };
  if (/\b(?:quiz me|play a game|word game|grammar (?:quiz|game|test)|test my (?:english|grammar))\b/.test(t)) { const [bad, answer, right] = ERRORS[at % ERRORS.length]!; return { say: `Let’s play Fix the Sentence! What is wrong here? “${bad}” Tell me the correct one.`, game: { answer, right, bad } }; }
  if (/\bask me (?:something|a question|anything) about (?:my |the )?(?:job|work|office)\b/.test(t)) return { say: ['What does a normal day at your work look like?', 'What is the hardest part of your job, and how do you handle it?', 'Tell me about something at work that you are proud of.'][at % 3]! };
  if (/\b(?:ask me (?:a question|something|anything|another(?: one| question)?|one more)|(?:give me )?(?:one more|another|the next|a new) (?:question|topic)|next question|give me a (?:topic|question)|what (?:should|can) we talk about|let'?s (?:chat|talk))\b/.test(t)) return { say: QUESTIONS[at % QUESTIONS.length]! };
  return null;
}

/** "Tell me something interesting." All of these are true, which a small model cannot promise. */
const FACTS = ['Sea otters sometimes hold hands while they sleep, so they don’t drift apart.', 'Sea otters have the thickest fur of all animals. That’s why I’m so fluffy!', 'Many sea otters keep a favourite stone in a pocket of skin under their arm.', 'The word “goodbye” comes from “God be with you”, said faster and faster.', 'An octopus has three hearts, and its blood is blue.', 'For a botanist, a banana is a berry, and a strawberry is not.', 'The dot over the letters i and j has a name: it is called a tittle.'];
export const wantsFact = (text: string): boolean => /^(?:(?:ok|okay|so|please|can you|could you|now)[ ,]+)*(?:(?:tell|give|teach|show) me|say|do you know) (?:something (?:interesting|fun|cool|surprising|amazing|random)|(?:an? |some |any )?(?:fun |random |interesting |cool |surprising )(?:facts?|things?))(?: (?:please|about (?:you|otters|yourself)))*[.!? ]*$/i.test(text.trim());
export const factOf = (turn: number): string => FACTS[turn % FACTS.length]!;

/** "Come here!" Only when that is all, so "come here for the meeting" stays talk. */
export const wantsNear = (text: string, name: string): boolean => {
  const t = text.toLowerCase().replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim(), n = name.toLowerCase(), rest = t.split(' ').filter((w) => ![...n.split(' '), 'hey', 'ok', 'okay', 'please', 'now', 'otter', 'buddy', 'quibbit', 'just'].includes(w)).join(' ');
  return /^(?:(?:can|could|will|would) you |i want you to )?(?:come|get|run|walk) (?:over )?(?:here|to me|over|closer|near me|to my (?:mouse|cursor|pointer))$/.test(rest);
};
