/**
 * What the user chose to tell the otter about their life. They can ask any AI tool they already use to write it, and paste the answer.
 * The pasted text is untrusted: orders and hidden characters are removed, and it is only ever shown to the model as facts.
 */
import { safeLines } from '../../ai/guard.ts';

export const ABOUT_FIELDS = ['Name', 'Work', 'Experience', 'Education', 'Skills', 'Projects', 'Languages', 'English level', 'Mistakes I make', 'Goals', 'Why it matters', 'I speak English when', 'Practice topics', 'Coming up', 'Interests', 'Likes and dislikes', 'My day', 'Habits', 'What distracts me', 'What stresses me', 'What relaxes me', 'How to talk to me'] as const;
export type AboutField = (typeof ABOUT_FIELDS)[number];
export type About = Partial<Record<AboutField, string>>;

export const ABOUT_PROMPT = `I use a small desktop companion, a pixel otter. It talks with me, helps me practise spoken English, plans my day, reminds me and helps me stay calm and focused. Please write a profile of me that I can paste into it, so it knows me well from the first day.

Step 1. Use what you really know about me from our chats and your memory. Never guess and never invent.
Step 2. If more than five of the lines below would be empty, first ask me up to eight short questions, all in one message. Then wait for my answers.
Step 3. Answer with exactly the lines below, in this order, in simple English. One line each, no more than 40 words per line. Leave out any line you can't fill.

Name: (first name only, or what I like to be called)
Work: (my role, field and what I do on a normal day)
Experience: (years and main areas)
Education: (what I studied or am studying)
Skills: (up to 8, separated by commas)
Projects: (up to 5, each with a few words on what it does, separated by semicolons)
Languages: (my first language and others)
English level: (what is easy and what is hard for me when I speak)
Mistakes I make: (grammar, words or habits I often get wrong, with one short example)
Goals: (what I want to reach in the next months)
Why it matters: (why these goals are important to me)
I speak English when: (meetings, interviews, clients, friends)
Practice topics: (up to 6 topics I should practise, separated by semicolons)
Coming up: (interviews, exams, trips or deadlines, with dates)
Interests: (hobbies and things I enjoy talking about)
Likes and dislikes: (food, music, ways of working)
My day: (usual working hours, breaks and when I have the most energy)
Habits: (habits I have or want to build)
What distracts me: (what stops me from getting things done)
What stresses me: (situations, not health details)
What relaxes me: (things that help when I'm stressed)
How to talk to me: (short or detailed, direct or gentle, funny or serious, how I like to be corrected)

Do not include passwords, health details, addresses, phone numbers, email addresses, account numbers or other people's private information. Write only the lines, nothing before or after.`;

const ALIAS: Record<string, AboutField> = { role: 'Work', job: 'Work', occupation: 'Work', english: 'English level', goal: 'Goals', project: 'Projects', skill: 'Skills', hobbies: 'Interests', interest: 'Interests', topics: 'Practice topics', 'practise topics': 'Practice topics', routine: 'My day', 'daily routine': 'My day', 'when i speak english': 'I speak English when', 'what relaxes me when stressed': 'What relaxes me', studies: 'Education', degree: 'Education', language: 'Languages', mistakes: 'Mistakes I make', 'common mistakes': 'Mistakes I make', motivation: 'Why it matters', why: 'Why it matters', upcoming: 'Coming up', events: 'Coming up', likes: 'Likes and dislikes', dislikes: 'Likes and dislikes', preferences: 'Likes and dislikes', habit: 'Habits', distractions: 'What distracts me', stress: 'What stresses me', tone: 'How to talk to me', style: 'How to talk to me' };
const LOOKUP = new Map<string, AboutField>([...ABOUT_FIELDS.map((f) => [f.toLowerCase(), f] as const), ...Object.entries(ALIAS)]);
/** Things that should never be kept, even when a tool wrote them. */
const SECRET = /\b(?:password|passcode|pin code|otp|api key|cvv|aadhaar|passport|social security|account number)\b|\b\d[\d -]{8,}\d\b|\S+@\S+\.\w+|\bsk-[\w-]{8,}/i;
const EMPTY = /^(?:\(.*\)|unknown|n\/?a|none|not (?:sure|known|specified|provided)|-+|\.+)$/i;

/** Reads what a tool wrote, with or without bullets, bold text and headings. */
export function parseAbout(text: string): { fields: About; removed: number } {
  const safe = safeLines(text.slice(0, 20_000)), fields: About = {}; let removed = safe.removed, open: AboutField | null = null;
  for (const raw of safe.text.split(/\r?\n/)) {
    const line = raw.replace(/[*_`#>]+/g, '').replace(/^\s*(?:[-•–]|\d+[.)])\s*/, '').replace(/\s+/g, ' ').trim(); if (!line) continue;
    const m = /^([^:]{2,34}):\s*(.*)$/.exec(line), field: AboutField | undefined = m ? LOOKUP.get(m[1]!.trim().toLowerCase()) : undefined, value = field ? m![2]!.trim() : line;
    if (field) open = field; else if (!open || m) { if (m) open = null; continue; }
    if (!value || EMPTY.test(value)) continue; if (SECRET.test(value)) { removed++; continue; }
    // A list on its own lines belongs to the heading above it.
    const join = open === 'Projects' || open === 'Practice topics' ? '; ' : ', '; fields[open!] = `${fields[open!] ? fields[open!] + join : ''}${value}`.slice(0, 380);
  }
  return { fields, removed };
}
export const aboutText = (a: About): string => ABOUT_FIELDS.filter((f) => a[f]).map((f) => `${f}: ${a[f]}`).join('\n');

const words = (t: string) => new Set((t.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []));
/** The lines that matter for this message. Small models get confused by much context, so they see very little. */
export function relevant(a: About, message: string, most: number): string[] {
  const said = words(message), base: Partial<Record<AboutField, number>> = { Work: 0.6, Goals: 0.5, 'English level': 0.4, 'Coming up': 0.35, Interests: 0.3, ...(most > 2 ? { 'How to talk to me': 3 } : {}) };
  const hard = /stress|tired|relax|sad|nervous|anxious|break/i.test(message);
  return ABOUT_FIELDS.filter((f) => f !== 'Name' && a[f]).map((f) => ({ f, n: (base[f] ?? 0) + [...words(`${f} ${a[f]}`)].filter((w) => said.has(w)).length + (hard && f === 'What relaxes me' ? 2 : 0) + (hard && f === 'What stresses me' ? 1 : 0) })).sort((x, y) => y.n - x.n).slice(0, most).map(({ f }) => `${f}: ${a[f]}`);
}
/** Practice ideas taken from the person's own life. */
export function ownTopics(a: About): { topic: string; style: 'interview' | 'explain' }[] {
  const list = (t = '') => t.split(/\s*;\s*|\s*\n\s*/).map((x) => x.replace(/[.\s]+$/, '').slice(0, 80)).filter((x) => x.length > 2);
  return [...list(a.Projects).slice(0, 5).map((p) => ({ topic: `My project: ${p}`, style: 'interview' as const })), ...list(a['Practice topics']).slice(0, 6).map((topic) => ({ topic, style: 'explain' as const }))];
}
