import type { PetMood } from './types.ts';

/** Ten things it can do, as cards to tap. The otter on the desktop does it at once. */
export const MOVES = [
  { mood: 'jump', name: 'Jump', note: 'One big hop' }, { mood: 'climb', name: 'Climb', note: 'Up the side of the screen' }, { mood: 'run', name: 'Run', note: 'Fast little paws' }, { mood: 'dance', name: 'Dance', note: 'To its favourite song' }, { mood: 'swing', name: 'Swing', note: 'From the top of the screen' },
  { mood: 'slide', name: 'Slide', note: 'On its belly' }, { mood: 'roll', name: 'Roll over', note: 'Round and round' }, { mood: 'juggle', name: 'Juggle', note: 'With three stones' }, { mood: 'swim', name: 'Swim', note: 'On its back' }, { mood: 'ball', name: 'Play ball', note: 'With the desktop ball' },
] as const satisfies readonly { mood: PetMood; name: string; note: string }[];
export const moveMoods = MOVES.map((m) => m.mood) as [(typeof MOVES)[number]['mood'], ...(typeof MOVES)[number]['mood'][]];

/** The first steps for someone new, shown in the app. Each `say` can be tapped, and tests make sure that it is understood without the AI. */
export interface Step { title: string; text: string; say?: string }
export const STEPS: Step[] = [
  { title: 'Talk to me', text: 'Click the ball on your desktop. Red means I am listening, grey means the microphone is off. After 2 quiet minutes I turn it off myself. You can also type here in the chat.', say: 'What can you do?' },
  { title: 'Let me remember things', text: 'Say it in your own words, with a time. I tell you a few minutes before, and again when it is time.', say: 'Remind me in 10 minutes to stretch' },
  { title: 'Keep a list', text: 'Add several things at once. You see them all under Notes, where you can change them or tick them off.', say: 'Add milk, eggs and tea to my list' },
  { title: 'Tell me how you really are', text: 'In Conversation I listen like a friend, and I don’t correct you. It stays apart from everything else. When something weighs on you, I move there by myself.', say: 'Can we just talk?' },
  { title: 'Practise your English', text: 'Just chat, or open Practice, choose a topic and explain it to me. I tell you one strength and what to fix.', say: 'quiz me' },
  { title: 'Play with me', text: 'Tap me for my buttons. Drag me, throw me, or right-click me for the menu. Hold the ball near me and we play.', say: 'What tricks can you do?' },
  { title: 'Make me yours', text: 'Under Settings you change my name, size, look, voice, and where I walk. Under AI you pick the model I use.' },
];

/** Things to say, by voice or in the chat, in any wording. Tests make sure that each one is understood without the AI. */
export const SAY: { title: string; say: string[] }[] = [
  { title: 'Long jobs', say: ['Keep my computer awake for 2 hours', 'Turn off no sleep', 'Is no sleep on?', 'Tell me when my program is done'] },
  { title: 'Remembering', say: ['Remind me tomorrow at 5 to call the bank', 'What do I have to do today?', 'Mark milk as done', 'Take a note: the wifi code is on the fridge'] },
  { title: 'Your day', say: ['Start a focus session for 25 minutes', 'Remind me to drink water every 45 minutes', 'Don’t disturb me for an hour', 'Help me relax'] },
  { title: 'Practice', say: ['Make a plan to learn about public speaking', 'Add travel, food and music to my practice topics', 'Start practice mode', 'Quiz me'] },
  { title: 'Talking', say: ['Switch to conversation mode', 'Just listen', 'Go back to general', 'Speak slower'] },
  { title: 'This computer', say: ['Fix the English I copied', 'How much battery is left?', 'How much memory is free?', 'Hide me from screen sharing'] },
  { title: 'Me', say: ['Hide yourself', 'Show yourself', 'Be quiet during my calls', 'Change the theme to pink'] },
];
