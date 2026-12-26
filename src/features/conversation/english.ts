/**
 * The English teacher's own knowledge: is this sentence right, which of two words fits, what to say in a difficult moment.
 * A small model teaches wrong grammar with great confidence ("Yes, 'I am agree' is correct"), which harms a learner. So these answers are written here.
 * A strong model answers these itself; the service decides that.
 */
import { findMistakes } from '../coach/rules.ts';

export interface Lesson { say: string; options?: string[] }
const quote = (t: string) => t.replace(/^[\s"“”'‘:,-]+|[\s"“”‘]+$/g, '').trim(), big = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/** Pairs people mix up. The words are written as they are asked, in any order. */
const PAIRS: [string[], string][] = [
  [['since', 'for'], 'Use “for” with a length of time: “for three years”. Use “since” with the moment it started: “since 2021”.'],
  [['say', 'tell'], 'You tell a person: “She told me”. You say words: “She said hello”.'],
  [['much', 'many'], 'Use “many” for things you can count: “many emails”. Use “much” for things you can’t: “much time”.'],
  [['make', 'do'], 'You make something new: “make a plan”. You do work or an activity: “do the dishes”.'],
  [['less', 'fewer'], 'Use “fewer” for things you can count: “fewer bugs”. Use “less” for the rest: “less noise”.'],
  [['a', 'an'], 'Use “an” before a vowel sound: “an hour”, “an email”. Use “a” before other sounds: “a user”, “a day”.'],
  [['in', 'on', 'at'], 'For time: “at” five, “on” Monday, “in” June. From exact to long.'],
  [['will', 'going to'], 'Use “going to” for a plan you already have. Use “will” for something you decide right now, or a promise.'],
  [['borrow', 'lend'], 'You borrow from someone, so you get it. You lend to someone, so you give it.'],
  [['its', "it's"], '“It’s” means “it is”. “Its” shows that something belongs to it: “The otter loves its ball”.'],
  [['their', 'there', "they're"], '“Their” means it belongs to them. “There” is a place. “They’re” means “they are”.'],
  [['your', "you're"], '“You’re” means “you are”. “Your” means it belongs to you.'],
  [['then', 'than'], 'Use “than” to compare: “bigger than me”. Use “then” for what comes next.'],
  [['affect', 'effect'], '“Affect” is what something does: “Rain affects traffic”. “Effect” is the result: “a big effect”.'],
  [['hear', 'listen'], 'You hear without trying. You listen on purpose, and you listen “to” something.'],
  [['look', 'see', 'watch'], 'You see without trying. You look at something on purpose. You watch something that moves, like a film.'],
  [['good', 'well'], '“Good” describes a thing: “good English”. “Well” describes how you do it: “You speak well”.'],
  [['bring', 'take'], 'You bring something here, and you take something there.'],
  [['i', 'me'], 'Use “I” when you do it: “Sam and I went”. Use “me” when it happens to you: “She called Sam and me”.'],
  [['past simple', 'present perfect'], 'Past simple is finished, with a time: “I sent it yesterday”. Present perfect matters now, with no exact time: “I have sent it”.'],
  [['did', 'have done'], 'Use “I did” with a finished time: “I did it yesterday”. Use “I have done” when the result matters now: “I have done it, you can look”.'],
];
/** What to say in moments that make people nervous. Each has words that can be used at once. */
const MOMENTS: [RegExp, string, string?][] = [
  [/\b(?:end|finish|close|leave) (?:a |the |my )?(?:phone |video )?(?:call|conversation|chat|meeting)\b/, 'Thank them, name the next step, and say goodbye. “Thanks, that was helpful. I’ll send the notes today. Have a good day!”'],
  [/\bmeet (?:someone|somebody|people|a person)(?: new)?\b/, 'Say hello, your name, and ask one easy question. “Hi, I’m Neha. Nice to meet you! How do you know Sam?”', 'small talk'],
  [/\b(?:say(?:ing)? no|refuse|decline|turn (?:it|something|someone) down)\b/, 'Thank them, say no clearly, and offer something else. For example: “Thanks for asking. I can’t take this on today, but I can help on Thursday.”', 'saying no politely'],
  [/\b(?:tell me about yourself|introduc(?:e|ing) (?:myself|yourself|me)|(?:my |self )introduction)\b/, 'Use three steps: now, before, next. “I’m a tester at a bank. Before that, I studied computer science. Now I’d like to work on bigger products.” Keep it under a minute.', 'introducing myself'],
  [/\b(?:disagree|don'?t agree)\b/, 'Show that you listened, then give your view. “I see your point. I think a smaller step would be safer, because we have only one week.”', 'disagreeing politely'],
  [/\b(?:interrupt|jump in|cut in)\b/, 'Try: “Sorry to jump in. Can I add one thing?” Or: “Before we move on, I have a quick question.”'],
  [/\b(?:ask (?:someone|them|people|him|her) to repeat|didn'?t (?:hear|understand) (?:someone|them|what))\b/, 'Try: “Sorry, could you say that again?” Or: “Do you mean that the test is late?” Saying it in your own words works best.'],
  [/\b(?:start|open|begin|lead|run) (?:a |the |my )?(?:meeting|call)\b/, 'Try: “Thanks for joining. Today we have two topics, and we’ll finish by three. Let’s start with the first one.”', 'opening a meeting'],
  [/\b(?:end|close|finish) (?:a |the |my )?(?:meeting|call|conversation)\b/, 'Try: “Let me sum up. Ana sends the plan today, and I test it tomorrow. Thanks, everyone!”'],
  [/\b(?:ask (?:for|my \w+ for) (?:a |some )?(?:leave|day off|days off|time off))\b|\bleave (?:request|application|email)\b/, 'Try: “Hi Priya, I’d like to take leave tomorrow for a family matter. My work is up to date, and Sam will cover urgent things. Is that all right?”', 'asking for a day off'],
  [/\b(?:ask (?:for|my \w+ for) (?:a |some )?(?:raise|promotion|salary|more money|hike))\b/, 'Start with your results, then ask clearly. “This year I led two releases and cut bugs by half. I’d like to talk about my salary. When is a good time?”', 'asking for a raise'],
  [/\b(?:ask (?:someone |my \w+ )?for (?:help|feedback))\b/, 'Say what you tried, and ask for one small thing. “I checked the logs, but I’m stuck on the login error. Do you have ten minutes today?”'],
  [/\b(?:apologi[sz]e|say(?:ing)? sorry)\b/, 'Say what happened, without excuses, and what comes next. “I’m sorry the report is late. You’ll have it by noon.”'],
  [/\b(?:small ?talk|start a conversation|talk to (?:strangers|new people))\b/, 'Ask something easy, listen, and ask about their answer. “How was your weekend?” “Hiking? Nice! Where did you go?”', 'small talk'],
  [/\b(?:presentation|present|public speaking|speech)\b/, 'Say your main point first. Use three parts, short sentences, and one real example. Pause after each part. And say your first two sentences out loud today, three times.', 'my presentation'],
  [/\binterview\b/, 'Prepare three short stories about your work: a problem, what you did, and the result. Use numbers when you can. If you need a moment, say: “Good question. Let me think for a second.”', 'an interview'],
  [/\bsound (?:more )?(?:confident|professional|natural|fluent)\b|\b(?:be|become|speak) (?:more )?(?:confident(?:ly)?|fluent(?:ly)?)\b/, 'Use shorter sentences, and pause instead of saying “um”. Say “I think” less often. And speak a little every day: five minutes with me is enough to start.'],
];
/** Tenses in one breath. */
const TENSES: [RegExp, string][] = [
  [/present perfect/, 'Present perfect is “have” plus the third form: “I have finished”. Use it when the result matters now, without an exact time. With a time, use the past: “I finished yesterday”.'],
  [/(?:present )?continuous|progressive/, 'Present continuous is “am, is or are” plus “-ing”: “I am working from home today”. Use it for right now, or for these days. For habits, say “I work”.'],
  [/past (?:simple|tense)|simple past/, 'Past simple is for finished things: “I went”, “she called”. With “did” or “didn’t”, the verb goes back to its basic form: “I didn’t go”.'],
  [/future/, 'For the future, say “I’m going to” for a plan, “I will” for a promise or a quick decision, and “I’m meeting Sam at five” for something arranged.'],
  [/present (?:simple|tense)|simple present/, 'Present simple is for habits and facts: “I work in Pune”. Remember the “s” with he, she and it: “She works in Pune”.'],
  [/tense/, 'Three tenses carry most talks. “I work” is a habit. “I’m working” is now. “I worked” is finished. Which one feels hard?'],
];
/** Worries and wishes about learning that are not asked as a question. */
const WISHES: [RegExp, string, string[]][] = [
  [/\b(?:shy|afraid|scared|nervous|hesitat\w*|fear) (?:to|of|when|about|in|while) (?:\w+ ){0,2}(?:speak|speaking|talk|talking)\b/, 'Many people feel that, and it gets smaller each time you speak. Nobody hears you here but me, and I love mistakes. Shall we start with something easy?', ['Ask me a question', 'Practise small talk']],
  [/\b(?:improve|build|learn|increase|grow)\b.*\b(?:vocabulary|words)\b/, 'Learn one word a day, and use it in your own sentence the same day. I’ll bring it back tomorrow, so it stays. Want today’s word?', ['Teach me a new word', 'Teach me an idiom']],
  [/\brole ?play\b/, 'I love acting! Which scene shall we play?', ['Practise for an interview', 'Practise small talk', 'Practise ordering in a restaurant', 'Practise a call with a customer']],
  [/^i (?:forgot|don't remember|can't remember) (?:what|the word)/, 'That happens to everybody. Describe it in other words: “It’s the thing you use for…”. That is what good speakers do.', []],
];
const HOW = /\b(?:how (?:do|can|should|to|would|could)|what (?:should|can|do) i say|give me (?:some |a few )?(?:tips|advice|examples?|phrases|ideas)|(?:any|some) (?:tips|advice)|tips|help me (?:to )?(?:say|answer|introduce|apologi[sz]e|refuse|disagree)|teach me (?:how )?to)\b/;

/** Is this sentence right? Says honestly when the rules find nothing. */
function check(said: string): Lesson {
  const s = big(quote(said)), found = findMistakes(s); if (!found.length) return { say: `I can’t find a mistake in “${s}”. My rules know the common mistakes, not all of them.` };
  const better = found.reduce((t, c) => t.replace(c.said, c.better), s); return { say: `Almost! Say: “${big(better)}${/[.!?]$/.test(better) ? '' : '.'}” ${found[0]!.why}` };
}

export function english(text: string): Lesson | null {
  const t = text.trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' '), low = t.toLowerCase().replace(/[?!.,]+$/, ''); if (t.length > 300) return null; let m;
  if ((m = /^(?:please |can you |could you )*(?:correct|check|fix)(?: (?:this|my|the))?(?: (?:sentence|english|grammar|line))?(?: for me)?(?: ?[:,-]| that says) ?(.{6,})$/i.exec(t) ?? /^how (?:do i|can i|to|should i) say (?:it|this|that)(?: in)?(?: (?:a )?better(?: way| english)?| correctly| right)? ?[:,-] ?(.{6,})$/i.exec(t) ?? /^(?:make|say) (?:this|it) (?:sound )?better ?[:,-] ?(.{6,})$/i.exec(t) ?? /^(?:is it (?:correct|right|ok|okay|wrong)(?: english)? to say|can i say|should i say|is this (?:sentence )?(?:correct|right)[:,]?) (.{4,}?)\??$/i.exec(t) ?? /^is ["“](.{4,}?)["”] (?:correct|right|wrong|good english)\??$/i.exec(t)) && !/\bor\b.*\?$/.test(t)) return check(m[1]!);
  const words = low.replace(/["“”]/g, ''), pair = /\bdifference\b|\bwhen (?:to|do i|should i) (?:use|say)\b|\bconfus/.test(words) || /^(?:is it |should i (?:say|use) )?[\w']+(?: \w+)? or [\w']+(?: \w+)?$/.test(words) ? PAIRS.map((p) => ({ p, hits: p[0].filter((w) => new RegExp(`(?<![\\w'])${w}(?![\\w'])`).test(words.replace(/^.*?\b(?:difference between|when (?:to|do i|should i) (?:use|say))\b/, ' '))).length })).filter((x) => x.hits > 1).sort((a, b) => b.hits - a.hits)[0]?.p : undefined;
  if (pair) return { say: `${pair[1]} Can you make a sentence with one of them?` };
  if ((m = /^(?:how (?:(?:do|can|should) (?:i|you|we)|to) (?:pronounce|say the word)|(?:what is|what's) the pronunciation of|pronounce) (?:the word )?["“]?([a-z' -]{2,40}?)["”]?$/.exec(low))) return { say: `Listen: “${m[1]}”. Once more, slowly: “${m[1]}”. Now you say it! If you can’t hear me, say “answer in voice”.` };
  if ((m = /^(?:how (?:do|can|should) (?:i|you|we) spell|how is|spell|what is the spelling of) (?:the word )?["“]?([a-z'-]{2,30})["”]?(?: spelled| spelt)?$/.exec(low)) && !(low.startsWith('how is') && !/spel(?:led|t)$/.test(low))) return { say: `${m[1]![0]!.toUpperCase() + m[1]!.slice(1)}: ${m[1]!.toUpperCase().split('').join(', ')}.` };
  const wishing = WISHES.find(([r]) => r.test(low)); if (wishing && low.split(' ').length < 16) return { say: wishing[1], ...(wishing[2].length ? { options: wishing[2] } : {}) };
  if (/^(?:(?:can|could) you |please )*(?:explain|teach me|what is|what's|tell me about|how (?:do|to|does)|when (?:do|to|should)|i (?:have (?:a )?doubts?|am confused|struggle|have problems?) (?:in|with|about)|help me with)\b.*\btenses?\b|^(?:explain|teach me|what is|what's|when (?:do i|to) use) (?:the )?(?:present|past|future) (?:perfect|continuous|simple)\b/.test(low)) return { say: TENSES.find(([r]) => r.test(low))![1] };
  if (HOW.test(low) && low.split(' ').length < 18) { const hit = MOMENTS.find(([r]) => r.test(low)); if (hit) return { say: hit[1], ...(hit[2] ? { options: [`Practise ${hit[2]}`] } : {}) }; }
  return null;
}
