// Painterly helpers and the scenery: the watercolor backdrop, sand, rocks, swaying weeds and light.

export const INK = '#2c3442';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fill a path like a watercolor wash: flat colour, a soft darker rim, then a thin ink line. */
export function wash(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  fill: string,
  S: number,
  ink = true,
  rim = 'rgba(30,40,60,0.18)',
): void {
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = rim;
  ctx.lineWidth = 4.5 * S;
  ctx.stroke(path);
  if (ink) {
    ctx.strokeStyle = INK;
    ctx.globalAlpha *= 0.85;
    ctx.lineWidth = Math.max(1.3, 2 * S);
    ctx.stroke(path);
    ctx.globalAlpha /= 0.85;
  }
}

/** A lumpy closed shape through n jittered points on an ellipse, smoothed with quadratic curves. */
export function blobPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rnd: () => number,
  jitter = 0.12,
  n = 11,
  flatBottom = Infinity,
): Path2D {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 + (rnd() - 0.5) * 2 * jitter;
    pts.push([cx + Math.cos(a) * rx * r, Math.min(cy + Math.sin(a) * ry * r, flatBottom)]);
  }
  const p = new Path2D();
  const mid = (i: number): [number, number] => {
    const a = pts[i % n]!;
    const b = pts[(i + 1) % n]!;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const m0 = mid(n - 1);
  p.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const c = pts[i]!;
    const m = mid(i);
    p.quadraticCurveTo(c[0], c[1], m[0], m[1]);
  }
  p.closePath();
  return p;
}

export interface Layout {
  W: number;
  H: number;
  S: number;
  surfaceY: number;
  sandY: number;
}

export function sandTop(x: number, L: Layout): number {
  return L.sandY + Math.sin(x * 0.006) * 10 * L.S + Math.sin(x * 0.017 + 1.3) * 5 * L.S;
}

/** Everything that never moves, painted once into an offscreen canvas. */
export function paintBackdrop(L: Layout, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(L.W * dpr);
  c.height = Math.round(L.H * dpr);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { W, H, S, surfaceY, sandY } = L;
  const rnd = mulberry32(20261201);

  // Air above the waterline: warm paper.
  const air = ctx.createLinearGradient(0, 0, 0, surfaceY);
  air.addColorStop(0, '#f7eed8');
  air.addColorStop(1, '#efe2c2');
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, W, surfaceY + 2);

  // Water.
  const water = ctx.createLinearGradient(0, surfaceY, 0, H);
  water.addColorStop(0, '#cdeedd');
  water.addColorStop(0.25, '#93d4c6');
  water.addColorStop(0.6, '#5fadb0');
  water.addColorStop(1, '#3c7f8c');
  ctx.fillStyle = water;
  ctx.fillRect(0, surfaceY, W, H - surfaceY);

  // Watercolor blooms.
  const blooms = ['255,255,255', '168,224,207', '74,150,160', '246,231,184', '120,190,170'];
  for (let i = 0; i < 170; i++) {
    const x = rnd() * W;
    const y = surfaceY + rnd() * (H - surfaceY);
    const r = (40 + rnd() * 170) * S;
    const col = blooms[Math.floor(rnd() * blooms.length)]!;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.03 + rnd() * 0.06;
    g.addColorStop(0, `rgba(${col},${a})`);
    g.addColorStop(0.7, `rgba(${col},${a * 0.6})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Distant hills of rock, hazy in the water.
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < 7; i++) {
    const x = rnd() * W;
    const rx = (90 + rnd() * 160) * S;
    const ry = (50 + rnd() * 90) * S;
    ctx.fillStyle = i % 2 ? '#4f9499' : '#5aa0a1';
    ctx.fill(blobPath(x, sandY + 10 * S, rx, ry, rnd, 0.15, 12));
  }
  ctx.globalAlpha = 1;

  // Sand.
  const sand = new Path2D();
  sand.moveTo(0, H);
  for (let x = 0; x <= W + 10; x += 10) sand.lineTo(x, sandTop(x, L));
  sand.lineTo(W, H);
  sand.closePath();
  const sg = ctx.createLinearGradient(0, sandY - 20 * S, 0, H);
  sg.addColorStop(0, '#efdcae');
  sg.addColorStop(1, '#c9a978');
  ctx.fillStyle = sg;
  ctx.fill(sand);
  ctx.strokeStyle = 'rgba(120,90,50,0.35)';
  ctx.lineWidth = 3 * S;
  ctx.stroke(sand);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * W;
    const y = sandTop(x, L) + 4 + rnd() * (H - sandY);
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(150,115,70,0.35)' : 'rgba(255,248,225,0.55)';
    ctx.beginPath();
    ctx.arc(x, y, (0.6 + rnd() * 1.6) * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // A tipped-over clay pot, the shark's favourite thing to pretend to look at.
  {
    const px = W * 0.7;
    const py = sandTop(px, L) - 6 * S;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.25);
    const body = blobPath(0, 0, 44 * S, 30 * S, mulberry32(7), 0.04, 14);
    wash(ctx, body, '#d0875f', S);
    const neck = new Path2D();
    neck.ellipse(44 * S, -2 * S, 9 * S, 17 * S, 0, 0, Math.PI * 2);
    wash(ctx, neck, '#b86d4a', S);
    const hole = new Path2D();
    hole.ellipse(47 * S, -2 * S, 5 * S, 11 * S, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4a2e2a';
    ctx.fill(hole);
    ctx.strokeStyle = 'rgba(255,240,220,0.5)';
    ctx.lineWidth = 3 * S;
    ctx.beginPath();
    ctx.arc(0, 0, 30 * S, -2.4, -1.2);
    ctx.stroke();
    ctx.restore();
  }

  // Rocks with moss caps.
  const rocks = [
    [0.18, 70, 46],
    [0.26, 42, 30],
    [0.55, 58, 36],
    [0.88, 80, 52],
    [0.95, 44, 34],
  ] as const;
  for (const [fx, rx, ry] of rocks) {
    const x = W * fx;
    const y = sandTop(x, L) + 8 * S;
    const r = mulberry32(Math.floor(fx * 1000));
    const rock = blobPath(x, y, rx * S, ry * S, r, 0.14, 10, y + ry * S * 0.3);
    wash(ctx, rock, '#8e98a3', S);
    ctx.save();
    ctx.clip(rock);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(x - rx * S * 0.25, y - ry * S * 0.45, rx * S * 0.45, ry * S * 0.25, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7fb069';
    ctx.fill(blobPath(x, y - ry * S * 0.95, rx * S * 0.85, ry * S * 0.42, r, 0.25, 12));
    ctx.fillStyle = 'rgba(70,110,60,0.35)';
    ctx.fill(blobPath(x + rx * S * 0.1, y - ry * S * 0.65, rx * S * 0.5, ry * S * 0.12, r, 0.3, 9));
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(1.3, 2 * S);
    ctx.stroke(rock);
    ctx.globalAlpha = 1;
  }

  return c;
}

/** Paper grain, laid over everything to keep the digital edge off. */
export function paintGrain(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 192;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(192, 192);
  const rnd = mulberry32(99);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + rnd() * 120;
    img.data[i] = v;
    img.data[i + 1] = v * 0.97;
    img.data[i + 2] = v * 0.9;
    img.data[i + 3] = rnd() * 26;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface Weed {
  x: number;
  h: number;
  w: number;
  phase: number;
  color: string;
}

export function growWeeds(L: Layout, front: boolean): Weed[] {
  const rnd = mulberry32(front ? 404 : 303);
  const out: Weed[] = [];
  const clumps = front ? 3 : Math.max(5, Math.round(L.W / 140));
  for (let c = 0; c < clumps; c++) {
    const cx = front ? (c === 1 ? L.W * (0.93 + rnd() * 0.04) : L.W * (0.02 + rnd() * 0.07 + (c === 2 ? 0.05 : 0))) : rnd() * L.W;
    const blades = 3 + Math.floor(rnd() * 3);
    for (let b = 0; b < blades; b++) {
      out.push({
        x: cx + (rnd() - 0.5) * 30 * L.S,
        h: (L.sandY - L.surfaceY) * (front ? 0.45 + rnd() * 0.3 : 0.18 + rnd() * 0.32),
        w: (front ? 16 : 11 + rnd() * 6) * L.S,
        phase: rnd() * 6,
        color: front
          ? (['#6fa85f', '#5c9a58', '#86b86a'] as const)[b % 3]!
          : (['#3f8068', '#4c8f6c', '#5a9c74'] as const)[b % 3]!,
      });
    }
  }
  return out;
}

export function drawWeeds(ctx: CanvasRenderingContext2D, weeds: Weed[], L: Layout, t: number, alpha: number): void {
  ctx.globalAlpha = alpha;
  for (const w of weeds) {
    const base = sandTop(w.x, L) + 6 * L.S;
    const n = 12;
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const off = Math.sin(t * 0.9 + w.phase + k * 2.4) * 26 * L.S * Math.pow(k, 1.5);
      const x = w.x + off;
      const y = base - w.h * k;
      const half = (w.w / 2) * (1 - k * 0.8) * (0.75 + 0.25 * Math.sin(k * Math.PI));
      left.push([x - half, y]);
      right.push([x + half, y]);
    }
    const p = new Path2D();
    p.moveTo(left[0]![0], left[0]![1]);
    for (const [x, y] of left) p.lineTo(x, y);
    for (let i = right.length - 1; i >= 0; i--) p.lineTo(right[i]![0], right[i]![1]);
    p.closePath();
    wash(ctx, p, w.color, L.S * 0.8, alpha > 0.9, 'rgba(20,50,40,0.25)');
    // Midrib.
    ctx.strokeStyle = 'rgba(230,255,210,0.25)';
    ctx.lineWidth = 1.5 * L.S;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = left[i]!;
      const b = right[i]!;
      if (i === 0) ctx.moveTo((a[0] + b[0]) / 2, a[1]);
      else ctx.lineTo((a[0] + b[0]) / 2, a[1]);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawLightRays(ctx: CanvasRenderingContext2D, L: Layout, t: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const x = L.W * (0.08 + i * 0.17) + Math.sin(t * 0.13 + i * 1.7) * 40 * L.S;
    const w = (40 + ((i * 37) % 50)) * L.S;
    const a = 0.05 + 0.035 * Math.sin(t * 0.4 + i * 2.1);
    const g = ctx.createLinearGradient(0, L.surfaceY, 0, L.sandY);
    g.addColorStop(0, `rgba(255,250,220,${a})`);
    g.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, L.surfaceY);
    ctx.lineTo(x + w / 2, L.surfaceY);
    ctx.lineTo(x + w * 2.2 + L.W * 0.08, L.sandY);
    ctx.lineTo(x - w * 0.6 + L.W * 0.08, L.sandY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawSurface(ctx: CanvasRenderingContext2D, L: Layout, t: number): void {
  const p = new Path2D();
  p.moveTo(0, L.surfaceY);
  for (let x = 0; x <= L.W + 8; x += 8) {
    p.lineTo(x, L.surfaceY + Math.sin(x * 0.02 + t * 1.6) * 2.5 * L.S + Math.sin(x * 0.007 - t) * 2 * L.S);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3 * L.S;
  ctx.stroke(p);
  ctx.strokeStyle = 'rgba(44,52,66,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke(p);
  const g = ctx.createLinearGradient(0, L.surfaceY, 0, L.surfaceY + 40 * L.S);
  g.addColorStop(0, 'rgba(255,255,255,0.3)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, L.surfaceY, L.W, 40 * L.S);
}

export function drawVignette(ctx: CanvasRenderingContext2D, L: Layout, grain: CanvasPattern | null): void {
  const g = ctx.createRadialGradient(L.W / 2, L.H * 0.55, Math.min(L.W, L.H) * 0.35, L.W / 2, L.H * 0.55, Math.max(L.W, L.H) * 0.8);
  g.addColorStop(0, 'rgba(20,45,60,0)');
  g.addColorStop(1, 'rgba(20,45,60,0.32)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.W, L.H);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, L.W, L.H);
  }
}
