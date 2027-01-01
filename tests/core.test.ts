import { describe, expect, it } from 'vitest';
import { classify, formatScientific, hydrogenConcentration, pHFromHydrogen, universalIndicator } from '../src/chemistry';
import { GestureReader, videoToScreen, wrapAngle, type Point } from '../src/gestures';
import { DROPS, Level1, SUBSTANCES, TARGET_ML } from '../src/level1';

describe('química', () => {
  it('convierte entre pH y [H⁺]', () => {
    expect(hydrogenConcentration(7)).toBeCloseTo(1e-7, 12);
    expect(pHFromHydrogen(0.01)).toBeCloseTo(2);
    expect(hydrogenConcentration(3) / hydrogenConcentration(4)).toBeCloseTo(10);
    expect(() => pHFromHydrogen(0)).toThrow(RangeError);
  });
  it('clasifica', () => {
    expect([2.3, 7, 8.3].map(classify)).toEqual(['acido', 'neutro', 'base']);
  });
  it('da los colores del indicador en extremos e intermedios', () => {
    expect(universalIndicator(0)).toEqual([200, 20, 45]);
    expect(universalIndicator(7)).toEqual([88, 178, 70]);
    expect(universalIndicator(99)).toEqual([88, 28, 125]);
    expect(universalIndicator(3)).toEqual([239, 96, 35]);
  });
  it('escribe notación científica', () => {
    expect(formatScientific(5.01e-3)).toBe('5,0 × 10⁻³');
    expect(formatScientific(1e-13)).toBe('1,0 × 10⁻¹³');
  });
});

describe('nivel 1', () => {
  const upToAnswer = (level: Level1, id: string) => {
    level.pour(id, TARGET_ML);
    for (let i = 0; i < DROPS; i++) level.addDrop();
  };
  it('no mezcla sustancias', () => {
    const level = new Level1();
    expect(level.pour('limon', 10)).toBe(true);
    expect(level.pour('soda', 10)).toBe(false);
    expect(level.volume).toBe(10);
    level.empty();
    expect(level.pour('soda', 10)).toBe(true);
  });
  it('exige el volumen antes del indicador y el indicador antes de responder', () => {
    const level = new Level1();
    expect(level.addDrop()).toBe(false);
    expect(level.answer('acido')).toBe(false);
    expect(level.mistakes).toBe(0);
    level.pour('limon', 999);
    expect(level.volume).toBe(TARGET_ML);
    expect(level.phase).toBe('indicador');
  });
  it('permite corregir una respuesta equivocada', () => {
    const level = new Level1();
    upToAnswer(level, 'limon');
    expect(level.answer('base')).toBe(false);
    expect(level.phase).toBe('responder');
    expect(level.answer('acido')).toBe(true);
    expect(level.mistakes).toBe(1);
  });
  it('se completa al clasificar todo', () => {
    const level = new Level1();
    for (const s of SUBSTANCES) {
      upToAnswer(level, s.id);
      expect(level.answer(classify(s.pH))).toBe(true);
      level.empty();
    }
    expect(level.phase).toBe('completo');
  });
});

describe('gestos', () => {
  const video = { width: 640, height: 480 };
  const screen = { width: 400, height: 800 };
  const hand = (gap: number, lean = 0): Point[] => {
    const pts = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    pts[0] = { x: 0.5, y: 0.8, z: 0 };
    pts[9] = { x: 0.5 + lean, y: 0.5, z: 0 };
    pts[4] = { x: 0.5 - gap / 2, y: 0.5, z: 0 };
    pts[8] = { x: 0.5 + gap / 2, y: 0.5, z: 0 };
    return pts;
  };
  const read = (r: GestureReader, h: Point[], mirrored = false) => r.read(h, h, video, screen, mirrored);

  it('usa histéresis para no soltar por temblores', () => {
    const r = new GestureReader();
    expect(read(r, hand(0.14)).pinching).toBe(false);
    expect(read(r, hand(0.09)).pinching).toBe(true);
    expect(read(r, hand(0.14)).pinching).toBe(true);
    expect(read(r, hand(0.2)).pinching).toBe(false);
  });
  it('invierte el giro con la cámara frontal', () => {
    expect(read(new GestureReader(), hand(0.1, 0.2)).roll).toBeGreaterThan(0.3);
    expect(read(new GestureReader(), hand(0.1, 0.2), true).roll).toBeLessThan(-0.3);
  });
  it('ubica la mano sobre el video recortado', () => {
    expect(videoToScreen({ x: 0.5, y: 0.5 }, video, screen, false)).toEqual({ x: 200, y: 400 });
    expect(videoToScreen({ x: 0.6, y: 1 }, video, screen, true).x).toBeLessThan(200);
    expect(videoToScreen({ x: 0.5, y: 1 }, video, screen, false).y).toBeCloseTo(800);
  });
  it('normaliza ángulos', () => {
    expect(wrapAngle(1.5 * Math.PI)).toBeCloseTo(-Math.PI / 2);
  });
});
