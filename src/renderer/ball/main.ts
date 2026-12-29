/** The ball's own small window: it draws the ball, and reports being pressed and let go. Everything else is decided by the main process. */
import { BALL } from '../../shared/body.ts';
import { call, on } from '../shared/bridge.ts';
import { paintBall } from '../shared/ball.ts';

const ball = document.querySelector<HTMLButtonElement>('#ball')!, skin = ball.querySelector('canvas')!; let held = false;
on('ball.look', ({ live, angle, scale }) => {
  skin.style.width = skin.style.height = `${BALL * scale}px`; paintBall(skin, live, angle);
  ball.ariaPressed = String(live); ball.title = live ? 'Microphone is on. Click to turn it off.' : 'Microphone is off. Click to turn it on, or throw me.';
});
ball.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; held = true; ball.setPointerCapture(e.pointerId); void call('ball.drag', { phase: 'start' }); });
const release = () => { if (held) { held = false; void call('ball.drag', { phase: 'end' }); } };
// Let go where this window could not see it: the ball must not stick to the pointer.
// Only when the button stays up for a moment, because one stray report can come while the window moves along.
let empty = 0; addEventListener('pointermove', (e) => { if (e.buttons & 1) empty = 0; else if (!empty) empty = e.timeStamp; else if (e.timeStamp - empty > 120) { empty = 0; release(); } });
ball.addEventListener('pointerup', release); ball.addEventListener('pointercancel', release); ball.addEventListener('lostpointercapture', release); ball.addEventListener('contextmenu', (e) => e.preventDefault());
void call('ball.ready');
