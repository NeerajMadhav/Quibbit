import { describe, expect, it } from 'vitest';
import { parseRequest, nextRepeat } from '../../src/features/reminders/parse.ts';

/** Saturday 26 December 2026, 10:00 local time. */
const at = (h: number, m = 0, day = 26, month = 11, year = 2026) => new Date(year, month, day, h, m, 0, 0).getTime();
const TEN = at(10);

const saved: [string, number, RegExp, string?][] = [
  ["can you help me set the reminder for two o'clock? I have a meeting with my teammate regarding the project", at(14), /^Meeting with my teammate regarding the project$/],
  ["Can you help me set the reminder for 2 o'clock? I have a meeting with my teammate regarding the project.", at(14), /^Meeting with my teammate regarding the project$/],
  ['remind me at 2pm to call mom', at(14), /^Call mom$/], ['remind me to call mom at 2 pm', at(14), /^Call mom$/], ['Remind me to call mom at two p.m.', at(14), /^Call mom$/],
  ['remind me to stretch in 20 minutes', at(10, 20), /^Stretch$/], ['remind me in twenty minutes to stretch', at(10, 20), /^Stretch$/], ['remind me in an hour to drink water', at(11), /^Drink water$/],
  ['remind me in half an hour to drink water', at(10, 30), /^Drink water$/], ['remind me to leave in an hour and a half', at(11, 30), /^Leave$/], ['remind me in 2 hours to check the oven', at(12), /^Check the oven$/],
  ['remind me at half past two to send the report', at(14, 30), /^Send the report$/], ['remind me at quarter to three to send the report', at(14, 45), /^Send the report$/],
  ['remind me at a quarter past four about the demo', at(16, 15), /^Demo$/], ['remind me at ten minutes to five to log off', at(16, 50), /^Log off$/],
  ['remind me tomorrow at 9 am to submit my timesheet', at(9, 0, 27), /^Submit my timesheet$/], ['remind me tomorrow at 2 to submit my timesheet', at(14, 0, 27), /^Submit my timesheet$/],
  ['remind me at 9 tomorrow to submit my timesheet', at(9, 0, 27), /^Submit my timesheet$/], ['set a reminder for tomorrow at 6 in the evening for dinner with Ravi', at(18, 0, 27), /^Dinner with Ravi$/],
  ['remind me on Monday at 11 am about the standup', at(11, 0, 28), /^Standup$/], ['remind me on Monday at 3 about the standup', at(15, 0, 28), /^Standup$/],
  ['remind me next Friday at 4pm to send the invoice', at(16, 0, 1, 0, 2027), /^Send the invoice$/], ['set an alarm for 6:30 am tomorrow', at(6, 30, 27), /^Reminder$/],
  ['wake me up at 6 am tomorrow', at(6, 0, 27), /^Reminder$/], ['remind me at noon to eat lunch', at(12), /^Eat lunch$/], ['remind me tonight at 8 to read', at(20), /^Read$/],
  ['remind me at 8 tonight to read', at(20), /^Read$/], ['remind me at 11:30 to join the call', at(11, 30), /^Join the call$/], ['remind me at 11.30 to join the call', at(11, 30), /^Join the call$/],
  ['remind me at two thirty to join the call', at(14, 30), /^Join the call$/], ['remind me at 5 to pick up the kids', at(17), /^Pick up the kids$/], ['remind me by five to finish the slides', at(17), /^Finish the slides$/],
  ["don't let me forget the dentist at 3 pm", at(15), /^Dentist$/], ['nudge me at 4 pm to review the pull request', at(16), /^Review the pull request$/], ['please set a reminder at 15:45 for the interview', at(15, 45), /^Interview$/],
  ['remind me at 18:00 to water the plants', at(18), /^Water the plants$/], ['set a reminder for 7 in the evening to practise English', at(19), /^Practise English$/], ['remind me at 11 to take a break', at(11), /^Take a break$/],
  ['remind me at 9 to lock the door', at(21), /^Lock the door$/], ['remind me on January 5 at 10 am to renew my passport', at(10, 0, 5, 0, 2027), /^Renew my passport$/],
  ['remind me on 5 January at 10am to renew my passport', at(10, 0, 5, 0, 2027), /^Renew my passport$/], ['Quibbit, remind me at 1 pm to have lunch', at(13), /^Have lunch$/],
  ['hey quibbit can you remind me to call two clients at 4 pm', at(16), /^Call two clients$/], ['I want you to remind me to buy three apples at 5 pm', at(17), /^Buy three apples$/],
  ['remind me every day at 9 am to practise speaking', at(9, 0, 27), /^Practise speaking$/, 'daily'], ['remind me daily at 6 pm to walk', at(18), /^Walk$/, 'daily'],
  ['remind me every weekday at 9:30 am for standup', at(9, 30, 28), /^Standup$/, 'weekdays'], ['remind me every Tuesday at 5 pm to put the bins out', at(17, 0, 29), /^Put the bins out$/, 'weekly'],
  ['remind me every morning at 8 to take my vitamins', at(8, 0, 27), /^Take my vitamins$/, 'daily'], ['remind me every evening at 7 to journal', at(19), /^Journal$/, 'daily'],
  ['set a reminder in 45 mins to switch off the pump', at(10, 45), /^Switch off the pump$/], ['remind me at 10:05 to breathe', at(10, 5), /^Breathe$/], ['remind me in three days at 10 am to follow up', at(10, 0, 29), /^Follow up$/],
];

const asks: [string, number | null, RegExp, number?][] = [
  ["remind me at two o'clock about the meeting", at(14, 0, 27), /tomorrow at 2:00 PM/i, at(15)], ['remind me today at 9 am to run', at(9, 0, 27), /already passed/], ['remind me to call the bank', null, /What time/],
  ['set a reminder', null, /What time/], ['remind me tomorrow to call the bank', at(9, 0, 27), /What time tomorrow/], ['remind me on Monday about rent', at(9, 0, 28), /What time/],
  ['remind me at 5 to run', at(17, 0, 27), /tomorrow at 5:00 PM/i, at(22)], ['remind me at 8 pm to read', at(20, 0, 27), /already passed/, at(21)],
];

describe('reminder requests', () => {
  it.each(saved)('%s', (text, due, message, repeat = 'none') => {
    const r = parseRequest(text, TEN);
    expect(r?.kind).toBe('reminder');
    if (r?.kind === 'reminder') { expect(new Date(r.dueAt).toString()).toBe(new Date(due).toString()); expect(r.message).toMatch(message); expect(r.repeat).toBe(repeat); }
  });
  it.each(asks)('asks instead of guessing: %s', (text, suggestion, question, now = TEN) => {
    const r = parseRequest(text, now);
    expect(r?.kind).toBe('ask');
    if (r?.kind === 'ask') { expect(r.suggestion).toBe(suggestion); expect(r.question).toMatch(question); }
  });
  it.each(['how do reminders work?', 'I had a great day at 2 pm', 'what is prompt chaining', 'let us talk about my morning routine', 'do you remember my reminder?', 'He reminded the team at 2'])('leaves conversation alone: %s', (t) => expect(parseRequest(t, TEN)).toBeNull());
  it.each([['add buy milk to my to-do list', 'todo', 'Buy milk'], ['add a task to email Sara', 'todo', 'Email Sara'], ['take a note that the wifi code is on the fridge', 'note', 'the wifi code is on the fridge'], ['note: ask about leave policy', 'note', 'ask about leave policy']])('%s', (t, kind, text) => expect(parseRequest(t, TEN)).toEqual({ kind, text }));
  it('repeats keep the wall-clock time and skip weekends', () => {
    expect(nextRepeat(at(9, 0, 25), 'weekdays', at(10, 0, 25))).toBe(at(9, 0, 28));
    expect(nextRepeat(at(9, 0, 1), 'weekly', TEN)).toBe(at(9, 0, 29));
  });
});
