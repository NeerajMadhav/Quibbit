/** The otter's ball, which is also the microphone switch: red while the microphone is on, grey while it is off. */
import { BALL } from '../../shared/body.ts';

/** Outline, body, stripe, shadow, light, and the stripe in the shadow. */
const COLOURS = { on: ['#33201a', '#e0352b', '#ffe9dc', '#a81f18', '#ff6f5e', '#e3b9a8'], off: ['#33201a', '#98a4ac', '#e6ecef', '#75828b', '#bcc7cd', '#b3bec4'] } as const;
/** `angle` turns the stripe, so the ball visibly rolls. */
export function paintBall(canvas: HTMLCanvasElement, on: boolean, angle: number): void {
  if (canvas.width !== BALL) canvas.width = canvas.height = BALL; const pen = canvas.getContext('2d')!, mid = (BALL - 1) / 2, [line, main, stripe, shade, light, dim] = COLOURS[on ? 'on' : 'off'], c = Math.cos(angle), s = Math.sin(angle); pen.clearRect(0, 0, BALL, BALL);
  for (let y = 0; y < BALL; y++) for (let x = 0; x < BALL; x++) {
    const u = x - mid, v = y - mid, far = Math.hypot(u, v); if (far > mid + 0.35) continue; const across = -s * u + c * v;
    pen.fillStyle = far > mid - 0.65 ? line : ((dark) => (Math.abs(across) < 1.2 ? (dark ? dim : stripe) : dark ? shade : Math.hypot(u + 1.6, v + 1.8) < 1.9 ? light : main))(/* The light always comes from the upper left, however it rolls. */ Math.hypot(u + 1.4, v + 1.6) > mid - 0.1); pen.fillRect(x, y, 1, 1);
  }
  pen.fillStyle = '#ffffff'; pen.fillRect(Math.round(mid * 0.6), Math.round(mid * 0.5), 1, 1);
}
