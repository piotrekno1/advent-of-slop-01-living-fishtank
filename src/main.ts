// A living fishtank. New fish are nervous; after five minutes they get comfortable.
// The shark has never noticed any of them. The shark eats the comfortable ones.
import './style.css';
import {
  drawLightRays,
  drawSurface,
  drawVignette,
  drawWeeds,
  growWeeds,
  INK,
  paintBackdrop,
  paintGrain,
  sandTop,
  type Layout,
  type Weed,
} from './paint';
import { drawBone, drawFish, drawHeart, drawShark, fishLen, PALETTES, sharkLen, type Fish, type Shark } from './creatures';
import { ElevatorMusic } from './music';

const COMFORT_MS = 5 * 60 * 1000;
const MAX_FISH = 14;
const STORE = 'living-fishtank-v1';
const params = new URLSearchParams(location.search);
/** ?speed=30 makes tank time run 30 times faster, for impatient people. */
const SPEED = Math.min(600, Math.max(0.1, Number(params.get('speed')) || 1));
/** ?poster: a full tank and a line from the shark on the first frame, for the share image. Saves nothing. */
const POSTER = params.has('poster');

const NAMES = [
  'Mochi', 'Yuzu', 'Tofu', 'Kinako', 'Ume', 'Sora', 'Hana', 'Kumo', 'Miso', 'Nori', 'Dango', 'Taiyaki',
  'Momo', 'Kiwi', 'Tamago', 'Sesame', 'Pebble', 'Biscuit', 'Azuki', 'Shiso', 'Ponzu', 'Matcha', 'Udon', 'Wasabi',
];
const AFTER_MEAL = [
  'Hm? What fish?', 'Lovely water today.', "I've been here the whole time.", 'Never met them.',
  'Just admiring the pot.', 'Was someone there?', 'Mm. Plankton.', 'Nice and quiet, isn’t it.',
];
const POKED = [
  'Who, me?', "I'm vegetarian.", "Don't mind me.", 'Just a big friendly decoration.', "I don't even like fish.",
  'Shh. I’m meditating.', 'I am mostly cartilage and good intentions.',
];

const canvas = document.querySelector<HTMLCanvasElement>('#tank')!;
const ctx = canvas.getContext('2d')!;
const rosterEl = document.querySelector<HTMLUListElement>('#roster')!;
const missingEl = document.querySelector<HTMLElement>('#missing')!;
const addBtn = document.querySelector<HTMLButtonElement>('#add')!;
const musicBtn = document.querySelector<HTMLButtonElement>('#music')!;
const music = new ElevatorMusic();
const MUSIC_PREF = 'living-fishtank-music';

let L: Layout = { W: 1, H: 1, S: 1, surfaceY: 0, sandY: 1 };
let dpr = 1;
let backdrop: HTMLCanvasElement | null = null;
let backWeeds: Weed[] = [];
let frontWeeds: Weed[] = [];
const grainPattern = ctx.createPattern(paintGrain(), 'repeat');

let fish: Fish[] = [];
let missing = 0;
let nextId = 1;
let nameIdx = Math.floor(Math.random() * NAMES.length);
let arrivalT = 25;
let hoverX = -1;
let hoverY = -1;

interface Bubble { x: number; y: number; r: number; vy: number; wob: number; life: number }
interface Note { x: number; y: number; ch: string; life: number; vx: number }
interface Heart { x: number; y: number; life: number }
interface Bone { x: number; y: number; vy: number; rot: number; spin: number; len: number; life: number }
interface Ripple { x: number; t: number }
interface Mote { x: number; y: number; r: number; ph: number }
const bubbles: Bubble[] = [];
const notes: Note[] = [];
const hearts: Heart[] = [];
const bones: Bone[] = [];
const ripples: Ripple[] = [];
let motes: Mote[] = [];

const shark: Shark = {
  x: 0, y: 0, vx: 0, vy: 0, face: 1, faceTarget: 1, state: 'patrol', t: 0, targetId: null,
  tx: 0, ty: 0, retarget: 0, phase: 0, mouth: 0, whistle: 0, noteT: 1, say: '', sayT: 0,
};

const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const comfortOf = (f: Fish): number => Math.min(1, f.age / COMFORT_MS);
const swimTop = (): number => L.surfaceY + 40 * L.S;
const swimBottom = (): number => L.sandY - 40 * L.S;

function layout(): void {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const S = Math.min(1.35, Math.max(0.5, Math.min(W, H * 1.2) / 900));
  const old = L;
  L = { W, H, S, surfaceY: Math.round(H * 0.08), sandY: Math.round(H * 0.84) };
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  backdrop = paintBackdrop(L, dpr);
  backWeeds = growWeeds(L, false);
  frontWeeds = growWeeds(L, true);
  motes = Array.from({ length: Math.round((W * H) / 18000) }, () => ({
    x: Math.random() * W,
    y: rand(L.surfaceY, L.sandY),
    r: rand(0.6, 2),
    ph: Math.random() * 6,
  }));
  // Keep everyone in proportion after a resize.
  const sx = W / old.W;
  const sy = H / old.H;
  for (const f of fish) {
    f.x *= sx; f.y *= sy; f.tx *= sx; f.ty *= sy;
  }
  shark.x *= sx; shark.y *= sy;
}

function makeFish(age: number, x?: number, name?: string, pal?: number, size?: number): Fish {
  const p = pal ?? Math.floor(Math.random() * PALETTES.length);
  const n = name ?? NAMES[nameIdx++ % NAMES.length]!;
  const dropping = x !== undefined;
  const px = x ?? rand(L.W * 0.1, L.W * 0.9);
  const py = dropping ? L.surfaceY - 10 : rand(swimTop(), swimBottom());
  return {
    id: nextId++, name: n, pal: p, size: size ?? rand(0.85, 1.15),
    spots: Array.from({ length: 3 }, () => [rand(-0.2, 0.25), rand(-0.45, 0.1), rand(0.06, 0.11)] as [number, number, number]),
    x: px, y: py, vx: 0, vy: dropping ? 160 * L.S : 0, tx: px, ty: py, retarget: 0,
    age, phase: Math.random() * 6, face: Math.random() < 0.5 ? -1 : 1, dropping, heartT: rand(1, 3), scared: 0,
  };
}

function dropFish(x: number): void {
  if (fish.length >= MAX_FISH) {
    say('Bit crowded. Not that I’m counting.');
    return;
  }
  const f = makeFish(0, Math.min(L.W - 30, Math.max(30, x)));
  fish.push(f);
  ripples.push({ x: f.x, t: 0 });
  for (let i = 0; i < 8; i++) bubble(f.x + rand(-15, 15), L.surfaceY + rand(10, 40), rand(2, 5));
  save();
  renderRoster();
}

function bubble(x: number, y: number, r: number): void {
  if (bubbles.length > 220) return;
  bubbles.push({ x, y, r: r * L.S, vy: rand(30, 60) * L.S, wob: Math.random() * 6, life: 1 });
}

function say(text: string, secs = 3.6): void {
  shark.say = text;
  shark.sayT = secs;
}

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)]!;
}

// ---------- persistence ----------

interface Saved { fish: { name: string; pal: number; size: number; age: number }[]; missing: number; savedAt: number }

function save(): void {
  if (POSTER) return;
  try {
    const data: Saved = {
      fish: fish.map((f) => ({ name: f.name, pal: f.pal, size: f.size, age: f.age })),
      missing,
      savedAt: Date.now(),
    };
    localStorage.setItem(STORE, JSON.stringify(data));
  } catch {
    /* private mode: the tank simply forgets */
  }
}

function load(): boolean {
  let data: Saved | null = null;
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) data = JSON.parse(raw) as Saved;
  } catch {
    data = null;
  }
  if (!data || !Array.isArray(data.fish)) return false;
  const away = Math.max(0, Date.now() - (data.savedAt || Date.now())) * SPEED;
  missing = Number(data.missing) || 0;
  let goneWhileAway = 0;
  for (const s of data.fish) {
    const age = (Number(s.age) || 0) + away;
    if (age >= COMFORT_MS + 20_000) {
      goneWhileAway++;
      continue;
    }
    fish.push(makeFish(age, undefined, String(s.name), Number(s.pal) || 0, Number(s.size) || 1));
  }
  missing += goneWhileAway;
  if (goneWhileAway > 0) {
    setTimeout(
      () => say(goneWhileAway === 1 ? 'Oh, you’re back. Nothing happened.' : `Welcome back. Everyone’s… around. Somewhere.`, 5),
      1200,
    );
  }
  return true;
}

function seed(): void {
  // A fresh tank: some fish have been here a while, so the first one settles in within a minute.
  for (const age of [262, 195, 120, 55, 5]) fish.push(makeFish(age * 1000));
}

// ---------- simulation ----------

function pickTarget(f: Fish): void {
  const c = comfortOf(f);
  let best = { x: f.x, y: f.y, score: -Infinity };
  for (let i = 0; i < 5; i++) {
    const range = c > 0.7 ? 160 * L.S : L.W;
    const x = Math.min(L.W - 30, Math.max(30, f.x + rand(-range, range)));
    const y = rand(swimTop(), swimBottom());
    const fromShark = Math.hypot(x - shark.x, y - shark.y);
    const score = fromShark * (1 - c) + Math.random() * 200;
    if (score > best.score) best = { x, y, score };
  }
  f.tx = best.x;
  f.ty = best.y;
  f.retarget = rand(3, 8);
}

function updateFish(f: Fish, dt: number): void {
  f.age += dt * 1000 * SPEED;
  const c = comfortOf(f);
  const S = L.S;
  if (f.dropping) {
    f.vy += (40 * S - f.vy) * Math.min(1, dt * 2);
    f.vx *= 0.95;
    if (f.y > swimTop() + 30 * S) {
      f.dropping = false;
      pickTarget(f);
    }
  } else {
    f.retarget -= dt;
    if (f.retarget <= 0 || Math.hypot(f.tx - f.x, f.ty - f.y) < 14 * S) pickTarget(f);
    const maxSp = (80 - 52 * c) * S;
    const dx = f.tx - f.x;
    const dy = f.ty - f.y;
    const d = Math.hypot(dx, dy) || 1;
    let wx = (dx / d) * maxSp;
    let wy = (dy / d) * maxSp * 0.6;
    // Fear of the shark fades as they settle in.
    const sdx = f.x - shark.x;
    const sdy = f.y - shark.y;
    const sd = Math.hypot(sdx, sdy) || 1;
    const fearR = (320 - 280 * c) * S;
    let scared = 0;
    if (sd < fearR && c < 1) {
      scared = 1 - sd / fearR;
      wx += (sdx / sd) * scared * 170 * S;
      wy += (sdy / sd) * scared * 120 * S;
    }
    f.scared += (scared - f.scared) * Math.min(1, dt * 3);
    for (const o of fish) {
      if (o === f) continue;
      const ox = f.x - o.x;
      const oy = f.y - o.y;
      const od = Math.hypot(ox, oy);
      const min = fishLen(f, S) * 0.9;
      if (od > 0 && od < min) {
        wx += (ox / od) * (min - od) * 3;
        wy += (oy / od) * (min - od) * 3;
      }
    }
    const k = Math.min(1, dt * (1.4 + scared * 3));
    f.vx += (wx - f.vx) * k;
    f.vy += (wy - f.vy) * k;
  }
  f.x += f.vx * dt;
  f.y += f.vy * dt;
  const margin = fishLen(f, S) * 0.6;
  if (f.x < margin) { f.x = margin; f.vx = Math.abs(f.vx); }
  if (f.x > L.W - margin) { f.x = L.W - margin; f.vx = -Math.abs(f.vx); }
  if (!f.dropping) f.y = Math.min(swimBottom(), Math.max(swimTop(), f.y));
  if (Math.abs(f.vx) > 6) f.face += (Math.sign(f.vx) - f.face) * Math.min(1, dt * 5);
  f.phase += dt * (5 + Math.hypot(f.vx, f.vy) * 0.08 / S);
  if (Math.random() < dt * 0.15) bubble(f.x + f.face * fishLen(f, S) * 0.5, f.y - 4, rand(1.5, 3));
  if (c >= 0.6) {
    f.heartT -= dt;
    if (f.heartT <= 0) {
      f.heartT = c >= 1 ? rand(0.8, 1.6) : rand(3, 6);
      hearts.push({ x: f.x + f.face * fishLen(f, S) * 0.2, y: f.y - fishLen(f, S) * 0.35, life: 1 });
    }
  }
}

function steerShark(tx: number, ty: number, speed: number, dt: number, rate = 1.2): void {
  const dx = tx - shark.x;
  const dy = ty - shark.y;
  const d = Math.hypot(dx, dy) || 1;
  const sp = Math.min(speed, d * 1.5);
  shark.vx += ((dx / d) * sp - shark.vx) * Math.min(1, dt * rate);
  shark.vy += ((dy / d) * sp * 0.7 - shark.vy) * Math.min(1, dt * rate);
}

function mouthPos(): [number, number] {
  const len = sharkLen(L.S);
  return [shark.x + shark.face * len * 0.44, shark.y + len * 0.34 * 0.12];
}

function eat(f: Fish): void {
  fish = fish.filter((o) => o !== f);
  missing++;
  music.ding();
  const [mx, my] = mouthPos();
  for (let i = 0; i < 16; i++) bubble(mx + rand(-20, 20), my + rand(-20, 20), rand(2, 6));
  if (bones.length > 8) bones.shift();
  bones.push({ x: mx, y: my, vy: 0, rot: rand(-0.5, 0.5), spin: rand(-1, 1), len: fishLen(f, L.S) * 0.9, life: 60 });
  shark.state = 'innocent';
  shark.t = 0;
  shark.targetId = null;
  shark.vx *= 0.2;
  shark.vy *= 0.2;
  save();
  renderRoster();
}

function updateShark(dt: number): void {
  const S = L.S;
  const len = sharkLen(S);
  shark.t += dt;
  shark.retarget -= dt;
  const minY = swimTop() + len * 0.25;
  const maxY = swimBottom() - len * 0.15;

  if (shark.state === 'patrol') {
    if (shark.retarget <= 0 || Math.hypot(shark.tx - shark.x, shark.ty - shark.y) < 30 * S) {
      shark.tx = rand(len * 0.6, L.W - len * 0.6);
      shark.ty = rand(minY, maxY);
      shark.retarget = rand(6, 14);
    }
    steerShark(shark.tx, shark.ty, 34 * S, dt, 0.6);
    if (Math.abs(shark.vx) > 4) shark.faceTarget = Math.sign(shark.vx);
    const ready = fish.filter((f) => !f.dropping && comfortOf(f) >= 1).sort((a, b) => b.age - a.age)[0];
    if (ready && shark.t > 2) {
      shark.state = 'sidle';
      shark.t = 0;
      shark.targetId = ready.id;
    }
  } else if (shark.state === 'sidle') {
    const f = fish.find((o) => o.id === shark.targetId);
    if (!f) {
      shark.state = 'patrol';
      shark.t = 0;
    } else {
      // Back up towards it, tail first, looking at the ceiling. Totally casual.
      const side = Math.sign(shark.x - f.x) || 1;
      const ax = f.x + side * len * 0.62;
      const ay = f.y - len * 0.04;
      shark.faceTarget = side;
      steerShark(ax, ay, Math.min(230, 70 + shark.t * 16) * S, dt, 1.6);
      if (shark.whistle <= 0 && Math.random() < dt * 0.9) shark.whistle = rand(0.6, 1.4);
      if (Math.hypot(ax - shark.x, ay - shark.y) < 22 * S || shark.t > 12) {
        shark.state = 'lunge';
        shark.t = 0;
        shark.faceTarget = -side;
        shark.whistle = 0;
      }
    }
  } else if (shark.state === 'lunge') {
    const f = fish.find((o) => o.id === shark.targetId);
    shark.mouth = Math.min(1, shark.mouth + dt * 7);
    if (!f) {
      shark.state = 'innocent';
      shark.t = 0;
    } else {
      f.vx *= 0.8;
      f.vy *= 0.8;
      if (shark.t > 0.18) {
        const [mx, my] = mouthPos();
        const dx = f.x - mx;
        const dy = f.y - my;
        const d = Math.hypot(dx, dy) || 1;
        shark.vx = (dx / d) * 520 * S;
        shark.vy = (dy / d) * 520 * S;
        if (d < fishLen(f, S) * 0.5 || shark.t > 1.1) eat(f);
      } else {
        shark.vx *= 0.8;
        shark.vy *= 0.8;
      }
    }
  } else {
    // innocent
    shark.vx *= Math.pow(0.4, dt);
    shark.vy *= Math.pow(0.4, dt);
    if (shark.t > 1.6 && shark.t - dt <= 1.6) {
      const [mx, my] = mouthPos();
      for (let i = 0; i < 3; i++) bubble(mx, my - 6, rand(5, 9));
    }
    if (shark.t > 2 && shark.t - dt <= 2) say(pick(AFTER_MEAL));
    if (shark.t > 2.5 && shark.whistle <= 0 && Math.random() < dt * 0.6) shark.whistle = rand(0.8, 1.5);
    if (shark.t > 8) {
      shark.state = 'patrol';
      shark.t = 0;
      shark.retarget = 0;
    }
  }

  if (shark.state !== 'lunge') shark.mouth = Math.max(0, shark.mouth - dt * 4);
  if (shark.state === 'patrol' && shark.whistle <= 0 && Math.random() < dt * 0.12) shark.whistle = rand(0.8, 1.6);
  if (shark.whistle > 0) {
    shark.whistle -= dt;
    shark.noteT -= dt;
    if (shark.noteT <= 0) {
      shark.noteT = 0.4;
      const [mx, my] = mouthPos();
      notes.push({ x: mx + shark.face * 8, y: my - 10, ch: pick(['♪', '♫', '♩']), life: 1, vx: shark.face * rand(10, 25) });
    }
  }
  shark.sayT -= dt;

  shark.x += shark.vx * dt;
  shark.y += shark.vy * dt;
  shark.x = Math.min(L.W - len * 0.3, Math.max(len * 0.3, shark.x));
  shark.y = Math.min(maxY + 20 * S, Math.max(minY - 20 * S, shark.y));
  const rate = shark.state === 'lunge' ? 16 : 2.2;
  shark.face += (shark.faceTarget - shark.face) * Math.min(1, dt * rate);
  shark.phase += dt * (2.2 + Math.hypot(shark.vx, shark.vy) * 0.03 / S);
}

function updateParticles(dt: number, t: number): void {
  // Air stone.
  if (Math.random() < dt * 7) bubble(L.W * 0.4 + rand(-4, 4), sandTop(L.W * 0.4, L) - 2, rand(1.5, 4.5));
  for (const b of bubbles) {
    b.y -= b.vy * dt;
    b.x += Math.sin(t * 3 + b.wob) * 12 * dt;
    if (b.y < L.surfaceY + 4) b.life = 0;
  }
  for (const n of notes) {
    n.life -= dt * 0.6;
    n.y -= 22 * L.S * dt;
    n.x += n.vx * dt;
  }
  for (const h of hearts) {
    h.life -= dt * 0.5;
    h.y -= 16 * L.S * dt;
  }
  for (const b of bones) {
    const floor = sandTop(b.x, L) + 4 * L.S;
    if (b.y < floor) {
      b.vy = Math.min(b.vy + 40 * L.S * dt, 35 * L.S);
      b.y = Math.min(floor, b.y + b.vy * dt);
      b.rot += b.spin * dt;
    }
    b.life -= dt;
  }
  for (const r of ripples) r.t += dt;
  filterInPlace(bubbles, (b) => b.life > 0);
  filterInPlace(notes, (n) => n.life > 0);
  filterInPlace(hearts, (h) => h.life > 0);
  filterInPlace(bones, (b) => b.life > 0);
  filterInPlace(ripples, (r) => r.t < 1.4);
}

function filterInPlace<T>(arr: T[], keep: (v: T) => boolean): void {
  let j = 0;
  for (const v of arr) if (keep(v)) arr[j++] = v;
  arr.length = j;
}

// ---------- drawing ----------

function drawBubbles(): void {
  ctx.lineWidth = 1.2;
  for (const b of bubbles) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpeech(): void {
  if (shark.sayT <= 0 || !shark.say) return;
  const S = L.S;
  const len = sharkLen(S);
  const size = Math.max(15, Math.round(20 * S));
  ctx.font = `600 ${size}px "Klee One", "Comic Sans MS", cursive`;
  const w = ctx.measureText(shark.say).width + size * 1.4;
  const h = size * 2;
  let x = shark.x - w / 2 + shark.face * len * 0.15;
  let y = shark.y - len * 0.34 * 1.2 - h - 18 * S;
  x = Math.min(L.W - w - 10, Math.max(10, x));
  y = Math.max(L.surfaceY + 8, y);
  const tipX = Math.min(x + w - 20, Math.max(x + 20, shark.x + shark.face * len * 0.3));
  ctx.globalAlpha = Math.min(1, shark.sayT * 3);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.moveTo(tipX - 9, y + h - 1);
  ctx.lineTo(tipX + 2, y + h + 14 * S);
  ctx.lineTo(tipX + 9, y + h - 1);
  ctx.fillStyle = '#fdf8ec';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#fdf8ec';
  ctx.fillRect(tipX - 8, y + h - 3, 16, 4);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shark.say, x + w / 2, y + h / 2 + 1);
  ctx.globalAlpha = 1;
}

function hoveredFish(): Fish | null {
  if (hoverX < 0) return null;
  let best: Fish | null = null;
  let bestD = Infinity;
  for (const f of fish) {
    const d = Math.hypot(f.x - hoverX, f.y - hoverY);
    if (d < fishLen(f, L.S) * 0.7 && d < bestD) {
      best = f;
      bestD = d;
    }
  }
  return best;
}

function drawTag(f: Fish): void {
  const S = L.S;
  const size = Math.max(13, Math.round(15 * S));
  ctx.font = `600 ${size}px "Klee One", cursive`;
  const text = `${f.name} · ${fmt(f.age)}`;
  const w = ctx.measureText(text).width + 16;
  const x = Math.min(L.W - w - 6, Math.max(6, f.x - w / 2));
  const y = f.y - fishLen(f, S) * 0.65 - size - 10;
  ctx.fillStyle = 'rgba(253,248,236,0.92)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, size + 10, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 8, y + (size + 10) / 2 + 1);
}

function draw(t: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (backdrop) ctx.drawImage(backdrop, 0, 0, L.W, L.H);
  drawLightRays(ctx, L, t);
  drawWeeds(ctx, backWeeds, L, t, 0.82);

  ctx.fillStyle = 'rgba(255,255,240,0.5)';
  for (const m of motes) {
    const y = m.y + Math.sin(t * 0.3 + m.ph) * 8;
    const x = (m.x + t * 4 * L.S) % L.W;
    ctx.globalAlpha = 0.4 + 0.3 * Math.sin(t + m.ph);
    ctx.beginPath();
    ctx.arc(x, y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const b of bones) drawBone(ctx, b.x, b.y, b.rot, b.len, Math.min(1, b.life / 4));
  for (const f of fish) drawFish(ctx, f, comfortOf(f), L.S, shark);
  drawShark(ctx, shark, L.S, t);
  drawBubbles();
  for (const h of hearts) drawHeart(ctx, h.x, h.y, 6 * L.S + (1 - h.life) * 3, Math.min(1, h.life * 1.5));
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const n of notes) {
    ctx.globalAlpha = Math.min(1, n.life * 1.5);
    ctx.font = `${Math.round(22 * L.S)}px serif`;
    ctx.fillText(n.ch, n.x + Math.sin(n.life * 8) * 4, n.y);
  }
  ctx.globalAlpha = 1;
  drawWeeds(ctx, frontWeeds, L, t + 1.5, 1);

  for (const r of ripples) {
    ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - r.t / 1.4)})`;
    ctx.lineWidth = 2;
    for (const k of [1, 0.6]) {
      ctx.beginPath();
      ctx.ellipse(r.x, L.surfaceY, (10 + r.t * 70 * k) * L.S, (3 + r.t * 8 * k) * L.S, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  drawSurface(ctx, L, t);
  drawVignette(ctx, L, grainPattern);
  const h = hoveredFish();
  if (h) drawTag(h);
  drawSpeech();
}

// ---------- roster ----------

function fmt(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function mood(c: number): string {
  if (c >= 1) return 'comfortable';
  if (c >= 0.8) return 'nearly comfy';
  if (c >= 0.6) return 'relaxing';
  if (c >= 0.25) return 'settling in';
  return 'nervous';
}

const rows = new Map<number, { li: HTMLLIElement; bar: HTMLElement; meta: HTMLElement }>();

function renderRoster(): void {
  const sorted = [...fish].sort((a, b) => b.age - a.age);
  const alive = new Set(sorted.map((f) => f.id));
  for (const [id, row] of rows) {
    if (!alive.has(id)) {
      row.li.remove();
      rows.delete(id);
    }
  }
  for (const f of sorted) {
    let row = rows.get(f.id);
    if (!row) {
      const li = document.createElement('li');
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = PALETTES[f.pal % PALETTES.length]!.body;
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = f.name;
      const meta = document.createElement('span');
      meta.className = 'meta';
      const track = document.createElement('span');
      track.className = 'track';
      const bar = document.createElement('span');
      bar.className = 'bar';
      track.append(bar);
      li.append(sw, name, meta, track);
      row = { li, bar, meta };
      rows.set(f.id, row);
    }
    const c = comfortOf(f);
    row.bar.style.width = `${(c * 100).toFixed(1)}%`;
    row.li.classList.toggle('comfy', c >= 1);
    row.meta.textContent = `${mood(c)} · ${fmt(f.age)}`;
    rosterEl.append(row.li);
  }
  if (sorted.length === 0) rosterEl.innerHTML = '<li class="empty">The tank is very peaceful.</li>';
  else rosterEl.querySelector('.empty')?.remove();
  missingEl.textContent = missing === 0 ? 'Nobody missing. Yet.' : `Mysteriously missing: ${missing}`;
}

// ---------- input ----------

canvas.addEventListener('pointerdown', (e) => {
  const len = sharkLen(L.S);
  if (Math.abs(e.clientX - shark.x) < len * 0.45 && Math.abs(e.clientY - shark.y) < len * 0.2) {
    say(pick(POKED));
    shark.whistle = 1.2;
    return;
  }
  hoverX = e.clientX;
  hoverY = e.clientY;
  if (hoveredFish()) return;
  if (e.clientY > L.sandY) return;
  dropFish(e.clientX);
});
canvas.addEventListener('pointermove', (e) => {
  hoverX = e.clientX;
  hoverY = e.clientY;
});
canvas.addEventListener('pointerleave', () => {
  hoverX = -1;
});
addBtn.addEventListener('click', () => dropFish(rand(L.W * 0.15, L.W * 0.85)));
window.addEventListener('resize', layout);
window.addEventListener('pagehide', save);

function setMusic(on: boolean): void {
  if (on) void music.start();
  else music.stop();
  musicBtn.setAttribute('aria-pressed', String(on));
  musicBtn.textContent = on ? '♫ Music on' : '♪ Music off';
  try {
    localStorage.setItem(MUSIC_PREF, on ? '1' : '0');
  } catch {
    /* ignore */
  }
}
musicBtn.addEventListener('click', () => setMusic(!music.playing));
// Browsers only allow sound after a gesture, so a returning listener resumes on their first tap.
try {
  if (localStorage.getItem(MUSIC_PREF) === '1') {
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target !== musicBtn && !music.playing) setMusic(true);
      },
      { once: true },
    );
  }
} catch {
  /* ignore */
}

// ---------- start ----------

layout();
shark.x = L.W * 0.62;
shark.y = (swimTop() + swimBottom()) / 2;
shark.tx = shark.x;
shark.ty = shark.y;
if (POSTER) {
  for (const age of [285, 250, 230, 200, 160, 120, 80, 40, 10]) fish.push(makeFish(age * 1000));
  missing = 3;
  say('Hm? What fish?', 999);
} else if (!load() || fish.length === 0) {
  if (fish.length === 0) seed();
}
renderRoster();
setInterval(renderRoster, 500);
setInterval(save, 3000);

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  for (const f of fish) updateFish(f, dt);
  updateShark(dt);
  updateParticles(dt, t);
  arrivalT -= dt;
  if (arrivalT <= 0) {
    arrivalT = rand(35, 60);
    if (fish.length < 4) dropFish(rand(L.W * 0.15, L.W * 0.85));
  }
  draw(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
