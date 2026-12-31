/** Small text decisions for natural turn-taking. Pure functions, shared by the speech process and the conversation. */

/** True when the last words show the speaker is still mid-thought, e.g. "I went there because". */
export function looksUnfinished(text: string): boolean {
  const t = text.trim().replace(/[.…,-]+$/, '').toLowerCase();
  if (/[?!]$/.test(t)) return false;
  return /(?:^|\s)(?:and|but|or|so|because|if|when|then|that|which|the|a|an|to|of|in|on|at|for|with|from|my|your|our|their|is|are|was|were|i|um|uh|like|about|my name is|kind of)$/.test(t) || /…$|\.\.\.$/.test(text.trim());
}

/** Speech recognition invents these for silence or noise. */
export function tidyTranscript(text: string): string {
  const t = text.replace(/\[[^\]]*\]|\([^)]*\)|♪[^♪]*♪?/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(?:thanks for watching[.!]?|thank you for watching[.!]?|you[.]?|\.+|bye[.!]?|subtitles by.*)$/i.test(t) ? '' : t;
}

/** Splits streamed text into speakable pieces. The first piece may end at a comma, so speech starts sooner. */
export class SentenceSplitter {
  private held = ''; private first: boolean;
  /** With `byLine`, only the end of a line ends a piece, as in a list. */
  byLine = false;
  /** `early` lets the very first piece end at a comma. */
  constructor(early = true) { this.first = early; }
  push(chunk: string): string[] {
    this.held += chunk; const out: string[] = []; if (this.byLine) { const l = this.held.split('\n'); this.held = l.pop()!; return l.map((x) => x.trim()).filter(Boolean); }
    for (;;) {
      const m = /[.!?…]+["')\]]*\s+/.exec(this.held), comma = this.first ? /[,;:—]\s+/.exec(this.held) : null;
      const early = comma && (!m || comma.index < m.index) && this.held.slice(0, comma.index).split(/\s+/).length >= 4 ? comma : null;
      const cut = early ?? m; if (!cut) break;
      const at = cut.index + cut[0].length, piece = this.held.slice(0, at);
      // "Dr. Rao" or "e.g. this" is not the end of a sentence.
      if (cut === m && /\b(?:mr|mrs|ms|dr|vs|e\.g|i\.e|etc|no|st)\.\s+$/i.test(piece)) { const more = /[.!?…]+["')\]]*\s+/.exec(this.held.slice(at)); if (!more) break; const end = at + more.index + more[0].length; out.push(this.held.slice(0, end).trim()); this.held = this.held.slice(end); this.first = false; continue; }
      if (piece.trim()) { out.push(piece.trim()); this.first = false; } this.held = this.held.slice(at);
    }
    return out;
  }
  end(): string[] { const t = this.held.trim(); this.held = ''; return t ? [t] : []; }
}

/** Cuts a long first phrase where people take a short breath anyway, so the voice can start with the first half while it prepares the second. */
export function breath(piece: string): string[] {
  const words = piece.split(' '); if (words.length < 9) return [piece];
  for (let i = 4; i <= Math.min(8, words.length - 3); i++) if (/^(?:and|but|because|so|by|when|if|while|which|who|where|that|with|for|from|about|to|in|on|at)$/i.test(words[i]!) && !/^(?:and|but|because|so|by|when|if|while|which|who|where|that|with|for|from|about|to|in|on|at|a|an|the|my|your|is|are|not|very)$/i.test(words[i - 1]!)) return [words.slice(0, i).join(' '), words.slice(i).join(' ')];
  return [piece];
}

/** Whether something heard while Quibbit was talking is just its own voice coming back. */
export function isEcho(heard: string, spoken: string): boolean {
  const w = (s: string) => s.toLowerCase().match(/[a-z']+/g) ?? [], h = w(heard), s = new Set(w(spoken));
  return h.length >= 3 && h.filter((x) => s.has(x)).length / h.length >= 0.8;
}

const CLOCK = "(?:(?:at |around |by )?(?:\\d{1,2}(?::\\d{2})?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:fifteen|thirty|forty[- ]five))?(?: ?(?:a\\.?m\\.?|p\\.?m\\.?|o'?clock))?|today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday)";
const SWITCH = "(?:(?:oh|ah)[,.…\\s]+)?(?:no|sorry|wait|actually|i mean|or rather|oops|make (?:it|that))";
const REPAIR = new RegExp(`\\b${CLOCK}[,.…\\s-]+(?:${SWITCH}[,.…\\s]+)+(?=${CLOCK}\\b)`, 'gi');
/** Words that only fill a pause. "Do you know" and "I like" are left alone, because there they mean something. */
const PADDING = /(?<!\b(?:do|did|don't|if|what|that|as|let|than|do n't|how|who|would|should|before) )\byou know\b,?(?! (?:what|how|who|where|why|when|that|my|the|a|any|about|me|if|it))|\b(?:basically|literally|or whatever|and stuff like that)\b,?|(?<=(?:^|,|\.|\b(?:and|so|or|then|to|at|um|uh|have|need|got|had|'ve)) ?)\blike,?(?= (?:\d|a |an |the |buy|call|pay|get|go|do|make|send|finish|clean|start|set|book|add|some|my|i (?:have|need|want)|at |milk|tomorrow|today|in \d))|(?<=,) ?like,|^(?:so|ok|okay|well|yeah)[, ]+(?=(?:um|uh|like|basically|yeah)\b)/gi;
/** Words often mistyped or misheard inside a request. */
const SLIPS: [RegExp, string][] = [[/\b(?:remaind|remined|remide|remine|rimind|remaing)\b/gi, 'remind'], [/\bremember me (?=to\b|about\b|at\b|in\b)/gi, 'remind me '], [/\b(set|add|create|make|put|give)( me)?( an?| the)? remainder(s?)\b/gi, '$1$2$3 reminder$4'], [/\b(?:tommorow|tomorow|tommorrow|tmrw|tomoro)\b/gi, 'tomorrow'], [/\bto do list(?:s)?\b/gi, 'to-do list'], [/\b(?:pls|plz)\b/gi, 'please']];
/**
 * People correct themselves out loud: "at five, no, sorry, six". The last version is what they meant.
 * Used only to understand requests. Practice still hears every word, because restarts are worth feedback.
 */
export function repair(text: string): string {
  return SLIPS.reduce((s, [re, to]) => s.replace(re, to), text).replace(/[’‘]/g, "'").replace(PADDING, ' ').replace(/(?:^|[\s,]+)(?:u+m+|u+h+|er+m?|hmm+)\b[,.…]*/gi, ' ').replace(REPAIR, (m) => (/^(?:at|around|by) /i.test(m) ? 'at ' : '')).replace(/\bat at\b/gi, 'at').replace(/\b(\w+(?: \w+)?)(?:[,… ]+\1\b)+/gi, '$1').replace(/\s+/g, ' ').trim();
}

/**
 * Decides whether a transcript can be trusted. On noise, mumbling or another language, Whisper still writes fluent English,
 * and it is confident about it. So the check compares the words with how long the person really spoke.
 */
export function clarity(text: string, seconds: number, loudness = 1): { text: string; clear: boolean } {
  // A phrase repeated again and again is a known failure. Keep it once.
  const once = text.replace(/\b((?:[\p{L}']+[,.!? ]+){0,7}[\p{L}']+)(?:[,.!? ]+\1\b){2,}/giu, '$1'), words = (t: string) => t.match(/[\p{L}\p{N}']+/gu)?.length ?? 0, n = words(once), before = words(text);
  if (!n) return { text: '', clear: true };
  // "Thank you" is the most common thing it invents for a breath or a click.
  if (/^(?:thank you|thanks|okay|bye|so|oh|the|hmm)[.! ]*$/i.test(once) && (seconds < 0.4 || loudness < 0.015)) return { text: '', clear: true };
  const pace = n / Math.max(0.3, seconds); return { text: once, clear: !(before > 8 && n < before * 0.4) && !(seconds > 0.8 && pace > 8.5) && !(seconds > 3.5 && pace < 0.45) };
}

/** How many letters differ. */
const apart = (a: string, b: string): number => { let row = [...b, ''].map((_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]!; };
/**
 * Mends what the recogniser often mishears in something said to the otter. Found by measuring it with many voices.
 * Only spoken chat goes through here. Practice keeps every word as it was heard.
 */
export function mended(text: string, name: string): string {
  const call = name.toLowerCase().replace(/[^\p{L}]/gu, '');
  // Its own name is no normal word, so "Clibbit, dance for me" was meant for Quibbit. Short names are left alone, because too much is close to them.
  const t = call.length < 6 ? text : text.replace(/^((?:(?:hey|hi|hello|ok|okay)[, ]+)?)(\p{L}+(?: \p{L}{1,3})?|\p{L}+)(?=[, ]|[.!?]*$)/iu, (all, hello: string, word: string) => {
    // Two words have to be closer, or "Quit it" would become its name.
    for (const w of [word, word.split(' ')[0]!]) if (apart(w.toLowerCase().replace(/ /g, ''), call) <= (w.includes(' ') ? 1 : 2)) return `${hello}${name}${word.slice(w.length)}`; return all;
  });
  return t.replace(/^(mark|tick) (.{2,60}?) (?:has|is) done\b/i, '$1 $2 as done').replace(/^(remind me|wake me up) of (?=\d{1,2}(?:[:.]\d\d)?\b(?! (?:things|people|days|weeks)))/i, '$1 at ').replace(/^((?:actually[, ]+)?make it) (?:forward|for|fore)(?=[.!]*$)/i, '$1 four')
    // A soft "Add" at the start is the word that gets lost most.
    .replace(/^(?!.*\b(?:add|put|move|get|go|went|back|look|listen|want|need|said|is|are|was|were)\b)(\S.{1,80}) (to|on) my ((?:to-?do |shopping |grocery )?list)([.!]*)$/i, (_m, what: string, to: string, list: string, end: string) => `Add ${what.charAt(0).toLowerCase()}${what.slice(1)} ${to} my ${list}${end}`);
}
