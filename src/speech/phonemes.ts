/**
 * Turns text into the phonetic symbols the Kokoro v0.19 voice was trained on.
 * Why it exists: sherpa-onnx 2.x silently skips words missing from its word list, and the
 * published list uses Misaki symbols while this voice expects eSpeak-style ones.
 * Does not own: audio generation (see worker.ts).
 */

/** Names and terms the word list lacks. Values use the word list's own symbols. */
const CUSTOM: Record<string, string> = {
  quibbit: 'kwˈɪbət', neeraj: 'nˈiɹəʤ', a: 'ə', to: 'tə', the: 'ðə', and: 'ənd', kubernetes: 'kˌubəɹnˈɛTiz', openrouter: 'ˈOpənɹˌWTəɹ', ollama: 'OlˈɑmA',
  chatbot: 'ʧˈætbˌɑt', github: 'ɡˈɪthˌʌb', postgres: 'pˈOstɡɹˌɛs', nginx: 'ˈɛnʤənˌɛks', sql: 'sˈikwəl', json: 'ʤˈAsən', ok: 'ˌOkˈA',
};

const LETTERS: Record<string, string> = {
  a: 'ˈA', b: 'bˈi', c: 'sˈi', d: 'dˈi', e: 'ˈi', f: 'ˈɛf', g: 'ʤˈi', h: 'ˈAʧ', i: 'ˈI', j: 'ʤˈA', k: 'kˈA', l: 'ˈɛl', m: 'ˈɛm',
  n: 'ˈɛn', o: 'ˈO', p: 'pˈi', q: 'kjˈu', r: 'ˈɑɹ', s: 'ˈɛs', t: 'tˈi', u: 'jˈu', v: 'vˈi', w: 'dˈʌbəljˌu', x: 'ˈɛks', y: 'wˈI', z: 'zˈi',
};

/** Spelling patterns for unknown words, longest first. Approximate, but audible beats skipped. */
const RULES: [string, string][] = [
  ['tion', 'ʃən'], ['sion', 'ʒən'], ['ough', 'O'], ['augh', 'ɔ'], ['igh', 'I'], ['tch', 'ʧ'], ['sch', 'sk'], ['dge', 'ʤ'], ['eer', 'ɪɹ'],
  ['ear', 'ɪɹ'], ['air', 'ɛɹ'], ['ch', 'ʧ'], ['sh', 'ʃ'], ['th', 'θ'], ['ph', 'f'], ['wh', 'w'], ['ck', 'k'], ['ng', 'ŋ'], ['qu', 'kw'],
  ['kn', 'n'], ['wr', 'ɹ'], ['ee', 'i'], ['ea', 'i'], ['oo', 'u'], ['ou', 'W'], ['ow', 'O'], ['oi', 'Y'], ['oy', 'Y'], ['ai', 'A'],
  ['ay', 'A'], ['au', 'ɔ'], ['aw', 'ɔ'], ['aa', 'ɑ'], ['ew', 'u'], ['ie', 'i'], ['ar', 'ɑɹ'], ['er', 'əɹ'], ['ir', 'ɜɹ'], ['or', 'ɔɹ'],
  ['ur', 'ɜɹ'], ['a', 'æ'], ['b', 'b'], ['c', 'k'], ['d', 'd'], ['e', 'ɛ'], ['f', 'f'], ['g', 'ɡ'], ['h', 'h'], ['i', 'ɪ'], ['j', 'ʤ'],
  ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['o', 'O'], ['p', 'p'], ['q', 'k'], ['r', 'ɹ'], ['s', 's'], ['t', 't'], ['u', 'ʌ'],
  ['v', 'v'], ['w', 'w'], ['x', 'ks'], ['y', 'i'], ['z', 'z'],
];

const VOWEL = /[AIOWYiuɑɔɛæʌəɪʊɜ]/;

/** Misaki symbols → the eSpeak-style symbols this voice understands. */
export function toVoiceSymbols(p: string): string {
  return p
    .replace(/ɜɹ/g, 'ɜː').replace(/əɹ/g, 'ɚ').replace(/i(?!ː)/g, (_m, at: number) => (/[ˈˌ]/.test(p[at - 1] ?? '') ? 'iː' : 'i'))
    .replace(/A/g, 'eɪ').replace(/I/g, 'aɪ').replace(/O/g, 'oʊ').replace(/W/g, 'aʊ').replace(/Y/g, 'ɔɪ').replace(/T/g, 'ɾ')
    .replace(/ʤ/g, 'dʒ').replace(/ʧ/g, 'tʃ').replace(/u(?!ː)/g, 'uː').replace(/ɑ(?!ː)/g, 'ɑː').replace(/ɔ(?![ːɪ])/g, 'ɔː').replace(/ᵊ/g, 'ə');
}

export function parseLexicon(text: string): Map<string, string> {
  const words = new Map<string, string>();
  for (const line of text.split('\n')) {
    const at = line.indexOf(' ');
    if (at > 0) { const word = line.slice(0, at); if (!words.has(word)) words.set(word, line.slice(at + 1).trim().replace(/ /g, '')); }
  }
  return words;
}

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

export function numberToWords(n: number): string {
  if (n < 20) return ONES[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? ` ${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${numberToWords(n % 100)}` : ''}`;
  for (const [size, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']] as const)
    if (n >= size) return `${numberToWords(Math.floor(n / size))} ${name}${n % size ? ` ${numberToWords(n % size)}` : ''}`;
  return String(n);
}

const ORDINAL: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
function ordinal(n: number): string {
  const parts = numberToWords(n).split(' ');
  const last = parts.pop()!;
  parts.push(ORDINAL[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`));
  return parts.join(' ');
}

/** Spells out times, money, percentages and numbers, and drops anything that cannot be spoken. */
export function normaliseForSpeech(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, 'link').replace(/[*_`#>|~]/g, ' ').replace(/[’‘]/g, "'").replace(/[“”]/g, '"')
    .replace(/\b(\d{1,2}):(\d{2})\s*([ap])\.?m\.?/gi, (_m, h, min, ap) => `${numberToWords(+h)} ${+min === 0 ? '' : +min < 10 ? `oh ${numberToWords(+min)}` : numberToWords(+min)} ${ap.toUpperCase()} M`)
    .replace(/\b(\d{1,2})\s*([ap])\.?m\b\.?/gi, (_m, h, ap) => `${numberToWords(+h)} ${ap.toUpperCase()} M`)
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h, min) => `${numberToWords(+h)} ${+min === 0 ? "o'clock" : numberToWords(+min)}`)
    .replace(/(\d),(?=\d{3})/g, '$1').replace(/\$(\d+(?:\.\d+)?)/g, '$1 dollars').replace(/(\d)%/g, '$1 percent').replace(/&/g, ' and ')
    .replace(/\b(\d{1,3})(?:st|nd|rd|th)\b/gi, (_m, n) => ordinal(+n))
    .replace(/\b(\d+)\.(\d+)\b/g, (_m, a, b) => `${numberToWords(+a)} point ${[...String(b)].map((d) => ONES[+d]).join(' ')}`)
    .replace(/\d+/g, (d) => (d.length > 12 ? [...d].map((x) => ONES[+x]).join(' ') : numberToWords(+d)))
    .replace(/[^\p{L}' .,!?;:"—…-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export class Phonemizer {
  private words: Map<string, string>;
  constructor(words: Map<string, string>) { this.words = words; }

  word(raw: string): string {
    const w = raw.toLowerCase().replace(/^'+|'+$/g, '');
    if (!w) return '';
    if (/^[A-Z]{2,5}s?$/.test(raw) && !CUSTOM[w] && (raw.length <= 3 || !this.words.has(w)))
      return [...raw.replace(/s$/, '')].map((l) => LETTERS[l.toLowerCase()]).join('') + (raw.endsWith('s') ? 'z' : '');
    return CUSTOM[w] ?? this.words.get(w) ?? this.derived(w) ?? this.guess(w);
  }

  /** Known word plus a common ending, or two known words joined ("voicebot"). */
  private derived(w: string): string | undefined {
    for (const [end, sound] of [["'s", 'z'], ['s', 'z'], ['ed', 'd'], ['ing', 'ɪŋ'], ['er', 'əɹ'], ['ly', 'li']] as const) {
      if (!w.endsWith(end)) continue;
      const stem = w.slice(0, -end.length);
      const base = CUSTOM[stem] ?? this.words.get(stem) ?? this.words.get(`${stem}e`);
      if (stem.length > 2 && base) return base + sound;
    }
    for (let i = w.length - 3; i >= 3; i--) {
      const a = this.words.get(w.slice(0, i)), b = this.words.get(w.slice(i));
      if (a && b) return a + b.replace('ˈ', 'ˌ');
    }
    return undefined;
  }

  private guess(w: string): string {
    let rest = w.normalize('NFD').replace(/[^a-z]/g, ''), out = '';
    if (/[^aeiou]e$/.test(rest) && rest.length > 3) rest = rest.slice(0, -1);
    while (rest) {
      if (rest[0] === rest[1] && !'aeo'.includes(rest[0]!)) { rest = rest.slice(1); continue; }
      const rule = RULES.find(([spelling]) => rest.startsWith(spelling))!;
      out += rule[1]; rest = rest.slice(rule[0].length);
    }
    const at = out.search(VOWEL);
    return at < 0 ? [...w].map((l) => LETTERS[l] ?? '').join('') : `${out.slice(0, at)}ˈ${out.slice(at)}`;
  }

  /** One phonetic string for a sentence, keeping punctuation so the voice pauses naturally. */
  sentence(text: string): string {
    return normaliseForSpeech(text).split(/([\s.,!?;:"—…-]+)/).map((part) => {
      if (/^[\p{L}']+$/u.test(part)) return toVoiceSymbols(this.word(part));
      return part.replace(/-/g, ' ').replace(/"/g, '');
    }).join('').replace(/\s+/g, ' ').trim();
  }
}
