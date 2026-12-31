/**
 * Keeps the screen on and the computer awake while the person's own long jobs run, such as a training or an agent.
 * The system itself does the work, so nothing is pressed or moved, and it ends with the app. Closing the lid or choosing Sleep still works.
 */
import { powerSaveBlocker } from 'electron';

let block: number | null = null;
export function stayAwake(on: boolean): void {
  if (on && block === null) block = powerSaveBlocker.start('prevent-display-sleep');
  else if (!on && block !== null) { powerSaveBlocker.stop(block); block = null; }
}
