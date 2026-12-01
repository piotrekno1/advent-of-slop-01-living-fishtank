// Drawing the fish and the shark. Everything is drawn facing +x and mirrored by `face`.

import { INK, wash } from './paint';

export interface Palette {
  body: string;
  belly: string;
  fin: string;
  spot: string | null;
}

export const PALETTES: Palette[] = [
  { body: '#f08a4b', belly: '#fde8cf', fin: '#f6b07a', spot: '#fff4e4' },
  { body: '#fbf3e6', belly: '#fffaf2', fin: '#f3c3a8', spot: '#e0573f' },
  { body: '#f5c451', belly: '#fff1c4', fin: '#f2a541', spot: null },
  { body: '#7cc3d8', belly: '#e7f6f3', fin: '#a9dbe0', spot: '#5a9fc0' },
  { body: '#f2a1a8', belly: '#fde7e2', fin: '#f6c4c4', spot: null },
  { body: '#b7a3d9', belly: '#f1ebfa', fin: '#d5c8ee', spot: '#fff' },
];

export interface Fish {
  id: number;
  name: string;
  pal: number;
  size: number;
  spots: [number, number, number][];
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  retarget: number;
  /** Time spent in the tank, in ms. */
  age: number;
  phase: number;
  face: number;
  dropping: boolean;
  heartT: number;
  scared: number;
}

export type SharkState = 'patrol' | 'sidle' | 'lunge' | 'innocent';

export interface Shark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  faceTarget: number;
  state: SharkState;
  t: number;
  targetId: number | null;
  tx: number;
  ty: number;
  retarget: number;
  phase: number;
  mouth: number;
  whistle: number;
  noteT: number;
  say: string;
  sayT: number;
}

export const fishLen = (f: Fish, S: number): number => 68 * S * f.size;
export const sharkLen = (S: number): number => 240 * S;

function mirror(ctx: CanvasRenderingContext2D, face: number): void {
  const sc = Math.abs(face) < 0.12 ? 0.12 * (face < 0 ? -1 : 1) : face;
  ctx.scale(sc, 1);
}

function eye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  look: [number, number],
  lid: number,
  closed: boolean,
  lidColor: string,
  S: number,
): void {
  const lw = Math.max(1.2, 1.8 * S);
  if (closed) {
    // Content, upturned "^" eye.
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 1.2;
    ctx.beginPath();
    ctx.arc(x, y + r * 0.35, r * 0.75, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = '#fffdf6';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22252d';
  ctx.beginPath();
  ctx.arc(x + look[0] * r * 0.38, y + look[1] * r * 0.38, r * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + look[0] * r * 0.38 + r * 0.2, y + look[1] * r * 0.38 - r * 0.22, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  if (lid > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r + 0.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = lidColor;
    ctx.fillRect(x - r - 1, y - r - 1, r * 2 + 2, r * 2 * lid + 1);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.95, y - r + r * 2 * lid);
    ctx.lineTo(x + r * 0.95, y - r + r * 2 * lid);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawFish(
  ctx: CanvasRenderingContext2D,
  f: Fish,
  comfort: number,
  S: number,
  shark: Shark,
): void {
  const L = fishLen(f, S);
  const H = L * 0.48;
  const p = PALETTES[f.pal % PALETTES.length]!;
  const wag = Math.sin(f.phase) * H * 0.28;
  const flap = Math.sin(f.phase * 0.8 + 1) * H * 0.1;

  ctx.save();
  ctx.translate(f.x, f.y);
  mirror(ctx, f.face);
  ctx.rotate(Math.max(-0.5, Math.min(0.5, Math.atan2(f.vy, Math.abs(f.vx) + 20) * 0.7)));

  const tail = new Path2D();
  tail.moveTo(-L * 0.3, 0);
  tail.quadraticCurveTo(-L * 0.45, -H * 0.2, -L * 0.62, -H * 0.6 + wag);
  tail.quadraticCurveTo(-L * 0.52, wag * 0.6, -L * 0.62, H * 0.6 + wag);
  tail.quadraticCurveTo(-L * 0.45, H * 0.2, -L * 0.3, 0);
  wash(ctx, tail, p.fin, S * 0.8);

  const dorsal = new Path2D();
  dorsal.moveTo(L * 0.02, -H * 0.42);
  dorsal.quadraticCurveTo(-L * 0.05, -H * 0.88, -L * 0.24, -H * 0.72 + wag * 0.2);
  dorsal.quadraticCurveTo(-L * 0.24, -H * 0.45, -L * 0.28, -H * 0.25);
  dorsal.closePath();
  wash(ctx, dorsal, p.fin, S * 0.8);

  const body = new Path2D();
  body.moveTo(L * 0.5, H * 0.04);
  body.bezierCurveTo(L * 0.48, -H * 0.58, L * 0.0, -H * 0.64, -L * 0.36, -H * 0.1);
  body.quadraticCurveTo(-L * 0.41, 0, -L * 0.36, H * 0.1);
  body.bezierCurveTo(L * 0.0, H * 0.62, L * 0.46, H * 0.52, L * 0.5, H * 0.04);
  body.closePath();
  ctx.fillStyle = p.body;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = p.belly;
  ctx.beginPath();
  ctx.ellipse(L * 0.06, H * 0.48, L * 0.44, H * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.spot) {
    ctx.fillStyle = p.spot;
    ctx.globalAlpha = 0.85;
    for (const [sx, sy, sr] of f.spots) {
      ctx.beginPath();
      ctx.ellipse(sx * L, sy * H, sr * L, sr * L * 0.8, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.ellipse(L * 0.08, -H * 0.3, L * 0.24, H * 0.07, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(30,40,60,0.18)';
  ctx.lineWidth = 4 * S;
  ctx.stroke(body);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.3, 2 * S);
  ctx.stroke(body);

  // Gill line.
  ctx.strokeStyle = 'rgba(44,52,66,0.45)';
  ctx.lineWidth = Math.max(1, 1.4 * S);
  ctx.beginPath();
  ctx.arc(L * 0.3, 0, H * 0.34, Math.PI * 0.72, Math.PI * 1.28);
  ctx.stroke();

  const pec = new Path2D();
  pec.moveTo(L * 0.12, H * 0.12);
  pec.quadraticCurveTo(-L * 0.02, H * 0.34 + flap, -L * 0.1, H * 0.16 + flap);
  pec.quadraticCurveTo(-L * 0.0, H * 0.06, L * 0.12, H * 0.12);
  wash(ctx, pec, p.fin, S * 0.7);

  // Blush deepens as they relax.
  ctx.fillStyle = `rgba(240,110,120,${0.25 + comfort * 0.35})`;
  ctx.beginPath();
  ctx.ellipse(L * 0.3, H * 0.2, L * 0.065, H * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eye: watches the shark while nervous, gets sleepy, then closes happily.
  const sdx = (shark.x - f.x) * Math.sign(f.face || 1);
  const sdy = shark.y - f.y;
  const sd = Math.hypot(sdx, sdy) || 1;
  const look: [number, number] = comfort < 0.6 ? [sdx / sd, sdy / sd] : [0.6, 0.2];
  const lid = comfort < 0.6 ? 0 : Math.min(0.55, ((comfort - 0.6) / 0.4) * 0.55);
  eye(ctx, L * 0.27, -H * 0.1, L * 0.085, look, lid, comfort >= 1, p.body, S);

  // A little smile once comfortable.
  if (comfort >= 0.6) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, 1.4 * S);
    ctx.beginPath();
    ctx.arc(L * 0.42, H * 0.08, L * 0.04, 0.2, Math.PI * 0.8);
    ctx.stroke();
  }

  // Sweat drop when the shark is close and they are still new here.
  if (f.scared > 0.3 && comfort < 0.6) {
    ctx.globalAlpha = Math.min(1, f.scared);
    const d = new Path2D();
    const dx = L * 0.08;
    const dy = -H * 0.75;
    d.moveTo(dx, dy - 7 * S);
    d.quadraticCurveTo(dx + 5 * S, dy, dx, dy + 3 * S);
    d.quadraticCurveTo(dx - 5 * S, dy, dx, dy - 7 * S);
    wash(ctx, d, '#bfe8f7', S * 0.6);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

const SHARK = { body: '#8098ae', top: '#6c849b', belly: '#f2ebda', fin: '#7088a0' };

export function drawShark(ctx: CanvasRenderingContext2D, s: Shark, S: number, t: number): void {
  const L = sharkLen(S);
  const H = L * 0.34;
  const swim = s.state === 'lunge' ? 3 : 1;
  const wag = Math.sin(s.phase) * H * 0.22 * swim;
  const flap = Math.sin(s.phase * 0.7) * H * 0.08;

  ctx.save();
  ctx.translate(s.x, s.y);
  mirror(ctx, s.face);
  ctx.rotate(Math.max(-0.25, Math.min(0.25, Math.atan2(s.vy, Math.abs(s.vx) + 40) * 0.5)));

  const tail = new Path2D();
  tail.moveTo(-L * 0.36, -H * 0.14);
  tail.quadraticCurveTo(-L * 0.48, -H * 0.32, -L * 0.6, -H * 0.82 + wag);
  tail.quadraticCurveTo(-L * 0.52, -H * 0.15 + wag * 0.5, -L * 0.48, 0 + wag * 0.4);
  tail.quadraticCurveTo(-L * 0.52, H * 0.15 + wag * 0.5, -L * 0.57, H * 0.55 + wag);
  tail.quadraticCurveTo(-L * 0.46, H * 0.28, -L * 0.36, H * 0.14);
  tail.closePath();
  wash(ctx, tail, SHARK.fin, S);

  const dorsal = new Path2D();
  dorsal.moveTo(L * 0.02, -H * 0.5);
  dorsal.quadraticCurveTo(-L * 0.04, -H * 1.05, -L * 0.17, -H * 1.08);
  dorsal.quadraticCurveTo(-L * 0.15, -H * 0.75, -L * 0.2, -H * 0.42);
  dorsal.closePath();
  wash(ctx, dorsal, SHARK.fin, S);

  const body = new Path2D();
  body.moveTo(L * 0.5, H * 0.04);
  body.bezierCurveTo(L * 0.49, -H * 0.55, L * 0.12, -H * 0.62, -L * 0.18, -H * 0.44);
  body.bezierCurveTo(-L * 0.32, -H * 0.34, -L * 0.4, -H * 0.16, -L * 0.44, 0);
  body.bezierCurveTo(-L * 0.4, H * 0.16, -L * 0.3, H * 0.34, -L * 0.14, H * 0.42);
  body.bezierCurveTo(L * 0.12, H * 0.56, L * 0.46, H * 0.5, L * 0.5, H * 0.04);
  body.closePath();
  ctx.fillStyle = SHARK.body;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = SHARK.top;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.ellipse(-L * 0.02, -H * 0.55, L * 0.5, H * 0.3, 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = SHARK.belly;
  ctx.beginPath();
  ctx.ellipse(L * 0.1, H * 0.46, L * 0.46, H * 0.36, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.ellipse(L * 0.15, -H * 0.3, L * 0.22, H * 0.06, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(30,40,60,0.2)';
  ctx.lineWidth = 5 * S;
  ctx.stroke(body);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, 2.4 * S);
  ctx.stroke(body);

  // Gills.
  ctx.strokeStyle = 'rgba(44,52,66,0.5)';
  ctx.lineWidth = Math.max(1, 1.6 * S);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(L * (0.25 - i * 0.035) + H * 0.3, 0, H * 0.3, Math.PI * 0.8, Math.PI * 1.2);
    ctx.stroke();
  }

  const pec = new Path2D();
  pec.moveTo(L * 0.14, H * 0.28);
  pec.quadraticCurveTo(L * 0.06, H * 0.82 + flap, -L * 0.08, H * 0.8 + flap);
  pec.quadraticCurveTo(L * 0.02, H * 0.5, L * 0.0, H * 0.3);
  pec.closePath();
  wash(ctx, pec, SHARK.fin, S);

  // Face.
  const eyeX = L * 0.33;
  const eyeY = -H * 0.14;
  const r = H * 0.13;
  const lunging = s.state === 'lunge';
  const chewing = s.state === 'innocent' && s.t < 1.6;
  let look: [number, number] = [-0.45, -0.85]; // up and away: "nothing to see"
  let lid = 0.38;
  if (s.state === 'innocent') {
    lid = 0.15;
    look = [Math.sin(t * 0.7) * 0.6, -0.9];
  }
  if (lunging) {
    lid = 0;
    look = [0.9, 0.3];
  }
  eye(ctx, eyeX, eyeY, r, look, lid, false, SHARK.body, S);

  // Eyebrow: raised in innocence, angled down for the bite.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, 2.6 * S);
  ctx.beginPath();
  if (lunging) {
    ctx.moveTo(eyeX - r * 1.1, eyeY - r * 1.5);
    ctx.lineTo(eyeX + r * 1.2, eyeY - r * 0.9);
  } else {
    const lift = s.state === 'innocent' ? r * 0.6 : r * 0.2;
    ctx.moveTo(eyeX - r * 1.1, eyeY - r * 1.3 - lift * 0.3);
    ctx.quadraticCurveTo(eyeX, eyeY - r * 1.9 - lift, eyeX + r * 1.1, eyeY - r * 1.4 - lift * 0.3);
  }
  ctx.stroke();

  // Cheek.
  ctx.fillStyle = 'rgba(240,120,130,0.3)';
  ctx.beginPath();
  ctx.ellipse(L * 0.33, H * 0.18, r * 1.1, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();

  const mx = L * 0.45;
  const my = H * 0.18;
  if (s.mouth > 0.05) {
    const m = s.mouth;
    const jaw = new Path2D();
    jaw.moveTo(L * 0.26, H * 0.12);
    jaw.quadraticCurveTo(L * 0.4, H * 0.02 - m * H * 0.25, L * 0.53, H * 0.0 - m * H * 0.2);
    jaw.lineTo(L * 0.5, H * 0.14 + m * H * 0.38);
    jaw.quadraticCurveTo(L * 0.38, H * 0.32 + m * H * 0.18, L * 0.26, H * 0.12);
    jaw.closePath();
    ctx.fillStyle = '#5b2733';
    ctx.fill(jaw);
    ctx.fillStyle = '#fffaf0';
    for (let i = 0; i < 5; i++) {
      const k = 0.2 + i * 0.17;
      const tx = L * 0.26 + (L * 0.27) * k;
      const ty = H * 0.12 - (H * 0.12 + m * H * 0.22) * k;
      ctx.beginPath();
      ctx.moveTo(tx - L * 0.012, ty);
      ctx.lineTo(tx + L * 0.012, ty);
      ctx.lineTo(tx, ty + H * 0.09);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.3, 2 * S);
    ctx.stroke(jaw);
  } else if (s.whistle > 0) {
    ctx.fillStyle = '#5b2733';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.8 * S);
    ctx.beginPath();
    ctx.ellipse(mx, my, H * 0.045, H * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const chew = chewing ? Math.sin(s.t * 18) * H * 0.04 : 0;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.3, 2 * S);
    ctx.beginPath();
    ctx.moveTo(L * 0.3, H * 0.2 + chew);
    ctx.quadraticCurveTo(L * 0.4, H * 0.26 + chew, L * 0.48, H * 0.14);
    ctx.stroke();
    if (chewing) {
      ctx.fillStyle = SHARK.body;
      ctx.beginPath();
      ctx.ellipse(L * 0.3, H * 0.28, r * 1.3 + chew, r * 1.0 + chew, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(44,52,66,0.5)';
      ctx.lineWidth = Math.max(1, 1.4 * S);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  const p = new Path2D();
  p.moveTo(0, size * 0.35);
  p.bezierCurveTo(-size, -size * 0.3, -size * 0.4, -size, 0, -size * 0.45);
  p.bezierCurveTo(size * 0.4, -size, size, -size * 0.3, 0, size * 0.35);
  ctx.fillStyle = '#f39aa6';
  ctx.fill(p);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.stroke(p);
  ctx.restore();
}

export function drawBone(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, len: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = '#fbf6ea';
  ctx.lineCap = 'round';
  for (const [w, col] of [
    [4.5, INK],
    [2.5, '#fbf6ea'],
  ] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, 0);
    ctx.lineTo(len * 0.3, 0);
    for (let i = 0; i < 3; i++) {
      const rx = -len * 0.25 + i * len * 0.17;
      ctx.moveTo(rx, -len * 0.18);
      ctx.lineTo(rx, len * 0.18);
    }
    ctx.moveTo(-len * 0.45, 0);
    ctx.lineTo(-len * 0.58, -len * 0.16);
    ctx.moveTo(-len * 0.45, 0);
    ctx.lineTo(-len * 0.58, len * 0.16);
    ctx.stroke();
  }
  const head = new Path2D();
  head.ellipse(len * 0.38, 0, len * 0.14, len * 0.12, 0, 0, Math.PI * 2);
  wash(ctx, head, '#fbf6ea', 0.6);
  ctx.fillStyle = INK;
  ctx.font = `${Math.round(len * 0.16)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('×', len * 0.41, -len * 0.02);
  ctx.restore();
}
