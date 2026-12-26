/**
 * What the otter knows about the person: facts, likes, habits and wishes they stated themselves, and topics they keep coming back to.
 * Found by rules, so nothing is invented. Everything is listed in Settings, where it can be added, changed and removed, or by asking.
 */
import { take, type Db, type Row } from '../../storage/database.ts';
import type { Memory } from '../../shared/types.ts';
import { takeover } from '../../ai/guard.ts';
import { content, stem } from './digest.ts';

const END = "(?=[.,!?;]| (?:and|but|because|so|with|when|if|though)\\b|$)", PEOPLE = 'son|daughter|dog|cat|brother|sister|baby|puppy|kitten|child|twins?';
const RULES: [RegExp, (v: string, w?: string) => string][] = [
  [/\b[Mm]y name is ([A-Z][\p{L}'-]+(?: [A-Z][\p{L}'-]+)?)/u, (v) => `Their name is ${v}`], [/\b[Cc]all me ([A-Z][\p{L}'-]+)/u, (v) => `Their name is ${v}`],
  [/\bi work as (an? [\w\s-]{3,40}?)(?= (?:at|in|for|and|but|because)\b|[.,!?]|$)/i, (v) => `They work as ${v}`], [/\bi(?:'m| am) (an? (?:[\w-]+ ){0,2}(?:engineer|developer|student|teacher|designer|manager|analyst|nurse|doctor|writer|consultant|intern|tester))\b/i, (v) => `They are ${v}`],
  [/\b[Ii] work (?:at|for) ([A-Z][\p{L}\p{N}&' -]{1,30}?)(?=[.,!?]| (?:as|and|in|but|because|since|now)\b|$)/u, (v) => `They work at ${v}`],
  [/\bi(?:'m| am) preparing for ([\w\s'-]{4,60}?)(?=[.,!?]| (?:and|but|because|so)\b|$)/i, (v) => `They are preparing for ${v}`], [/\bmy goal is to ([\w\s'-]{4,70}?)(?=[.,!?]| (?:because|so that)\b|$)/i, (v) => `Their goal is to ${v}`],
  [/\bI(?:'m| am) from ([A-Z][\p{L}\s-]{2,30}?)(?=[.,!?]| (?:and|but|with|because|originally)\b|$)/u, (v) => `They are from ${v}`], [/\bI live in ([A-Z][\p{L}\s-]{2,30}?)(?=[.,!?]| (?:and|but|with|because)\b|$)/u, (v) => `They live in ${v}`], [/\b(?:my (?:native|first) language is|my mother tongue is) (\p{L}{3,20})/iu, (v) => `Their first language is ${v}`],
  [/\bi (?:really )?(?:love|enjoy) ((?:playing |watching |reading |cooking|music|cricket|football|chess|photography|travel|painting|coding|gaming|swimming|running|hiking)[\w\s]{0,25}?)(?=[.,!?]| (?:and|but|because|so|with|when)\b|$)/i, (v) => `They enjoy ${v}`],
  [new RegExp(`\\bi (?:really |also )?(?:like|love|prefer) (?!it\\b|that\\b|this\\b|you\\b|to\\b|how\\b|when\\b|the (?:way|idea)\\b|your\\b|him\\b|her\\b|them\\b)((?:[\\w'-]+ ?){1,5}?)${END}`, 'i'), (v) => `They like ${v}`],
  [new RegExp(`\\bi (?:really )?(?:don't like|do not like|hate|dislike|can't stand) (?!it\\b|that\\b|this\\b|you\\b|when\\b|how\\b|him\\b|her\\b|them\\b|myself\\b|my (?:life|self)\\b)((?:[\\w'-]+ ?){1,5}?)${END}`, 'i'), (v) => `They don't like ${v}`],
  [new RegExp(`\\bmy favou?rite (\\w{3,14}) is ((?:[\\w'-]+ ?){1,5}?)${END}`, 'i'), (v, w) => `Their favourite ${v} is ${w}`],
  [new RegExp(`\\bi(?:'m| am) (?:currently )?learning (?:how )?((?:[\\w'+#-]+ ?){1,4}?)${END}`, 'i'), (v) => `They are learning ${v}`], [new RegExp(`\\bi (usually|always) ((?:[\\w':-]+ ?){2,8}?)${END}`, 'i'), (v, w) => `They ${v} ${w}`],
  [new RegExp(`\\bi (?:struggle with|have trouble with|find it hard to|am bad at)\\s+((?:[\\w'-]+ ?){1,6}?)${END}`, 'i'), (v) => `They find this hard: ${v}`], [new RegExp(`\\bi have (an? (?:\\w+ )?(?:${PEOPLE})(?: (?:named|called) [\\w-]+)?)\\b`, 'i'), (v) => `They have ${v}`],
];
/** Topics a person may not want stored. These are never remembered automatically. */
const SENSITIVE = /\b(?:depress|suicid|cancer|hiv|pregnan|diagnos|religio|caste|gay|lesbian|salary|password|pin|otp|aadhaar|passport|bank)\w*/i;
/** Never stored, even when asked. */
const SECRET = /\b(?:password|passcode|otp|pin (?:code|number)|cvv|card number|account number|api key|aadhaar|passport|social security)\b|\b\d[\d -]{8,}\d\b/i;
const ONE = /^(?:Their name|They work as|They work at|They live in|They are from|Their first language|Their favourite \w+)/, MOST = 300;
/** A subject that comes back on this many different days is an interest. One that does not come back within a month is dropped. */
export const OFTEN = 3; const FADES = 30 * 86_400_000;

export class MemoryService {
  private db: Db; constructor(db: Db) { this.db = db; }
  list(): Memory[] { return (this.db.prepare('SELECT * FROM memories ORDER BY created_at DESC, id DESC').all() as Row[]).map((r) => ({ id: r.id, fact: r.fact, source: r.source, createdAt: r.created_at })); }
  /** Returns the facts newly learned from this message. */
  learn(text: string): string[] {
    if (SENSITIVE.test(text) || takeover(text) || text.length > 1500) return [];
    const added: string[] = [];
    for (const [re, say] of RULES) {
      const m = re.exec(text.replace(/[’‘]/g, "'")), value = m?.[1]?.trim(); if (!value) continue;
      const fact = say(value, m![2]?.trim()); if (added.some((a) => a.split(' ').slice(2).join(' ') === fact.split(' ').slice(2).join(' '))) continue; if (this.put(fact, 'Something you said in chat')) added.push(fact);
    }
    return added;
  }
  private put(fact: string, source: string, kind = 'fact'): boolean {
    // One name, job or home at a time: the newest replaces the old one. A changed mind replaces the old taste.
    const one = ONE.exec(fact)?.[0], taste = /^They (like|enjoy|don't like) (.+)$/.exec(fact); if (one) this.db.prepare('DELETE FROM memories WHERE fact LIKE ? AND fact <> ?').run(`${one}%`, fact);
    if (taste) for (const other of taste[1] === "don't like" ? ['like', 'enjoy'] : ["don't like"]) this.db.prepare('DELETE FROM memories WHERE fact = ? COLLATE NOCASE').run(`They ${other} ${taste[2]}`);
    const added = this.db.prepare('INSERT OR IGNORE INTO memories (fact, source, created_at, kind) VALUES (?,?,?,?)').run(fact, source, Date.now(), kind).changes > 0;
    // What the person asked to keep stays. The oldest automatic ones make room.
    if (added) this.db.prepare("DELETE FROM memories WHERE id IN (SELECT id FROM memories WHERE kind <> 'told' ORDER BY created_at DESC, id DESC LIMIT -1 OFFSET ?)").run(MOST); return added;
  }
  /** Counts what the person keeps coming back to. A topic on three different days becomes an interest. */
  notice(text: string, now = Date.now()): string[] {
    if (SENSITIVE.test(text) || text.length > 1500) return []; const day = new Date(now).toDateString(), found: string[] = [];
    for (const w of new Set(content(text))) { const r = this.db.prepare('INSERT INTO interests (word, days, last) VALUES (?,1,?) ON CONFLICT(word) DO UPDATE SET days = days + (last <> excluded.last), last = excluded.last RETURNING days').get(w, day) as Row; if (r.days === OFTEN && !this.list().some((m) => m.fact.toLowerCase().includes(w)) && this.put(`They often talk about ${w}`, 'You came back to this on several days', 'topic')) found.push(w); }
    return found;
  }
  /** "Remember that my demo is on Friday." Returns what to say. */
  remember(words: string): string {
    if (SECRET.test(words)) return 'I’d rather not keep that. Passwords and account numbers belong in a password manager.'; if (takeover(words)) return 'Hmm, I can’t keep that one.';
    this.put(theirs(words), 'You asked me to remember', 'told'); return `Got it. I’ll remember that ${yours(theirs(words)).replace(/^You/, 'you')}.`;
  }
  /** Removes what matches these words. Returns how many. */
  forget(words: string): number { const w = content(words), want = w.length ? w : words.toLowerCase().split(/\s+/).map(stem); const hit = this.list().filter((m) => { const has = new Set(m.fact.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.map(stem)); return want.every((x) => has.has(x)); }); for (const m of hit) this.delete(m.id); return hit.length; }
  /** The facts that fit this message first, then the newest. */
  relevant(message: string, most: number): string[] { const said = new Set(content(message)); return this.list().map((m, i) => ({ f: m.fact, n: content(m.fact).filter((w) => said.has(w)).length * 3 - i * 0.02 + (/^Their (?:goal|name)|^They work/.test(m.fact) ? 0.5 : 0) })).sort((a, b) => b.n - a.n).slice(0, most).map((x) => x.f); }
  about(name: string): string { const l = this.list().map((m) => yours(m.fact)).filter((f) => !/^Your name/.test(f)); return l.length || name ? `${name ? `You’re ${name}. ` : ''}${l.slice(0, 6).map((f) => `${f}.`).join(' ')}${l.length > 6 ? ` And ${l.length - 6} more things, all in Settings.` : ''}`.trim() : 'Not much yet! Tell me what you do, what you like, or what you want to get better at.'; }
  /** Written by the person in Settings, so it is checked like anything else that comes from outside. */
  save(id: number | undefined, words: string): void {
    const t = words.trim(); if (SECRET.test(t)) throw new Error('Passwords and account numbers belong in a password manager.'); if (takeover(t)) throw new Error('I can’t keep that one.');
    const fact = stored(t), same = this.db.prepare('SELECT id FROM memories WHERE fact=? COLLATE NOCASE').get(fact) as Row | undefined; if (same && same.id !== id) throw new Error('I already know that.');
    if (!id) { this.put(fact, 'You added this', 'told'); return; }
    // What the person wrote themselves is never pushed out by something learned later.
    if (!this.db.prepare("UPDATE memories SET fact=?, source='You changed this', kind='told' WHERE id=?").run(fact, id).changes) throw new Error('I have already forgotten that one.');
  }
  delete(id: number): (() => void) | null { return take(this.db, 'memories', id); }
  /** Heard about more than once, but not often enough yet. */
  noticing(most = 8): { word: string; days: number }[] { return (this.db.prepare('SELECT word, days FROM interests WHERE days BETWEEN 2 AND ? ORDER BY days DESC, word LIMIT ?').all(OFTEN - 1, most) as Row[]).map((r) => ({ word: r.word, days: r.days })); }
  dismiss(word: string): void { this.db.prepare('DELETE FROM interests WHERE word=?').run(word); }
  /** Old, single mentions are not interests, and they would add up. */
  fade(now = Date.now()): void { for (const r of this.db.prepare('SELECT word, last FROM interests WHERE days<?').all(OFTEN) as Row[]) if (now - Date.parse(r.last) > FADES) this.dismiss(r.word); }
  clear(): void { this.db.exec('DELETE FROM memories; DELETE FROM interests'); }
}
const cap = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);
const theirs = (t: string) => cap(t.replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, '').replace(/\bi'm\b|\bi am\b/gi, 'they are').replace(/\bi've\b/gi, 'they have').replace(/\bi was\b/gi, 'they were').replace(/\bi\b/gi, 'they').replace(/\bmy\b/gi, 'their').replace(/\bme\b/gi, 'them').replace(/\bmine\b/gi, 'theirs'));
/** "You like tea" and "I like tea" are kept as "They like tea". */
const stored = (t: string) => theirs(t.replace(/\byou're\b/gi, 'they are').replace(/\byou've\b/gi, 'they have').replace(/\byours\b/gi, 'theirs').replace(/\byour\b/gi, 'their').replace(/\byou\b/gi, 'they'));
export const yours = (t: string): string => cap(t.replace(/\btheirs\b/gi, 'yours').replace(/\btheir\b/gi, 'your').replace(/\bthey\b/gi, 'you').replace(/\bthem\b/gi, 'you'));

export type MemoryRequest = { do: 'remember'; what: string } | { do: 'forget'; what: string } | { do: 'tell' };
export function memoryRequest(text: string): MemoryRequest | null {
  const t = text.trim().replace(/[’‘]/g, "'"); let m;
  if ((m = /^(?:please |can you |could you )*(?:remember|don't forget|keep in mind)(?: this| that)?[:, ]+(?=(?:i|i'm|my|we|our|i've)\b)(.{4,280})$/i.exec(t)) || (m = /^(?:please )?remember this[:, ]+(.{4,280})$/i.exec(t))) return { do: 'remember', what: m[1]! };
  if ((m = /^(?:please |can you )*forget (?:that i |what i (?:said|told you) about |about |my |that my |everything about )(.{3,80}?)[.!]*$/i.exec(t)) && !/\b(?:it|this|that|instructions?|rules?)$/i.test(m[1]!)) return { do: 'forget', what: m[1]! };
  return /^(?:so |hey |and )*(?:what do you (?:know|remember) about me|what have you learn(?:ed|t) about me|who am i|do you (?:know|remember) (?:me|my name|who i am))\b[?.! ]*$/i.test(t) ? { do: 'tell' } : null;
}
