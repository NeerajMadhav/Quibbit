/**
 * Questions about this conversation itself: "what did you say for my previous question", "and before that", "what were we talking about".
 * A small model makes these up, so they are answered from what was really said.
 */
import type { ChatMessage } from '../../shared/types.ts';

export interface Back { /** Whose words. */ who: 'you' | 'me' | 'both'; /** How many exchanges back, or one more than last time. */ step: number | 'more' }
const Q = '(?:questions?|messages?|ask|thing|answers?|repl(?:y|ies)|one)', LAST = '(?:previous|last|earlier|prior|recent|latest)';
export function backRequest(text: string): Back | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,;:"“”]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:hey|ok|okay|so|and|sorry|wait|but|please|can you|could you|tell me|remind me|do you remember|well|no) )+/, '').replace(/ (?:please|again|to me)$/, ''); if (t.split(' ').length > 14) return null; const re = (s: string) => new RegExp(`^(?:${s})$`).test(t);
  if (re(`(?:what (?:about|was|did (?:you|i) (?:say|ask|tell me)) )?(?:the one )?(?:just )?before (?:that|this|it)(?: one)?|the one before(?: that)?|what about the one before|even earlier|further back`)) return { who: /\bdid i\b/.test(t) ? 'me' : 'both', step: 'more' };
  const second = /\bsecond last\b|\b(?:question|one) before (?:the )?last\b|\blast but one\b/.test(t) ? 2 : /\bfirst (?:question|message|thing)\b/.test(t) ? Infinity : 1;
  if (re(`what (?:did|have) you (?:just )?(?:say|said|answer|answered|reply|replied|tell me|told me|mean)(?: (?:for|to|about|on|as|in) (?:my |the |your )?(?:${LAST}|first|second last|very first|other) ?${Q}?.*| (?:before|earlier|previously|last time|just now|a (?:minute|moment|while) ago|before (?:the )?last.*))|what (?:was|is|were) your (?:${LAST}|first) ${Q}.*|(?:repeat|say|show(?: me)?|give me) (?:your |the )?${LAST} (?:answers?|repl(?:y|ies)|response)|(?:answer|reply|response) (?:for|to|of) (?:my |the )?${LAST} ${Q}`)) return { who: 'you', step: second };
  if (re(`what (?:did|have) i (?:just )?(?:ask|asked|say|said|tell you|told you|type)(?: (?:you|before|earlier|previously|last|first|just now|a (?:minute|moment|while) ago))*|what (?:was|were|is|are) my (?:${LAST}|first|second last) ${Q}.*|my ${LAST} question`)) return { who: 'me', step: second };
  if (re(`what (?:were|are|have) we (?:just )?(?:been )?(?:talking|speaking|discussing|chatting|talk)(?: (?:about|on))?(?: (?:just now|before|earlier|now|a (?:minute|moment|while) ago))*|what (?:did|was) we (?:just )?(?:talk|discuss|speak|say)(?: about)?(?: (?:just now|before|now|a (?:minute|moment|while) ago))*|where were we|what is (?:this|our) (?:chat|conversation) about|sum(?:marize| up)? (?:this|our) (?:chat|conversation)`)) return { who: 'both', step: 0 };
  return null;
}
const cut = (s: string, n: number) => { const t = s.trim().replace(/\s+/g, ' '); return t.length > n ? `${t.slice(0, n).replace(/\s\S*$/, '')}…` : t; };
/** `all` is the chat before this question, oldest first. */
export function lookBack(b: Back, all: ChatMessage[], at: number): { say: string; at: number } {
  const pairs: { asked: string; said: string }[] = []; for (const m of all) { if (m.role === 'user') { if (!backRequest(m.text)) pairs.push({ asked: m.text, said: '' }); else pairs.push({ asked: '', said: '' }); } else if (m.card?.type !== 'problem' && pairs.length) { const p = pairs.at(-1)!; p.said ||= m.text; } }
  const real = pairs.filter((p) => p.asked), none = { say: 'That is as far back as this chat goes.', at }; if (!real.length) return { say: 'We have only just started. Ask me something!', at: 0 };
  if (b.step === 0) { const l = real.slice(-3).map((p) => `“${cut(p.asked, 70)}”`); return { say: `${l.length > 1 ? `You said ${l.slice(0, -1).join(', ')} and then ${l.at(-1)}.` : `You said ${l[0]}.`}${real.at(-1)!.said ? ` My last answer was: ${cut(real.at(-1)!.said, 160)}` : ''}`, at: 1 }; }
  const back = b.step === 'more' ? at + 1 : Math.min(b.step, real.length), p = real.at(-back); if (!p) return none;
  if (b.who === 'me') return { say: `You said: “${cut(p.asked, 300)}”`, at: back };
  return { say: p.said ? `You asked: “${cut(p.asked, 120)}” And I said: ${cut(p.said, 400)}` : `You said “${cut(p.asked, 200)}”, but I had not answered yet.`, at: back };
}
