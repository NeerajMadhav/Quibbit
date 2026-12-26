/** The otter's ball, which is also the microphone switch: red while the microphone is on, grey while it is off. */
import { BALL } from '../../shared/body.ts';

const COLOURS = { on: ['#33201a', '#e0352b', '#ffe9dc', '#a81f18'], off: ['#33201a', '#98a4ac', '#d5dce0', '#75828b'] } as const;
/** `angle` turns the stripe, so the ball visibly rolls. */
export function paintBall(canvas: HTMLCanvasElement, on: boolean, angle: number): void {
  if (canvas.width !== BALL) canvas.width = canvas.height = BALL; const pen = canvas.getContext('2d')!, mid = (BALL - 1) / 2, [line, main, stripe, shade] = COLOURS[on ? 'on' : 'off'], c = Math.cos(angle), s = Math.sin(angle); pen.clearRect(0, 0, BALL, BALL);
  for (let y = 0; y < BALL; y++) for (let x = 0; x < BALL; x++) {
    const u = x - mid, v = y - mid, far = Math.hypot(u, v); if (far > mid + 0.35) continue; const across = -s * u + c * v;
    pen.fillStyle = far > mid - 0.65 ? line : Math.abs(across) < 1.2 ? stripe : v > mid * 0.43 && u > -mid / 3 ? shade : main; pen.fillRect(x, y, 1, 1);
  }
  pen.fillStyle = '#ffffff'; pen.fillRect(Math.round(mid * 0.6), Math.round(mid * 0.5), 1, 1);
}
