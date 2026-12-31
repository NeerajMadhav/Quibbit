/**
 * Corrects a text the person copied in any app, such as an email. Fixed rules find common mistakes and are always right.
 * A model that is good enough finds more, online only when private texts may go there, but its answer is used only when nothing got lost: every number, link and line must still be there.
 */
import { z } from 'zod';
import { quoted } from '../../ai/prompts/index.ts';
import { readJson, type ModelRouter } from '../../ai/router.ts';
import { findMistakes } from '../coach/rules.ts';
import type { Correction } from '../../shared/types.ts';

export interface Fixed { text: string; changes: Correction[]; /** Only the rules looked at it. */ rules: boolean }
export const LONGEST = 2000;
/** Why this cannot be corrected, or null. A password or a key is never touched, shown or sent. */
export function unfit(text: string): string | null {
  const t = text.trim(); if (!t) return 'Copy a sentence first, then press the keys again.'; if (t.length > LONGEST) return 'That is a long text. Copy a few sentences at a time.';
  const words = t.match(/\p{L}+(?:['’]\p{L}+)*/gu) ?? [];
  if (words.length < 2 || (words.join('').length < t.replace(/\s/g, '').length * 0.6) || !/\s/.test(t) || t.split(/\s+/).some((w) => w.length > 24 && /\d/.test(w) && /[a-z]/i.test(w) && !/^https?:|@/.test(w))) return 'That does not look like a sentence, so I left it alone.';
  return null;
}
/** Mistakes everybody agrees on, in writing. */
const small: [RegExp, (...m: string[]) => string, string][] = [
  [/(?<![\p{L}\p{N}.'’_/-])i(?=['’](?:m|ve|ll|d)\b| )(?!\.)/gu, () => 'I', 'Write “I” with a capital letter.'],
  [/\b(the|a|an|to|of|for|with|and|are|we|my|your) \1\b/gi, (_m, w) => w!, 'This word was there twice.'],
];
export function mend(text: string): { text: string; changes: Correction[] } {
  let out = text, from = 0; const changes = findMistakes(text); for (const c of changes) { const at = out.indexOf(c.said, from); if (at < 0) continue; out = out.slice(0, at) + c.better + out.slice(at + c.said.length); from = at + c.better.length; }
  for (const [find, to, why] of small) { let first: Correction | null = null; out = out.replace(find, (...m) => { const better = to(...(m as string[])); first ??= { said: m[0] as string, better, why, from: 'rule' }; return better; }); if (first) changes.push(first); }
  return { text: out, changes };
}
const prompt = 'You correct English writing. Fix only real mistakes in grammar, spelling and word choice in the text below, and keep its meaning, tone, line breaks and names. Do not add anything and do not answer it. Keep every mark such as [[1]] exactly. "better" is the whole corrected text. "changes" lists at most 3 of the most useful fixes: "said" is copied exactly from the text, "better" is the corrected version of only those words, "why" is one short, friendly sentence. If nothing is wrong, "better" is the same text and "changes" is empty. Regional usage is not a mistake.';
const line = z.string().trim().min(1).max(300), shape = z.object({ better: z.string().min(1).max(LONGEST * 2), changes: z.array(z.object({ said: line, better: line, why: line })).max(12) });
const schema = { type: 'object', additionalProperties: false, required: ['better', 'changes'], properties: { better: { type: 'string' }, changes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['said', 'better', 'why'], properties: { said: { type: 'string' }, better: { type: 'string' }, why: { type: 'string' } } } } } };
/** Links, addresses, code and marks that the prompt cannot carry are taken out before a model sees the text, and put back afterwards. */
const KEEP = /https?:\/\/\S+|www\.\S+|[^\s@]+@[^\s@]+\.\w+|`[^`]+`|[<>]/g;
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]), numbers = (t: string) => (t.match(/\d+/g) ?? []).sort(), lines = (t: string) => t.split('\n').filter((l) => l.trim()).length;
/** What the model wrote, or null when something is missing or it wrote something else. */
export function accept(reply: string, masked: string): { text: string; changes: Correction[] } | null {
  const r = shape.safeParse(readJson(reply)).data; if (!r) return null; const better = r.better.trim(), was = masked.trim();
  if (better.length > was.length * 1.6 + 30 || better.length < was.length * 0.6 || !same(numbers(better), numbers(was)) || lines(better) !== lines(was)) return null;
  const words = (t: string) => new Set(t.toLowerCase().match(/\p{L}{3,}/gu) ?? []), a = words(was), b = words(better); if (a.size > 3 && [...a].filter((w) => b.has(w)).length < a.size * 0.45) return null;
  return { text: better, changes: better === was ? [] : r.changes.filter((c) => c.said !== c.better && was.includes(c.said) && better.includes(c.better)).slice(0, 3).map((c) => ({ ...c, from: 'model' })) };
}
export async function fix(text: string, router: Pick<ModelRouter, 'places' | 'chat'>, signal: AbortSignal): Promise<Fixed> {
  const place = (await router.places(['document']).catch(() => [])).find((p) => !p.basic);
  if (place) try {
    const taken: string[] = [], masked = text.replace(KEEP, (m) => `[[${taken.push(m)}]]`), r = accept(await router.chat({ where: place.where, uses: ['document'], messages: [{ role: 'system', content: prompt }, { role: 'user', content: quoted('text', masked) }], maxTokens: Math.min(1800, Math.round(text.length * 0.8) + 400), temperature: 0, signal, schema }), masked);
    if (r) { const back = (t: string) => t.replace(/\[\[(\d+)\]\]/g, (m, n) => taken[+n - 1] ?? m), more = mend(back(r.text)); return { text: /^\s*/.exec(text)![0] + more.text + /\s*$/.exec(text)![0], changes: [...r.changes.map((c) => ({ ...c, said: back(c.said), better: back(c.better) })), ...more.changes], rules: false }; }
  } catch { /* The rules still answer. */ }
  return { ...mend(text), rules: true };
}
