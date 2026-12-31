/** Settings for the keyboard shortcuts: click, press the new keys, done. The main process checks whether they are free. */
import { useEffect, useState } from 'react';
import { fits, keysOf, shown } from '../../shared/keys.ts';
import type { KeyName, KeyState } from '../../shared/types.ts';
import { call } from '../shared/bridge.ts';
import { useApp } from './parts.tsx';

const mac = navigator.userAgent.includes('Mac'), ROWS: [KeyName, string, string][] = [['openKeys', 'Open Quibbit', 'Press them again to put the window away'], ['talkKeys', 'Microphone on or off', 'Talk without touching the mouse'], ['fixKeys', 'Fix the English I copied', 'Copy a sentence in any app, then press these']];

export function KeysSection() {
  const { settings: s, update } = useApp(), [waiting, setWaiting] = useState<KeyName | null>(null), [hint, setHint] = useState(''), [works, setWorks] = useState<KeyState>();
  useEffect(() => { void call('keys.state').then(setWorks); }, [s, waiting]);
  useEffect(() => {
    if (!waiting) return; void call('keys.pause', { on: true }); const stop = () => setWaiting(null);
    const press = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation(); if (e.repeat) return; if (e.key === 'Escape' || e.key === 'Tab') return stop(); const keys = keysOf(e, mac); if (!keys) return;
      if (!fits(keys)) return setHint(`${shown(keys, mac)} is needed by other programs. Add ${mac ? 'Cmd or Option' : 'Ctrl or Alt'}, for example ${mac ? 'Cmd + Option + N' : 'Ctrl + Alt + N'}.`);
      stop(); void update({ [waiting]: keys });
    };
    // The keys are read before anything else on the page sees them.
    addEventListener('keydown', press, true); addEventListener('blur', stop); return () => { removeEventListener('keydown', press, true); removeEventListener('blur', stop); void call('keys.pause', { on: false }); };
  }, [waiting]);
  return <section><h2>Keyboard shortcuts</h2><p className="note">These work in every app. Click one, then press any keys you like, such as Ctrl + Alt + N.</p>
    {ROWS.map(([name, label, about]) => { const on = waiting === name, keys = s[name]; return <div className="keys" key={name}><span>{label}<small role={on ? 'status' : undefined}>{on ? hint || 'Press the new keys now. Esc cancels.' : keys && works && !works[name] ? 'Another program uses these keys, so they do nothing. Choose others.' : about}</small></span>
      <button type="button" aria-label={`${label}: ${on ? 'press the new keys' : keys ? shown(keys, mac) : 'off'}. Change`} onClick={() => { setHint(''); setWaiting(on ? null : name); }}>{on ? 'Press keys…' : keys ? shown(keys, mac) : 'Off'}</button>{keys && !on ? <button type="button" aria-label={`Turn off: ${label}`} onClick={() => void update({ [name]: '' })}>Turn off</button> : null}</div>; })}</section>;
}
