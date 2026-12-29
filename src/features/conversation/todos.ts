/**
 * Turns what people really say or type into separate to-dos: "um milk, eggs and like call mom", numbered lines, bullets.
 * Used by the chat and by the voice alike, because both arrive in the same conversation.
 */
import { DOING } from './plans.ts';

/** Things that come from one shop. Only used to cut a row of single words that has no commas, as spoken lists do. */
const SHOP = new Set('milk egg eggs bread butter cheese rice sugar salt flour oil tea coffee curd yogurt yoghurt paneer tofu onion onions tomato tomatoes potato potatoes garlic ginger carrot carrots spinach lettuce cucumber cucumbers peas beans corn mushrooms pepper chilli chillies lemon lemons lime limes apple apples banana bananas orange oranges mango mangoes grapes berries strawberries pineapple watermelon chicken fish beef pork mutton prawns ham bacon pasta noodles cereal oats honey jam ketchup mayonnaise sauce soap shampoo toothpaste detergent tissues napkins batteries bulbs water juice soda chips biscuits cookies chocolate nuts almonds cashews dal lentils ghee cream vinegar spices cumin turmeric coriander mint basil sponge toothbrush razors diapers vegetables veggies fruits fruit meat snacks sweets sausages avocado avocados broccoli cauliflower cabbage pumpkin beetroot okra brinjal dates raisins jaggery semolina maida atta poha rava idli dosa maggi kiwi papaya guava plums peaches pears cherries salmon tuna shrimp turkey olives pickles pickle mustard syrup cereals granola popcorn candy gum beer wine'.split(' '));
/** Describe the word after them, so they are never a thing of their own. */
const ADJ = /^(?:brown|white|red|green|black|yellow|fresh|big|small|large|full|low|fat|free|organic|frozen|hot|cold|dry|whole|raw|sweet|sour|spicy|new|old|good|one|two|three|four|five|six|half|some|more|extra|\d+)$/i, SMALL = /^(?:the|a|an|my|of|for|to|in|on|at|with|from|and|or|is|it|by|up|off|about)$/i;
/** "Vegiess" is still something from the shop. Two letters may be wrong in a longer word. */
const SHOPS = [...SHOP].filter((w) => w.length >= 5);
function shopWord(word: string): string | null {
  const w = word.toLowerCase(); if (SHOP.has(w)) return word; if (w.length < 5) return null; const far = (a: string, b: string): number => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]!; };
  const hit = SHOPS.filter((s) => s[0] === w[0] && Math.abs(s.length - w.length) <= 2).map((s) => [s, far(w, s)] as const).sort((a, b) => a[1] - b[1])[0]; return hit && hit[1] <= (w.length >= 7 ? 2 : 1) ? hit[0] : null;
}
/** Two shop words that are one thing. */
const PAIRS = /\b(?:(?:coconut|almond|oat|soy|chocolate|butter) milk|(?:orange|apple|lemon|mango|pineapple|lime|carrot|tomato) juice|peanut butter|butter chicken|chicken soup|(?:olive|coconut|corn) oil|(?:rice|corn|almond) flour|(?:garlic|banana|corn) bread|(?:potato|banana|corn) chips|(?:tomato|fish|soy|apple|chilli) sauce|cheese spread|egg noodles|rice noodles|chocolate (?:cookies|biscuits|cream)|fish oil|coffee beans|green (?:tea|peas|beans)|lemon tea|ginger tea|black pepper|dish soap|water melon)\b/gi;
/** Joined by "and", but bought or done as one. */
const ONE = /\b(?:fish and chips|salt and pepper|mac and cheese|bread and butter|peanut butter and jelly|bed and breakfast|ham and cheese|rock and roll|gin and tonic|cookies and cream|pros and cons|terms and conditions|black and white|back and forth|cut and paste|copy and paste|mix and match|wear and tear|research and development|questions? and answers?|q and a|mum and dad|mom and dad|macaroni and cheese|rice and beans|bangers and mash|trial and error)\b/gi;
export const VERB = new RegExp(`^(?:${DOING})\\b`, 'i'), upper = (s: string) => s && s[0]!.toUpperCase() + s.slice(1), GLUE = '\u0001';

/** Lines, bullets and numbers become commas before the usual tidying, which would otherwise glue the lines together. */
export const lines = (raw: string): string => raw.replace(/\r/g, '').replace(/\s*\n+\s*(?:[-*•–✓☐]|\[ ?\]|\(?\d{1,2}[.):])?\s*/g, ', ').replace(/(^|[\s,:])\(?\d{1,2}[.)]\s+(?=\p{L})/gu, '$1, ').replace(/(^|\s)[-*•–☐]\s+/g, '$1, ').replace(/:\s*,/g, ':').replace(/(?:,\s*){2,}/g, ', ');

/** One thing, without the words around it and with a change of mind applied: "milk no wait curd" is curd. */
function neat(s: string): string {
  let t = s.replace(/^.*\b(?:no,? wait|wait,? no|no,? sorry|sorry,? no|i mean|actually,? no|no,? actually|scratch that|or rather)\b[\s,]*/i, '').replaceAll(GLUE, ' ').trim();
  for (let before = ''; before !== t;) { before = t; t = t.replace(/^(?:and|then|also|plus|so|oh|ok|okay|like|well|just|maybe|next|finally|first(?:ly)?|second(?:ly)?|third(?:ly)?|lastly|after that|(?:i|we)(?: also| still| really)? (?:need|have|want|got|must|should|gotta)(?: to(?: (?:get|add)(?= the | some | a ))?)?|(?:i|we)'(?:ve|ll|d)(?: got)?(?: to| like to)?|(?:need|have|got|want) to|gotta|to|add|put|there(?:'s| is)|some|the|do(?= the \w+ing\b))\b[\s,.:-]*|^[\s,.;:!-]+/i, ''); }
  return upper(t.replace(/(?:[\s,.;:!-]|\b(?:too|also|as well|please|and|then|to (?:my|the) list|on (?:my|the) list|and (?:stuff|things)(?: like that)?|or something|etc)\b)+$/i, '').trim());
}
/** Every separate thing in what was said. */
export function itemsIn(said: string): string[] {
  // "Buy" sounds like "by", and "um, buy" like "I'm by". On a list only one of them makes sense.
  let t = said.replace(/(^|[,;.]\s*|\b(?:and|then|to|also)\s+)(?:i'm |i am |um |i )?(?:by|bye),? (?!the (?:end|time|way|door)\b|\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|noon)/gi, '$1buy ').replace(ONE, (m) => m.replace(/ /g, GLUE)).replace(PAIRS, (m) => m.replace(/ /g, GLUE));
  t = t.replace(/\b(?:no,? wait|wait,? no|no,? sorry|actually,? no|i mean),?\s+/gi, (m) => m.replace(/,/g, '') );
  // "Slides, notes and the demo video": the last "and" of a row belongs to the row.
  t = t.replace(/(,\s*(?:and\s+)?[^,]{2,30}?)\s+and\s+((?:the |my |some |a )?[^,\s]+(?: [^,\s]+){0,2})\s*$/i, (all, a: string, b: string) => (/\b(?:with|to|for|from|about|of|between)\b/i.test(a) ? all : `${a}, ${b}`));
  const parts = t.split(/\s*[,;]\s*|\.\s+(?=\S)|\s+(?:and )?(?:then|also|plus|after that)\s+/i).flatMap((p) => cutAnd(p.trim())).flatMap(row).map(neat).filter((p) => /[\p{L}\p{N}]/u.test(p) && !/^(?:um+|uh+|hmm+|yeah|yes|so|that|it|this|you know)$/i.test(p));
  // "Buy milk, eggs and bread": the verb belongs to all of them, and one word alone would not say what to do.
  const verb = parts.slice(1).every((p) => !VERB.test(p)) ? /^(Buy|Get|Order) /.exec(parts[0] ?? '')?.[1] : undefined, seen = new Set<string>();
  return parts.map((p, i) => (i && verb && !VERB.test(p) && p.split(' ').length <= 3 ? `${verb} ${/^[A-Z][a-z]/.test(p) ? p[0]!.toLowerCase() + p.slice(1) : p}` : p)).filter((p) => { const k = same(p); if (seen.has(k)) return false; seen.add(k); return true; });
}
/** "Laundry and pay rent" are two things. "Talk to Sam and Priya" is one. */
function cutAnd(p: string): string[] {
  const parts = p.split(/\s+(?:and|&)\s+/i); if (parts.length < 2) return [p]; const out = [parts[0]!];
  for (const s of parts.slice(1)) { const before = out.at(-1)!, a = before.replace(/^(?:(?:and|also|to|buy|get|order|add|some|i need(?: to)?|need(?: to)?) )+/i, '').trim(), bare = (x: string) => x.split(/\s+/).length <= 2 && !/\b(?:with|to|for|from|about|of)\b/i.test(x);
    if (VERB.test(s.replace(/^(?:i (?:need|have) to|to|also) /i, '')) || (bare(a) && bare(s) && !VERB.test(a))) out.push(s); else out[out.length - 1] = `${before} and ${s}`; }
  return out;
}
/** "Milk eggs bread butter": spoken without a pause between them. */
function row(p: string): string[] {
  const lead = /^(?:(?:buy|get|order|add|some|and|also|i need(?: to buy)?|need) )*/i.exec(p)![0], words = p.slice(lead.length).split(/\s+/).filter(Boolean); if (words.length < 2) return [p];
  if (words.every((w) => SHOP.has(w.toLowerCase()) || w.includes(GLUE))) return words.map((w, i) => (i ? w : lead + w));
  // "Bingo milk curd vegiess": a brand or a slip of the finger between things from the shop. Most of the row must be clear.
  if (words.length < 3 || words.some((w) => SMALL.test(w)) || VERB.test(words[0]!)) return [p]; const known = words.map((w) => (w.includes(GLUE) ? w : shopWord(w))), odd = words.filter((w, i) => !known[i] && !ADJ.test(w)).length; if (odd > words.length / 3 || known.filter(Boolean).length < 2) return [p];
  const out: string[] = []; let hold = ''; words.forEach((w, i) => { if (ADJ.test(w) && i < words.length - 1) { hold += `${w} `; return; } out.push(`${out.length ? '' : lead}${hold}${known[i] ?? w}`); hold = ''; }); return out;
}
/** The same thing said in another way, so it is not added twice. */
export const same = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\b(?:the|a|an|my|some)\b/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:buy|get|order) /, '');

const LISTS = '(?:(?:to-?do|to do|task|shopping|grocery|check|packing) ?list|list(?: of (?:things|tasks|to-?dos))?|to-?dos)';
export interface Listing { /** What is on it already, when it was said at once. */ items: string[]; /** Keeps listening for more. */ open: boolean }
/** "Create a to-do list", "my list for today: 1. … 2. …", "today I need to do laundry, clean and pay rent". */
export function newList(said: string): Listing | null {
  const t = said.trim().replace(/[’‘]/g, "'").replace(/^(?:(?:hey|hi|so|ok|okay|and|well|please|also|oh|yes|can you|could you|help me|let'?s|i (?:also |really |still |just )?(?:want|need|would like|have)(?: you)? to|i'd like to|basically)\b[\s,]*)+/i, ''); let m;
  if ((m = new RegExp(`^(?:create|make|start|build|prepare|write|set up|do|begin)(?: me| us)?(?: an?| the| my| new)*(?: new)? ?${LISTS}(?: (?:for|of) (?:me|today|tomorrow|this week|the (?:day|week|weekend)|work|home|shopping)(?=\\W|$))*(.*)$`, 'i').exec(t))) { const rest = m[1]!.replace(/^ for (?!(?:to|me)\b)((?:the |my |our |a )?[^,:;]{2,40}?)\s*(?=[,:;]|$)/i, (whole, what: string) => (VERB.test(what) ? whole : '')).replace(/^[\s,.:!-]*(?:(?:with|to|for|like|that (?:has|says|includes)|including|which has|and (?:add|put)(?: (?:in|on it))?|i (?:need|have|want) to|it (?:has|should have))\b[\s,:]*)*/i, '').replace(/^(?:please|now|for me)$/i, ''), items = /[\p{L}\p{N}]/u.test(rest) ? itemsIn(rest) : []; return { items, open: !items.length }; }
  if ((m = /^(?:add|put) (?:(?:these|this|those|the following)(?: (?:things|items|tasks|ones))? )?(?:to|on|in) (?:my |the )?(?:[\w-]+ )?list\s*[:,-]\s*(.+)$/i.exec(t))) return { items: itemsIn(m[1]!), open: false };
  // "Add this to my to-dos: …", also without the colon.
  if ((m = /^(?:add|put|write|include) (?:(?:this|these|those|that|it|the following|some|(?:these|the following) (?:things|items|tasks|ones)) )?to (?:my |the |our )?(?:(?:to-?do |to do |task |shopping |grocery )?list|to-?dos?|to do|tasks)\s*[:,-]?\s+(?!(?:please|now|for me|too|today|tomorrow)\b[.! ]*$)(.+)$/i.exec(t))) return { items: itemsIn(m[1]!.replace(/^(?:for (?:today|tomorrow)|today|please)[\s,:-]+/i, '')), open: false };
  if ((m = /^(?:to-?do|task)s?(?:\s*[:-]\s*|\s+)(?!list\b|item)(.+)$/i.exec(t))) return { items: itemsIn(m[1]!), open: false };
  if ((m = new RegExp(`^(?:(?:here(?:'s| is)|this is) )?(?:my |the |today'?s )?(?:${LISTS}|to-?do|tasks?|things to do)(?: for (?:today|tomorrow|this week|the week(?:end)?))?(?: is| are)?\\s*[:-]\\s*(.+)$`, 'i').exec(t))) return { items: itemsIn(m[1]!), open: false };
  if ((m = /^(?:for )?(?:(?:today|tomorrow|tonight|this week|this weekend)[\s,]+)?(?:i|we) (?:also )?(?:need to|have to|gotta|got to|must|should|have got to|need|want to)\s+(?!be\b|talk\b|know\b|say\b)(.+)$/i.exec(said.trim().replace(/^(?:(?:so|ok|okay|and|well|oh|basically|yeah)\b[\s,]*)+/i, ''))) && !/\?|\b(?:because|but|if|you)\b/i.test(m[1]!)) { const items = itemsIn(m[1]!); if (items.length > 1 && items.every((i) => i.split(' ').length <= 7) && (VERB.test(items[0]!) || items.every((i) => i.split(' ').length <= 3)) && items.filter((i) => VERB.test(i)).length >= items.length / 2) return { items, open: false }; }
  return null;
}
/** "Also call the plumber", "add bananas too": more for a list they were just talking about. Without that, only a plain "add …" counts. */
export function moreItems(said: string, lately: boolean): string[] {
  const t = said.trim().replace(/[’‘]/g, "'").replace(/[.!\s]+$/, ''); if (/\?$/.test(t) || t.split(/\s+/).length > 30) return []; const m = /^(?:(?:and|also|oh|plus|please|ok|okay|yes|yeah|can you|one more(?: thing)?|another(?: one| thing)?)[\s,:]+)*(?:add|put|include)\s+(?!me\b|you\b|up\b|it\b|that\b|this\b|more\b|a (?:note|reminder)\b)(.+)$/i.exec(t); if (m && (lately || t.split(/\s+/).length <= 9)) return itemsIn(m[1]!);
  if (!lately) return []; const more = /^(?:(?:and|also|oh|plus|one more(?: thing)?|another(?: one| thing)?|then|don'?t forget)[\s,:]+)+(?:(?:i|we) (?:also )?(?:need to|have to|need|gotta|must)\s+)?(.+)$/i.exec(t)?.[1]; return more && !TALKS.test(more) && more.split(/\s+/).length <= 16 ? itemsIn(more) : [];
}
/** Talk, not something for a list. */
const TALKS = /^(?:i(?:'m| am| was| feel| think| love| like| hate| went| just| don'?t| didn'?t| did| can'?t)?|you|he|she|they|it(?:'s| is)?|that(?:'s| is)?|this|we|how|what|why|when|who|where|is|are|do you|can you|could you|will you|hi|hello|hey|thanks?|thank you|good|nice|great|cool|wow|ok(?:ay)?|yes|yeah|no|hmm|haha|lol|sorry|my (?:day|name|boss|friend))\b/i;
export const listEnds = (said: string): boolean => /^(?:(?:no|ok|okay|yes|yeah|and|so|great|cool|thanks|now)[\s,.]+)*(?:that'?s (?:all|it|everything|enough|about it)|that is (?:all|it)|i'?m done|done|all done|finish(?:ed)?|nothing(?: else| more)?|no more|no thanks?|no|nope|end|stop|enough|the end|save (?:it|the list|this)|nothing for now)(?:[\s,.]+(?:for now|thanks?|thank you|now|please|then))*[\s.!]*$/i.test(said.trim().replace(/[’‘]/g, "'"));
/** While a list is being made, plain words are things for it. */
export function listed(said: string): string[] { const t = said.trim(); if (/\?\s*$/.test(t) || t.split(/\s+/).length > 45) return []; const bare = t.replace(/^(?:i'm|i am) (?:by|bye|buy)\b/i, 'buy').replace(/^(?:(?:so|and|also|um+|ok|okay|yeah|then|first|next|well)\b[\s,]*)+/i, ''); return TALKS.test(bare.replace(/^(?:i|we)(?:'ve| have)?(?: also| still)? (?:need|have|want|got|must|should|gotta)(?: to)? /i, '')) ? [] : itemsIn(bare); }
/** "I need to buy a gift for my sister": worth offering a place on the list, not worth deciding for them. */
export function mightDo(said: string): string | null { const m = new RegExp(`^(?:(?:so|oh|and|well|also)[\\s,]+)*(?:i|we)(?:'ve)? (?:(?:really |still |also )?(?:need to|have to|gotta|got to|must)|should(?: really)?) ((?:buy|call|pay|email|send|submit|book|clean|fix|finish|write|pick up|return|renew|order|wash|cook|prepare|cancel|print|reply to|repair|register|apply|pack)\\b[^,.;!?]+)[.!]*$`, 'i').exec(said.trim()); return m && m[1]!.split(/\s+/).length <= 11 && !/\b(?:because|but|if|you|always|every|stress\w*|tired|worr\w+)\b/i.test(m[1]!) ? neat(m[1]!) : null; }
