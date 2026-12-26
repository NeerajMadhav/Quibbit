/** Splits document text into numbered sections and writes interview questions that quote it exactly. */
import type { Brief } from '../../shared/types.ts';

export interface Section { place: string; text: string }
const ACTION = /\b(?:built|led|created|designed|developed|improved|reduced|increased|managed|launched|implemented|automated|migrated|delivered|wrote|tested|optimi[sz]ed|mentored|analy[sz]ed|deployed|integrated|maintained|trained|coordinated|won|presented|researched|organi[sz]ed|worked)\b/i;

export function split(text: string): Section[] {
  const out: Section[] = []; let page = 1, line = 0;
  for (const raw of text.split('\n')) {
    const mark = /^\f?\[Page (\d+)\]$/.exec(raw.trim()); if (mark) { page = +mark[1]!; line = 0; continue; }
    line++;
    const t = raw.replace(/^[\s•●▪■*–-]+/, '').replace(/\s+/g, ' ').trim();
    if (t.length < 25) continue;
    for (let i = 0; i < t.length; i += 600) out.push({ place: `page ${page}, line ${line}`, text: t.slice(i, i + 600) });
    if (out.length >= 400) break;
  }
  return out;
}

const short = (t: string) => (t.length > 150 ? `${t.slice(0, 147).replace(/\s\S*$/, '')}…` : t);
const asks = ['Your resume says “{q}”. Can you walk me through it?', 'You wrote “{q}”. What was your own part in that?', 'About “{q}”: what was the hardest decision, and how did you make it?', 'You mention “{q}”. What was the result, and how did you measure it?'];

/** Questions come only from the user's own lines, so no experience is ever invented. */
export function interviewBrief(name: string, sections: Section[], job: string, seed = 0): Brief {
  const jobWords = new Set((job.toLowerCase().match(/[a-z+#.]{4,}/g) ?? []));
  const overlap = (t: string) => (t.toLowerCase().match(/[a-z+#.]{4,}/g) ?? []).filter((w) => jobWords.has(w)).length;
  const useful = sections.filter((s) => ACTION.test(s.text) && s.text.length > 30 && !/@|https?:|linkedin/i.test(s.text));
  if (!useful.length) throw new Error('I could not find work or project lines in that document. Open it in Settings, check the text, and add a few lines about what you did.');
  const start = seed % useful.length, order = [...useful.slice(start), ...useful.slice(0, start)].sort((a, b) => overlap(b.text) - overlap(a.text)).slice(0, 4);
  const first = order[0]!;
  return {
    topic: asks[seed % asks.length]!.replace('{q}', short(first.text)), origin: 'document', source: `${name}, ${first.place}`,
    summary: 'Answer from your own experience. Set the scene in one sentence, say what you were responsible for, spend most of your time on what you did, then finish with the result.',
    points: [
      { label: 'Situation: what was happening', keywords: ['when', 'at the time', 'we had', 'there was', 'project', 'company', 'team'] }, { label: 'Your responsibility', keywords: ['my role', 'responsible', 'my job', 'my task', 'i had to', 'needed to', 'my part'] },
      { label: 'What you did', keywords: ['i built', 'i decided', 'i created', 'i designed', 'i led', 'i wrote', 'i worked', 'i started', 'i used', 'i developed', 'i improved'] }, { label: 'The result', keywords: ['result', 'improved', 'reduced', 'increased', 'saved', 'percent', 'finally', 'faster', 'launched'] },
    ],
    phrases: ['At the time, we…', 'I was responsible for…', 'So I decided to…', 'As a result…'], opening: 'At the time, our team needed a better way to do this.', ending: 'As a result, the team could move faster.',
    followUps: order.slice(1).map((s, i) => `${asks[(seed + i + 1) % asks.length]!.replace('{q}', short(s.text))} (${name}, ${s.place})`),
  };
}
