/** Changing how the otter behaves by asking for it: "speak slower", "text only", "shorter answers", "stay at the bottom". */
import { chosen, lookNow, looks, named, thing, thingsOf, toggle } from '../../shared/looks.ts';
import type { Look, Settings } from '../../shared/types.ts';

export interface Wish { change: Partial<Settings>; say: string }
const step = (n: number, by: number, low: number, high: number) => Math.round(Math.max(low, Math.min(high, n + by)) * 10) / 10;
const CALLED: [RegExp, Look][] = [[/^(?:winter|snow|christmas)$/, 'winter'], [/^spring$/, 'spring'], [/^summer|^beach$/, 'summer'], [/^(?:rainy(?: day)?|rain|monsoon)$/, 'rainy'], [/^(?:autumn|fall)$/, 'autumn'], [/^(?:celebration|party|festive|festival|birthday)$/, 'festive']];
/** "Wear the summer look", "back to your normal look", "put on your red bobble hat", "take off your hat". */
function clothes(t: string, s: Settings): Wish | null {
  if (/^(?:(?:wear|use|go back to|change (?:back )?to|switch (?:back )?to|back to|put on) )?(?:the |your )?(?:normal|usual|regular) (?:look|clothes|outfit)$/.test(t)) return { change: { look: 'normal' }, say: 'Okay, just me and my scarf.' };
  if (/^(?:(?:dress|change)(?: up)? (?:for|with) the season|(?:wear|use|change to) (?:the |your )?(?:season|seasonal) (?:look|clothes|outfit))s?$/.test(t)) return { change: { look: 'season' }, say: 'Okay, I’ll dress for the season, every year.' };
  const which = /^(?:(?:wear|use|show me|change to|switch to|put on|try) )?(?:the |your |a )?([a-z ]+?) (?:look|clothes|outfit)$/.exec(t)?.[1] ?? /^(?:dress(?: up)?|get dressed) for (?:the |a )?([a-z ]+)$/.exec(t)?.[1], look = which && CALLED.find(([re]) => re.test(which))?.[1];
  if (look) return { change: { look }, say: `Ta-da! My ${looks.find((l) => l.id === look)!.name.toLowerCase()} look.` };
  const on = /^(?:put|wear|get) (?:on )?(?:your |a |the )?(.+?)(?: on| back on)?$/.exec(t)?.[1], off = /^(?:take (?:off )?(?:your |the )?(.+?)(?: off)?|(?:no|lose the) (hat))$/.exec(t), gone = off?.[1] ?? off?.[2], now = lookNow(s.look);
  const change = (to: Look, list: string[]): Partial<Settings> => ({ ...(now === to ? {} : { look: to }), things: { ...s.things, [to]: list } });
  if (on) {
    const plain = /^(?:(winter|woolly|knitted|warm) )?hat$/.exec(on), to: Look = plain?.[1] ? 'winter' : (now ?? lookNow('season')!), it = plain ? thingsOf(to)[0]! : named(on, false); if (!it) return null; const list = chosen(s, it.look);
    if (plain && list.some((id) => thing(id)!.kind === 'hat')) return { change: { look: s.look === 'season' && now === to ? 'season' : to }, say: 'I love my hat!' }; return { change: change(it.look, list.includes(it.id) ? list : toggle(list, it.id)), say: `How do I look? My ${it.name.toLowerCase()}!` };
  }
  if (gone && !/^(?:(?:winter|woolly|knitted) )?hat$/.test(gone) && !named(gone, false)) return null;
  if (gone) { const id = now && chosen(s, now).find((x) => (/hat$/.test(gone) && !named(gone, false) ? thing(x)!.kind === 'hat' : x === named(gone, false)?.id)); return id ? { change: change(now, toggle(chosen(s, now), id)), say: thing(id)!.kind === 'hat' ? 'Okay, hat off. My ears are free!' : 'Okay, it’s off.' } : { change: {}, say: 'I’m not wearing that right now.' }; }
  return null;
}
export function wish(text: string, s: Settings): Wish | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:can|could|would|will) you |please |hey |ok |okay |i want you to |just )+/, '').replace(/(?: (?:please|for me|from now on|now|thanks))+$/, ''); if (t.split(' ').length > 10) return null;
  if (/^(?:speak|talk|go|say it)(?: a (?:bit|little))?(?: more)? (?:slower|slowly)$|^slow down$/.test(t)) return { change: { speed: step(s.speed, -0.1, 0.7, 1.3) }, say: 'Okay, I’ll speak more slowly.' };
  if (/^(?:speak|talk|go)(?: a (?:bit|little))?(?: more)? (?:faster|quickly)$|^speed up$/.test(t)) return { change: { speed: step(s.speed, 0.1, 0.7, 1.3) }, say: 'Okay, a little faster now.' };
  if (/^(?:speak|talk|be)(?: a (?:bit|little))? louder$|^(?:turn (?:it |the volume |your voice )?up|volume up)$/.test(t)) return { change: { volume: step(s.volume, 0.2, 0.1, 1) }, say: 'Is this better?' };
  if (/^(?:speak|talk|be)(?: a (?:bit|little))? (?:quieter|softer|more quietly)$|^(?:turn (?:it |the volume |your voice )?down|volume down|lower your voice)$/.test(t)) return { change: { volume: step(s.volume, -0.2, 0.1, 1) }, say: 'Okay, softer.' };
  if (/^(?:(?:reply|answer|respond)(?: (?:to )?me)? (?:only )?(?:in|with|by) text(?: only)?|(?:use )?(?:only text|text only)|(?:don't|do not|stop) (?:speak|speaking|talking|talk)(?: (?:out loud|aloud|your (?:answers|replies)))?|mute(?: yourself| your voice)?|turn (?:off )?your voice(?: off)?)$/.test(t)) return { change: { speakReplies: false }, say: 'Okay, I’ll only write from now on.' };
  if (/^(?:(?:reply|answer|respond)(?: (?:to )?me)? (?:in|with|by) (?:your )?(?:voice|speech|text and voice|voice and text)|(?:speak|say|read)(?: out)? your (?:answers|replies)(?: (?:out loud|aloud))?|unmute(?: yourself)?|turn (?:on )?your voice(?: on)?|(?:use|text and) voice)$/.test(t)) return { change: { speakReplies: true, quiet: false }, say: 'Okay, I’ll write and speak my answers.' };
  if (/^(?:(?:give me|use|keep) )?(?:your )?(?:short(?:er)?|brief) (?:answers|replies|responses)$|^(?:keep|make) (?:it|your (?:answers|replies)) short(?:er)?$|^be (?:more )?brief$/.test(t)) return { change: { replyLength: 'short' }, say: 'Short it is.' };
  if (/^(?:(?:give me|use) )?(?:long(?:er)?|more detailed|detailed) (?:answers|replies|responses)$|^(?:make|give) (?:your )?(?:answers|replies) longer$|^explain (?:things )?in more detail$/.test(t)) return { change: { replyLength: 'long' }, say: 'Okay, I’ll explain a little more from now on.' };
  if (/^(?:stay|walk|stand|remain) (?:only )?(?:at|on) (?:the )?(?:bottom|floor|taskbar)(?: only)?$|^(?:stop climbing|don't climb)(?: (?:the )?(?:walls?|screen))?$/.test(t)) return { change: { roam: 'floor' }, say: 'Okay, paws on the ground.' };
  if (/^(?:use|walk on|climb|explore) (?:all (?:the )?(?:four )?sides|the whole screen|everywhere)(?: of the screen)?$|^(?:you can|you may) climb(?: again)?$/.test(t)) return { change: { roam: 'all' }, say: 'Yay! All four sides are mine.' };
  const dressed = clothes(t, s); if (dressed) return dressed;
  if (/^(?:sit still|stop moving(?: around)?|stop running(?: around)?|calm down a bit)$/.test(t)) return { change: { activity: 'calm' }, say: 'Okay, I’ll be a calm otter.' };
  return null;
}
