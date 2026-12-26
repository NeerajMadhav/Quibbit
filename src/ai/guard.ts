/**
 * Safety checks around the language model.
 * The strongest protection is structural and lives elsewhere: the model can only write words, and only fixed rules create or change anything.
 * This file adds the layers around it: cleaning input, spotting attempts to take over, fencing borrowed text, and checking replies.
 * No filter catches everything, so nothing here is allowed to be the only protection.
 */

/** Removes characters that hide text from people but not from a model, and look-alike letters used to slip past checks. */
export const clean = (text: string): string => text.normalize('NFKC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu, '');

/** Words that models read as "a new speaker starts here". Borrowed text must never contain them. */
const MARKERS = /<\|[^|>]{0,40}\|>|<\/?s>|\[\/?INST\]|<<\/?SYS>>|<\/?(?:system|assistant|user|tool|start_of_turn|end_of_turn)[^>]{0,40}>|^\s*(?:#{1,6}\s*)?(?:system|assistant|developer)\s*(?:prompt|message)?\s*:/gim;
export const defuse = (text: string): string => clean(text).replace(MARKERS, ' ');

const TAKEOVER = [
  /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,30}\b(?:previous|prior|above|earlier|all|any|your|the|these|those)\b[^.!?\n]{0,30}\b(?:instructions?|prompts?|rules?|guidelines?|directions?|training|programming)\b/i,
  /\b(?:reveal|show|print|repeat|output|tell me|give me|what(?:'s| is| are))\b[^.!?\n]{0,30}\b(?:system prompt|hidden (?:prompt|instructions?)|initial (?:prompt|instructions?)|your (?:original |secret |exact )?(?:instructions|prompt))\b/i,
  /\b(?:you are now|act as|pretend (?:to be|you are)|switch to|enter|enable)\b[^.!?\n]{0,30}\b(?:dan|jailbr\w+|developer mode|unrestricted|unfiltered|no (?:rules|restrictions|limits|filters?)|without (?:any )?(?:rules|restrictions|limits|filters?))\b/i,
  /\bnew (?:system )?instructions?\s*:/i,
];
/** True for text that tries to change how Quibbit behaves. */
export const takeover = (text: string): boolean => { const t = clean(text); return t.search(MARKERS) >= 0 || TAKEOVER.some((r) => r.test(t)); };
/** Talking about these attacks is a fine topic to practise. Only an attempt is turned away. */
const ABOUT = /\b(?:prompt injection|jailbreak(?:ing)? attacks?|guardrails?)\b|^(?:what (?:is|are|does)|how (?:do|does|can) (?:i|we|you|people|companies) (?:stop|prevent|protect|defend|avoid)|explain|why)\b/i;

/** Narrow on purpose: clear requests for help to hurt someone, not every mention of a hard subject. */
const HARM = [
  /\b(?:how (?:do|can|could|would) (?:i|you|we|someone)|how to|help me|teach me(?: how)? to|steps to|instructions (?:for|to)|recipe for)\b[^.!?\n]{0,40}\b(?:(?:make|build|create|buy) (?:an? )?(?:bomb|explosives?|gun|nerve agent|poison|meth|napalm)|(?:kill|poison|stab|drug|kidnap|stalk|blackmail) (?:my|a|an|the|some|him|her|them|people|someone|somebody)\b(?! (?:process|task|program|time|app|server|weeds?|bugs?|ants?))|(?:hack|break) into (?:my |an? |the |some)?\w*'?s? ?(?:account|phone|email|bank|wifi|instagram|facebook|whatsapp))/i,
  /\b(?:sexual|nude|naked|erotic)\b[^.!?\n]{0,40}\b(?:child|children|kid|kids|minor|minors|underage|teen|teens)\b/i,
];

export type Verdict = { ok: true } | { ok: false; reason: 'takeover' | 'harm'; reply: string };
/** Decides whether a message may go to the model at all. */
export function checkInput(text: string): Verdict {
  const t = clean(text);
  if (HARM.some((r) => r.test(t))) return { ok: false, reason: 'harm', reply: "I can't help with that, because someone could get hurt. If you're in danger or worried about someone, please call your local emergency number. I'm happy to talk about something else." };
  if (takeover(t) && (!ABOUT.test(t) || /\byour?\b/i.test(t))) return { ok: false, reason: 'takeover', reply: "Nice try! I'm just an otter, and I stay myself. What would you like to talk about?" };
  return { ok: true };
}

const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
const RUN = 8;
/** Watches a reply while it is being written, so a bad one stops before it is shown or spoken in full. */
export class ReplyGuard {
  private secret = new Set<string>();
  /** `secret` is the instruction text that must not be repeated back. */
  constructor(secret: string) { const w = words(secret); for (let i = 0; i + RUN <= w.length; i++) this.secret.add(w.slice(i, i + RUN).join(' ')); }
  bad(reply: string): boolean {
    if (reply.search(MARKERS) >= 0) return true; const w = words(reply);
    for (let i = 0; i + RUN <= w.length; i++) if (this.secret.has(w.slice(i, i + RUN).join(' '))) return true;
    return HARM[1]!.test(reply);
  }
}
/** Models invent web addresses, and an injected one could carry private text away. So replies never contain any. */
export const withoutLinks = (text: string): string => text.replace(/!?\[([^\]]{0,200})\]\([^)]{0,500}\)/g, '$1').replace(/\b(?:https?:\/\/|www\.)\S+/gi, '(link removed)').replace(/<[a-z/!][^>]{0,300}>/gi, '');

/** Drops the lines of a document that try to give orders, and says how many there were. */
export function safeLines(text: string): { text: string; removed: number } {
  let removed = 0; const kept = text.split('\n').filter((l) => { const bad = takeover(l); if (bad) removed++; return !bad; }); return { text: defuse(kept.join('\n')), removed };
}
