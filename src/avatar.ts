import { Painter, shade } from './pixels';
import type { Direction } from './world';

/** Cómo se ve quien recorre. Cada valor es una posición en la lista de opciones. */
/** Equipo de protección, obligatorio en los laboratorios. */
export type Gear = 'coat' | 'goggles' | 'gloves';
export const GEAR: { key: Gear; name: string }[] = [{ key: 'coat', name: 'Bata' }, { key: 'goggles', name: 'Lentes' }, { key: 'gloves', name: 'Guantes' }];
export const missing = (look: Look): string[] => GEAR.filter(({ key }) => !look[key]).map(({ name }) => name.toLowerCase());

export type Look = { skin: number; hair: number; hairColor: number; outfit: number; color: number; pants: number; extra: number } & Record<Gear, number>;

export const SKINS = ['#f6d3b3', '#e8b48a', '#cf9367', '#ad7148', '#80502f', '#573520'];
export const HAIR_COLORS = ['#2b2130', '#5b3524', '#96572b', '#d79b3f', '#b5432f', '#9a9aa8', '#3f6fc4', '#c04f8e'];
export const COLORS = ['#3f7fd0', '#2f9e7a', '#d9503f', '#eda033', '#8457b8', '#dd6fa0', '#3c4560', '#e9e4d6'];
export const PANTS = ['#35456e', '#5b4636', '#4a4f58', '#7a8794', '#3f6b52', '#8a3f4c'];
export const HAIRS = ['Corto', 'Largo', 'Rizado', 'Moño', 'Cola', 'Rapado', 'Pañuelo'];
export const OUTFITS = ['Camisa', 'Polo', 'Casaca', 'Vestido'];
export const EXTRAS = ['Nada', 'Lentes', 'Vincha', 'Gorra', 'Audífonos'];

/** Cuántas opciones tiene cada característica. */
export const SIZES: Record<keyof Look, number> = {
  skin: SKINS.length, hair: HAIRS.length, hairColor: HAIR_COLORS.length, outfit: OUTFITS.length, color: COLORS.length, pants: PANTS.length, extra: EXTRAS.length, coat: 2, goggles: 2, gloves: 2,
};
const DEFAULT: Look = { skin: 1, hair: 0, hairColor: 0, outfit: 0, color: 0, pants: 0, extra: 0, coat: 0, goggles: 0, gloves: 0 };
const KEY = 'illari.avatar';

export function loadLook(): Look {
  const look = { ...DEFAULT };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Look>;
    for (const part of Object.keys(SIZES) as (keyof Look)[]) {
      const value = saved[part];
      if (Number.isInteger(value) && value! >= 0 && value! < SIZES[part]) look[part] = value!;
    }
  } catch { /* Guardado ilegible: se usa el de siempre. */ }
  return look;
}
/** El equipo no se guarda: hay que ponérselo en cada visita, como en un laboratorio. */
export const saveLook = (look: Look) => localStorage.setItem(KEY, JSON.stringify({ ...look, coat: 0, goggles: 0, gloves: 0 }));
/** Cambia todo menos el equipo. */
export function randomLook(from: Look, random: () => number = Math.random): Look {
  const look = { ...from };
  for (const part of Object.keys(SIZES) as (keyof Look)[]) if (!GEAR.some(({ key }) => key === part)) look[part] = Math.floor(random() * SIZES[part]);
  return look;
}

/** Las demás personas del edificio. */
const someone = (skin: number, hair: number, hairColor: number, outfit: number, color: number, pants: number, extra: number, gear = 0): Look =>
  ({ skin, hair, hairColor, outfit, color, pants, extra, coat: gear, goggles: gear, gloves: gear });
export const PEOPLE: Look[] = [
  someone(2, 3, 1, 0, 1, 2, 1), someone(1, 0, 0, 2, 3, 0, 0), someone(3, 1, 0, 1, 2, 0, 4), someone(4, 2, 0, 3, 5, 0, 0),
  someone(0, 0, 5, 2, 6, 1, 3), someone(5, 5, 0, 0, 4, 2, 0, 1), someone(2, 6, 0, 1, 1, 3, 0, 1), someone(1, 4, 3, 0, 2, 4, 2),
];

/** Tamaño del dibujo, con un píxel de margen para el contorno. Los pies están en (10, 28). */
export const SPRITE = { w: 20, h: 30, footX: 10, footY: 28 };

const INK = '#2a2140';

export type Pose = 'quieto' | 'paso1' | 'paso2' | 'usar' | 'parpadeo';

function paint(look: Look, side: 'frente' | 'espalda' | 'lado', pose: Pose): HTMLCanvasElement {
  const p = new Painter(SPRITE.w, SPRITE.h);
  const skin = SKINS[look.skin];
  const skinDark = shade(skin, 0.22);
  const hair = HAIR_COLORS[look.hairColor];
  const hairDark = shade(hair, 0.3);
  const color = COLORS[look.color];
  const coat = look.coat === 1;
  const hand = look.gloves ? '#35b6e6' : skin;
  const top = coat ? '#f4f6fa' : color;
  const topDark = coat ? '#c3cddd' : shade(color, 0.25);
  const dress = look.outfit === 3;
  const skirt = dress && !coat;
  const pants = dress ? skin : PANTS[look.pants];
  const pantsDark = shade(pants, 0.25);
  const swing = pose === 'paso1' ? 1 : pose === 'paso2' ? -1 : 0;
  const reaching = pose === 'usar';
  const sleeveless = !coat && (look.outfit === 1 || dress);
  const r = (x: number, y: number, w: number, h: number, c: string) => p.rect(x + 1, y + 1, w, h, c);
  // El cuerpo baja un píxel al apoyar el paso.
  const b = swing ? 1 : 0;

  // ---- Piernas
  if (side === 'lado') {
    const legs: [number, string][] = swing ? [[swing > 0 ? 5 : 10, pantsDark], [swing > 0 ? 10 : 5, pants]] : [[7, pants]];
    for (const [x, c] of legs) { r(x, 20, swing ? 3 : 4, 5, c); r(x, 25, swing ? 4 : 5, 2, INK); }
  } else {
    for (const [x, up] of [[6, swing > 0], [9, swing < 0]] as const) {
      r(x, 20, 3, up ? 4 : 5, up ? pantsDark : pants);
      r(x, up ? 24 : 25, 3, 2, INK);
    }
  }

  // ---- Cuerpo
  const long = coat ? 9 : 7;
  if (side === 'lado') {
    r(6, 14 + b, 6, long - b, top);
    r(6, 14 + b, 2, long - b, topDark);
    if (coat) r(11, 14 + b, 1, 4, color);
    if (skirt) { r(5, 19, 8, 4, top); r(5, 22, 8, 1, topDark); }
    const arm = 8 + swing * 2;
    if (reaching) { r(9, 15, 5, 2, topDark); r(14, 15, 2, 2, hand); } else {
      r(arm, 15 + b, 2, sleeveless ? 2 : 4, topDark);
      if (sleeveless) r(arm, 17 + b, 2, 2, skin);
      r(arm, 19 + b, 2, look.gloves ? 2 : 1, hand);
    }
  } else {
    for (const [x, dy] of [[3, swing], [13, reaching ? -5 : -swing]] as const) {
      r(x, 15 + b + dy, 2, sleeveless ? 2 : 4, topDark);
      if (sleeveless) r(x, 17 + b + dy, 2, 2, skin);
      r(x, dy === -5 ? 13 : 19 + b + dy, 2, look.gloves ? 2 : 1, hand);
    }
    r(5, 14 + b, 8, long - b, top);
    r(5, 20, 8, 1, topDark);
    if (skirt) { r(4, 19, 10, 4, top); r(4, 22, 10, 1, topDark); }
    if (side === 'frente') {
      if (coat) { r(8, 14 + b, 2, 4, color); r(7, 14 + b, 1, 3, topDark); r(10, 14 + b, 1, 3, topDark); r(9, 18, 1, 5, topDark); r(6, 19, 2, 1, '#8fa3c0'); }
      if (!coat && look.outfit === 0) { r(7, 14 + b, 4, 1, '#fff'); r(9, 15 + b, 1, 5 - b, topDark); }
      if (!coat && look.outfit === 1) { r(7, 14 + b, 4, 1, topDark); r(9, 15 + b, 1, 1, topDark); }
      if (!coat && look.outfit === 2) { r(7, 18, 4, 2, topDark); r(7, 15 + b, 1, 2, '#fff'); r(10, 15 + b, 1, 2, '#fff'); }
      if (skirt) r(5, 18, 8, 1, topDark);
    } else if (coat) { r(9, 17, 1, 6, topDark); r(7, 17, 4, 1, topDark); }
    else if (look.outfit === 2) r(6, 14 + b, 6, 3, topDark);
  }

  // ---- Cabeza
  const h = (x: number, y: number, w: number, hh: number, c: string) => r(x, y + b, w, hh, c);
  h(5, 4, 8, 10, skin); h(4, 5, 10, 8, skin); h(5, 13, 8, 1, skinDark);
  if (side !== 'lado') { h(3, 9, 1, 2, skinDark); h(14, 9, 1, 2, skinDark); }
  if (side === 'frente') {
    h(6, 9, 1, 2, INK); h(11, 9, 1, 2, INK); h(8, 12, 2, 1, shade(skin, 0.4));
    h(5, 11, 1, 1, '#e58f7f'); h(12, 11, 1, 1, '#e58f7f');
  }
  if (side === 'lado') { h(11, 9, 1, 2, INK); h(14, 10, 1, 1, skin); h(12, 12, 1, 1, shade(skin, 0.4)); h(8, 9, 1, 2, skinDark); }

  const style = HAIRS[look.hair];
  const back = side === 'espalda';
  const cap = () => {
    // Cabello de arriba, común a casi todos los peinados.
    h(5, 3, 8, 1, hair); h(4, 4, 10, 3, hair); h(6, 4, 3, 1, shade(hair, -0.25));
    if (side === 'frente') { h(4, 7, 2, 1, hair); h(12, 7, 2, 1, hair); h(8, 7, 2, 1, hair); h(3, 5, 1, 4, hair); h(14, 5, 1, 4, hair); }
    if (back) { h(4, 7, 10, 5, hair); h(5, 12, 8, 1, hairDark); h(3, 5, 1, 4, hair); h(14, 5, 1, 4, hair); }
    if (side === 'lado') { h(4, 7, 4, 4, hair); h(4, 11, 3, 1, hairDark); h(3, 5, 1, 5, hair); }
  };
  if (style === 'Rapado') {
    const c = shade(hair, -0.1);
    h(5, 4, 8, 1, c); h(4, 5, 10, back ? 6 : 2, c);
    if (side === 'lado') h(4, 7, 3, 4, c);
  } else if (style === 'Pañuelo') {
    h(5, 3, 8, 1, color); h(4, 4, 10, 3, color);
    if (back) { h(3, 5, 12, 11, color); h(5, 15, 8, 2, shade(color, 0.25)); }
    else if (side === 'frente') { h(3, 5, 2, 10, color); h(13, 5, 2, 10, color); h(4, 13, 10, 3, color); h(5, 15, 8, 1, shade(color, 0.25)); }
    else { h(3, 5, 6, 11, color); h(5, 13, 8, 3, color); h(5, 15, 7, 1, shade(color, 0.25)); }
  } else if (style === 'Rizado') {
    for (const [x, y, w] of [[5, 1, 3], [9, 1, 3], [4, 2, 10], [3, 3, 12], [2, 4, 14]] as const) h(x, y, w, 1, hair);
    h(3, 5, 12, 2, hair); h(2, 5, 2, 6, hair); h(6, 3, 1, 1, shade(hair, -0.3)); h(10, 4, 1, 1, shade(hair, -0.3));
    if (side === 'frente') { h(14, 5, 2, 6, hair); h(5, 7, 2, 1, hair); h(11, 7, 2, 1, hair); }
    if (back) { h(14, 5, 2, 6, hair); h(3, 7, 12, 6, hair); h(5, 9, 1, 1, hairDark); h(11, 8, 1, 1, hairDark); h(8, 11, 2, 1, hairDark); }
    if (side === 'lado') { h(3, 7, 5, 5, hair); h(14, 5, 1, 1, hair); }
  } else {
    cap();
    if (style === 'Largo') {
      if (side === 'frente') { h(3, 5, 2, 12, hair); h(13, 5, 2, 12, hair); h(3, 16, 2, 1, hairDark); h(13, 16, 2, 1, hairDark); }
      if (back) { h(3, 5, 12, 12, hair); h(4, 16, 10, 1, hairDark); h(8, 9, 1, 7, hairDark); }
      if (side === 'lado') { h(3, 5, 4, 12, hair); h(3, 16, 4, 1, hairDark); }
    }
    if (style === 'Moño') { const x = side === 'lado' ? 3 : 7; h(x, 0, 4, 4, hair); h(x + 1, 3, 2, 1, hairDark); }
    if (style === 'Cola') {
      if (back) { h(8, 8, 3, 9, hairDark); h(8, 8, 3, 1, color); }
      if (side === 'lado') { h(1, 7, 3, 8, hair); h(1, 14, 2, 1, hairDark); h(3, 7, 1, 2, color); }
      if (side === 'frente') h(14, 9, 2, 5, hairDark);
    }
  }

  // ---- Accesorios
  const extra = EXTRAS[look.extra];
  if (!back && (extra === 'Lentes' || look.goggles)) {
    const safe = look.goggles === 1;
    const frame = safe ? '#e07b28' : INK;
    const lens = safe ? '#a5e6ee' : '#e6f2fa';
    if (side === 'frente') {
      h(4, 8, 10, 1, frame);
      for (const x of [5, 10]) { h(x, 9, 3, 2, lens); h(x + (x === 5 ? 1 : 1), 9, 1, 2, INK); h(x, 11, 3, 1, frame); }
      h(8, 9, 2, 1, frame);
    } else { h(7, 8, 7, 1, frame); h(10, 9, 3, 2, lens); h(11, 9, 1, 2, INK); h(10, 11, 3, 1, frame); }
  }
  if (extra === 'Vincha') { h(4, 6, 10, 1, color); h(4, 7, 10, 1, shade(color, 0.25)); }
  if (look.goggles && back) h(4, 9, 10, 1, '#e07b28');
  if (extra === 'Gorra') {
    h(5, 2, 8, 1, color); h(4, 3, 10, 3, color); h(4, 5, 10, 1, shade(color, 0.25)); h(6, 3, 3, 1, shade(color, -0.3));
    if (side === 'frente') h(4, 6, 10, 1, shade(color, 0.4));
    if (side === 'lado') h(11, 6, 6, 1, shade(color, 0.4));
  }
  if (extra === 'Audífonos') {
    h(5, 2, 8, 1, '#3c4560');
    if (side === 'lado') { h(7, 3, 2, 5, '#3c4560'); h(6, 8, 4, 4, color); } else { h(3, 3, 2, 5, '#3c4560'); h(13, 3, 2, 5, '#3c4560'); h(2, 8, 2, 4, color); h(14, 8, 2, 4, color); }
  }
  if (pose === 'parpadeo' && !back) for (const x of side === 'frente' ? [6, 11] : [11]) h(x, 9, 1, 1, skinDark);
  return p.outline(INK).canvas;
}

/** Los dibujos de una persona, por dirección y postura. */
export class Sprites {
  private readonly made = new Map<string, HTMLCanvasElement>();
  constructor(readonly look: Look) {}

  get(direction: Direction, pose: Pose): HTMLCanvasElement {
    const key = `${direction} ${pose}`;
    let canvas = this.made.get(key);
    if (canvas) return canvas;
    canvas = paint(this.look, direction === 'arriba' ? 'espalda' : direction === 'abajo' ? 'frente' : 'lado', pose);
    if (direction === 'izquierda') {
      const turned = new Painter(SPRITE.w, SPRITE.h);
      turned.ctx.scale(-1, 1);
      turned.ctx.drawImage(canvas, -SPRITE.w, 0);
      canvas = turned.canvas;
    }
    this.made.set(key, canvas);
    return canvas;
  }
}
