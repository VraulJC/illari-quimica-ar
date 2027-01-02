import { Painter, shade } from './pixels';
import { EDGE, FRONT, type Room, type Scene, type Thing, TILE, WALL } from './world';

export const INK = '#2a2140';
const WOOD = '#b9793f';
const METAL = '#aab6c6';
const GLASS = '#dff1f6';
const LEAF = '#4f9f54';

// ---------- Suelo y paredes ----------

interface Theme { floor: [string, string]; wall: string; band: string; cap: string }
const THEMES: Record<Room['floor'], Theme> = {
  madera: { floor: ['#d9a566', '#cf9858'], wall: '#f1dfba', band: '#3f8f94', cap: '#2f4f86' },
  losa: { floor: ['#c9dbe2', '#bcd0d9'], wall: '#9fd0d8', band: '#2f6fa8', cap: '#2f4f86' },
  laboratorio: { floor: ['#e8eef2', '#d3e2e8'], wall: '#cfe6dc', band: '#4b9a86', cap: '#2f4f86' },
};

/** Lo que el exterior sigue más allá del borde de la escena. */
export const AROUND = 64;
export const GRASS = '#86c46b';
const GRASS_DARK = '#5f9f56';

function drawOutside(p: Painter, inner: number, tall: number, place: NonNullable<Scene['outside']>): void {
  const [w, h] = [inner + AROUND * 2, tall + AROUND * 2];
  const paths = place.paths.map((r) => ({ ...r, x: r.w === inner ? 0 : r.x + AROUND, y: r.y + AROUND, w: r.w === inner ? w : r.w }));
  const road = { x: 0, y: place.road.y + AROUND, w, h: place.road.h };
  const crossings = place.crossings.map((x) => x + AROUND);
  p.rect(0, 0, w, h, GRASS);
  // Matas de pasto, siempre en el mismo sitio.
  for (let i = 0; i < (w * h) / 190; i++) {
    const x = (i * 97 + ((i * i) % 53)) % w;
    const y = (i * 61 + ((i * 7) % 29)) % h;
    p.rect(x, y, 1, 2, '#6fae5b').rect(x + 2, y, 1, 2, '#6fae5b').rect(x + 1, y + 1, 1, 2, i % 3 ? '#6fae5b' : '#a5d989');
  }
  for (const r of paths) {
    p.rect(r.x, r.y, r.w, r.h, '#ddd5c2');
    for (let x = Math.ceil(r.x / TILE) * TILE; x < r.x + r.w; x += TILE) p.rect(x, r.y, 1, r.h, '#c6bca6');
    for (let y = r.y + TILE; y < r.y + r.h; y += TILE) p.rect(r.x, y, r.w, 1, '#c6bca6');
    p.rect(r.x, r.y, r.w, 1, '#f1ebdd').rect(r.x, r.y + r.h - 1, r.w, 1, '#a89d87');
  }
  p.rect(road.x, road.y, road.w, road.h, '#5d6478').rect(road.x, road.y, road.w, 3, '#eee8da').rect(road.x, road.y + 3, road.w, 1, INK);
  p.rect(road.x, road.y + road.h - 3, road.w, 3, '#eee8da').rect(road.x, road.y + road.h - 4, road.w, 1, INK);
  for (let x = 4; x < w; x += 26) p.rect(x, road.y + road.h / 2 - 1, 14, 2, '#f6d76b');
  for (let i = 0; i < w / 9; i++) p.rect((i * 43) % w, road.y + 7 + ((i * 17) % 52), 2, 1, '#6c7388');
  for (const x of crossings) {
    p.rect(x, road.y + 5, 2 * TILE, road.h - 10, '#5d6478');
    for (let y = road.y + 7; y < road.y + road.h - 8; y += 9) p.rect(x, y, 2 * TILE, 5, '#f7f5ee');
  }
}

/** Auto de costado, hacia la derecha. */
export function carSprite(variant: number, right: boolean): HTMLCanvasElement {
  const key = `auto${variant}${right}`;
  let canvas = made.get(key);
  if (canvas) return canvas;
  const p = new Painter(46, 28);
  const color = ['#d9503f', '#f4f6fa', '#3f7fd0', '#f2b632'][variant % 4];
  const van = variant % 4 === 3;
  const roof = van ? 3 : 4;
  p.rect(van ? 3 : 10, roof, van ? 34 : 23, 10, color).rect(van ? 3 : 10, roof, van ? 34 : 23, 1, shade(color, -0.4));
  p.rect(2, 12, 42, 10, color).rect(2, 12, 42, 1, shade(color, -0.35)).rect(2, 19, 42, 3, shade(color, 0.25));
  const glass = '#9bd6ee';
  if (van) for (const x of [6, 15, 24]) p.rect(x, 6, 7, 6, INK).rect(x + 1, 7, 5, 4, glass);
  else p.rect(12, 6, 9, 6, INK).rect(13, 7, 7, 5, glass).rect(22, 6, 9, 6, INK).rect(23, 7, 7, 5, glass);
  if (van) p.rect(32, 6, 5, 7, INK).rect(33, 7, 4, 5, glass);
  p.rect(21, 14, 3, 1, INK).rect(42, 14, 2, 3, '#fff3b0').rect(2, 14, 2, 3, '#b3261e');
  for (const x of [7, 31]) p.rect(x, 18, 8, 8, INK).rect(x + 1, 17, 6, 10, INK).rect(x + 3, 20, 2, 4, '#cfd6e2').rect(x + 2, 21, 4, 2, '#cfd6e2');
  p.outline(INK);
  canvas = p.canvas;
  if (!right) {
    const turned = new Painter(p.w, p.h);
    turned.ctx.scale(-1, 1);
    turned.ctx.drawImage(canvas, -p.w, 0);
    canvas = turned.canvas;
  }
  made.set(key, canvas);
  return canvas;
}

/** Lo que no cambia de una escena: suelo, paredes y la sombra de las paredes. */
export function drawGround({ w, h, room, outside, walls, things }: Scene): HTMLCanvasElement {
  const around = outside ? AROUND : 0;
  const p = new Painter(w + around * 2, h + around * 2);
  const { floor } = room;
  if (outside) drawOutside(p, w, h, outside);
  p.ctx.translate(around, around);
  const { floor: [a, b], wall, band, cap } = THEMES[floor];
  // Fuera de la sala no se pinta su suelo.
  p.ctx.save();
  p.ctx.beginPath();
  p.ctx.rect(room.x, room.y, room.w, room.h);
  p.ctx.clip();
  for (let y = room.y; y < room.y + room.h; y += TILE) {
    for (let x = room.x; x < room.x + room.w; x += TILE) {
      const odd = Math.round((x - room.x) / TILE + (y - room.y) / TILE) % 2;
      if (floor === 'madera') {
        p.rect(x, y, TILE, TILE, a);
        for (const line of [0, 8]) {
          p.rect(x, y + line, TILE, 1, shade(a, 0.14));
          p.rect(x + ((y + line) * 5 + x / 2) % TILE, y + line, 1, 8, shade(a, 0.14));
          p.rect(x + ((y + line) * 3 + 4) % 11, y + line + 4, 4, 1, b);
        }
      } else {
        p.rect(x, y, TILE, TILE, odd ? a : b);
        p.rect(x, y, TILE, 1, shade(odd ? a : b, -0.35)).rect(x, y, 1, TILE, shade(odd ? a : b, -0.35));
        p.rect(x + TILE - 3, y + TILE - 3, 1, 1, shade(b, 0.12));
      }
    }
  }
  p.ctx.restore();
  // Sombra que la pared deja en el suelo.
  for (const r of walls) p.rect(r.x, r.y + r.h, r.w, 4, shade(b, 0.3)).rect(r.x, r.y + r.h + 4, r.w, 1, shade(b, 0.16));
  for (const r of walls) {
    p.rect(r.x, r.y, r.w, r.h, wall);
    for (let x = r.x + TILE * 2; x < r.x + r.w; x += TILE * 2) p.rect(x, r.y + EDGE, 1, r.h - EDGE, shade(wall, 0.1));
    p.rect(r.x, r.y + 33, r.w, r.h - 33, shade(wall, 0.1)).rect(r.x, r.y + 32, r.w, 2, band);
    p.rect(r.x, r.y + r.h - 4, r.w, 4, band).rect(r.x, r.y + r.h - 1, r.w, 1, INK);
    p.rect(r.x, r.y, r.w, EDGE, cap).rect(r.x, r.y, r.w, 1, shade(cap, -0.3)).rect(r.x, r.y + EDGE - 1, r.w, 1, INK);
    if (r.x > 0) p.rect(r.x, r.y, 1, r.h, INK);
    if (r.x + r.w < w) p.rect(r.x + r.w - 1, r.y, 1, r.h, INK);
  }
  // Bordes y, si se ve desde afuera, la fachada.
  const bottom = room.y + room.h;
  p.rect(room.x, room.y, EDGE, room.h, cap).rect(room.x + EDGE - 1, room.y, 1, room.h, INK).rect(room.x + room.w - EDGE, room.y, EDGE, room.h, cap).rect(room.x + room.w - EDGE, room.y, 1, room.h, INK);
  let from = room.x;
  for (const gap of [...room.gaps, { x: room.x + room.w, w: 0 }]) {
    const long = gap.x - from;
    p.rect(from, bottom - EDGE, long, EDGE, cap).rect(from, bottom - EDGE, long, 1, INK);
    if (outside) {
      p.rect(from, bottom, long, FRONT, '#d98b5f').rect(from, bottom, long, 1, INK).rect(from, bottom + FRONT - 3, long, 3, '#8f5a4a').rect(from, bottom + FRONT, long, 3, 'rgb(38 28 78 / .25)');
      for (let y = 1; y < FRONT - 3; y += 4) for (let x = from + (y % 8 === 1 ? 2 : 7); x < gap.x - 4; x += 10) p.rect(x, bottom + y + 1, 7, 2, '#e5a077');
      for (let x = from + 14; x < gap.x - 30; x += 46) p.rect(x, bottom + 3, 20, 9, INK).rect(x + 1, bottom + 4, 18, 7, '#8fd0ee').rect(x + 3, bottom + 5, 5, 2, '#e6f7ff').rect(x + 9, bottom + 4, 1, 7, '#f4f6fa');
      p.rect(from, bottom - EDGE, 1, FRONT + EDGE, INK).rect(gap.x - 1, bottom - EDGE, 1, FRONT + EDGE, INK);
    }
    if (gap.w && outside) {
      p.rect(gap.x, bottom - EDGE, gap.w, FRONT + EDGE, '#cfc7b4');
      p.block(gap.x + 4, bottom + 2, gap.w - 8, 10, '#3f8f94');
    }
    from = gap.x + gap.w;
  }
  for (const thing of things) {
    if (thing.kind === 'salida') {
      p.rect(thing.x, h - EDGE, thing.w, EDGE, shade(b, 0.2)).rect(thing.x - 1, h - EDGE, 1, EDGE, INK).rect(thing.x + thing.w, h - EDGE, 1, EDGE, INK);
      // Felpudo con una flecha hacia afuera.
      p.block(thing.x + 2, h - 16, thing.w - 4, 11, '#d9503f');
      for (let i = 0; i < 4; i++) p.rect(thing.x + 12 + i, h - 13 + i, 8 - 2 * i, 1, '#fff3d6');
    }
    if (thing.kind === 'alfombra') {
      const { x, y, w: rw, h: rh } = thing;
      p.rect(x, y, rw, rh, '#2f6fa8').rect(x + 2, y + 2, rw - 4, rh - 4, '#f1dfba').rect(x + 4, y + 4, rw - 8, rh - 8, '#4b93c4');
      for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) p.rect(x + 13 + i * 18, y + 12 + j * 18, 3, 3, '#8cc3de');
    }
    // Sombra de los muebles: cae abajo a la derecha.
    if (thing.kind === 'arbol') p.rect(thing.x + 5, thing.y + 2, 26, 6, GRASS_DARK).rect(thing.x + 8, thing.y + 1, 20, 8, GRASS_DARK);
    else if (thing.kind === 'arbusto' || thing.kind === 'farol') p.rect(thing.x + 2, thing.y + thing.h - 2, thing.w, 3, 'rgb(38 28 78 / .25)');
    else if (thing.solid && thing.kind !== 'valla') p.rect(thing.x + 2, thing.y + thing.h - 2, thing.w + 1, 4, shade(b, 0.3));
  }
  return p.canvas;
}

// ---------- Instrumentos pequeños ----------

function beaker(p: Painter, x: number, y: number, color: string): void {
  p.rect(x, y - 9, 8, 9, GLASS).rect(x + 1, y - 6, 6, 5, color).rect(x + 1, y - 6, 6, 1, shade(color, -0.35)).rect(x + 1, y - 9, 1, 8, '#fff');
}
function flask(p: Painter, x: number, y: number, color: string): void {
  p.rect(x + 3, y - 11, 3, 4, GLASS).rect(x + 2, y - 12, 5, 1, '#fff').rect(x + 2, y - 7, 5, 2, GLASS).rect(x + 1, y - 5, 7, 2, color).rect(x, y - 3, 9, 3, color)
    .rect(x + 1, y - 5, 7, 1, shade(color, -0.35)).rect(x + 1, y - 3, 1, 2, '#fff');
}
function tubes(p: Painter, x: number, y: number, colors: string[]): void {
  colors.forEach((c, i) => p.rect(x + 1 + i * 4, y - 11, 3, 10, GLASS).rect(x + 1 + i * 4, y - 7, 3, 6, c));
  p.rect(x, y - 5, colors.length * 4 + 1, 2, WOOD).rect(x, y - 1, colors.length * 4 + 1, 1, shade(WOOD, 0.3));
}
function burner(p: Painter, x: number, y: number): void {
  p.rect(x + 1, y - 2, 6, 2, '#4a5568').rect(x + 3, y - 8, 2, 6, METAL).rect(x + 2, y - 12, 4, 4, '#3f8fe0').rect(x + 3, y - 14, 2, 4, '#9fd4ff');
}
/** Mechero con la llama de un color. */
function torch(p: Painter, x: number, y: number, color: string): void {
  p.rect(x + 1, y - 2, 7, 2, '#4a5568').rect(x + 3, y - 9, 3, 7, METAL).rect(x + 2, y - 15, 5, 6, color).rect(x + 3, y - 19, 3, 5, color).rect(x + 4, y - 12, 1, 3, '#fff6d8');
}
/** Tira de papel con colores. */
function strip(p: Painter, x: number, y: number): void {
  p.block(x, y - 22, 9, 22, '#fffdf4').rect(x + 2, y - 7, 5, 2, '#1f4fc4').rect(x + 2, y - 12, 5, 2, '#d3273a').rect(x + 2, y - 17, 5, 2, '#f0b400');
}
/** Equipo de destilación. */
function still(p: Painter, x: number, y: number): void {
  p.rect(x + 3, y - 6, 3, 6, METAL).rect(x + 3, y - 9, 3, 3, '#3f8fe0').rect(x, y - 17, 9, 7, GLASS).rect(x + 1, y - 14, 7, 4, '#d3273a').rect(x + 3, y - 23, 3, 6, GLASS).rect(x + 4, y - 27, 1, 6, '#c8281e');
  for (let i = 0; i < 6; i++) p.rect(x + 6 + i * 4, y - 22 + i, 4, 3, i && i < 5 ? '#3f8fe0' : GLASS);
  p.rect(x + 28, y - 16, 2, 4, GLASS).rect(x + 27, y - 12, 5, 12, GLASS).rect(x + 27, y - 5, 5, 4, '#9cc9e0');
}
function funnel(p: Painter, x: number, y: number, color: string): void {
  p.rect(x, y - 16, 1, 16, '#4a5568').rect(x, y - 12, 4, 1, '#4a5568').rect(x - 1, y - 1, 5, 1, '#4a5568');
  p.rect(x + 3, y - 14, 9, 2, '#f7f3e6').rect(x + 4, y - 12, 7, 2, color).rect(x + 6, y - 10, 3, 2, GLASS).rect(x + 7, y - 8, 1, 2, GLASS);
  p.rect(x + 4, y - 6, 7, 6, GLASS).rect(x + 5, y - 4, 5, 3, '#9cc9e0');
}
function dish(p: Painter, x: number, y: number, color: string): void {
  p.rect(x, y - 2, 11, 2, '#e9f2f6').rect(x + 2, y - 4, 7, 2, color).rect(x + 4, y - 5, 3, 1, shade(color, -0.3));
}
function gasKit(p: Painter, x: number, y: number, color: string): void {
  p.rect(x + 2, y - 11, 4, 11, GLASS).rect(x + 2, y - 5, 4, 5, color).rect(x + 1, y - 13, 6, 2, '#c8662b');
  p.rect(x + 7, y - 13, 9, 1, '#c8662b').rect(x + 15, y - 13, 1, 8, '#c8662b').rect(x + 12, y - 8, 10, 8, GLASS).rect(x + 13, y - 6, 8, 5, '#8cc3e6');
}

/** Vaso de tecnopor con su termómetro. */
function cup(p: Painter, x: number, y: number, liquid: string, heat: string): void {
  p.block(x, y - 11, 14, 11, '#f4f4f0').rect(x + 3, y - 6, 8, 4, liquid);
  p.rect(x + 8, y - 20, 2, 15, '#fff').rect(x + 8, y - 14, 2, 9, heat);
}

/** Bureta invertida en un vaso, y tubo horizontal con su anillo blanco. */
function buret(p: Painter, x: number, y: number): void {
  beaker(p, x, y, '#8cc3e6');
  p.rect(x + 4, y - 23, 4, 20, GLASS).rect(x + 4, y - 14, 4, 11, '#8cc3e6').rect(x + 5, y - 25, 2, 2, METAL);
}
function tunnel(p: Painter, x: number, y: number): void {
  p.rect(x + 5, y - 9, 2, 9, METAL).rect(x + 25, y - 9, 2, 9, METAL).rect(x, y - 14, 32, 6, GLASS);
  p.rect(x - 2, y - 14, 4, 6, '#fff').rect(x + 30, y - 14, 4, 6, '#fff').rect(x + 18, y - 14, 3, 6, '#ffffff');
}

function stopwatch(p: Painter, x: number, y: number): void {
  p.rect(x + 4, y - 13, 3, 2, '#eda033').rect(x + 2, y - 11, 7, 11, '#eda033').rect(x, y - 9, 11, 7, '#eda033').rect(x + 2, y - 9, 7, 7, '#fff').rect(x + 5, y - 8, 1, 4, '#d9503f').rect(x + 5, y - 5, 3, 1, '#d9503f');
}
/** Bureta en su soporte, sobre un matraz. */
function titrator(p: Painter, x: number, y: number, color: string): void {
  p.rect(x, y - 1, 9, 1, METAL).rect(x, y - 28, 1, 28, METAL).rect(x, y - 23, 7, 1, METAL);
  p.rect(x + 5, y - 28, 3, 14, GLASS).rect(x + 5, y - 25, 3, 11, '#e6f0f4').rect(x + 4, y - 14, 5, 1, '#eda033').rect(x + 6, y - 13, 1, 2, GLASS);
  p.rect(x + 5, y - 10, 3, 3, GLASS).rect(x + 4, y - 7, 5, 2, GLASS).rect(x + 3, y - 5, 7, 2, color).rect(x + 2, y - 3, 9, 3, color);
}
/** Pila: dos barras en un vaso azul, con su vaso de cerámica. */
function cell(p: Painter, x: number, y: number): void {
  p.rect(x, y - 14, 17, 14, GLASS).rect(x + 1, y - 10, 15, 9, '#4fa8dc').rect(x + 3, y - 20, 3, 17, '#c8703c').rect(x + 9, y - 13, 6, 11, '#d9b795').rect(x + 11, y - 20, 2, 8, '#c3cbd3');
  p.rect(x + 3, y - 22, 3, 2, '#d03328').rect(x + 11, y - 22, 2, 2, '#22252c');
}
/** Tubo en U con sus barras de grafito. */
function bent(p: Painter, x: number, y: number): void {
  p.rect(x + 7, y - 26, 1, 26, METAL).rect(x + 3, y - 1, 9, 1, METAL);
  p.rect(x, y - 19, 5, 15, GLASS).rect(x + 10, y - 19, 5, 15, GLASS).rect(x + 2, y - 6, 11, 4, '#e0c89a');
  p.rect(x + 1, y - 15, 3, 11, '#dbe9ee').rect(x + 11, y - 15, 3, 11, '#b8651e').rect(x + 2, y - 23, 1, 15, '#22252c').rect(x + 12, y - 23, 1, 15, '#22252c');
}
/** Voltímetro o fuente de poder. */
function device(p: Painter, x: number, y: number): void {
  p.block(x, y - 15, 15, 15, '#eda033').rect(x + 2, y - 13, 11, 6, '#d9f2d0').rect(x + 4, y - 11, 7, 2, '#23262e').rect(x + 3, y - 4, 2, 2, '#22252c').rect(x + 10, y - 4, 2, 2, '#d03328');
}
/** Balanza, piedra, esfera y probeta con agua. */
function weigher(p: Painter, x: number, y: number): void { p.block(x, y - 5, 18, 5, '#e6e9ee').rect(x + 2, y - 6, 14, 1, METAL).rect(x + 5, y - 4, 8, 2, '#c9f0c9'); }
function stone(p: Painter, x: number, y: number, color: string): void { p.rect(x + 1, y - 6, 5, 6, color).rect(x, y - 4, 8, 4, color).rect(x + 2, y - 6, 3, 1, shade(color, -0.3)); }
function marble(p: Painter, x: number, y: number): void { p.rect(x + 1, y - 7, 5, 7, '#3f7fd0').rect(x, y - 6, 7, 5, '#3f7fd0').rect(x + 2, y - 5, 2, 2, '#cfe3ff'); }
function tall(p: Painter, x: number, y: number, level: number): void { p.rect(x - 1, y - 2, 9, 2, '#3f7fd0').rect(x + 1, y - 24, 5, 22, GLASS).rect(x + 1, y - 2 - level, 5, level, '#9cc9e0'); }
/** Botella, con o sin tapa, y cuaderno abierto de pie. */
function jar(p: Painter, x: number, y: number, color: string, cap: boolean): void { p.rect(x, y - 11, 9, 11, GLASS).rect(x + 1, y - 5, 7, 4, color).rect(x + 3, y - 14, 3, 3, GLASS); if (cap) p.rect(x + 2, y - 16, 5, 3, '#1d5fa8'); }
function pad(p: Painter, x: number, y: number): void { p.rect(x, y - 14, 14, 14, '#1B2F6E').rect(x + 1, y - 13, 12, 12, '#fffdf4'); for (const line of [10, 7, 4]) p.rect(x + 3, y - line, 8, 1, '#95B3B8'); }
/** pHmetro de mano en su soporte. */
function meter(p: Painter, x: number, y: number): void {
  p.rect(x, y - 2, 9, 2, '#4a4f58').block(x + 2, y - 20, 5, 11, '#eda033').rect(x + 3, y - 18, 3, 3, '#c9f0c9').rect(x + 4, y - 9, 1, 7, GLASS);
}
/** Fiola, con su marca y su tapón. */
function volumetric(p: Painter, x: number, y: number, color: string): void {
  p.rect(x + 3, y - 17, 3, 2, '#3f7fd0').rect(x + 3, y - 15, 3, 8, GLASS).rect(x + 3, y - 11, 3, 4, color).rect(x + 2, y - 8, 5, 2, color).rect(x, y - 6, 9, 5, color).rect(x + 1, y - 1, 7, 1, color)
    .rect(x + 1, y - 5, 1, 3, '#fff').rect(x + 2, y - 12, 5, 1, '#fff');
}

/** Lo que hay sobre la mesa de cada experimento, por laboratorio. */
const ON_TABLE: Record<string, (p: Painter, x: number, y: number) => void> = {
  '00': (p, x, y) => { flask(p, x + 3, y, '#cfe4ee'); beaker(p, x + 17, y, '#cfe4ee'); tubes(p, x + 30, y, ['#cfe4ee', '#cfe4ee']); flask(p, x + 45, y, '#cfe4ee'); },
  '01': (p, x, y) => { beaker(p, x + 4, y, '#cfe4ee'); funnel(p, x + 18, y, '#f7f3e6'); flask(p, x + 34, y, '#cfe4ee'); beaker(p, x + 48, y, '#cfe4ee'); },
  '10': (p, x, y) => { beaker(p, x + 4, y, '#d8b777'); funnel(p, x + 20, y, '#d8b777'); dish(p, x + 42, y, '#fff'); },
  '11': (p, x, y) => { beaker(p, x + 6, y, '#8cc3e6'); burner(p, x + 25, y); dish(p, x + 23, y - 13, '#fff'); beaker(p, x + 45, y, '#8cc3e6'); },
  '12': (p, x, y) => { dish(p, x + 4, y, '#e9e2d0'); funnel(p, x + 21, y, '#d8b777'); flask(p, x + 44, y, '#c9e8b0'); },
  '13': (p, x, y) => { dish(p, x + 2, y, '#d8c9a4'); funnel(p, x + 17, y, '#d8b777'); burner(p, x + 34, y); flask(p, x + 46, y, '#8cc3e6'); },
  '20': (p, x, y) => { flask(p, x + 5, y, '#e6f0f4'); beaker(p, x + 24, y, '#f2c21a'); funnel(p, x + 42, y, '#f2c21a'); },
  '21': (p, x, y) => { flask(p, x + 5, y, '#4a9edb'); beaker(p, x + 24, y, '#3f8fe0'); funnel(p, x + 42, y, '#4a9edb'); },
  '22': (p, x, y) => { flask(p, x + 5, y, '#e6f0f4'); beaker(p, x + 24, y, '#f7f7f2'); funnel(p, x + 42, y, '#f7f7f2'); },
  '23': (p, x, y) => { funnel(p, x + 4, y, '#f2c21a'); tubes(p, x + 22, y, ['#f2c21a', '#dbe9ee', '#dbe9ee']); dish(p, x + 42, y, '#f2c21a'); },
  '30': (p, x, y) => { gasKit(p, x + 5, y, '#4a4f58'); flask(p, x + 42, y, '#dbe9ee'); },
  '31': (p, x, y) => { gasKit(p, x + 5, y, '#f3efe2'); flask(p, x + 42, y, '#ecd9a8'); },
  '32': (p, x, y) => { gasKit(p, x + 5, y, '#9aa4b2'); flask(p, x + 42, y, '#dbe9ee'); },
  '33': (p, x, y) => { burner(p, x + 4, y); gasKit(p, x + 14, y, '#f0e6e6'); p.block(x + 42, y - 6, 16, 6, '#8d98aa').rect(x + 45, y - 4, 10, 2, '#a8e6b0').rect(x + 44, y - 8, 12, 2, METAL); },
  '40': (p, x, y) => ['#d9503f', '#eda033', '#f0d24a', '#57ad57', '#3f7fd0', '#8457b8'].forEach((c, i) => beaker(p, x + 2 + i * 10, y, c)),
  '50': (p, x, y) => { flask(p, x + 4, y, '#dbe9ee'); cup(p, x + 24, y, '#8cc3e6', '#d9503f'); flask(p, x + 45, y, '#dbe9ee'); },
  '51': (p, x, y) => { dish(p, x + 4, y, '#fff'); cup(p, x + 24, y, '#a8d8f0', '#3f7fd0'); beaker(p, x + 46, y, '#8cc3e6'); },
  '52': (p, x, y) => { burner(p, x + 6, y); cup(p, x + 26, y, '#8cc3e6', '#d9503f'); dish(p, x + 44, y, '#9aa4b2'); },
  '53': (p, x, y) => { flask(p, x + 3, y, '#dbe9ee'); cup(p, x + 20, y, '#8cc3e6', '#d9503f'); flask(p, x + 37, y, '#dbe9ee'); beaker(p, x + 50, y, '#cfe4ee'); },
  '54': (p, x, y) => { dish(p, x + 2, y, '#fff'); cup(p, x + 22, y, '#a8d8f0', '#3f7fd0'); beaker(p, x + 42, y, '#8cc3e6'); },
  '55': (p, x, y) => { burner(p, x + 4, y); tubes(p, x + 16, y, ['#9aa4b2', '#9aa4b2']); cup(p, x + 38, y, '#8cc3e6', '#d9503f'); },
  '60': (p, x, y) => { flask(p, x + 5, y, '#dbe9ee'); buret(p, x + 27, y); dish(p, x + 44, y, '#c3c8cf'); },
  '61': (p, x, y) => { tunnel(p, x + 6, y); flask(p, x + 46, y, '#dbe9ee'); },
  '62': (p, x, y) => { flask(p, x + 3, y, '#dbe9ee'); buret(p, x + 20, y); flask(p, x + 36, y, '#cfe4ee'); dish(p, x + 48, y, '#c3c8cf'); },
  '63': (p, x, y) => { flask(p, x + 2, y, '#dbe9ee'); tunnel(p, x + 20, y); },
  '70': (p, x, y) => { tubes(p, x + 8, y, ['#e9f2f6', '#8cc3e6']); dish(p, x + 24, y, '#fff'); flask(p, x + 44, y, '#dbe9ee'); },
  '71': (p, x, y) => { volumetric(p, x + 8, y, '#cfe4ee'); beaker(p, x + 24, y, '#dfe6a8'); flask(p, x + 44, y, '#dbe9ee'); },
  '72': (p, x, y) => { volumetric(p, x + 8, y, '#cfe4ee'); dish(p, x + 22, y, '#fff'); beaker(p, x + 42, y, '#cfe4ee'); },
  '73': (p, x, y) => { tubes(p, x + 3, y, ['#e9f2f6', '#8cc3e6']); tubes(p, x + 19, y, ['#8cc3e6', '#e9f2f6']); dish(p, x + 38, y, '#fff'); },
  '74': (p, x, y) => { beaker(p, x + 4, y, '#dfe6a8'); volumetric(p, x + 18, y, '#cfe4ee'); volumetric(p, x + 30, y, '#cfe4ee'); flask(p, x + 46, y, '#dbe9ee'); },
  '75': (p, x, y) => { dish(p, x + 2, y, '#fff'); volumetric(p, x + 20, y, '#cfe4ee'); volumetric(p, x + 32, y, '#cfe4ee'); beaker(p, x + 48, y, '#cfe4ee'); },
  '80': (p, x, y) => { tubes(p, x + 6, y, ['#dbe9ee', '#dbe9ee']); tubes(p, x + 22, y, ['#dbe9ee', '#1b2a6b']); stopwatch(p, x + 43, y); },
  '81': (p, x, y) => { tubes(p, x + 6, y, ['#dbe9ee', '#1b2a6b']); beaker(p, x + 26, y, '#eda033'); stopwatch(p, x + 43, y); },
  '82': (p, x, y) => { tubes(p, x + 6, y, ['#1b2a6b', '#dbe9ee']); flask(p, x + 25, y, '#4fa8dc'); stopwatch(p, x + 43, y); },
  '83': (p, x, y) => { tubes(p, x + 1, y, ['#dbe9ee', '#1b2a6b']); tubes(p, x + 15, y, ['#dbe9ee', '#1b2a6b']); tubes(p, x + 29, y, ['#dbe9ee', '#dbe9ee']); stopwatch(p, x + 46, y); },
  '84': (p, x, y) => { flask(p, x + 2, y, '#dbe9ee'); tubes(p, x + 14, y, ['#dbe9ee', '#1b2a6b']); beaker(p, x + 30, y, '#eda033'); stopwatch(p, x + 45, y); },
  '85': (p, x, y) => { flask(p, x + 2, y, '#4fa8dc'); flask(p, x + 14, y, '#dbe9ee'); tubes(p, x + 27, y, ['#1b2a6b', '#e9df9a']); stopwatch(p, x + 45, y); },
  '90': (p, x, y) => { beaker(p, x + 5, y, '#dbe9ee'); titrator(p, x + 26, y, '#f6b6d2'); flask(p, x + 46, y, '#dbe9ee'); },
  '91': (p, x, y) => { flask(p, x + 5, y, '#dbe9ee'); titrator(p, x + 26, y, '#f6b6d2'); beaker(p, x + 45, y, '#e8d9a0'); },
  '92': (p, x, y) => { beaker(p, x + 2, y, '#dbe9ee'); titrator(p, x + 19, y, '#dbe9ee'); titrator(p, x + 37, y, '#e85a9a'); },
  '93': (p, x, y) => { beaker(p, x + 2, y, '#e8d9a0'); volumetric(p, x + 18, y, '#f0e8c8'); titrator(p, x + 34, y, '#f6b6d2'); flask(p, x + 50, y, '#dbe9ee'); },
  '100': (p, x, y) => { beaker(p, x + 3, y, '#dbe9ee'); beaker(p, x + 17, y, '#4fa8dc'); beaker(p, x + 31, y, '#dbe9ee'); meter(p, x + 49, y); },
  '101': (p, x, y) => { volumetric(p, x + 6, y, '#cfe4ee'); beaker(p, x + 24, y, '#dbe9ee'); meter(p, x + 44, y); },
  '102': (p, x, y) => { beaker(p, x + 2, y, '#4fa8dc'); beaker(p, x + 16, y, '#dbe9ee'); beaker(p, x + 30, y, '#dbe9ee'); meter(p, x + 46, y); },
  '103': (p, x, y) => { dish(p, x + 2, y, '#fff'); volumetric(p, x + 19, y, '#cfe4ee'); beaker(p, x + 32, y, '#dbe9ee'); meter(p, x + 50, y); },
  '110': (p, x, y) => { cell(p, x + 8, y); device(p, x + 36, y); },
  '111': (p, x, y) => { bent(p, x + 4, y); tubes(p, x + 24, y, ['#f27fb0']); device(p, x + 38, y); },
  '112': (p, x, y) => { bent(p, x + 4, y); tubes(p, x + 24, y, ['#8a3fb0']); device(p, x + 38, y); },
  '113': (p, x, y) => { beaker(p, x + 2, y, '#4fa8dc'); cell(p, x + 17, y); device(p, x + 41, y); },
  '114': (p, x, y) => { bent(p, x + 2, y); tubes(p, x + 22, y, ['#f27fb0', '#8a3fb0']); device(p, x + 40, y); },
  '120': (p, x, y) => { weigher(p, x + 4, y); stone(p, x + 8, y - 6, '#8a8f98'); tall(p, x + 32, y, 11); stone(p, x + 46, y, '#8a8f98'); },
  '121': (p, x, y) => { weigher(p, x + 4, y); marble(p, x + 9, y - 6); p.rect(x + 30, y - 3, 22, 3, '#f2cf63'); marble(p, x + 32, y - 3); },
  '122': (p, x, y) => { weigher(p, x + 4, y); flask(p, x + 29, y, '#dbe9ee'); flask(p, x + 44, y, '#e8c84a'); },
  '123': (p, x, y) => { weigher(p, x + 2, y); marble(p, x + 7, y - 6); stone(p, x + 24, y, '#8a8f98'); stone(p, x + 34, y, '#a59a80'); tall(p, x + 48, y, 12); },
  '124': (p, x, y) => { weigher(p, x + 2, y); flask(p, x + 7, y - 6, '#dbe9ee'); flask(p, x + 29, y, '#dbe9ee'); flask(p, x + 44, y, '#e4dcc0'); },
  '130': (p, x, y) => { weigher(p, x + 6, y); jar(p, x + 11, y - 6, '#9cc9e0', false); pad(p, x + 36, y); },
  '131': (p, x, y) => { weigher(p, x + 6, y); jar(p, x + 11, y - 6, '#dbe9ee', false); pad(p, x + 36, y); },
  '132': (p, x, y) => { weigher(p, x + 6, y); jar(p, x + 11, y - 6, '#dbe9ee', true); pad(p, x + 36, y); },
  '133': (p, x, y) => { weigher(p, x + 2, y); jar(p, x + 7, y - 6, '#dbe9ee', true); pad(p, x + 24, y); beaker(p, x + 44, y, '#f4f5f7'); },
  '134': (p, x, y) => { weigher(p, x + 6, y); p.rect(x + 9, y - 10, 12, 4, '#4a4e57').rect(x + 11, y - 12, 7, 2, '#ef8a2c').rect(x + 13, y - 14, 3, 2, '#ffd75a'); pad(p, x + 36, y); },
  '140': (p, x, y) => { torch(p, x + 14, y, '#ffc23a'); dish(p, x + 30, y, '#3a3d45'); },
  '141': (p, x, y) => { dish(p, x + 2, y, '#f4f5f7'); dish(p, x + 17, y, '#3fb8a0'); torch(p, x + 42, y, '#ffb400'); },
  '142': (p, x, y) => { dish(p, x + 2, y, '#f4f5f7'); dish(p, x + 17, y, '#f4f5f7'); torch(p, x + 42, y, '#f0343a'); },
  '143': (p, x, y) => { for (const i of [0, 1, 2]) dish(p, x + 1 + i * 13, y, '#f4f5f7'); torch(p, x + 45, y, '#19d08a'); },
  '210': (p, x, y) => { beaker(p, x + 4, y, '#efe3bf'); torch(p, x + 16, y, '#3f8fe0'); p.rect(x + 30, y - 4, 20, 3, '#f0d9a0').rect(x + 33, y - 6, 14, 2, '#f7e8c0'); },
  '211': (p, x, y) => { beaker(p, x + 8, y, '#4fcf8f'); p.rect(x + 27, y - 7, 20, 7, '#4fcf8f').rect(x + 30, y - 9, 12, 2, '#4fcf8f').rect(x + 31, y - 7, 5, 1, '#b8f0d2'); },
  '212': (p, x, y) => { beaker(p, x + 5, y, '#f4ead0'); beaker(p, x + 20, y, '#e8b92a'); p.rect(x + 37, y - 7, 13, 7, '#f4ead0').rect(x + 39, y - 5, 9, 1, '#d8c89a'); },
  '213': (p, x, y) => { funnel(p, x + 4, y, '#ffffff'); beaker(p, x + 24, y, '#d5e8f0'); for (const dx of [40, 46]) p.rect(x + dx, y - 3, 5, 3, '#ffffff').rect(x + dx, y - 2, 5, 1, '#c9d2da'); },
  '214': (p, x, y) => { for (const dx of [4, 18, 32]) beaker(p, x + dx, y, dx === 18 ? '#4fcf8f' : dx === 4 ? '#c9efdc' : '#2b8f5e'); p.rect(x + 46, y - 20, 4, 20, '#f2cf63').rect(x + 46, y - 16, 2, 1, '#14161c').rect(x + 46, y - 11, 2, 1, '#14161c').rect(x + 46, y - 6, 2, 1, '#14161c'); },
  '200': (p, x, y) => { beaker(p, x + 8, y, '#8a6238'); funnel(p, x + 24, y, '#8a6238'); beaker(p, x + 40, y, '#d5e8f0'); },
  '201': (p, x, y) => { beaker(p, x + 10, y, '#db3327'); p.rect(x + 28, y - 7, 9, 7, '#f4f2ee').rect(x + 30, y - 5, 4, 1, '#9aa0aa').rect(x + 42, y - 9, 7, 9, '#f2d21e').rect(x + 42, y - 11, 7, 2, '#1d5fa8'); },
  '202': (p, x, y) => { for (const [dx, fill, out] of [[10, '#d9b679', '#7a2fc0'], [34, '#1d1e22', '#d5e8f0']] as const) { p.rect(x + dx + 2, y - 20, 6, 10, '#e9f2f6').rect(x + dx + 3, y - 17, 4, 7, fill); beaker(p, x + dx, y, out); } },
  '203': (p, x, y) => { beaker(p, x + 2, y, '#e2e6c8'); beaker(p, x + 15, y, '#9cc9e0'); beaker(p, x + 28, y, '#a9d3d6'); p.rect(x + 5, y - 7, 3, 3, '#e9554a').rect(x + 18, y - 3, 3, 3, '#3f8fe0').rect(x + 31, y - 7, 3, 3, '#f0b429'); pad(p, x + 41, y); },
  '204': (p, x, y) => { beaker(p, x + 8, y, '#2f9be0'); funnel(p, x + 24, y, '#58b4de'); beaker(p, x + 40, y, '#d5e8f0'); },
  '190': (p, x, y) => { weigher(p, x + 8, y); p.rect(x + 11, y - 9, 12, 3, '#c9ced6').rect(x + 13, y - 11, 3, 2, '#3f7fd0').rect(x + 18, y - 11, 3, 2, '#d3474a').rect(x + 34, y - 3, 10, 3, '#c9ced6').rect(x + 37, y - 5, 4, 2, '#e3a43c'); },
  '191': (p, x, y) => { beaker(p, x + 6, y, '#5b5e66'); beaker(p, x + 22, y, '#9cc9e0'); beaker(p, x + 38, y, '#f2d21e'); },
  '192': (p, x, y) => { weigher(p, x + 2, y); dish(p, x + 4, y - 6, '#1763d6'); torch(p, x + 26, y, '#3f8fe0'); pad(p, x + 41, y); },
  '193': (p, x, y) => { weigher(p, x + 2, y); dish(p, x + 4, y - 6, '#aeb4bc'); torch(p, x + 26, y, '#3f8fe0'); pad(p, x + 41, y); },
  '180': (p, x, y) => { beaker(p, x + 4, y, '#d8f0fb'); torch(p, x + 16, y, '#3f8fe0'); p.rect(x + 32, y - 18, 20, 18, '#1B2F6E').rect(x + 33, y - 17, 18, 16, '#fffdf4').rect(x + 35, y - 5, 5, 2, '#d3273a').rect(x + 40, y - 9, 2, 5, '#d3273a').rect(x + 42, y - 13, 2, 5, '#d3273a').rect(x + 44, y - 14, 5, 2, '#d3273a'); },
  '181': (p, x, y) => { beaker(p, x + 4, y, '#d8f0fb'); beaker(p, x + 17, y, '#9cc9e0'); beaker(p, x + 30, y, '#eef3f7'); p.rect(x + 43, y - 12, 8, 8, '#c99a3c').rect(x + 44, y - 11, 6, 6, '#cfe6f5').rect(x + 50, y - 4, 3, 4, '#2b1d14'); },
  '182': (p, x, y) => { beaker(p, x + 12, y, '#9b3fc4'); p.rect(x + 11, y - 11, 10, 2, '#d8f0fb'); torch(p, x + 32, y, '#3f8fe0'); },
  '183': (p, x, y) => { beaker(p, x + 4, y, '#9cc9e0'); torch(p, x + 20, y, '#3f8fe0'); pad(p, x + 41, y); },
  '184': (p, x, y) => { flask(p, x + 6, y, '#9cc9e0'); flask(p, x + 22, y, '#9cc9e0'); p.rect(x + 42, y - 12, 5, 12, '#c23a2c').rect(x + 44, y - 17, 1, 5, METAL).rect(x + 41, y - 18, 7, 2, '#2c2e36'); },
  '170': (p, x, y) => { weigher(p, x + 5, y); weigher(p, x + 31, y); p.rect(x + 11, y - 12, 6, 6, '#c99a3c').rect(x + 13, y - 14, 2, 2, '#c99a3c'); },
  '171': (p, x, y) => { weigher(p, x + 12, y); p.rect(x + 18, y - 12, 6, 6, '#c99a3c').rect(x + 20, y - 14, 2, 2, '#c99a3c').rect(x + 36, y - 7, 7, 7, '#e6e9ee').rect(x + 38, y - 5, 3, 3, '#1d6fd0'); },
  '172': (p, x, y) => { beaker(p, x + 4, y, '#9cc9e0'); tall(p, x + 22, y, 11); weigher(p, x + 36, y); },
  '173': (p, x, y) => { for (const i of [0, 1]) weigher(p, x + 1 + i * 20, y); p.rect(x + 7, y - 12, 6, 6, '#c99a3c').rect(x + 9, y - 14, 2, 2, '#c99a3c'); pad(p, x + 41, y); },
  '174': (p, x, y) => { beaker(p, x + 2, y, '#9cc9e0'); tall(p, x + 20, y, 11); pad(p, x + 41, y); },
  '160': (p, x, y) => { tubes(p, x + 6, y, ['#f2d21e']); torch(p, x + 34, y, '#3f8fe0'); },
  '161': (p, x, y) => { tubes(p, x + 6, y, ['#ffffff']); torch(p, x + 34, y, '#3f8fe0'); },
  '162': (p, x, y) => { tubes(p, x + 10, y, ['#9cc9e0']); p.rect(x + 36, y - 4, 8, 4, '#d4d9e0').rect(x + 38, y - 6, 4, 2, '#f4f5f7'); },
  '163': (p, x, y) => { tubes(p, x + 6, y, ['#e83e8c', '#ffffff', '#9cc9e0']); pad(p, x + 41, y); },
  '164': (p, x, y) => { weigher(p, x + 2, y); dish(p, x + 4, y - 6, '#ffffff'); torch(p, x + 26, y, '#3f8fe0'); pad(p, x + 41, y); },
  '150': (p, x, y) => { strip(p, x + 8, y); beaker(p, x + 24, y, '#dbe9ee'); p.rect(x + 42, y - 3, 12, 3, '#17181d').rect(x + 46, y - 3, 3, 3, '#f4f5f7'); },
  '151': (p, x, y) => { beaker(p, x + 8, y, '#ffffff'); funnel(p, x + 30, y, '#ffffff'); },
  '152': (p, x, y) => still(p, x + 12, y),
  '153': (p, x, y) => { strip(p, x + 8, y); beaker(p, x + 22, y, '#dbe9ee'); pad(p, x + 40, y); },
  '154': (p, x, y) => { still(p, x + 4, y); pad(p, x + 41, y); },
  '144': (p, x, y) => { for (const i of [0, 1, 2]) dish(p, x + 1 + i * 13, y, '#f4f5f7'); torch(p, x + 45, y, '#b07cff'); },
};
/** De dónde salen burbujas en cada mesa: posición y color. */
export const BUBBLES: Record<string, [number, string]> = {
  '11': [28, '#f4fbff'], '20': [28, '#fff0a0'], '21': [28, '#bfe0ff'], '22': [28, '#ffffff'], '30': [22, '#f4fbff'], '31': [22, '#f4fbff'], '32': [22, '#f4fbff'],
  '33': [31, '#f4fbff'], '40': [36, '#c9f0c9'], '60': [33, '#f4fbff'], '62': [26, '#f4fbff'],
};
export const tableKey = (variant: number) => String(variant).padStart(2, '0');

// ---------- Muebles ----------

/** Símbolo de obra: triángulo amarillo con una pala. */
function works(p: Painter, x: number, y: number): void {
  for (let i = 0; i < 13; i++) p.rect(x + 12 - i, y + i, 2 * i + 1, 1, INK);
  for (let i = 0; i < 10; i++) p.rect(x + 12 - i, y + 2 + i, 2 * i + 1, 1, '#f6c62f');
  p.rect(x + 11, y + 5, 2, 3, INK).rect(x + 10, y + 8, 2, 3, INK).rect(x + 13, y + 7, 2, 1, INK).rect(x + 15, y + 8, 2, 3, INK).rect(x + 7, y + 10, 3, 1, INK);
}

function plant(p: Painter): void {
  p.block(4, 20, 8, 9, '#c8662b').rect(3, 19, 10, 2, '#dd7f3f');
  for (const [x, y, w, h] of [[6, 4, 4, 15], [2, 8, 4, 6], [10, 7, 4, 7], [1, 13, 4, 3], [11, 13, 4, 3], [4, 12, 8, 6]] as const) p.rect(x, y, w, h, LEAF);
  for (const [x, y, w, h] of [[7, 5, 1, 12], [3, 9, 1, 4], [11, 8, 1, 5], [5, 13, 2, 1]] as const) p.rect(x, y, w, h, shade(LEAF, -0.3));
  for (const [x, y, w, h] of [[9, 6, 1, 12], [5, 16, 6, 2], [13, 9, 1, 4]] as const) p.rect(x, y, w, h, shade(LEAF, 0.3));
}

/** Abierta del todo con 3. */
function doorway(p: Painter, closed: boolean, open: number): void {
  p.rect(0, 0, 32, 31, INK).rect(1, 1, 30, 30, '#e9eef4').rect(3, 3, 26, 28, '#1d2b52');
  for (let i = 0; i < 4; i++) p.rect(3, 27 + i, 26, 1, shade('#1d2b52', -0.08 * (i + 1)));
  const gap = open * 4;
  const color = closed ? '#8d98aa' : '#e39a3c';
  for (const side of [0, 1]) {
    const w = 13 - gap;
    if (w <= 0) continue;
    const x = side ? 29 - w : 3;
    p.block(x, 3, w, 28, color);
    if (w > 6) p.rect(x + (w - 6) / 2, 7, 6, 8, closed ? '#66728a' : '#bfe4ee').rect(x + (w - 6) / 2, 7, 6, 1, INK);
    p.rect(side ? x + 1 : x + w - 2, 18, 1, 4, INK);
  }
  if (closed) works(p, 4, 9);
}

/** Dibuja un mueble en un lienzo de `w` × `h`; su base es el borde de abajo. */
function drawThing(thing: Thing, open: number): Painter | null {
  const { kind, w, variant = 0 } = thing;
  const make = (h: number) => new Painter(w, h);
  switch (kind) {
    case 'puerta': { const p = make(31); doorway(p, thing.action?.type !== 'ir', open); return p; }
    case 'ventana': {
      const p = make(22);
      p.rect(0, 0, w, 22, INK).rect(1, 1, w - 2, 20, '#f4f6fa').rect(3, 3, w - 6, 15, '#7cc4ec').rect(3, 11, w - 6, 7, '#a9dcf4');
      p.rect(5, 6, 7, 2, '#fff').rect(7, 5, 4, 1, '#fff').rect(w - 10, 9, 5, 2, '#fff').rect(Math.floor(w / 2) - 1, 3, 2, 15, '#f4f6fa').rect(1, 18, w - 2, 2, '#cdd6e2');
      return p;
    }
    case 'pizarra': {
      const p = make(36);
      return p.rect(0, 0, w, 32, INK).rect(1, 1, w - 2, 30, METAL).rect(3, 3, w - 6, 26, '#f9fbfd').rect(3, 3, w - 6, 1, '#d5dfe8').rect(4, 31, w - 8, 2, '#8d98aa').rect(10, 30, 6, 1, '#d9503f').rect(18, 30, 6, 1, '#3f7fd0');
    }
    case 'extintor': return make(17).rect(3, 3, 5, 13, INK).rect(3, 4, 4, 11, '#d9503f').rect(3, 4, 1, 11, '#f08a7a').rect(4, 1, 2, 3, INK).rect(1, 2, 4, 1, INK).rect(3, 8, 4, 3, '#fff');
    case 'valla': {
      const p = make(20);
      p.rect(3, 4, 3, 16, '#66728a').rect(w - 6, 4, 3, 16, '#66728a');
      for (const y of [4, 11]) {
        p.rect(0, y, w, 6, INK).rect(1, y + 1, w - 2, 4, '#f6c62f');
        for (let x = 3; x < w - 4; x += 8) for (let i = 0; i < 4; i++) p.rect(x + 3 - i, y + 1 + i, 4, 1, INK);
      }
      return p;
    }
    case 'planta': { const p = make(30); plant(p); return p.outline(INK); }
    case 'sofa': {
      const p = make(28);
      const c = '#d9665a';
      p.block(1, 3, w - 2, 17, c).rect(w / 2, 4, 1, 12, shade(c, 0.25)).block(5, 15, w - 10, 9, shade(c, -0.12)).rect(w / 2, 15, 1, 8, shade(c, 0.25));
      p.block(1, 11, 7, 14, c).block(w - 8, 11, 7, 14, c).rect(3, 25, 3, 2, INK).rect(w - 6, 25, 3, 2, INK);
      return p.outline(INK);
    }
    case 'sillon': {
      const p = make(24);
      const c = '#3f8f94';
      const back = variant ? w - 7 : 1;
      p.block(1, 11, w - 2, 9, shade(c, -0.12)).block(back, 2, 6, 19, c).block(2, 17, w - 4, 5, c).rect(3, 22, 2, 1, INK).rect(w - 5, 22, 2, 1, INK);
      return p.outline(INK);
    }
    case 'mesita': {
      const p = make(20);
      p.block(1, 4, w - 2, 10, WOOD).rect(3, 14, 3, 5, shade(WOOD, 0.3)).rect(w - 6, 14, 3, 5, shade(WOOD, 0.3)).rect(6, 6, 8, 5, '#f4f6fa').rect(7, 7, 6, 1, '#3f7fd0').rect(20, 6, 5, 4, '#fff').rect(21, 7, 3, 1, '#80502f');
      return p.outline(INK);
    }
    case 'recepcion': {
      const p = make(34);
      p.block(1, 12, w - 2, 7, '#e9d3a6').block(1, 19, w - 2, 14, '#3f8f94').rect(4, 21, w - 8, 10, '#f9fbfd').rect(4, 21, w - 8, 1, INK).rect(4, 30, w - 8, 1, INK);
      p.rect(7, 2, 14, 10, INK).rect(8, 3, 12, 8, '#8fe0e8').rect(10, 5, 6, 1, '#fff').rect(12, 12, 4, 2, INK).rect(w - 16, 9, 8, 5, '#f4f6fa').rect(w - 15, 10, 6, 1, '#d9503f');
      return p.outline(INK);
    }
    case 'bidon': {
      const p = make(30);
      p.rect(3, 2, 8, 9, '#7cc4ec').rect(4, 3, 2, 7, '#dff3fb').block(2, 11, 10, 18, '#f4f6fa').rect(4, 14, 2, 2, '#3f7fd0').rect(8, 14, 2, 2, '#d9503f').rect(4, 18, 6, 4, '#aab6c6');
      return p.outline(INK);
    }
    case 'ropero': {
      const p = make(46);
      p.block(1, 2, w - 2, 42, WOOD).rect(3, 5, 13, 35, INK).rect(4, 6, 11, 33, '#a9dcf4');
      for (let i = 0; i < 7; i++) p.rect(5 + i, 20 - i * 2, 2, 2, '#eafaff').rect(7 + i, 32 - i * 2, 1, 2, '#eafaff');
      p.rect(18, 5, 14, 35, shade(WOOD, 0.45)).rect(18, 8, 14, 1, METAL).rect(19, 9, 3, 15, '#f4f6fa').rect(23, 9, 3, 13, '#3f7fd0').rect(27, 9, 4, 17, '#d9503f').rect(20, 34, 5, 4, '#eda033').rect(26, 35, 5, 3, '#66728a');
      return p.outline(INK);
    }
    case 'estante': {
      const p = make(40);
      p.block(1, 1, w - 2, 38, WOOD);
      const books = ['#3f7fd0', '#d9503f', '#eda033', '#2f9e7a', '#8457b8', '#f4f6fa', '#dd6fa0'];
      for (let s = 0; s < 3; s++) {
        p.rect(3, 3 + s * 12, w - 6, 10, shade(WOOD, 0.5));
        for (let i = 0; i < 8; i++) { const tall = 7 + ((i * 5 + s * 3) % 3); if ((i + s * 2) % 7 !== 5) p.rect(4 + i * 3, 13 + s * 12 - tall, 2, tall, books[(i + s * 3) % 7]); }
      }
      return p.outline(INK);
    }
    case 'banca': {
      const p = make(16);
      p.block(1, 3, w - 2, 6, WOOD).rect(1, 9, w - 2, 2, shade(WOOD, 0.35)).rect(4, 11, 3, 4, '#4a5568').rect(w - 7, 11, 3, 4, '#4a5568');
      return p.outline(INK);
    }
    case 'tacho': return make(16).block(2, 4, 9, 11, '#2f9e7a').rect(1, 2, 11, 2, '#57bd9a').rect(5, 7, 3, 4, '#e9f7f0').outline(INK);
    case 'campana': {
      const p = make(46);
      p.block(1, 1, w - 2, 28, '#e3e9f0').rect(4, 7, w - 8, 20, INK).rect(5, 8, w - 10, 18, '#33506e').rect(7, 10, 2, 12, '#5f83a8').rect(4, 3, 8, 2, '#57ad57').rect(w - 9, 3, 4, 2, '#d9503f');
      flask(p, 12, 26, '#57ad57'); beaker(p, 25, 26, '#eda033');
      p.block(1, 29, w - 2, 15, '#7c90ac').rect(w / 2, 31, 1, 11, shade('#7c90ac', 0.3)).rect(w / 2 - 4, 35, 2, 3, INK).rect(w / 2 + 3, 35, 2, 3, INK);
      return p.outline(INK);
    }
    case 'lavadero': {
      const p = make(34);
      p.block(1, 11, w - 2, 7, '#e3e9f0').rect(6, 12, 20, 5, '#8d98aa').rect(8, 13, 16, 3, '#66728a').rect(14, 4, 2, 8, METAL).rect(14, 4, 6, 2, METAL).rect(19, 6, 1, 3, METAL);
      p.block(1, 18, w - 2, 14, '#7c90ac').rect(w / 2, 20, 1, 10, shade('#7c90ac', 0.3));
      beaker(p, 30, 13, '#dbe9ee');
      return p.outline(INK);
    }
    case 'mesa': {
      const p = make(44);
      p.block(1, 21, w - 2, 9, '#eef2f6').rect(2, 29, w - 4, 1, '#b7c3d0').block(3, 30, w - 6, 12, '#4b78a8').rect(w / 2, 31, 1, 10, shade('#4b78a8', 0.3)).rect(w / 2 - 8, 34, 5, 1, '#dbe6f0').rect(w / 2 + 4, 34, 5, 1, '#dbe6f0');
      ON_TABLE[tableKey(variant)]?.(p, 1, 27);
      return p.outline(INK);
    }
    case 'arbol': {
      const p = make(46);
      const leaf = ['#4f9f54', '#6bab3f', '#e08f4a'][variant];
      p.rect(13, 28, 6, 17, '#8a5a34').rect(13, 28, 2, 17, '#a8733f').rect(11, 43, 10, 2, '#6d4529');
      for (const [x, y, w2, h2] of [[9, 2, 14, 30], [4, 7, 24, 22], [2, 11, 28, 14], [6, 4, 20, 27]] as const) p.rect(x, y, w2, h2, leaf);
      for (const [x, y, w2, h2] of [[6, 25, 20, 5], [20, 20, 9, 5], [12, 29, 9, 3], [9, 17, 5, 2], [18, 12, 4, 2]] as const) p.rect(x, y, w2, h2, shade(leaf, 0.25));
      for (const [x, y, w2, h2] of [[9, 4, 8, 3], [5, 9, 6, 4], [14, 9, 4, 2], [7, 15, 3, 2], [21, 8, 4, 2]] as const) p.rect(x, y, w2, h2, shade(leaf, -0.3));
      return p.outline(INK);
    }
    case 'arbusto': {
      const p = make(17);
      p.rect(2, 6, w - 4, 9, LEAF).rect(5, 3, w - 11, 12, LEAF).rect(1, 9, w - 2, 5, LEAF).rect(6, 4, 6, 2, shade(LEAF, -0.3)).rect(3, 8, 3, 2, shade(LEAF, -0.3)).rect(4, 13, w - 7, 2, shade(LEAF, 0.3)).rect(14, 8, 2, 2, '#f2f0e4').rect(9, 10, 2, 2, '#f2f0e4');
      return p.outline(INK);
    }
    case 'flores': {
      const p = make(11);
      const petal = ['#e85f7c', '#f6c62f', '#9a6bd0'][variant];
      for (const [x, y] of [[2, 2], [9, 0], [15, 3], [6, 5]]) p.rect(x + 1, y + 2, 1, 4, '#3f8546').rect(x, y, 3, 3, petal).rect(x + 1, y + 1, 1, 1, '#fff6df');
      return p;
    }
    case 'farol': {
      const p = make(40);
      return p.rect(3, 9, 2, 29, '#4a5568').rect(1, 36, 6, 2, '#4a5568').rect(1, 2, 6, 7, '#fff0a8').rect(1, 1, 6, 2, '#4a5568').outline(INK);
    }
    default: return null;
  }
}

const made = new Map<string, HTMLCanvasElement | null>();

/** Dibujo de un mueble; con `lit`, bordeado de luz. `open`: cuánto está abierta una puerta, de 0 a 3. */
export function thingSprite(thing: Thing, lit: boolean, open = 0): HTMLCanvasElement | null {
  const key = [thing.kind, thing.w, thing.variant, thing.action?.type, lit, open].join();
  let canvas = made.get(key);
  if (canvas === undefined) {
    const plain = drawThing(thing, open);
    if (plain && lit) {
      const framed = new Painter(plain.w + 4, plain.h + 4);
      framed.ctx.drawImage(plain.canvas, 2, 2);
      canvas = framed.outline('#fff3b0').outline('#f6c62f').canvas;
    } else canvas = plain?.canvas ?? null;
    made.set(key, canvas);
  }
  return canvas;
}

/** Altura a la que cuelga lo que va en la pared, desde la base de esta. */
export const HANG: Partial<Record<Thing['kind'], number>> = { puerta: 0, ventana: 18, pizarra: 6, extintor: 8 };
export const isHung = (thing: Thing) => thing.h === WALL && HANG[thing.kind] !== undefined;
