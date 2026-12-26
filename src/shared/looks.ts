/**
 * The looks of the otter and everything that belongs to them. The one list that settings, the otter's life and the drawings share.
 * To add a thing, add its name here and its drawing in renderer/shared/things.ts. A test checks that both are there.
 * The date and the computer's own time zone decide the season. Nothing is looked up online.
 */
import type { Look, Settings } from './types.ts';

export type Kind = 'hat' | 'neck' | 'face' | 'air' | 'toy';
export interface Thing { id: string; look: Look; kind: Kind; name: string }
export const KINDS: Record<Kind, string> = { hat: 'On its head', neck: 'Round its neck', face: 'On its face', air: 'In the air', toy: 'Toys, food and friends' };

/** Six hats, four for the neck, three for the face, four in the air and eight to play with. The first hat, neck and air are what a look starts with. */
const catalog: Record<Look, { name: string; note: string } & Record<Kind, string>> = {
  winter: { name: 'Winter', note: 'Warm wool and snow',
    hat: 'beanie:Blue knitted hat, bobble:Red bobble hat, earmuffs:Pink earmuffs, trapper:Furry hat, penguinhat:Penguin hat, nightcap:Sleepy nightcap', neck: 'wool:Blue wool scarf, candy:Red striped scarf, fluffy:Fluffy collar, flake:Snowflake necklace', face: 'goggles:Ski goggles, rosy:Rosy cheeks, flakenose:Snowflake on the nose',
    air: 'snow:Soft snow, flakes:Big snowflakes, frost:Frosty sparkles, blizzard:Blowing snow', toy: 'snowman:Snowman, cocoa:Hot chocolate, snowball:Snowball, sledge:Sledge, globe:Snow globe, pine:Little pine tree, penguin:Penguin friend, cookie:Star cookie' },
  spring: { name: 'Spring', note: 'Flowers and soft wind',
    hat: 'flowers:Flower crown, daisy:Daisy hat, gardener:Garden hat, bunny:Bunny ears, ladybird:Ladybird hat, sprout:Little sprout', neck: 'pinkbow:Pink bow tie, chain:Flower chain, gingham:Green checked bandana, bell:Bell on a ribbon', face: 'earflower:Flower behind the ear, butterfly:Butterfly on the nose, hearts:Heart glasses',
    air: 'petals:Cherry petals, butterflies:Butterflies, seeds:Dandelion seeds, bees:Little bees', toy: 'can:Watering can, tulip:Tulip pot, kite:Kite, bubbles:Soap bubbles, dandelion:Dandelion, nest:Nest with eggs, strawberry:Strawberry, chick:Chick friend' },
  summer: { name: 'Summer', note: 'Sun, sea and ice cream',
    hat: 'straw:Straw hat, cap:Red cap, captain:Captain’s hat, melonhat:Watermelon hat, swimcap:Swimming cap, visor:Sun visor', neck: 'lei:Flower garland, shells:Shell necklace, bluebandana:Blue bandana, whistle:Whistle', face: 'shades:Sunglasses, snorkel:Snorkel mask, suncream:Sun cream on the nose',
    air: 'sparkle:Sunny sparkles, seabubbles:Sea bubbles, fireflies:Fireflies, feathers:Seagull feathers', toy: 'icecream:Ice cream, watermelon:Watermelon, coconut:Coconut drink, beachball:Beach ball, castle:Sandcastle, surfboard:Surfboard, fan:Paper fan, crab:Crab friend' },
  rainy: { name: 'Rainy', note: 'Raindrops and puddles',
    hat: 'rainhat:Yellow rain hat, froghat:Frog hat, cloud:Cloud hat, hood:Blue rain hood, leafhat:Lotus leaf hat, duck:Duck hat', neck: 'raincoat:Raincoat collar, drop:Raindrop necklace, rainbow:Rainbow scarf, frogbow:Green bow tie', face: 'wetglasses:Round glasses, dropnose:Raindrop on the nose, rainbowcheeks:Rainbow cheeks',
    air: 'drizzle:Gentle rain, downpour:Heavy rain, mist:Mist, rainbowlight:Rainbow sparkles', toy: 'umbrella:Umbrella, bigleaf:Leaf umbrella, boat:Paper boat, puddle:Splashy puddle, tea:Hot tea, corn:Roasted corn, frog:Frog friend, snail:Snail friend' },
  autumn: { name: 'Autumn', note: 'Golden leaves and cosy evenings',
    hat: 'acorn:Acorn cap, leafcrown:Leaf crown, beret:Brown beret, pumpkinhat:Pumpkin hat, mushroom:Mushroom hat, fox:Fox ears', neck: 'plaid:Plaid scarf, leafgarland:Leaf garland, acornnecklace:Acorn necklace, brownbow:Brown bow tie', face: 'reading:Reading glasses, leafnose:Leaf on the nose, moustache:Little moustache',
    air: 'leaves:Falling leaves, acorns:Falling acorns, spinners:Spinning seeds, dust:Golden dust', toy: 'pumpkin:Pumpkin, leafpile:Pile of leaves, apple:Apple, pie:Apple pie, squirrel:Squirrel friend, lantern:Lantern, mapleleaf:Big maple leaf, cider:Warm cider' },
  festive: { name: 'Celebration', note: 'Lights, cake and confetti',
    hat: 'party:Party hat, crown:Golden crown, tophat:Top hat, boppers:Star headband, cakehat:Cake hat, jester:Jester hat', neck: 'goldbow:Golden bow tie, lights:String of lights, marigold:Marigold garland, medal:Medal', face: 'stars:Star glasses, glitter:Glitter cheeks, rednose:Red nose',
    air: 'confetti:Confetti, fireworks:Fireworks, floating:Floating lights, streamers:Streamers', toy: 'cake:Birthday cake, gift:Present, balloon:Balloon, sparkler:Sparkler, lamp:Clay lamp, popper:Party popper, drum:Drum, sweet:Sweet treat' },
};
export const lookIds = Object.keys(catalog) as Look[];
export const looks = lookIds.map((id) => ({ id, name: catalog[id].name, note: catalog[id].note }));
export const things: Thing[] = lookIds.flatMap((look) => (Object.keys(KINDS) as Kind[]).flatMap((kind) => catalog[look][kind].split(', ').map((t) => { const [id, name] = t.split(':') as [string, string]; return { id: `${look}.${id}`, look, kind, name }; })));
export const thingIds = things.map((t) => t.id) as [string, ...string[]];
const byId = new Map(things.map((t) => [t.id, t]));
export const thing = (id: string): Thing | undefined => byId.get(id);
export const thingsOf = (look: Look): Thing[] => things.filter((t) => t.look === look);

/** What a look starts with: dressed, with something in the air, and with all its toys. */
export const startSet = (look: Look): string[] => { const all = thingsOf(look), first = (k: Kind) => all.find((t) => t.kind === k)!.id; return [first('hat'), first('neck'), first('air'), ...all.filter((t) => t.kind === 'toy').map((t) => t.id)]; };
/** What is chosen for a look. Things of another look, or two hats at once, are left out whatever was stored. */
export function chosen(s: Pick<Settings, 'things'>, look: Look): string[] { const used = new Set<Kind>(); return (s.things[look] ?? startSet(look)).filter((id) => { const t = byId.get(id); if (!t || t.look !== look) return false; if (t.kind === 'toy') return true; if (used.has(t.kind)) return false; used.add(t.kind); return true; }); }
/** Turns one thing on or off. It has one head, so a new hat takes the place of the old one. */
export function toggle(list: string[], id: string): string[] { if (list.includes(id)) return list.filter((x) => x !== id); const kind = byId.get(id)?.kind; return [...(kind === 'toy' ? list : list.filter((x) => byId.get(x)?.kind !== kind)), id]; }

/** South of the equator the seasons are the other way round. */
const SOUTH = /^(?:Australia|Antarctica)\/|^Pacific\/(?:Auckland|Chatham)$|^Africa\/(?:Johannesburg|Maseru|Mbabane|Windhoek|Gaborone|Harare|Maputo)$|^Atlantic\/Stanley$|^America\/(?:Argentina\/.+|Buenos_Aires|Santiago|Punta_Arenas|Montevideo|Asuncion|Sao_Paulo)$/;
/** Where the monsoon brings most of the rain from July to September. */
const MONSOON = /^Asia\/(?:Kolkata|Calcutta|Dhaka|Kathmandu|Katmandu|Thimphu|Yangon|Rangoon|Bangkok|Phnom_Penh|Vientiane|Manila)$/;
const BY_MONTH: Look[] = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
/** The look to show now, or null for the normal one. "By season" comes back by itself every year. */
export function lookNow(choice: Settings['look'], now = new Date(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone): Look | null {
  if (choice === 'normal') return null; if (choice !== 'season') return choice; const month = now.getMonth(), day = now.getDate();
  if ((month === 11 && day >= 24) || (month === 0 && day === 1)) return 'festive'; if (MONSOON.test(zone) && month >= 6 && month <= 8) return 'rainy'; return BY_MONTH[SOUTH.test(zone) ? (month + 6) % 12 : month]!;
}
/** What it wears now, without its toys. */
export function wearing(s: Pick<Settings, 'look' | 'things'>, now = new Date()): string[] { const look = lookNow(s.look, now); return look ? chosen(s, look).filter((id) => byId.get(id)!.kind !== 'toy') : []; }
/** For people who asked their computer for less movement: the same clothes, and nothing in the air. */
export const calmly = (wear: string[]): string[] => wear.filter((id) => byId.get(id)?.kind !== 'air');
/** Finds a thing by what people call it: "kite", "your hot chocolate" or just "chocolate". When two would fit, it is none. */
export function named(words: string, toy: boolean): Thing | null {
  const w = words.toLowerCase().replace(/[’‘]/g, "'").trim(), list = things.filter((t) => (t.kind === 'toy') === toy && t.kind !== 'air'), name = (t: Thing) => t.name.toLowerCase().replace('’', "'"); if (w.length < 3) return null;
  const exact = list.find((t) => name(t) === w || t.id.split('.')[1] === w.replace(/ /g, '')); if (exact) return exact; const ends = list.filter((t) => name(t).endsWith(` ${w}`)); return ends.length === 1 ? ends[0]! : null;
}
