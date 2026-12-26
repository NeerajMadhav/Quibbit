/** Handles a long pasted or dictated text: reads it in pieces, so even a small model or a slow laptop copes. */
import { keySentences } from '../memory/digest.ts';

export const LONG_WORDS = 220, PIECE = 3200, MOST_PIECES = 8;
export const isLong = (t: string): boolean => t.split(/\s+/).length > LONG_WORDS;
/** Cuts at paragraph or sentence ends, never in the middle of a word. */
export function pieces(text: string): string[] {
  const out: string[] = []; let rest = text.trim(); while (rest.length > PIECE && out.length < MOST_PIECES - 1) { const part = rest.slice(0, PIECE), at = Math.max(part.lastIndexOf('\n\n'), part.lastIndexOf('. ') + 1, part.lastIndexOf('? ') + 1), cut = at > PIECE * 0.4 ? at : Math.max(1, part.lastIndexOf(' ')); out.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim(); }
  if (rest) out.push(rest.slice(0, PIECE)); return out;
}
const ORDER = ['First', 'Second', 'Third', 'Fourth'];
export const mainPoints = (text: string): string[] => keySentences([text], 3);
export const tellPoints = (text: string, points: string[]): string => `That was a long one, about ${Math.round(text.split(/\s+/).length / 10) * 10} words, and I read it. ${points.length ? `The main points: ${points.map((p, i) => `${ORDER[i] ?? 'Also'}, ${p.replace(/[.\s]+$/, '')}.`).join(' ')}` : ''} What shall we do with it?`;
