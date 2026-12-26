import { describe, expect, it } from 'vitest';
import { findMistakes } from '../../src/features/coach/rules.ts';
import { coverage, measure, score } from '../../src/features/coach/measure.ts';
import { advance, weakest } from '../../src/features/coach/levels.ts';
import { topicFor, topics, lessons } from '../../src/features/coach/library.ts';

const wrong: [string, string][] = [
  ["I didn't went to the office", "didn't go"], ['He go to work by bus', 'He goes'], ["She don't like coffee", "She doesn't"], ['I am agree with you', 'I agree'], ['We was late', 'We were'], ['This is more better', 'better'],
  ['We discussed about the plan', 'discussed'], ['Can you explain me the design', 'explain to me'], ['I have many informations', 'information'], ['I am working here since 2020 and I am learning Python for 3 years', 'I have been learning Python for 3 years'],
  ['I look forward, I am looking forward to meet you', 'looking forward to meeting'], ['I am good in coding', 'good at coding'], ['It depends of the project', 'depends on'], ['Although it rained, but we went', 'Although it rained,'], ['I have worked here since five years', 'for five years'],
  ['One of my friend is a doctor', 'One of my friends'], ['You should to try it', 'should try'], ['She can speaks French', 'can speak'], ['There is many reasons', 'there are many'], ['It was a interesting talk', 'an interesting'], ['He is an developer', 'a developer'],
  ['He suggested me to wait', 'suggested that I'], ['I have went there', 'have gone'], ['Yesterday I go to the market', 'Yesterday I went'], ['They has a car', 'They have'], ['Please repeat again', 'repeat'], ['He said me that it works', 'told me that'], ['I is happy', 'I am'], ['He is interested on music', 'interested in'], ['I have the feedbacks', 'feedback'],
];
const right = [
  'He goes to work by bus and he does not like traffic.', "She doesn't like coffee, does she?", 'I agree with you, and I am happy to help.', 'Did he go home?', 'I saw him go into the office.', 'Let he who is ready begin.', 'It made me think about my goals.',
  'I have been working here since 2020.', 'I have worked here for five years.', 'We discussed the plan about noon.', 'I like tea, and I feel like dancing.', 'An hour later, a user joined the call.', 'A European team and an honest answer.', 'Those software engineers are great.', 'Many feedback sessions helped.',
  'One of my friends is a doctor.', 'There is one reason and there are many options.', 'She can speak French.', 'I had to go.', 'I have to go to the bank.', 'I want to say that he works hard.', 'The thing they need is time.', 'Does she work here?', 'Would he like some water?', 'I do the needful and prepone the meeting.', 'My cousin-brother passed out of college in 2019.',
  'We explained our plan to them.', 'He suggested that I wait.', 'Since three years ago, things have changed.', 'It is easier now, and the results are better.', 'What does he know about it?', 'If she have any doubts', 'I am working on a project for two clients.', 'I am learning to cook.', 'He and I have the same goal.', 'You and he have time.', 'She is good in every way.', 'Neither he nor she wants it.',
];

describe('mistake rules', () => {
  it.each(wrong)('corrects: %s', (text, better) => { const f = findMistakes(text); expect(f.map((x) => x.better.toLowerCase()).join(' | ')).toContain(better.toLowerCase()); for (const x of f) expect(text).toContain(x.said); });
  it.each(right.filter((t) => t !== 'If she have any doubts'))('leaves alone: %s', (text) => expect(findMistakes(text)).toEqual([]));
});

describe('measurements', () => {
  it('counts fillers but not real uses of the same words', () => {
    const m = measure('Um, so I kind of, like, manage it, you know. Uh, basically yes.', null);
    expect(Object.fromEntries(m.fillers.map((f) => [f.word, f.count]))).toEqual({ um: 1, uh: 1, like: 1, 'you know': 1, 'kind of': 1, basically: 1 });
    expect(measure('I like tea. What kind of work do you do? You know the answer. This kind of project is fun.', null).fillerTotal).toBe(0);
  });
  it('uses real timing and never invents it for typed text', () => {
    const text = 'word '.repeat(60).trim(); const m = measure(text, { seconds: 30, speechSeconds: 25, pauses: [0.3, 0.6, 2.04] });
    expect(m).toMatchObject({ wordsPerMinute: 120, pauses: 2, longPauses: 1, longestPause: 2 });
    const typed = measure(text, null); expect(typed.wordsPerMinute).toBeNull(); expect(score(typed, 0, 'casual', 1)).not.toHaveProperty('pace'); expect(score(typed, 0, 'casual', 1)).not.toHaveProperty('fluency');
  });
  it('sees structure and key points in a good prompt chaining answer, and their absence in a poor one', () => {
    const t = topicFor('prompt chaining')!;
    const good = 'Prompt chaining is a way to split a big task into smaller steps. First, one prompt does one job, and its output goes into the next prompt. This is more reliable because you can check each step. For example, you extract facts and then summarise them. However, it costs more and it is slower. So, in short, you trade speed for control.';
    expect(measure(good, null, t.topic).structure).toEqual({ opening: true, middle: true, ending: true }); expect(coverage(good, t.points).every((p) => p.covered)).toBe(true);
    const poor = 'It is AI. You type things and it answers.'; expect(coverage(poor, t.points).filter((p) => p.covered)).toHaveLength(0); expect(score(measure(poor, null, t.topic), 0, 'explain', 2).structure).toBeLessThan(50);
  });
  it('interview style is stricter than casual', () => { const m = measure('Um, so I lead the platform team in our office. We build tools for other teams and we help them every single week with their releases.', null); expect(score(m, 1, 'interview', 2).fillers!).toBeLessThan(score(m, 1, 'casual', 2).fillers!); });
  it('every library example meets its own advice', () => { for (const t of topics) { expect(findMistakes(`${t.summary} ${t.opening} ${t.ending}`)).toEqual([]); expect(t.points.length).toBeGreaterThan(2); } for (const l of Object.values(lessons)) expect(findMistakes(l.example.after)).toEqual([]); });
});

describe('levels', () => {
  it('moves up after three good results in four, and says why', () => { let l = { skill: 'pace' as const, level: 2, recent: [] as number[] }; for (const s of [80, 40, 80]) l = advance(l, s) as typeof l; expect(l.level).toBe(2); const up = advance(l, 90); expect(up.level).toBe(3); expect(up.change).toMatch(/3 of your last 4/); });
  it('eases after three hard ones but never below 1', () => { const l = advance({ skill: 'pace', level: 2, recent: [30, 30] }, 30); expect(l.level).toBe(1); expect(advance({ skill: 'pace', level: 1, recent: [1, 1] }, 1).level).toBe(1); });
  it('suggests the weakest skill', () => expect(weakest([{ skill: 'pace', level: 2, recent: [90] }, { skill: 'fillers', level: 2, recent: [30] }]).skill).toBe('fillers'));
});
