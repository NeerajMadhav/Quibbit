/**
 * Turns any failure into words a person can use. Technical details stay in the log.
 * Messages written for people are plain Errors without a code, or a ModelError. Everything else gets a general explanation.
 */
const FILES: Record<string, string> = {
  ENOSPC: 'The disk is full. Free some space, then try again.', EROFS: 'I am not allowed to save there. Pick another folder.', EACCES: 'I am not allowed to open or save that file.', EPERM: 'I am not allowed to open or save that file. Is it open in another app?',
  EBUSY: 'That file is in use. Close it in the other app, then try again.', ENOENT: 'I can’t find that file any more.', EISDIR: 'That is a folder. Pick a file.',
};
/** SQLite's own result numbers. The lowest byte is the general one. */
const DATA: Record<number, string> = { 5: 'My data is busy for a moment. Please try again.', 6: 'My data is busy for a moment. Please try again.', 8: 'I can’t write to my data folder. Check that it is not read-only.', 10: 'The disk had a problem saving that. Please try again.', 13: 'The disk is full. Free some space, then try again.' };
const GENERAL = 'Something went wrong. Please try again.';

export function readable(error: unknown): string {
  if (!(error instanceof Error)) return GENERAL;
  const { code, errcode } = error as Error & { code?: unknown; errcode?: unknown };
  if (typeof errcode === 'number') return DATA[errcode & 0xff] ?? GENERAL;
  if (typeof code === 'string') return FILES[code] ?? GENERAL;
  return error.name === 'ModelError' || error.constructor === Error ? error.message || GENERAL : GENERAL;
}
