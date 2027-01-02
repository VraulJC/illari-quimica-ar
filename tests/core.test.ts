import { describe, expect, it } from 'vitest';
import { classify, formatScientific, hydrogenConcentration, indicatorColorName, pHFromHydrogen, universalIndicator, type Category } from '../src/chemistry';
import { GestureReader, videoToScreen, wrapAngle, type Point } from '../src/gestures';
import { CHALLENGE, DROPS, hintText, Level1, MAX_HINTS, SUBSTANCES, TARGET_ML } from '../src/level1';
import { ElectrolysisRun, GalvanicRun } from '../src/cells';
import { LiquidRun, SolidRun, STUFF } from '../src/density';
import { BottleRun, gasOf, WoolRun } from '../src/mass';
import { FlameRun, METALS, type PlaceId } from '../src/flame';
import { boil, InkRun, INKS, MilkRun, StillRun } from '../src/still';
import { ASPIRIN_RACK, AspirinRun, CUP_IDS, RIGHT_RACK, RightRun, SLIME_RACK, SlimeRun, SOAP_RACK, SoapRun, STARCH_RACK, StarchRun } from '../src/organic';
import { BEDS, ColorRun, COPPER_RACK, CopperRun, LIQUID_IDS, type LiquidId, PIECES, PlasticRun, RAIN_RACK, RainRun, TURBID_RACK, TurbidRun } from '../src/env';
import { CASES, CLIP_RACK, ClipRun, FORMULA_RACK, type FormulaItem, FormulaRun, MOLAR_RACK, MolarRun as MoleRun, MOLARS } from '../src/mole';
import { CURVE_RACK, CurveRun, curve, IODINE_RACK, IodineRun, LENS_RACK, LensRun, MELT_RACK, MeltRun, PHASES, VACUUM_RACK, VacuumRun } from '../src/states';
import { MARK_ML, type Spot as Seat, VESSELS, type VesselId, VOLUME_RACK, VolumeRun, WEIGH_RACK, WeighRun } from '../src/precision';
import { BakeRun, GONE, type Place, TrioRun, TRIO_RACK, TUBES, type TubeId, TubeRun } from '../src/types';
import { LABS, tables } from '../src/course';
import { GRAHAM_RACK, GrahamRun, type GrahamToolId, TRAVEL_S } from '../src/graham';
import { CAPACITY, MolarRun, type MolarToolId, REACT_S } from '../src/molar';
import { HydrolysisRun, type HydrolysisId, type HydrolysisToolId, scientific, SETTLE } from '../src/hydrolysis';
import { TitrationRun, type TitrationId, type TitrationToolId } from '../src/titration';
import { type KineticsId, KineticsRun, type KineticsToolId } from '../src/kinetics';
import { saturation, solubility, SolubilityRun, type SolubilityToolId } from '../src/solubility';
import { type SolutionId, SolutionRun, type SolutionToolId } from '../src/solution';
import { HEATS, type HeatId, HeatRun, heatRack, type HeatToolId } from '../src/heat';
import { type Direction, type Spot, World } from '../src/world';
import { COOL_S, GASES, GasRun, type GasToolId } from '../src/gas';
import { DROPS as TUBE_DROPS, type InstrumentId, Precipitation, REACTIONS } from '../src/precipitation';
import { EXERCISES, HEAT_S, Mixture, percent, type ToolId } from '../src/mixture';
import { excessQuestion, grams, limitingQuestion } from '../src/practice';
import { buildReport, reportName } from '../src/report';
import { formatDuration } from '../src/sheet';
import { MATERIALS, QUESTION, ROUNDS, Sorting } from '../src/materials';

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
  const upToAnswer = (level: Level1, id: string, guess: Category = 'acido') => {
    level.pour(id, TARGET_ML);
    level.predict(guess);
    for (let i = 0; i < DROPS; i++) level.addDrop();
  };
  const byId = (id: string) => SUBSTANCES.find((s) => s.id === id)!;

  it('no mezcla sustancias', () => {
    const level = new Level1();
    expect(level.pour('limon', 10)).toBe(true);
    expect(level.pour('soda', 10)).toBe(false);
    expect(level.volume).toBe(10);
    level.empty();
    expect(level.pour('soda', 10)).toBe(true);
  });
  it('sigue el orden verter, predecir, indicador, responder', () => {
    const level = new Level1();
    expect(level.addDrop()).toBe(false);
    expect(level.answer('acido')).toBe(false);
    expect(level.hints).toBe(0);
    level.pour('limon', 999);
    expect(level.volume).toBe(TARGET_ML);
    expect(level.phase).toBe('predecir');
    expect(level.addDrop()).toBe(false);
    level.predict('base');
    expect(level.phase).toBe('indicador');
  });
  it('sube un nivel de pista por error y deja corregir', () => {
    const level = new Level1();
    upToAnswer(level, 'limon');
    expect(level.answer('base')).toBe(false);
    expect(level.hints).toBe(1);
    level.askHint();
    expect(level.hints).toBe(2);
    for (let i = 0; i < 5; i++) level.askHint();
    expect(level.hints).toBe(MAX_HINTS);
    expect(level.answer('acido')).toBe(true);
    level.empty();
    expect(level.hints).toBe(0);
  });
  it('la última pista corresponde a la categoría correcta', () => {
    expect(hintText(byId('limon'), 3)).toContain('antes del 7');
    expect(hintText(byId('agua'), 3)).toContain('justo en el 7');
    expect(hintText(byId('jabon'), 3)).toContain('después del 7');
  });
  it('compara predicciones y termina con el reto', () => {
    const level = new Level1();
    for (const s of SUBSTANCES) {
      upToAnswer(level, s.id, 'acido');
      expect(level.answer(classify(s.pH))).toBe(true);
      expect(level.predictionCameTrue).toBe(classify(s.pH) === 'acido');
      level.empty();
    }
    expect(level.surprises.map((s) => s.id)).toEqual(['bicarbonato', 'agua', 'soda', 'jabon']);
    expect(level.phase).toBe('reto');
    level.answerChallenge(CHALLENGE.options[1]);
    expect(level.phase).toBe('reto');
    expect(level.challengeWrong).toBe(CHALLENGE.options[1]);
    level.answerChallenge(CHALLENGE.options[2]);
    expect(level.phase).toBe('completo');
  });
  it('nombra el color de cada sustancia', () => {
    expect(SUBSTANCES.map((s) => indicatorColorName(s.pH))).toEqual(
      ['rojo', 'verde azulado', 'verde', 'violeta', 'rojo anaranjado', 'azul']);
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
  });
  it('en vertical y en horizontal se llega a toda la pantalla sin sacar la mano de la imagen', () => {
    for (const size of [screen, { width: 780, height: 360 }, { width: 915, height: 330 }]) {
      for (const source of [video, { width: 480, height: 640 }, { width: 640, height: 360 }]) {
        const low = videoToScreen({ x: 0.1, y: 0.1 }, source, size, false);
        const high = videoToScreen({ x: 0.9, y: 0.9 }, source, size, false);
        expect([low.x < size.width * 0.06, low.y < size.height * 0.06, high.x > size.width * 0.94, high.y > size.height * 0.94]).toEqual([true, true, true, true]);
        const out = videoToScreen({ x: 0.5, y: 1.2 }, source, size, false);
        expect(out.y).toBeLessThan(size.height);
      }
    }
  });
  it('normaliza ángulos', () => {
    expect(wrapAngle(1.5 * Math.PI)).toBeCloseTo(-Math.PI / 2);
  });
});

describe('materiales de laboratorio', () => {
  const sortRound = (s: Sorting) => { for (const { id } of ROUNDS[s.round]) expect(s.place(id, id)).toBe(true); };

  it('mezcla los mismos materiales en ambos estantes', () => {
    const s = new Sorting();
    const ids = (list: { id: string }[]) => list.map((m) => m.id).sort();
    expect(ids(s.mess)).toEqual(ids(ROUNDS[0]));
    expect(ids(s.slots)).toEqual(ids(ROUNDS[0]));
    expect(new Set(MATERIALS.map((m) => m.id)).size).toBe(12);
  });
  it('ilumina el nombre tras dos errores y los cuenta una vez por material', () => {
    const s = new Sorting();
    expect(s.place('bureta', 'pipeta')).toBe(false);
    expect(s.reveal).toBeNull();
    s.place('bureta', 'probeta');
    expect(s.reveal).toBe('bureta');
    expect(s.place('bureta', 'bureta')).toBe(true);
    expect(s.reveal).toBeNull();
    expect(s.missed.map((m) => m.id)).toEqual(['bureta']);
  });
  it('no acepta un nombre ocupado ni avanza con el estante incompleto', () => {
    const s = new Sorting();
    s.place('vaso', 'vaso');
    expect(s.place('fiola', 'vaso')).toBe(false);
    expect(s.misses.size).toBe(0);
    s.next();
    expect(s.round).toBe(0);
  });
  it('recorre los dos estantes y termina con la pregunta', () => {
    const s = new Sorting();
    sortRound(s); s.next(); sortRound(s); s.next();
    expect(s.phase).toBe('pregunta');
    s.answer(QUESTION.options[0]);
    expect(s.phase).toBe('pregunta');
    s.answer(QUESTION.options.find((o) => o.correct)!);
    expect(s.phase).toBe('completo');
    expect([s.complete, s.hits]).toEqual([true, 12]);
  });
  it('crea el reporte en PDF, también con todo equivocado y un nombre con emojis', async () => {
    const s = new Sorting();
    for (let r = 0; r < 2; r++) {
      const ids = ROUNDS[r].map((m) => m.id);
      for (const id of ids) for (const slot of ids) if (id !== slot && !s.placed.has(slot)) s.place(id, slot);
      sortRound(s);
      s.next();
    }
    expect(s.totalMisses).toBe(60);
    for (const o of QUESTION.options) s.answer(o);
    expect(s.wrongOptions.length).toBe(2);
    const bytes = await buildReport(s, 'Zoë Ñahui 🧪 化');
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
  });
  it('se puede finalizar a medias sin contar lo pendiente como acierto', async () => {
    const s = new Sorting();
    s.place('vaso', 'vaso');
    s.place('fiola', 'probeta');
    s.finish();
    expect([s.phase, s.complete, s.hits, s.placed.size]).toEqual(['completo', false, 1, 1]);
    expect(s.place('fiola', 'fiola')).toBe(false);
    expect((await buildReport(s, 'Ana')).length).toBeGreaterThan(1000);
  });
  it('en avanzado deja los errores puestos y permite cambiarlos hasta entregar', () => {
    const s = new Sorting('avanzado');
    expect(s.place('fiola', 'vaso')).toBe(true);
    expect(s.occupant('vaso')).toBe('fiola');
    s.place('vaso', 'fiola');
    s.place('vaso', 'vaso'); // intercambia
    expect([s.placed.get('vaso'), s.placed.get('fiola'), s.hits]).toEqual(['vaso', 'fiola', 2]);
    s.place('bureta', 'vaso'); // desaloja al vaso
    expect(s.placed.has('vaso')).toBe(false);
    s.deliver();
    expect(s.phase).toBe('ordenar');
    for (const [a, b] of [['vaso', 'bureta'], ['probeta', 'probeta'], ['pipeta', 'pipeta'], ['erlenmeyer', 'erlenmeyer']]) s.place(a, b);
    expect(s.canMove('vaso')).toBe(true);
    s.deliver();
    expect([s.phase, s.canMove('vaso'), s.hits, s.totalMisses]).toEqual(['ordenado', false, 4, 2]);
    expect(s.missed.map((m) => m.id)).toEqual(['vaso', 'bureta']);
  });
  it('en avanzado la pregunta final tiene un solo intento', async () => {
    const s = new Sorting('avanzado');
    for (let r = 0; r < 2; r++) { sortRound(s); s.deliver(); s.next(); }
    s.answer(QUESTION.options[0]);
    expect([s.phase, s.complete, s.wrongOptions.length]).toEqual(['completo', true, 1]);
    expect((await buildReport(s, 'Ana')).length).toBeGreaterThan(1000);
  });
  it('nombra el archivo con el estudiante y la fecha', () => {
    expect(reportName('materiales', 'Ana Núñez 7', 'avanzado', new Date(2027, 2, 5))).toBe('materiales-avanzado-ana-nunez-7-2027-03-05.pdf');
  });
  it('escribe la duración', () => {
    expect([45_000, 192_000].map(formatDuration)).toEqual(['45 s', '3 min 12 s']);
  });
});

describe('separación de una mezcla', () => {
  const run = (mix: Mixture, tools: ToolId[]) => {
    for (const tool of tools) {
      expect(mix.begin(tool)).toBe(true);
      mix.tick(tool === 'mechero' ? HEAT_S : 99, 99);
      mix.end();
      expect(mix.active).toBeNull();
    }
    return mix;
  };
  const store = (mix: Mixture) => {
    for (const p of mix.products) expect(mix.store(p, p)).toBe(true);
    mix.calculate();
    return mix;
  };
  const GOOD: ToolId[] = ['piceta', 'bagueta', 'embudo', 'mechero', 'acido', 'piceta', 'estufa'];
  const doExercise = (mix: Mixture) => store(run(mix, mix.exercise!.steps.map((s) => s.tool)));
  const answerAll = (mix: Mixture, correct = true) => {
    while (mix.calculation) mix.answer(mix.calculation.options.find((o) => o.correct === correct)!);
  };

  it('bien hecha recupera la composición exacta, con cualquier muestra', () => {
    for (let i = 0; i < 200; i++) {
      const mix = store(run(new Mixture(), GOOD));
      expect(mix.calculations.length).toBe(3);
      expect(mix.result).toEqual(mix.sample);
      expect(mix.faults).toEqual([]);
      for (const c of mix.calculations) {
        expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
        expect(c.options.filter((o) => o.correct).length).toBe(1);
      }
    }
  });
  it('en básico cada separación corta sale exacta, con un solo cálculo', () => {
    for (const { id } of EXERCISES) {
      for (let i = 0; i < 60; i++) {
        const mix = doExercise(new Mixture(id));
        expect(mix.calculations.length).toBe(1);
        expect(new Set(mix.calculations[0].options.map((o) => o.text)).size).toBe(3);
        const { sal, arena } = mix.sample;
        const answer = mix.calculations[0].options.find((o) => o.correct)!.text;
        expect(answer).toBe(id === 'caliza-arena' ? percent(arena) : grams(sal));
        answerAll(mix);
        expect([mix.complete, mix.faults]).toEqual([true, []]);
      }
    }
  });
  it('en básico rechaza lo que no toca, da la pista e ilumina tras dos errores', () => {
    const mix = new Mixture('arena-sal');
    expect(mix.begin('acido')).toBe(false);
    expect(mix.message).toBe(EXERCISES[0].steps[0].hint);
    expect(mix.reveal).toBeNull();
    mix.begin('estufa');
    expect(mix.reveal).toBe('piceta');
    run(mix, ['piceta']);
    expect(mix.reveal).toBeNull();
  });
  it('crea el reporte de cada separación corta, completa y a medias', async () => {
    for (const { id } of EXERCISES) {
      const mix = doExercise(new Mixture(id));
      answerAll(mix);
      const half = new Mixture(id);
      half.begin('mechero');
      half.finish();
      expect([mix.complete, half.complete, half.phase]).toEqual([true, false, 'completo']);
      for (const m of [mix, half]) expect((await buildReport(m, 'Ana')).length).toBeGreaterThan(1000);
    }
  });
  it('en avanzado cada error cambia las masas como en el laboratorio', () => {
    const at = (tools: ToolId[]) => run(new Mixture(null, () => 0.5), tools);
    const unstirred = at(['piceta', 'embudo', 'mechero', 'acido', 'piceta', 'estufa']);
    expect(unstirred.faults).toEqual(['agitar']);
    expect(unstirred.result!.sal).toBeLessThan(unstirred.sample.sal);
    const acidFirst = at(['piceta', 'acido', 'bagueta', 'embudo', 'mechero', 'piceta', 'estufa']);
    expect(acidFirst.faults).toEqual(['acidoAntes']);
    expect(acidFirst.result!.sal).toBeGreaterThan(acidFirst.sample.sal + acidFirst.sample.caliza);
    expect(acidFirst.result!.arena).toBe(acidFirst.sample.arena);
    const noAcid = at(['piceta', 'bagueta', 'embudo', 'mechero', 'piceta', 'estufa']);
    expect(noAcid.faults).toEqual(['sinAcido']);
    expect(noAcid.result!.caliza).toBe(0);
    expect(at(['piceta', 'bagueta', 'embudo', 'piceta', 'mechero', 'acido', 'estufa']).faults).toEqual(['lavar']);
  });
  it('en avanzado rechaza lo que no tendría efecto', () => {
    const mix = new Mixture();
    expect(['bagueta', 'embudo', 'mechero', 'estufa'].map((t) => mix.begin(t as ToolId))).toEqual([false, false, false, false]);
    run(mix, ['piceta', 'bagueta', 'embudo']);
    expect([mix.begin('estufa'), mix.begin('bagueta'), mix.canGrab('embudo')]).toEqual([false, false, false]);
  });
  it('agitar depende del movimiento, y a medias no alcanza', () => {
    const basic = run(new Mixture('arena-sal'), ['piceta']);
    basic.begin('bagueta');
    basic.tick(5, 0);
    expect(basic.stir).toBe(0);
    basic.tick(1, 3);
    basic.end();
    expect([basic.used.length, basic.stir > 0, basic.begin('embudo'), basic.wrong.length]).toEqual([1, true, false, 0]);
    run(basic, ['bagueta', 'embudo']);

    const advanced = run(new Mixture(), ['piceta']);
    advanced.begin('bagueta');
    advanced.tick(1, 3);
    advanced.end();
    run(advanced, ['embudo']);
    expect([advanced.faults, advanced.used]).toEqual([['agitar'], ['piceta', 'bagueta', 'embudo']]);
  });
  it('el mechero se retira a mano: antes queda agua y, en avanzado, después se pierde sal', () => {
    const heated = (mode: 'basico' | 'avanzado', ...times: number[]) => {
      const mix = mode === 'basico' ? new Mixture('agua-salada', () => 0) : run(new Mixture(null, () => 0), ['piceta', 'bagueta', 'embudo']);
      for (const t of times) { mix.begin('mechero'); mix.tick(t); mix.end(); }
      return mix;
    };
    expect(heated('basico', HEAT_S / 2).saltG).toBeNull();
    const right = heated('basico', HEAT_S / 2, HEAT_S / 2).saltG!;
    expect(right).toBe(0.2);
    expect(heated('basico', HEAT_S * 5).saltG).toBe(right);
    expect(heated('avanzado', HEAT_S * 1.5).faults).toEqual([]);
    const burnt = heated('avanzado', HEAT_S * 1.7);
    expect([burnt.faults, burnt.saltG! < right]).toEqual([['recalentar'], true]);
    const paused = new Mixture('agua-salada');
    paused.begin('mechero');
    paused.paused = true;
    paused.tick(99);
    expect(paused.heat).toBe(0);
  });
  it('los productos se guardan en su lugar; en avanzado se pueden confundir', () => {
    const basic = run(new Mixture('arena-sal'), ['piceta', 'bagueta', 'embudo', 'estufa']);
    expect([basic.store('sal', 'arena'), basic.misstored.length, basic.phase]).toEqual([false, 1, 'practica']);
    store(basic);
    expect(basic.phase).toBe('calculo');
    const advanced = run(new Mixture(), GOOD);
    expect([advanced.store('sal', 'caliza'), advanced.store('arena', 'caliza'), advanced.store('arena', 'arena'), advanced.allStored]).toEqual([true, false, true, false]);
    advanced.store('caliza', 'sal');
    advanced.calculate();
    expect(advanced.phase).toBe('calculo');
  });
  it('crea el reporte completo, con errores y a medias', async () => {
    const good = store(run(new Mixture(), GOOD));
    answerAll(good);
    expect([good.complete, good.rightCalculations]).toEqual([true, 3]);
    const bad = store(run(new Mixture(), ['acido', 'embudo', 'mechero', 'estufa']));
    answerAll(bad, false);
    expect([bad.complete, bad.rightCalculations, bad.faults.length]).toEqual([true, 0, 3]);
    const half = run(new Mixture(), ['piceta']);
    half.begin('piceta');
    half.finish();
    for (const mix of [good, bad, half]) expect((await buildReport(mix, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('precipitación', () => {
  const AMOUNTS: Partial<Record<InstrumentId, number>> = { yoduro: 15, plomo: 15, cobre: 10, soda: 15, calcio: 10, carbonato: 20 };
  const run = (p: Precipitation, tools: InstrumentId[]) => {
    for (const tool of tools) {
      expect(p.begin(tool)).toBe(true);
      const ml = AMOUNTS[tool] ?? 99;
      for (let i = 0; i < 4000 && p.active && !p.enough && (p.filtered || p.ml(tool as 'plomo') < ml); i++) p.tick(0.005, 0.1);
      p.end();
      expect(p.active).toBeNull();
    }
    return p;
  };
  const store = (p: Precipitation) => {
    for (const id of p.products) expect(p.store(id, id)).toBe(true);
    p.calculate();
    return p;
  };
  const answer = (p: Precipitation, correct = true) => {
    while (p.calculation) p.answer(p.calculation.options.find((o) => o.correct === correct)!);
    return p;
  };
  const GOOD: InstrumentId[] = ['yoduro', 'plomo', 'bagueta', 'vaso', 'piceta', 'estufa', 'yoduro', 'plomo'];

  it('en básico se forma cada sólido con sus dos reactivos, en cualquier orden', () => {
    for (const { id, reagents } of REACTIONS) {
      for (const order of [reagents, [...reagents].reverse()]) {
        const p = new Precipitation(id);
        expect(p.canGrab('vaso')).toBe(false);
        run(p, [order[0]]);
        expect([p.mixed, p.begin(order[0])]).toEqual([false, false]);
        run(p, [order[1], 'vaso']);
        expect([p.mixed, p.filtered]).toEqual([true, true]);
        answer(store(p));
        expect([p.complete, p.rightCalculations, p.calculations[0].options.length]).toEqual([true, 2, 3]);
      }
    }
  });
  it('en básico un reactivo ajeno da una pista e ilumina uno correcto tras dos errores', () => {
    const p = new Precipitation('azul');
    expect([p.begin('yoduro'), p.message, p.reveal]).toEqual([false, REACTIONS[1].hint, null]);
    p.begin('plomo');
    expect(p.reveal).toBe('cobre');
    run(p, ['cobre']);
    expect(p.reveal).toBeNull();
  });
  it('en avanzado, bien hecho, rinde entre 90 y 98 %', () => {
    for (let i = 0; i < 100; i++) {
      const p = store(run(new Precipitation(), GOOD));
      expect(p.slips).toEqual([]);
      expect(p.theoreticalG).toBe(1.73);
      expect(p.yielded!).toBeGreaterThan(0.9);
      expect(p.yielded!).toBeLessThan(0.99);
      for (const c of p.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      expect(answer(p).complete).toBe(true);
    }
  });
  it('en avanzado los errores cambian la masa', () => {
    const at = (tools: InstrumentId[], prepare?: (p: Precipitation) => void) => {
      const p = new Precipitation(null, () => 0.5);
      prepare?.(p);
      return run(p, tools);
    };
    const good = at(GOOD).massG!;
    const calm = at(GOOD.filter((t) => t !== 'bagueta'));
    expect([calm.slips, calm.massG! < good]).toEqual([['agitar'], true]);
    const dirty = at(GOOD.filter((t) => t !== 'piceta'));
    expect([dirty.slips, dirty.massG! > good]).toEqual([['lavar'], true]);
  });
  it('las cantidades vertidas deciden cuál es el limitante y cuánto sobra', () => {
    const pour = (p: Precipitation, tool: InstrumentId, until: number) => {
      expect(p.begin(tool)).toBe(true);
      while (p.active && p.ml(tool as 'plomo') < until) p.tick(0.002);
      p.end();
      expect(p.ml(tool as 'plomo')).toBe(until);
    };
    const cases: [number, number, string, string | null, boolean, boolean][] = [
      // KI, Pb(NO₃)₂, limitante, sobra, tubo con KI amarillo, tubo con Pb amarillo
      [10, 20, 'KI', '7,5\u00a0mmol', true, false],
      [24, 6, 'Pb(NO₃)₂', '6\u00a0mmol', false, true],
      [20, 10, 'Ninguno', null, false, false],
    ];
    for (const [ki, pb, limiting, left, byKi, byPb] of cases) {
      const p = new Precipitation(null, () => 0.5);
      pour(p, 'yoduro', ki);
      pour(p, 'plomo', pb);
      run(p, ['bagueta', 'vaso', 'piceta', 'estufa', 'yoduro', 'plomo']);
      expect([p.turns('yoduro'), p.turns('plomo')]).toEqual([byKi, byPb]);
      store(p);
      const right = p.calculations.map((c) => c.options.find((o) => o.correct)!.text);
      expect(right.slice(0, left ? 2 : 1)).toEqual(left ? [limiting, left] : [limiting]);
      expect(p.calculations.length).toBe(left ? 4 : 3);
      for (const c of p.calculations) expect([c.question, new Set(c.options.map((o) => o.text)).size]).toEqual([c.question, 3]);
      expect(p.yielded!).toBeGreaterThan(0.9);
      expect(p.yielded!).toBeLessThan(1);
    }
    // En avanzado se puede volver a verter antes de filtrar.
    const p = new Precipitation();
    pour(p, 'yoduro', 8);
    pour(p, 'plomo', 8);
    pour(p, 'yoduro', 12);
    expect(p.used.at(-1)).toBe('KI hasta 12,0 mL');
  });
  it('toda combinación de volúmenes da tres opciones distintas', () => {
    for (let a = 3; a <= 25; a += 0.5) for (let b = 3; b <= 25; b += 0.5) for (const k of [1, 2]) {
      const [x, y] = [{ formula: 'A', mmol: a * 0.5, coefficient: 1 }, { formula: 'B', mmol: b * 0.5, coefficient: k }];
      for (const q of [limitingQuestion(x, y), excessQuestion(x, y)]) if (q) expect(new Set(q.options.map(([t]) => t)).size).toBeGreaterThanOrEqual(3);
    }
  });
  it('la ayuda muestra la reacción solo cuando ocurre', () => {
    const p = new Precipitation();
    expect(p.chemistry.now).toBe(false);
    run(p, ['yoduro']);
    expect([p.chemistry.now, p.chemistry.equation]).toEqual([false, undefined]);
    run(p, ['plomo']);
    expect([p.chemistry.now, p.chemistry.equation]).toEqual([true, REACTIONS[0].equation]);
    run(p, ['vaso']);
    expect([p.chemistry.now, p.chemistry.equation]).toEqual([false, REACTIONS[0].equation]);
    const g = new GasRun('hidrogeno');
    g.begin('zinc'); g.tick(1); g.end();
    expect(g.chemistry.now).toBe(false);
    g.begin('acido'); g.tick(1); g.end();
    expect([g.chemistry.now, g.chemistry.equation]).toEqual([true, GASES[2].equation]);
    const m = new Mixture();
    m.begin('piceta'); m.tick(9);
    expect(m.chemistry.now).toBe(false);
    m.begin('acido'); m.tick(9);
    expect(m.chemistry.now).toBe(true);
  });
  it('en avanzado exige completar lo que quedó a medias y rechaza lo que no sirve', () => {
    const p = new Precipitation();
    expect(['vaso', 'bagueta', 'piceta', 'estufa'].map((t) => p.begin(t as InstrumentId))).toEqual([false, false, false, false]);
    p.begin('yoduro');
    p.tick(0.3);
    p.end();
    const before = p.wrong.length;
    expect([p.begin('plomo'), p.unfinished, p.wrong.length, p.reveal]).toEqual([false, true, before, 'yoduro']);
    run(p, ['yoduro', 'plomo', 'vaso', 'yoduro']);
    expect([p.drops.get('yoduro'), p.begin('yoduro'), p.ready]).toEqual([TUBE_DROPS, false, false]);
  });
  it('crea los reportes, completos y a medias', async () => {
    const short = REACTIONS.map(({ id, reagents }) => answer(store(run(new Precipitation(id), [...reagents, 'vaso']))));
    expect(short.map((p) => p.complete)).toEqual([true, true, true]);
    const left = new Precipitation('azul');
    left.finish();
    const bad = answer(store(run(new Precipitation(), ['plomo', 'yoduro', 'vaso', 'estufa', 'plomo', 'yoduro'])), false);
    const half = run(new Precipitation(), ['plomo']);
    half.finish();
    for (const p of [...short, left, bad, half]) expect((await buildReport(p, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('gases', () => {
  const AMOUNTS: Partial<Record<GasToolId, number>> = { clorato: 1, manganeso: 0.1 };
  const run = (g: GasRun, tools: GasToolId[]) => {
    for (const tool of tools) {
      const started = g.begin(tool);
      expect(started).toBe(tool !== 'manguera');
      const most = AMOUNTS[tool] ?? 99;
      for (let i = 0; i < 6000 && g.active && !g.enough && g.amount(tool as 'zinc') < most; i++) g.tick(0.005, 0.1);
      g.end();
    }
    return g;
  };
  const cool = (g: GasRun) => { g.tick(COOL_S); return g; };
  const close = (g: GasRun, correct = true) => {
    for (const id of g.products) expect(g.store(id, id)).toBe(true);
    g.calculate();
    while (g.calculation) g.answer(g.calculation.options.find((o) => o.correct === correct)!);
    return g;
  };
  /** Calienta hasta que no sale más gas, saca la manguera y recién entonces retira el mechero. */
  const heat = (g: GasRun, seconds = 30, hose = true) => {
    expect(g.begin('mechero')).toBe(true);
    for (let t = 0; t < seconds; t += 0.05) g.tick(0.05);
    if (hose) g.begin('manguera');
    expect(g.active).toBe('mechero');
    g.end();
    return g;
  };
  const SETUP: GasToolId[] = ['clorato', 'manganeso', 'bagueta', 'balanza', 'tapon'];

  it('en básico se obtiene, recoge y prueba cada gas', () => {
    for (const { id, substances, test } of GASES) {
      for (const order of [substances, [...substances].reverse()]) {
        const g = new GasRun(id);
        expect([g.canGrab('tapon'), g.canGrab('astilla')]).toEqual([false, false]);
        run(g, [...order, 'tapon']);
        expect([g.collected, g.step, g.ready]).toEqual([1, 3, false]);
        run(g, ['astilla']);
        expect([g.message, g.ready, g.canGrab('manguera')]).toEqual([test, true, false]);
        close(g);
        expect([g.complete, g.rightCalculations, g.calculations[0].options.length]).toEqual([true, 2, 3]);
      }
    }
  });
  it('en básico explica las mezclas equivocadas', () => {
    const g = new GasRun('oxigeno');
    expect([g.begin('acido'), g.message.includes('tóxico'), g.reveal]).toEqual([false, true, null]);
    g.begin('zinc');
    expect([g.message, g.reveal]).toEqual([GASES[0].hint, 'manganeso']);
  });
  it('en avanzado, bien hecho, rinde entre 93 y 99 %', () => {
    for (let i = 0; i < 100; i++) {
      const g = run(cool(heat(run(new GasRun(), ['balanza', ...SETUP]))), ['balanza']);
      expect(g.slips).toEqual([]);
      expect(g.theoreticalG).toBe(0.392);
      expect(g.yielded!).toBeGreaterThan(0.93);
      expect(g.yielded!).toBeLessThan(0.99);
      close(g);
      for (const c of g.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      expect(g.complete).toBe(true);
    }
  });
  it('en avanzado cada error altera la masa', () => {
    const fixed = () => new GasRun(null, () => 0.5);
    const good = run(cool(heat(run(fixed(), SETUP))), ['balanza']).yielded!;
    const cases: [string, GasRun][] = [
      ['catalizador', run(cool(heat(run(fixed(), ['clorato', 'balanza', 'tapon']))), ['balanza'])],
      ['mezclar', run(cool(heat(run(fixed(), SETUP.filter((t) => t !== 'bagueta')))), ['balanza'])],
      ['incompleto', run(cool(heat(run(fixed(), SETUP), 2)), ['balanza'])],
      ['succion', run(cool(heat(run(fixed(), SETUP), 30, false)), ['balanza'])],
    ];
    for (const [slip, g] of cases) expect([slip, g.slips, g.yielded! < good]).toEqual([slip, [slip], true]);
    const hot = run(heat(run(fixed(), SETUP)), ['balanza']);
    expect([hot.slips, hot.yielded! > good]).toEqual([['caliente'], true]);
  });
  it('la cantidad de KClO₃ cambia el máximo, no el rendimiento', () => {
    const g = new GasRun(null, () => 0.5);
    g.begin('clorato');
    while (g.active) g.tick(0.01);
    expect(g.amount('clorato')).toBe(2);
    run(cool(heat(run(g, SETUP.slice(1)))), ['balanza']);
    expect([g.theoreticalG, g.slips]).toEqual([0.784, []]);
    expect(g.yielded!).toBeGreaterThan(0.93);
  });
  it('en avanzado no deja seguir sin lo que después no se puede recuperar', () => {
    const g = new GasRun();
    expect(['mechero', 'tapon', 'bagueta', 'piceta'].map((t) => g.begin(t as GasToolId))).toEqual([false, false, false, false]);
    run(g, ['clorato', 'balanza', 'manganeso', 'tapon']);
    // Cambió el contenido: hay que pesar otra vez.
    expect([g.beforeG, g.begin('mechero')]).toEqual([null, false]);
    run(g, ['balanza']);
    expect(g.begin('mechero')).toBe(true);
  });
  it('crea los reportes, completos y a medias', async () => {
    const short = GASES.map(({ id, substances }) => close(run(new GasRun(id), [...substances, 'tapon', 'astilla'])));
    expect(short.map((g) => g.complete)).toEqual([true, true, true]);
    const left = new GasRun('oxigeno');
    left.finish();
    const bad = close(run(heat(run(new GasRun(), ['clorato', 'balanza', 'tapon']), 4, false), ['balanza']), false);
    const half = run(new GasRun(), ['clorato']);
    half.finish();
    for (const p of [...short, left, bad, half]) expect((await buildReport(p, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('termoquímica', () => {
  const use = (h: HeatRun, steps: (HeatToolId | 'medir-zinc')[], amount = 99) => {
    for (const step of steps) {
      const tool = step === 'medir-zinc' ? 'termometro' : step;
      h.probe = step === 'medir-zinc' ? 'tubo' : 'vaso';
      expect([step, h.begin(tool), h.message]).toEqual([step, true, h.message]);
      for (let i = 0; i < 6000 && h.active && !h.enough && h.amount(tool as 'agua') < amount; i++) h.tick(0.01, 0.1);
      h.end();
    }
    return h;
  };
  const close = (h: HeatRun, correct = true) => {
    for (const id of h.products) expect(h.store(id, id)).toBe(true);
    h.calculate();
    while (h.calculation) h.answer(h.calculation.options.find((o) => o.correct === correct)!);
    return h;
  };
  const heatZinc = (h: HeatRun, seconds = 16) => { for (let t = 0; t < seconds; t += 0.05) h.tick(0.05); return h; };
  const FULL: Record<HeatId, (h: HeatRun) => HeatRun> = {
    neutralizacion: (h) => use(h, ['acido', 'termometro', 'base']),
    disolucion: (h) => use(h, ['agua', 'termometro', 'sal']),
    metal: (h) => use(heatZinc(use(h, ['agua', 'zinc', 'termometro'])), ['medir-zinc', 'tubo']),
  };

  it('en básico cada experimento sube o baja la temperatura como debe', () => {
    for (const { id, pair: [a, b] } of HEATS) {
      const h = use(new HeatRun(id), [a, 'termometro', b === 'zinc' ? 'tubo' : b, 'termometro']);
      expect([id, h.ready, h.change > 2, h.change < -2]).toEqual([id, true, id !== 'disolucion', id === 'disolucion']);
      close(h);
      expect([h.complete, h.rightCalculations, h.wrong.length]).toEqual([true, 2, 0]);
    }
  });
  it('en básico explica los errores y señala lo que toca', () => {
    const h = new HeatRun('disolucion');
    expect([h.begin('amonio'), h.message.includes('agua'), h.reveal]).toEqual([false, true, null]);
    expect([h.begin('termometro'), h.reveal]).toEqual([false, 'agua']);
    use(h, ['agua']);
    expect(h.begin('amonio')).toBe(false);
    use(h, ['termometro']);
    expect([h.begin('calcio'), h.message.includes('contrario')]).toEqual([false, true]);
    use(h, ['amonio', 'termometro']);
    expect([h.store('absorbe', 'libera'), h.misstored.length]).toEqual([false, 1]);
  });
  it('en avanzado, bien hecho, se acerca al valor conocido', () => {
    for (const { id } of HEATS) {
      for (let i = 0; i < 60; i++) {
        const h = use(FULL[id](new HeatRun(id, 'avanzado')), ['tapa', 'bagueta', 'termometro']);
        expect([id, h.slips]).toEqual([id, []]);
        expect(Math.abs(h.result! / h.expected - 1)).toBeLessThan(0.1);
        close(h);
        for (const c of h.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
        expect([h.complete, h.rightCalculations]).toEqual([true, 3]);
      }
    }
  });
  it('en avanzado cada error aleja el resultado', () => {
    for (const { id } of HEATS) {
      const fixed = () => FULL[id](new HeatRun(id, 'avanzado', () => 0.5));
      const good = use(fixed(), ['tapa', 'bagueta', 'termometro']);
      const open = use(fixed(), ['bagueta', 'termometro']);
      const still = use(fixed(), ['tapa', 'termometro']);
      expect([open.slips, still.slips]).toEqual([['tapa'], ['agitar']]);
      for (const bad of [open, still]) expect(Math.abs(bad.change)).toBeLessThan(Math.abs(good.change));
    }
    const cold = use(heatZinc(use(new HeatRun('metal', 'avanzado', () => 0.5), ['agua', 'zinc', 'termometro']), 0.5), ['medir-zinc', 'tubo', 'tapa', 'bagueta', 'termometro']);
    expect(cold.slips).toEqual(['frio']);
  });
  it('en avanzado no deja mezclar sin las medidas previas', () => {
    const h = use(new HeatRun('neutralizacion', 'avanzado'), ['acido']);
    expect([h.begin('base'), h.begin('tapa'), h.begin('bagueta'), h.begin('agua')]).toEqual([false, false, false, false]);
    const m = use(new HeatRun('metal', 'avanzado'), ['agua', 'zinc', 'termometro']);
    expect(m.begin('tubo')).toBe(false);
  });
  it('limita el reactivo que se acaba primero', () => {
    const h = use(new HeatRun('neutralizacion', 'avanzado', () => 0.5), ['acido'], 20);
    use(h, ['termometro', 'base', 'tapa', 'bagueta', 'termometro']);
    expect([h.amount('acido'), h.amount('base'), h.reacted]).toEqual([20, 50, 16]);
    expect(Math.abs(h.result! / h.expected - 1)).toBeLessThan(0.1);
  });
  it('el estante tiene todo lo que pide cada experimento', () => {
    for (const mode of ['basico', 'avanzado'] as const) for (const { id } of HEATS) {
      const h = new HeatRun(id, mode);
      const rack = heatRack(h);
      expect(new Set(rack).size).toBe(6);
      for (const need of h.task.pair) if (mode === 'avanzado' || need !== 'zinc') expect(rack).toContain(need);
    }
  });
  it('crea los reportes, completos y a medias', async () => {
    for (const { id, pair: [a] } of HEATS) for (const mode of ['basico', 'avanzado'] as const) {
      const half = use(new HeatRun(id, mode), [a]);
      half.finish();
      expect((await buildReport(half, 'Ana')).length).toBeGreaterThan(1000);
      if (mode === 'avanzado') expect((await buildReport(close(use(FULL[id](new HeatRun(id, mode)), ['termometro']), false), 'Ana')).length).toBeGreaterThan(1000);
    }
  });
});

describe('propiedades de los gases', () => {
  /** Usa cada cosa hasta que se completa, o hasta que se cumple `stop`. */
  const use = <T extends string>(r: { begin(t: T): boolean; active: T | null; enough: boolean; tick(dt: number): void; end(): void; message: string }, tools: T[], stop = () => false) => {
    for (const tool of tools) {
      expect([tool, r.begin(tool), r.message]).toEqual([tool, true, r.message]);
      for (let i = 0; i < 4000 && r.active && !r.enough && !stop(); i++) r.tick(0.01);
      r.end();
    }
  };
  const wait = (r: { tick(dt: number): void }, s: number) => { for (let t = 0; t < s; t += 0.05) r.tick(0.05); };
  const close = (r: MolarRun | GrahamRun, correct = true) => {
    for (const id of r.products) expect(r.store(id as never, id as never)).toBe(true);
    r.calculate();
    while (r.calculation) r.answer(r.calculation.options.find((o) => o.correct === correct)!);
  };
  const molar = (random = Math.random, cm = 2.5) => {
    const m = new MolarRun('avanzado', random);
    use<MolarToolId>(m, ['barometro', 'acido', 'agua']);
    use<MolarToolId>(m, ['magnesio'], () => m.ribbon >= cm);
    use<MolarToolId>(m, ['bureta']);
    return m;
  };
  const graham = (random = Math.random, drops = [20, 20], dry = true) => {
    const g = new GrahamRun('avanzado', random);
    if (dry) use<GrahamToolId>(g, ['papel']);
    use<GrahamToolId>(g, ['amoniaco'], () => g.drops.amoniaco >= drops[0]);
    use<GrahamToolId>(g, ['acido'], () => g.drops.acido >= drops[1]);
    use<GrahamToolId>(g, ['algodon']);
    wait(g, TRAVEL_S + 1);
    for (const side of ['amoniaco', 'acido'] as const) { g.probe = side; use<GrahamToolId>(g, ['regla']); }
    return g;
  };

  it('en básico se completan con las pistas', () => {
    const m = new MolarRun();
    use<MolarToolId>(m, ['acido', 'agua']);
    use<MolarToolId>(m, ['magnesio'], () => m.ribbon >= 2.5);
    use<MolarToolId>(m, ['bureta', 'regla']);
    expect([m.full, m.gas, m.volume! > 20, m.volume! < 30]).toEqual([true, 1, true, true]);
    const g = new GrahamRun();
    use<GrahamToolId>(g, ['acido', 'amoniaco', 'algodon', 'regla']);
    expect(g.distance.amoniaco!).toBeGreaterThan(g.distance.acido!);
    for (const r of [m, g]) {
      expect([r.step, r.wrong.length]).toEqual([r.goals.length - 1, 0]);
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 2]);
    }
  });
  it('en básico explica los errores', () => {
    const m = new MolarRun();
    expect([m.begin('agua'), m.message.includes('denso'), m.begin('cobre'), m.reveal]).toEqual([false, true, false, 'acido']);
    use<MolarToolId>(m, ['acido']);
    use<MolarToolId>(m, ['agua'], () => m.filled > 40);
    expect([m.begin('magnesio'), m.unfinished]).toEqual([false, true]);
    const g = new GrahamRun();
    expect([g.begin('vinagre'), g.begin('agua'), g.reveal, g.canGrab('algodon')]).toEqual([false, false, 'amoniaco', false]);
  });
  it('el volumen molar sale cerca de 22,4 L con cualquier largo de cinta', () => {
    for (let i = 0; i < 90; i++) {
      const m = molar(Math.random, 1.5 + (i % 30) / 10);
      wait(m, REACT_S + 1);
      use<MolarToolId>(m, ['regla']);
      expect([m.slips, m.volume! < CAPACITY]).toEqual([[], true]);
      expect(Math.abs(m.result! / 22.4 - 1)).toBeLessThan(0.05);
      close(m);
      for (const c of m.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      expect([m.complete, m.rightCalculations]).toEqual([true, 3]);
    }
  });
  it('el aire y la prisa alteran el volumen molar', () => {
    const fixed = () => 0.5;
    const early = molar(fixed);
    wait(early, REACT_S * 0.4);
    use<MolarToolId>(early, ['regla']);
    expect([early.slips, early.result! < 20]).toEqual([['incompleto'], true]);
    const air = new MolarRun('avanzado', fixed);
    use<MolarToolId>(air, ['acido']);
    use<MolarToolId>(air, ['agua'], () => air.filled > 42);
    use<MolarToolId>(air, ['magnesio'], () => air.ribbon >= 2.5);
    use<MolarToolId>(air, ['bureta']);
    wait(air, REACT_S + 1);
    use<MolarToolId>(air, ['regla', 'barometro']);
    expect([air.slips, air.result! > 25]).toEqual([['aire'], true]);
  });
  it('la ley de Graham se cumple, salvo con el tubo húmedo o cantidades distintas', () => {
    for (let i = 0; i < 90; i++) {
      const g = graham();
      expect([g.slips, Math.abs(g.result! / g.expected - 1) < 0.06]).toEqual([[], true]);
      close(g);
      for (const c of g.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      expect([g.complete, g.rightCalculations]).toEqual([true, 3]);
    }
    const wet = graham(() => 0.5, [20, 20], false);
    const uneven = graham(() => 0.5, [8, 20]);
    expect([wet.slips, uneven.slips]).toEqual([['humedo'], ['desigual']]);
    for (const bad of [wet, uneven]) expect(bad.result!).toBeLessThan(1.35);
  });
  it('no deja medir antes de tiempo ni dos veces el mismo lado', () => {
    const g = new GrahamRun('avanzado');
    expect([g.begin('regla'), g.begin('algodon')]).toEqual([false, false]);
    use<GrahamToolId>(g, ['papel', 'amoniaco', 'acido', 'algodon']);
    expect(g.begin('regla')).toBe(false);
    wait(g, TRAVEL_S + 1);
    use<GrahamToolId>(g, ['regla']);
    expect([g.begin('regla'), g.ready]).toEqual([false, false]);
    expect(new Set(GRAHAM_RACK).size).toBe(6);
  });
  it('crea los reportes, completos y a medias', async () => {
    const m = molar();
    wait(m, 1.5);
    use<MolarToolId>(m, ['regla']);
    close(m, false);
    const g = graham(Math.random, [6, 20], false);
    close(g, false);
    const left = [new MolarRun(), new MolarRun('avanzado'), new GrahamRun(), new GrahamRun('avanzado')];
    for (const r of left) r.finish();
    for (const r of [m, g, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('solubilidad y soluciones', () => {
  /** Usa algo hasta que se completa, o hasta que se cumple `stop`. */
  const use = (r: SolubilityRun | SolutionRun, tool: SolubilityToolId | SolutionToolId, stop = () => false) => {
    const run = r as SolutionRun;
    expect([tool, run.begin(tool as 'agua'), run.message]).toEqual([tool, true, run.message]);
    for (let i = 0; i < 9000 && run.active && !run.enough && !stop(); i++) run.tick(0.01, 0.02);
    run.end();
  };
  const wait = (r: SolubilityRun, until: () => boolean) => { for (let i = 0; i < 9000 && !until(); i++) r.tick(0.01); };
  const close = (r: SolubilityRun | SolutionRun, correct = true) => {
    for (const id of r.products) expect(r.store(id as never, id as never)).toBe(true);
    r.calculate();
    while (r.calculation) r.answer(r.calculation.options.find((o) => o.correct === correct)!);
  };
  const dose = (r: SolubilityRun, masses: number[]) => masses.forEach((m, i) => { r.probe = i; use(r, 'nitrato', () => r.masses[i] >= m); });
  const curve = (masses: number[], random = Math.random) => {
    const r = new SolubilityRun('avanzado', random);
    dose(r, masses);
    use(r, 'agua');
    use(r, 'mechero');
    for (const i of r.order) { r.probe = i; use(r, 'termometro'); }
    return r;
  };
  const solution = (item: SolutionId, { amount = 1, volume = 99.9, first = true, stir = true, random = Math.random } = {}) => {
    const r = new SolutionRun(item, 'avanzado', random);
    if (item === 'dilucion') {
      if (first) use(r, 'agua', () => r.volume >= 30);
      use(r, 'pipeta', () => r.aliquot >= r.needed * amount);
      use(r, 'pipeta');
    } else {
      use(r, 'soda', () => r.soda >= r.needed * amount - 0.001);
      use(r, 'agua', () => r.cupWater >= 30);
      if (stir) use(r, 'bagueta');
      use(r, 'vaso');
      r.probe = 'fiola';
    }
    use(r, 'agua', () => r.volume >= volume);
    use(r, 'tapon');
    return r;
  };

  it('la curva va y vuelve', () => {
    for (let t = 1; t < 100; t += 7) expect(saturation(solubility(t))).toBeCloseTo(t, 6);
    expect(solubility(60)).toBe(110);
  });
  it('en básico se completan con las pistas', () => {
    for (const masses of [[2, 1], [1, 2], [2.2, 2.2], [0.8, 0.8], [1.5, 1.5]]) {
      const r = new SolubilityRun();
      r.probe = 0;
      use(r, 'nitrato', () => r.masses[0] >= masses[0]);
      r.probe = 1;
      use(r, 'nitrato', () => r.masses[1] >= masses[1]);
      if (r.unfinished) use(r, 'nitrato', () => !r.unfinished);
      expect(Math.abs(r.masses[0] - r.masses[1])).toBeGreaterThan(0.38);
      use(r, 'agua');
      use(r, 'mechero');
      // Aunque se tarde, el baño espera en cada tubo.
      for (let i = 0; i < 6000; i++) r.tick(0.01);
      for (const i of r.order) { r.probe = i; use(r, 'termometro'); }
      expect([r.step, r.wrong.length, r.read[r.order[0]]! > r.read[r.order[1]]!]).toEqual([6, 0, true]);
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 2]);
    }
    for (const [item, tools, result] of [['dilucion', ['agua', 'pipeta', 'pipeta', 'agua', 'tapon'], 1], ['naoh', ['soda', 'agua', 'bagueta', 'vaso', 'agua', 'tapon'], 0.1]] as const) {
      const r = new SolutionRun(item);
      for (const tool of tools) use(r, tool);
      expect([r.step, r.wrong.length]).toEqual([r.goals.length - 1, 0]);
      expect(r.result).toBeCloseTo(result, 3);
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 2]);
    }
  });
  it('en básico explica los errores y deja terminar lo que quedó a medias', () => {
    const r = new SolubilityRun();
    expect([r.begin('mechero'), r.begin('sal'), r.reveal]).toEqual([false, false, 'nitrato']);
    use(r, 'nitrato', () => r.masses[0] > 0.3);
    r.probe = 1;
    expect([r.begin('nitrato'), r.unfinished]).toEqual([false, true]);
    r.probe = 0;
    use(r, 'nitrato', () => r.masses[0] > 1);
    expect(r.step).toBe(1);
    const d = new SolutionRun('dilucion');
    expect([d.begin('pipeta'), d.message.includes('salpicar'), d.begin('soda')]).toEqual([false, true, false]);
    use(d, 'agua', () => d.volume > 20);
    expect([d.step, d.begin('pipeta'), d.unfinished]).toEqual([0, false, true]);
    use(d, 'agua');
    use(d, 'pipeta', () => d.aliquot > 20);
    expect([d.step, d.loaded]).toEqual([1, false]);
    use(d, 'pipeta');
    expect([d.step, d.loaded]).toEqual([2, true]);
  });
  it('los puntos medidos caen sobre la curva', () => {
    for (let i = 0; i < 60; i++) {
      const masses = [0.9 + (i % 5) / 10, 2.1 - (i % 4) / 10, 1.55];
      const r = curve(masses);
      expect([r.slips, r.result! < 1.5]).toEqual([[], true]);
      close(r);
      for (const c of r.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
    }
  });
  it('medir tarde o repetir la masa altera la curva, y se puede calentar otra vez', () => {
    const r = new SolubilityRun('avanzado', () => 0.5);
    dose(r, [2, 1.5, 1]);
    use(r, 'agua');
    use(r, 'mechero', () => r.bath > 60);
    r.probe = 0;
    expect([r.begin('termometro'), r.message.includes('Calienta más')]).toEqual([false, true]);
    use(r, 'mechero');
    wait(r, () => r.bath < 78);
    use(r, 'termometro');
    expect(r.slips).toEqual(['tarde']);
    use(r, 'mechero');
    use(r, 'termometro');
    expect([r.slips, r.begin('termometro')]).toEqual([[], false]);
    expect(curve([1.5, 1.52, 1], () => 0.5).slips).toEqual(['parecidos']);
  });
  it('la molaridad sale cerca de la pedida y los errores la alejan', () => {
    for (const item of ['dilucion', 'naoh'] as const) {
      for (let i = 0; i < 40; i++) {
        const r = solution(item);
        expect([r.slips, Math.abs(r.result! / r.target - 1) < 0.03]).toEqual([[], true]);
        close(r);
        for (const c of r.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
        expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
      }
      expect(solution(item, { volume: 104 }).slips).toEqual(['aforo']);
      const short = solution(item, { volume: 95 });
      expect(short.result!).toBeGreaterThan(short.target * 1.02);
    }
    expect(solution('dilucion', { amount: 1.2 }).slips).toEqual(['alicuota']);
    expect(solution('dilucion', { first: false }).slips).toEqual(['orden']);
    expect(solution('naoh', { amount: 1.3 }).slips).toEqual(['masa']);
  });
  it('sin disolver, el NaOH se queda en el vaso', () => {
    const r = new SolutionRun('naoh', 'avanzado', () => 0.5);
    use(r, 'soda', () => r.soda >= r.needed - 0.001);
    expect(r.begin('vaso')).toBe(false);
    use(r, 'agua', () => r.cupWater >= 30);
    use(r, 'bagueta', () => r.stir > 0.5);
    use(r, 'vaso');
    use(r, 'agua', () => r.volume >= 99.9);
    use(r, 'tapon');
    expect([r.slips, r.result! < 0.13]).toEqual([['disolver'], true]);
  });
  it('siempre se puede terminar, aunque se exagere con todo', () => {
    const d = new SolutionRun('dilucion', 'avanzado', () => 0.1);
    use(d, 'agua');
    use(d, 'pipeta');
    use(d, 'pipeta');
    expect([d.volume, d.unfinished]).toEqual([106, false]);
    use(d, 'tapon');
    const n = new SolutionRun('naoh', 'avanzado', () => 0.1);
    use(n, 'soda');
    use(n, 'agua');
    use(n, 'bagueta');
    use(n, 'vaso');
    use(n, 'agua');
    use(n, 'tapon');
    for (const r of [d, n]) { close(r, false); expect(r.complete).toBe(true); }
  });
  it('crea los reportes, completos y a medias', async () => {
    const full = [curve([2, 1.5, 1]), solution('dilucion'), solution('naoh', { volume: 105 })];
    for (const r of full) close(r, false);
    const left = (['basico', 'avanzado'] as const).flatMap((mode) => [new SolubilityRun(mode), new SolutionRun('dilucion', mode), new SolutionRun('naoh', mode)]);
    for (const r of left) r.finish();
    for (const r of [...full, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('cinética química', () => {
  const ITEMS: KineticsId[] = ['concentracion', 'temperatura', 'catalizador'];
  const use = (r: KineticsRun, tool: KineticsToolId) => {
    expect([tool, r.begin(tool), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 900 && r.active && !r.enough; i++) r.tick(0.01, 0.02);
    r.end();
  };
  const wait = (r: KineticsRun, s: number) => { for (let t = 0; t < s; t += 0.02) r.tick(0.02); };
  /** Mezcla un par y lo mide, con los atrasos dados. */
  const measure = (r: KineticsRun, pair: number, { start = 0.3, stop = 0.3, stir = r.mode === 'avanzado' } = {}) => {
    use(r, `tubo${pair + 1}` as KineticsToolId);
    wait(r, start);
    use(r, 'cronometro');
    if (stir) use(r, 'bagueta');
    for (let i = 0; i < 9000 && r.trials[pair].blueAt === null; i++) r.tick(0.01);
    wait(r, stop);
    use(r, 'cronometro');
    wait(r, 0.5);
  };
  const prepare = (r: KineticsRun, water = true) => {
    const basic = r.mode === 'basico';
    if (!basic) for (const t of ['persulfato', 'yoduro', ...(water ? ['agua'] : [])] as const) use(r, t as 'agua');
    else if (r.item !== 'catalizador') use(r, 'persulfato');
    if (r.item === 'temperatura') { use(r, 'bano'); wait(r, 7); }
    if (r.item === 'catalizador') (basic ? ['cobre', 'agua'] as const : ['cobre', 'plata', 'agua'] as const).forEach((d, i) => { r.probe = i; use(r, d); });
    return r;
  };
  const close = (r: KineticsRun, correct = true) => {
    for (const id of r.products) expect(r.store(id, id)).toBe(true);
    r.calculate();
    while (r.calculation) r.answer(r.calculation.options.find((o) => o.correct === correct)!);
  };
  const full = (item: KineticsId, options = {}, water = true, random = Math.random) => {
    const r = prepare(new KineticsRun(item, 'avanzado', random), water);
    for (let i = 0; i < r.count; i++) measure(r, i, options);
    return r;
  };

  it('en básico se completan con las pistas, en cualquier orden', () => {
    for (const item of ITEMS) for (const pairs of [[0, 1], [1, 0]]) {
      const r = prepare(new KineticsRun(item));
      for (const i of pairs) measure(r, i);
      expect([item, r.step, r.wrong.length, r.ready]).toEqual([item, r.goals.length - 1, 0, true]);
      const fast = item === 'temperatura' ? 1 : 0;
      expect([r.paceOf(fast), r.trials[fast].time! * 1.8 < r.trials[1 - fast].time!]).toEqual(['rapido', true]);
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 2]);
    }
  });
  it('en básico la reacción espera al cronómetro, y este se detiene solo', () => {
    const r = prepare(new KineticsRun('concentracion'));
    expect([r.begin('hielo'), r.begin('yoduro'), r.reveal]).toEqual([false, false, null]);
    r.begin('cronometro');
    expect([r.refused, r.running]).toEqual([true, false]);
    use(r, 'tubo1');
    wait(r, 20);
    expect(r.trials[0].blueAt).toBeNull();
    r.begin('cronometro');
    wait(r, 2);
    r.begin('cronometro');
    expect([r.refused, r.running]).toEqual([true, true]);
    wait(r, 20);
    expect([r.running, r.trials[0].time! < 11, r.step]).toEqual([false, true, 4]);
  });
  it('los tiempos son los de la reacción real y dan orden 1 y k', () => {
    for (let n = 0; n < 40; n++) {
      const r = full('concentracion');
      expect(r.slips).toEqual([]);
      expect(Math.abs(r.trials[0].time! - 12.1)).toBeLessThan(0.5);
      expect(Math.abs(r.trials[2].time! - 25.3)).toBeLessThan(0.6);
      expect(Math.abs(r.result! / r.expected - 1)).toBeLessThan(0.05);
      close(r);
      for (const c of r.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      for (const i of [1, 2]) expect(Math.abs(Number(r.calculations[i].options.find((o) => o.correct)!.text.replace(',', '.')) - 1)).toBeLessThan(0.25);
      expect([r.complete, r.rightCalculations]).toEqual([true, 4]);
    }
  });
  it('el calor y el cobre aceleran; la plata no', () => {
    for (let n = 0; n < 20; n++) for (const item of ['temperatura', 'catalizador'] as const) {
      const r = full(item);
      expect([item, r.slips, Math.abs(r.result! / r.expected - 1) < 0.1]).toEqual([item, [], true]);
      if (item === 'catalizador') expect([0, 1, 2].map((i) => r.paceOf(i))).toEqual(['rapido', 'lento', 'medio']);
      close(r);
      for (const c of r.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
    }
  });
  it('el agua que iguala los volúmenes no deja una gota', () => {
    const r = new KineticsRun('catalizador', 'avanzado');
    for (const t of ['persulfato', 'yoduro', 'agua'] as const) use(r, t);
    expect([r.trials.map((t) => t.drop), r.isDrop('agua')]).toEqual([[null, null, null], true]);
  });
  it('en avanzado cada error se nota', () => {
    const half = () => 0.5;
    expect(full('concentracion', { start: 3 }, true, half).slips).toEqual(['cronometro']);
    expect(full('concentracion', { stir: false }, true, half).slips).toEqual(['agitar']);
    const dry = full('concentracion', {}, false, half);
    expect([dry.slips, dry.trials[2].time! < 23]).toEqual([['agua'], true]);
    const cold = new KineticsRun('temperatura', 'avanzado', half);
    for (const t of ['persulfato', 'yoduro', 'agua', 'bano'] as const) use(cold, t);
    measure(cold, 1);
    measure(cold, 0);
    expect([cold.slips, cold.result! < 2]).toEqual([['frio'], true]);
  });
  it('si nadie mide, el ensayo se repite; y se puede detener antes de tiempo', () => {
    const r = prepare(new KineticsRun('concentracion', 'avanzado', () => 0.5));
    use(r, 'tubo1');
    wait(r, 30);
    expect([r.begin('tubo2'), r.message.includes('repetirlo')]).toEqual([false, true]);
    use(r, 'cronometro');
    expect([r.trials[0].poured, r.running]).toEqual([0, false]);
    use(r, 'tubo1');
    use(r, 'cronometro');
    wait(r, 3);
    use(r, 'cronometro');
    expect([r.trials[0].time! < 4, r.slips.includes('cronometro'), r.canGrab('tubo2')]).toEqual([true, true, true]);
  });
  it('crea los reportes, completos y a medias', async () => {
    const done = ITEMS.map((item) => full(item, { start: 2.5, stir: false }));
    for (const r of done) close(r, false);
    const left = (['basico', 'avanzado'] as const).flatMap((mode) => ITEMS.map((item) => new KineticsRun(item, mode)));
    for (const r of left) r.finish();
    for (const r of [...done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('titulación', () => {
  const ITEMS: TitrationId[] = ['hcl', 'vinagre'];
  const use = (r: TitrationRun, tool: TitrationToolId, stop = () => false) => {
    expect([tool, r.begin(tool), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 20000 && r.active && !stop(); i++) r.tick(0.01);
    r.end();
  };
  /** Deja caer NaOH: rápido al inicio y a gotas al final. */
  const titrate = (r: TitrationRun, extra = 0) => {
    r.begin('llave');
    for (let i = 0; i < 40000 && r.active && r.over < extra + 0.02; i++) {
      r.opening = r.over < -2 || extra ? 0.8 : 0;
      r.tick(0.01);
    }
    r.end();
  };
  const full = (item: TitrationId, { rinse = true, extra = 0, mark = 50, random = Math.random, vinegar = 5, first = true } = {}) => {
    const r = new TitrationRun(item, 'avanzado', random);
    if (item === 'vinagre') {
      use(r, 'pipeta', () => r.aliquot >= vinegar);
      use(r, 'pipeta');
      use(r, 'agua', () => r.volume >= mark);
    }
    use(r, 'pipeta');
    use(r, 'pipeta');
    if (first) use(r, 'indicador');
    if (rinse) use(r, 'soda', () => r.level >= 4);
    use(r, 'soda');
    titrate(r, extra);
    return r;
  };
  const close = (r: TitrationRun | HydrolysisRun, correct = true) => {
    for (const id of r.products) expect((r as TitrationRun).store(id as 'palido', id as 'palido')).toBe(true);
    r.calculate();
    while (r.calculation) r.answer(r.calculation.options.find((o) => o.correct === correct)!);
  };

  it('en básico se completan con las pistas y llegan al rosa pálido', () => {
    for (const item of ITEMS) {
      const r = new TitrationRun(item);
      for (const t of item === 'hcl' ? ['pipeta', 'pipeta', 'indicador'] as const : ['soda', 'soda', 'indicador'] as const) use(r, t);
      titrate(r);
      expect([item, r.products, r.wrong.length, r.step]).toEqual([item, ['palido'], 0, r.goals.length - 1]);
      expect(Math.abs(r.spent - (item === 'hcl' ? 20 : 8.35))).toBeLessThan(0.4);
      expect(r.store('palido', 'intenso')).toBe(false);
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 2]);
    }
  });
  it('en básico la llave se cierra sola si no se suelta', () => {
    const r = new TitrationRun('hcl');
    for (const t of ['pipeta', 'pipeta', 'indicador'] as const) use(r, t);
    r.begin('llave');
    for (let i = 0; i < 9000 && r.active; i++) { r.opening = 1; r.tick(0.01); }
    expect([r.ready, r.products]).toEqual([true, ['palido']]);
  });
  it('en avanzado el resultado se acerca al valor real', () => {
    for (let n = 0; n < 40; n++) for (const item of ITEMS) {
      const r = full(item);
      expect([item, r.slips, Math.abs(r.result! / r.expected - 1) < 0.03]).toEqual([item, [], true]);
      close(r);
      for (const c of r.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
    }
    // La cantidad de la guía, 1 mL de vinagre, también sirve.
    expect(Math.abs(full('vinagre', { vinegar: 1 }).spent - 1.67)).toBeLessThan(0.5);
  });
  it('el agua del matraz no cambia el NaOH que se gasta', () => {
    const r = new TitrationRun('hcl', 'avanzado', () => 0.5);
    for (const t of ['pipeta', 'pipeta'] as const) use(r, t);
    const before = r.equivalence;
    use(r, 'agua', () => r.water > 10);
    expect([r.equivalence, r.begin('pipeta')]).toEqual([before, false]);
  });
  it('cada error se nota', () => {
    const half = () => 0.5;
    const dirty = full('hcl', { rinse: false, random: half });
    expect([dirty.slips, dirty.result! > dirty.expected * 1.03]).toEqual([['enjuague'], true]);
    const over = full('hcl', { extra: 1, random: half });
    expect([over.slips, over.products]).toEqual([['exceso'], ['intenso']]);
    expect(full('vinagre', { mark: 52, random: half }).slips).toEqual(['marca']);
    const blind = full('hcl', { first: false, random: half });
    expect([blind.ready, blind.pink]).toEqual([false, 0]);
    use(blind, 'indicador');
    titrate(blind);
    expect([blind.ready, blind.slips.includes('indicador')]).toEqual([true, true]);
  });
  it('si la bureta se vacía se puede llenar otra vez', () => {
    const r = new TitrationRun('hcl', 'avanzado', () => 0.5);
    for (const t of ['pipeta', 'pipeta', 'indicador'] as const) use(r, t);
    use(r, 'soda', () => r.level >= 4);
    use(r, 'soda', () => r.level >= 6);
    titrate(r);
    expect([r.ready, r.begin('llave'), r.message]).toEqual([false, false, 'La bureta está vacía.']);
    use(r, 'soda');
    titrate(r);
    expect([r.ready, r.slips, Math.abs(r.result! / r.expected - 1) < 0.03]).toEqual([true, [], true]);
  });

  // ---------- Equilibrio ----------

  const act = (r: HydrolysisRun, tool: HydrolysisToolId, stop = () => false) => {
    expect([tool, r.begin(tool), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 3000 && r.active && !r.enough && !stop(); i++) r.tick(0.01, 0.03);
    r.end();
  };
  const salts = (mode: 'basico' | 'avanzado', { clean = true, dry = true, stop = SETTLE, order = [0, 1, 2] } = {}) => {
    const r = new HydrolysisRun('sales', mode);
    order.forEach((i, n) => {
      if (n && clean) act(r, 'agua');
      if (n && clean && dry) act(r, 'papel');
      r.probe = i;
      let t = 0;
      act(r, 'phmetro', () => (t += 0.01) >= stop + 0.02);
    });
    return r;
  };
  const acetate = ({ volume = 100, stir = true, mass = 1.4 } = {}) => {
    const r = new HydrolysisRun('hidrolisis', 'avanzado');
    act(r, 'acetato', () => r.mass >= mass);
    r.cupSide = true;
    act(r, 'agua', () => r.cupWater >= 40);
    act(r, 'bagueta', () => !stir && r.stir > 0.5);
    act(r, 'vaso');
    r.cupSide = false;
    act(r, 'agua', () => r.volume >= volume);
    for (const t of ['tapon', 'fiola', 'phmetro'] as const) act(r, t);
    return r;
  };

  it('en básico cada sal va según su pH, en cualquier orden', () => {
    for (const order of [[0, 1, 2], [2, 0, 1], [1, 2, 0]]) {
      const r = salts('basico', { order });
      expect([r.ready, r.wrong.length, r.step]).toEqual([true, 0, r.goals.length - 1]);
      expect(r.store('acida', 'neutra')).toBe(false);
      close(r);
      expect(r.complete).toBe(true);
    }
    const r = new HydrolysisRun('sales');
    act(r, 'phmetro');
    r.probe = 1;
    expect([r.begin('phmetro'), r.begin('papel')]).toEqual([false, false]);
    const h = new HydrolysisRun('hidrolisis');
    for (const t of ['vaso', 'agua', 'tapon', 'fiola', 'phmetro'] as const) act(h, t);
    expect([h.ready, h.wrong.length, h.step, Math.abs(h.read[0]! - 8.99) < 0.05]).toEqual([true, 0, h.goals.length - 1, true]);
    close(h);
    expect(h.complete).toBe(true);
  });
  it('en avanzado el pHmetro sucio, mojado o apurado desvía la lectura', () => {
    expect([salts('avanzado').slips, salts('avanzado').result! < 0.03]).toEqual([[], true]);
    const dirty = salts('avanzado', { clean: false });
    expect([dirty.slips, dirty.result! > 0.3]).toEqual([['enjuague'], true]);
    expect(salts('avanzado', { dry: false }).slips).toEqual(['secar']);
    expect(salts('avanzado', { stop: 0.5 }).slips).toEqual(['lectura']);
  });
  it('Kh sale cerca del valor conocido con distintas masas', () => {
    for (let n = 0; n < 20; n++) for (const mass of [0.8, 1.4, 2.6]) {
      const r = acetate({ mass });
      expect([r.slips, Math.abs(r.result! / r.expected - 1) < 0.16]).toEqual([[], true]);
      close(r);
      for (const c of r.calculations) expect(new Set(c.options.map((o) => o.text)).size).toBe(3);
      expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
    }
    expect(acetate({ volume: 104 }).slips).toEqual(['marca']);
    expect(acetate({ stir: false }).slips).toEqual(['disolver']);
    expect([scientific(5.6e-10, 1), scientific(9.999e-6)]).toEqual(['5,6\u00a0×\u00a010⁻¹⁰', '1,00\u00a0×\u00a010⁻⁵']);
  });
  it('crean los reportes, completos y a medias', async () => {
    const done = [full('hcl', { extra: 1 }), full('vinagre', { rinse: false }), salts('avanzado', { clean: false }), acetate({ volume: 105 })];
    for (const r of done) close(r, false);
    const left = (['basico', 'avanzado'] as const).flatMap((mode) => [...ITEMS.map((i) => new TitrationRun(i, mode)), ...(['sales', 'hidrolisis'] as HydrolysisId[]).map((i) => new HydrolysisRun(i, mode))]);
    for (const r of left) r.finish();
    for (const r of [...done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('recorrido', () => {
  const DIRECTIONS: Direction[] = ['arriba', 'abajo', 'izquierda', 'derecha'];
  /** Todo lo que se puede alcanzar caminando desde donde se aparece. */
  const explore = (world: World, from: Spot) => {
    const key = ({ x, y }: Spot) => `${Math.round(x / 4)},${Math.round(y / 4)}`;
    const seen = new Set<string>();
    const found = new Set<string>();
    const exits = new Set<string>();
    const queue = [from];
    while (queue.length) {
      const at = queue.pop()!;
      if (seen.has(key(at))) continue;
      seen.add(key(at));
      world.at = at;
      if (world.focus) found.add(JSON.stringify(world.focus.action));
      if (world.crossing) { exits.add(world.crossing); continue; }
      const { w, h } = world.scene;
      if (at.x <= 0 || at.y <= 0 || at.x >= w || at.y >= h) throw new Error(`Se sale de ${world.scene.id}`);
      for (const direction of DIRECTIONS) {
        world.at = at;
        for (let i = 0; i < 3; i++) world.walk(direction, 0.016);
        queue.push(world.at);
      }
    }
    return { found, exits };
  };

  it.each(['basico', 'avanzado'] as const)('desde cada entrada se llega a todas las puertas, mesas y salidas: %s', (mode) => {
    const world = new World(LABS, mode);
    world.ready = true;
    expect(world.scene.id).toBe('espera');
    for (const scene of [...world.scenes.values()]) {
      for (const from of Object.values(scene.arrive) as Spot[]) {
        world.scene = scene;
        world.cars = [];
        world.at = from;
        expect([scene.id, world.crossing]).toEqual([scene.id, null]);
        const { found, exits } = explore(world, from);
        const actions = scene.things.flatMap((t) => (t.action ? [t] : []));
        for (const { action, kind } of actions) if (kind !== 'salida') expect(found).toContain(JSON.stringify(action));
        expect([...exits].sort()).toEqual(actions.flatMap(({ action }) => (action!.type === 'ir' ? [action!.to] : [])).sort());
      }
    }
  }, 30_000);
  it('sin equipo de protección los laboratorios no abren', () => {
    const world = new World(LABS, 'basico');
    world.go('quimica');
    const inside = world.scenes.get('quimica')!.arrive.lab0!;
    const cross = () => { world.at = { ...inside }; for (let i = 0; i < 60 && !world.crossing; i++) world.walk('arriba', 0.016); return world.crossing; };
    expect(cross()).toBeNull();
    expect(world.focus?.action).toEqual({ type: 'ir', to: 'lab0' });
    world.ready = true;
    expect(cross()).toBe('lab0');
  });
  it('las personas caminan sin atravesar paredes ni muebles, y los autos frenan', () => {
    for (const id of ['espera', 'quimica'] as const) {
      const world = new World(LABS, 'basico');
      world.scene = world.scenes.get(id)!;
      world.cars = [];
      const walkers = world.scene.people.filter((p) => p.route.length > 1);
      const arrived = new Map(walkers.map((p) => [p, new Set<number>()]));
      for (let t = 0; t < 140; t += 0.05) {
        world.tick(0.05);
        for (const one of walkers) {
          const inWall = world.scene.solids.some((s) => one.at.x + 4 > s.x && one.at.x - 4 < s.x + s.w && one.at.y > s.y && one.at.y - 3 < s.y + s.h);
          expect([id, one.says, Math.round(one.at.x / 16), Math.round(one.at.y / 16), inWall]).toEqual([id, one.says, expect.anything(), expect.anything(), false]);
          one.route.forEach((r, i) => { if (r === one.at) arrived.get(one)!.add(i); });
        }
      }
      for (const [one, seen] of arrived) expect([one.says, seen.size]).toEqual([one.says, one.route.length]);
    }
    const world = new World(LABS, 'basico');
    world.at = { x: world.scene.w / 2, y: world.cars[0].y + 8 };
    for (let t = 0; t < 30; t += 0.05) {
      world.tick(0.05);
      for (const car of world.cars) expect(world.at.x > car.x - 4 && world.at.x < car.x + car.w + 4 && world.at.y > car.y && world.at.y < car.y + car.h).toBe(false);
    }
    expect(world.cars.some((car) => car.stopped)).toBe(true);
  });
  it('se aparece libre, y al salir se vuelve a la puerta por la que se entró', () => {
    const world = new World(LABS, 'basico');
    world.ready = true;
    for (const to of ['quimica', 'lab0', 'quimica', 'lab4', 'quimica', 'espera'] as const) {
      const from = world.scene.id;
      world.go(to);
      const start = world.at;
      expect(DIRECTIONS.filter((d) => { world.at = start; return world.walk(d, 0.016); }).length).toBeGreaterThan(1);
      world.at = start;
      if (from.startsWith('lab')) expect(world.focus?.action).toEqual({ type: 'ir', to: from });
    }
  });
  it('cada laboratorio abierto tiene una mesa por experimento', () => {
    for (const mode of ['basico', 'avanzado'] as const) {
      const { scenes } = new World(LABS, mode);
      LABS.forEach((lab, i) => {
        const placed = scenes.get(`lab${i}`)?.things.filter((t) => t.kind === 'mesa') ?? [];
        expect(placed.map((t) => t.label![0])).toEqual(tables(lab, mode).map((_, n) => `Experimento ${n + 1}`));
        if (lab.id) expect(placed.length).toBeGreaterThan(0);
      });
    }
  });
});

describe('electroquímica', () => {
  const go = (r: GalvanicRun | ElectrolysisRun, tool: string, stop = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 3000 && r.active && !r.enough && !stop(); i++) r.tick(0.01, 0.03);
    r.end();
  };
  const close = (r: GalvanicRun | ElectrolysisRun) => {
    for (const p of r.products) expect(r.store(p, p)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      expect([r.calculation.options.length, new Set(r.calculation.options.map((o) => o.text)).size]).toEqual([3, 3]);
      r.answer(r.calculation.options.find((o) => o.correct)!);
    }
  };
  const clip = (r: GalvanicRun, id: 'rojo' | 'negro', bar: 'cobre' | 'zinc') => { r.probe = bar; go(r, id); };
  const cell = ({ water = 0, sand = true, swap = false } = {}) => {
    const r = new GalvanicRun('avanzado');
    go(r, 'cuso4', () => r.copper >= 100);
    if (water) go(r, 'agua', () => r.water >= water);
    go(r, 'znso4');
    if (sand) go(r, 'lija');
    for (const t of ['cobre', 'zinc', 'pocillo']) go(r, t);
    clip(r, 'rojo', swap ? 'zinc' : 'cobre');
    clip(r, 'negro', swap ? 'cobre' : 'zinc');
    go(r, 'voltimetro');
    return r;
  };
  const split = ({ minutes = 7, flip = false, mistake = false } = {}) => {
    const r = new ElectrolysisRun('electrolisis', 'avanzado');
    go(r, 'ki', () => r.solution >= 45);
    go(r, 'grafito');
    r.limb = flip ? 1 : 0; go(r, 'negro');
    r.limb = flip ? 0 : 1; go(r, 'rojo');
    go(r, 'fuente', () => r.minutes >= minutes);
    const take = (pole: string) => { r.limb = r.pole(0) === pole ? 0 : 1; go(r, 'pipeta'); go(r, 'pipeta'); };
    if (mistake) { take('catodo'); go(r, 'cloroformo'); expect(r.samples[0].side).toBe(null); }
    take('catodo');
    go(r, 'fenolftaleina');
    take('anodo');
    go(r, 'cloroformo');
    go(r, 'bagueta');
    return r;
  };

  it('la pila básica se arma en cualquier orden de barras y cables', () => {
    for (const [a, b] of [['cobre', 'zinc'], ['zinc', 'cobre']] as const) {
      const r = new GalvanicRun();
      expect(r.begin('pocillo')).toBe(false);
      for (const t of [a, b, 'pocillo']) go(r, t);
      r.probe = 'zinc';
      expect([r.begin('rojo'), r.begin('voltimetro')]).toEqual([false, false]);
      clip(r, 'negro', 'zinc');
      clip(r, 'rojo', 'cobre');
      go(r, 'voltimetro');
      expect([r.ready, r.step, Math.abs(r.reading! - 1.1) < 0.02, r.store('anodo', 'catodo')]).toEqual([true, r.goals.length - 1, true, false]);
      close(r);
      expect(r.complete).toBe(true);
    }
  });
  it('el voltaje sigue a Nernst, y los errores lo alteran', () => {
    for (const water of [0, 30, 100]) {
      const r = cell({ water });
      expect([r.slips, Math.abs(r.reading! - r.expected) < 0.021]).toEqual([[], true]);
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
    }
    expect([cell({ sand: false }).slips, cell({ sand: false }).reading! < 1.03]).toEqual([['lija'], true]);
    expect([cell({ swap: true }).slips, cell({ swap: true }).reading! < -1]).toEqual([['polaridad'], true]);
    const r = new GalvanicRun('avanzado');
    expect([r.begin('zinc'), r.begin('voltimetro')]).toEqual([false, false]);
  });
  it('los cables se pueden cambiar de barra antes de medir', () => {
    const r = new GalvanicRun('avanzado');
    for (const t of ['cuso4', 'znso4', 'lija', 'cobre', 'zinc', 'pocillo']) go(r, t);
    clip(r, 'rojo', 'zinc');
    clip(r, 'negro', 'cobre');
    clip(r, 'rojo', 'cobre');
    expect(r.clips).toEqual({ rojo: 'cobre', negro: 'zinc' });
  });
  it('la electrólisis básica prueba un solo lado', () => {
    for (const item of ['catodo', 'anodo'] as const) {
      const r = new ElectrolysisRun(item);
      expect([r.begin('fuente'), r.begin('pipeta')]).toEqual([false, false]);
      go(r, 'grafito');
      go(r, 'fuente', () => r.minutes > 3);
      expect(r.begin('pipeta')).toBe(false);
      go(r, 'fuente');
      r.limb = item === 'catodo' ? 1 : 0;
      expect(r.begin('pipeta')).toBe(false);
      r.limb = item === 'catodo' ? 0 : 1;
      go(r, 'pipeta');
      go(r, 'pipeta');
      expect(r.begin(item === 'catodo' ? 'cloroformo' : 'fenolftaleina')).toBe(false);
      go(r, item === 'catodo' ? 'fenolftaleina' : 'cloroformo');
      if (item === 'anodo') go(r, 'bagueta');
      expect([r.ready, r.step, r.products]).toEqual([true, r.goals.length - 1, [item]]);
      close(r);
      expect(r.complete).toBe(true);
    }
  });
  it('en avanzado el cátodo es la barra del cable negro, sea cual sea', () => {
    for (const flip of [false, true]) {
      const r = split({ flip });
      expect([r.slips, r.products, Math.abs(r.result! - (r.amps * 420) / 192.97) < 0.005]).toEqual([[], ['catodo', 'anodo'], true]);
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
    }
    expect(split({ minutes: 3 }).slips).toEqual(['tiempo']);
    expect(split({ mistake: true }).slips).toEqual(['prueba']);
  });
  it('una gota a medias se completa en el mismo tubo', () => {
    const r = new ElectrolysisRun('catodo');
    for (const t of ['grafito', 'fuente', 'pipeta', 'pipeta']) go(r, t);
    go(r, 'fenolftaleina', () => r.samples[0].added > 0.4);
    expect([r.ready, r.begin('bagueta')]).toEqual([false, false]);
    go(r, 'fenolftaleina');
    expect(r.ready).toBe(true);
  });
  it('crean los reportes, completos y a medias', async () => {
    const done = [cell({ sand: false, swap: true, water: 50 }), split({ minutes: 2, mistake: true })];
    for (const r of done) close(r);
    const left = (['basico', 'avanzado'] as const).flatMap((mode) => [new GalvanicRun(mode), new ElectrolysisRun(mode === 'basico' ? 'anodo' : 'electrolisis', mode)]);
    for (const r of left) r.finish();
    for (const r of [...done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('densidad', () => {
  const go = (r: SolidRun | LiquidRun, tool: string, stop = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 3000 && r.active && !stop(); i++) r.tick(0.01);
    r.end();
  };
  const at = (r: SolidRun, piece: string, station: 'balanza' | 'regla' | 'probeta') => { r.station = station; go(r, piece); };
  const close = (r: SolidRun | LiquidRun) => {
    for (const p of r.products) expect(r.store(p as never, p as never)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      expect([r.calculation.options.length, new Set(r.calculation.options.map((o) => o.text)).size]).toEqual([3, 3]);
      r.answer(r.calculation.options.find((o) => o.correct)!);
    }
  };
  const solids = ({ zero = true, dry = true, ruler = true } = {}) => {
    const r = new SolidRun('solidos', 'avanzado');
    if (zero) go(r, 'balanza');
    go(r, 'agua', () => r.water >= 40);
    at(r, 'p0', 'balanza');
    at(r, 'p0', ruler ? 'regla' : 'probeta');
    at(r, 'p1', 'balanza');
    at(r, 'p1', 'probeta');
    at(r, 'p2', 'probeta');
    if (dry) go(r, 'papel');
    at(r, 'p2', 'balanza');
    return r;
  };
  const liquids = ({ zero = true, dry = true, full = true } = {}) => {
    const r = new LiquidRun('avanzado');
    if (zero) go(r, 'balanza');
    expect(r.begin('agua')).toBe(false);
    for (const t of ['a', 'b']) go(r, t);
    r.near = 'a'; go(r, 'agua');
    r.near = 'b'; go(r, 'muestra', () => !full && r.flasks.b.volume > 18);
    if (dry) go(r, 'papel');
    for (const t of ['b', 'a']) go(r, t);
    return r;
  };

  it('en básico cada sólido se reconoce por su densidad', () => {
    for (let n = 0; n < 15; n++) {
      const stone = new SolidRun('piedra');
      stone.station = 'probeta';
      expect(stone.begin('p0')).toBe(false);
      at(stone, 'p0', 'balanza');
      go(stone, 'agua');
      at(stone, 'p0', 'probeta');
      expect([stone.ready, stone.step, Math.abs(stone.result! / stone.expected - 1) < 0.01]).toEqual([true, 3, true]);
      close(stone);
      const balls = new SolidRun('esferas');
      for (const s of ['balanza', 'regla'] as const) for (const p of ['p1', 'p0']) at(balls, p, s);
      expect([balls.ready, balls.step, balls.store('vidrio', 'acero')]).toEqual([true, 4, false]);
      close(balls);
      expect([stone.complete, balls.complete]).toEqual([true, true]);
    }
  });
  it('en avanzado las medidas bien hechas dan la densidad, por regla o por agua', () => {
    for (let n = 0; n < 30; n++) for (const ruler of [true, false]) {
      const r = solids({ ruler });
      expect([r.slips, r.ready]).toEqual([[], true]);
      r.pieces.forEach((p, i) => expect(Math.abs(r.densityOf(i)! / STUFF[p.stuff].density - 1)).toBeLessThan(0.06));
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
    }
    expect(solids({ zero: false }).slips).toEqual(['cero']);
    expect(solids({ dry: false }).slips).toEqual(['mojado']);
  });
  it('una piedra no se mide con la regla ni sin agua que la cubra', () => {
    const r = new SolidRun('solidos', 'avanzado');
    r.station = 'regla';
    expect(r.begin('p1')).toBe(false);
    r.station = 'probeta';
    expect(r.begin('p1')).toBe(false);
    expect(r.begin('papel')).toBe(false);
  });
  it('el picnómetro distingue los líquidos', () => {
    const basic = new LiquidRun();
    expect(basic.begin('a')).toBe(false);
    basic.near = 'b'; go(basic, 'agua'); go(basic, 'b');
    basic.near = 'a'; go(basic, 'muestra'); go(basic, 'a');
    expect([basic.ready, basic.step, basic.kind('a')]).toEqual([true, 4, 'menos']);
    close(basic);
    expect(basic.complete).toBe(true);
    for (let n = 0; n < 30; n++) {
      const r = liquids();
      expect([r.slips, Math.abs(r.result! - r.expected) < 0.005, new Set(r.products).size]).toEqual([[], true, 2]);
      close(r);
      expect([r.complete, r.rightCalculations]).toEqual([true, 3]);
    }
    expect([liquids({ zero: false }).slips, liquids({ dry: false }).slips, liquids({ full: false }).slips]).toEqual([['cero'], ['mojado'], ['lleno']]);
  });
  it('crean los reportes, completos y a medias', async () => {
    const done = [solids({ zero: false, dry: false }), liquids({ full: false })];
    for (const r of done) close(r);
    const left = [new SolidRun('piedra'), new SolidRun('esferas'), new SolidRun('solidos', 'avanzado'), new LiquidRun(), new LiquidRun('avanzado')];
    for (const r of left) r.finish();
    for (const r of [...done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('conservación de la masa', () => {
  const wait = (r: BottleRun | WoolRun, seconds: number) => { for (let i = 0; i < seconds * 50; i++) r.tick(0.02); };
  const go = (r: BottleRun | WoolRun, tool: string, stop = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 3000 && r.active && !stop(); i++) r.tick(0.01);
    r.end();
  };
  const close = (r: BottleRun | WoolRun) => {
    for (const p of r.products) expect(r.store(p, p)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      expect([r.calculation.options.length, new Set(r.calculation.options.map((o) => o.text)).size]).toEqual([3, 3]);
      r.answer(r.calculation.options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const gas = (grams: number, { cap = true, late = false, hurry = false } = {}) => {
    const r = new BottleRun('gas', 'avanzado');
    go(r, 'caco3', () => r.solid >= grams);
    go(r, 'tubo');
    if (cap && !late) go(r, 'tapa');
    go(r, 'cuaderno');
    if (late) go(r, 'tapa');
    go(r, 'botella');
    if (!hurry) wait(r, 5);
    if (cap) { go(r, 'cuaderno'); go(r, 'tapa'); if (!hurry) wait(r, 3); }
    go(r, 'cuaderno');
    return r;
  };
  const wool = ({ open = true, cold = true } = {}) => {
    const r = new WoolRun();
    go(r, 'lana');
    if (open) go(r, 'pinza');
    go(r, 'cuaderno');
    go(r, 'fosforo');
    expect(r.begin('cuaderno')).toBe(false);
    wait(r, cold ? 10 : 5.1);
    go(r, 'cuaderno');
    return r;
  };

  it('en básico la masa solo baja si el gas puede salir', () => {
    for (const item of ['azucar', 'abierto', 'cerrado'] as const) for (let n = 0; n < 10; n++) {
      const r = new BottleRun(item);
      const steps = [item === 'azucar' ? 'agua' : 'caco3', 'tubo', ...(item === 'cerrado' ? ['tapa'] : []), 'cuaderno', 'botella'];
      for (const s of steps) { if (s !== 'botella' && s !== 'cuaderno') expect(r.canGrab('botella')).toBe(r.tube); go(r, s); }
      expect([r.begin('cuaderno'), r.refused]).toEqual([false, true]);
      wait(r, 5);
      go(r, 'cuaderno');
      expect([r.ready, r.step, r.products]).toEqual([true, r.goals.length - 1, [item === 'abierto' ? 'menos' : 'igual']]);
      if (item === 'abierto') expect(Math.abs(r.result! - 0.35)).toBeLessThan(0.02);
      else expect(r.closed ?? r.after).toBe(r.before);
      expect(r.store(r.fate, 'mas')).toBe(false);
      close(r);
    }
  });
  it('en avanzado el CO₂ que sale coincide con el cálculo', () => {
    for (const g of [0.5, 0.7, 0.88, 1, 1.02, 1.2, 1.5]) for (let n = 0; n < 5; n++) {
      const r = gas(g);
      expect([r.slips, r.closed, Math.abs(r.result! - r.expected) < 0.015]).toEqual([[], r.before, true]);
      close(r);
      expect(r.rightCalculations).toBe(3);
    }
    expect(gasOf(1.5)).toBeCloseTo(0.44);
  });
  it('en avanzado los descuidos se informan', () => {
    expect([gas(1, { cap: false }).slips, gas(1, { late: true }).slips, gas(1, { hurry: true }).slips]).toEqual([['abierta'], ['tapa'], ['prisa']]);
    for (const o of [{ cap: false }, { late: true }, { hurry: true }]) close(gas(1, o));
    const r = new BottleRun('gas', 'avanzado');
    expect(r.begin('tubo')).toBe(false);
    go(r, 'caco3', () => r.solid > 0.6);
    go(r, 'tubo');
    expect(r.begin('botella')).toBe(false);
  });
  it('la lana de acero pesa más después de arder', () => {
    for (let n = 0; n < 20; n++) {
      const r = wool();
      expect([r.slips, Math.abs(r.result! - r.expected) < 0.015, r.products]).toEqual([[], true, ['mas']]);
      close(r);
      const bad = wool({ open: false, cold: false });
      expect([bad.slips, bad.result! > 0 && bad.result! < r.result!]).toEqual([['apretada', 'caliente'], true]);
      close(bad);
    }
  });
  it('crean los reportes, completos y a medias', async () => {
    const done = [gas(1.2), gas(1, { late: true }), wool({ cold: false })];
    for (const r of done) close(r);
    const left = [new BottleRun('azucar'), new BottleRun('abierto'), new BottleRun('cerrado'), new BottleRun('gas', 'avanzado'), new WoolRun()];
    for (const r of left) r.finish();
    for (const r of [...done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('ensayo a la llama', () => {
  const go = (r: FlameRun, tool: string, place: PlaceId = 'llama') => {
    r.place = place;
    expect([tool, place, r.begin(tool as never), r.message]).toEqual([tool, place, true, r.message]);
    for (let i = 0; i < 2000 && r.active; i++) r.tick(0.01);
  };
  const close = (r: FlameRun) => {
    for (const p of r.products) expect(r.store(p, p)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      expect([r.calculation.options.length, new Set(r.calculation.options.map((o) => o.text)).size]).toEqual([3, 3]);
      r.answer(r.calculation.options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const test = (r: FlameRun, i: number, clean = true) => {
    if (clean && r.residue.length) go(r, 'asa', 'hcl');
    go(r, 'asa', i as 0);
    go(r, 'asa');
  };
  const start = (item: 'incognitas' | 'mezcla', air = true) => {
    const r = new FlameRun(item, 'avanzado');
    expect(r.begin('asa') && r.at === 'llama').toBe(false);
    r.end();
    r.load = null;
    go(r, 'fosforo');
    if (air) go(r, 'aire');
    return r;
  };

  it('en básico: el hollín, los colores y el asa limpia', () => {
    const r = new FlameRun('aire');
    expect([r.begin('c0'), r.canGrab('aire')]).toEqual([false, false]);
    for (const t of ['fosforo', 'c1', 'aire', 'c0']) go(r, t);
    expect([r.ready, r.step, r.bowlOf('amarilla'), r.store('azul', 'amarilla')]).toEqual([true, r.goals.length - 1, 1, false]);
    close(r);
    for (const item of ['comunes', 'otras'] as const) for (const [a, b] of [[0, 1], [1, 0]] as const) {
      const s = new FlameRun(item);
      s.place = 'llama';
      expect(s.begin('asa')).toBe(false);
      test(s, a);
      s.place = b;
      expect(s.begin('asa')).toBe(false);
      test(s, b);
      expect([s.ready, s.step, s.slotIds.length]).toEqual([true, s.goals.length - 1, 3]);
      close(s);
    }
  });
  it('en avanzado cada muestra muestra su color si el asa está limpia', () => {
    const found = new Set<string>();
    for (let n = 0; n < 60; n++) {
      const r = start('incognitas');
      expect([new Set(r.slotIds).size, [...r.slotIds].sort()]).toEqual([3, r.metals.map(([m]) => m).sort()]);
      for (const i of [0, 1, 2]) test(r, i);
      r.metals.forEach(([m], i) => { found.add(m); expect(r.seen[i]!.text).toBe(METALS[m].seen); });
      expect(r.slips).toEqual([]);
      close(r);
      expect([r.hits, r.rightCalculations]).toEqual([3, 3]);
    }
    expect(found.size).toBe(6);
  });
  it('un asa sucia o una llama amarilla engañan, y repetir bien lo corrige', () => {
    const r = start('incognitas');
    const na = r.metals.findIndex(([m]) => m === 'na');
    const other = (na + 1) % 3;
    test(r, na);
    test(r, other, false);
    expect([r.slips, r.seen[other]!.text]).toEqual([['sucia'], METALS.na.seen]);
    test(r, (na + 2) % 3);
    expect(r.ready).toBe(true);
    test(r, other);
    expect([r.slips, r.ready]).toEqual([[], true]);
    close(r);
    const dim = start('incognitas', false);
    for (const i of [0, 1, 2]) test(dim, i);
    expect(dim.slips).toEqual(['amarilla']);
    close(dim);
  });
  it('el vidrio azul descubre al potasio', () => {
    for (let n = 0; n < 12; n++) for (const glass of [true, false]) {
      const r = start('mezcla');
      for (const i of [0, 1, 2]) test(r, i);
      if (glass) { go(r, 'vidrio'); for (const i of [0, 1, 2]) test(r, i); }
      const mixed = r.metals.findIndex((m) => m.length > 1);
      expect(r.seen[mixed]!.text.includes('violeta')).toBe(glass);
      close(r);
      expect(r.slips).toEqual(glass ? [] : ['vidrio']);
    }
  });
  it('crean los reportes, completos y a medias', async () => {
    const done = start('mezcla');
    for (const i of [0, 1, 2]) test(done, i);
    close(done);
    const left = (['aire', 'comunes', 'otras'] as const).map((i) => new FlameRun(i)).concat(new FlameRun('incognitas', 'avanzado'), new FlameRun('mezcla', 'avanzado'));
    for (const r of left) r.finish();
    for (const r of [done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('destilación y cromatografía', () => {
  type Any = InkRun | MilkRun | StillRun;
  const run = (r: Any, until = () => false, limit = 4000) => { for (let i = 0; i < limit && r.active && !until(); i++) r.tick(0.02, 0.05); };
  const go = (r: Any, tool: string, until?: () => boolean) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    run(r, until);
    if (r.active) r.end();
  };
  const wait = (r: InkRun, cm: number, limit = 3000) => { for (let i = 0; i < limit && r.front < cm; i++) r.tick(0.02); };
  const close = (r: Any) => {
    for (const p of r.products) expect(r.store(p as never, p as never)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      expect([r.calculation.question, r.calculation.options.length, new Set(r.calculation.options.map((o) => o.text)).size]).toEqual([r.calculation.question, 3, 3]);
      r.answer(r.calculation.options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const ink = (depth = 1, out = 10) => {
    const r = new InkRun('avanzado');
    go(r, 'plumon');
    go(r, 'alcohol', () => r.depth >= depth);
    go(r, 'hoja');
    wait(r, out);
    return r;
  };
  const still = (beads = true, cold = true, stop: (r: StillRun) => boolean = (r) => r.temperature > 90) => {
    const r = new StillRun('avanzado');
    if (beads) go(r, 'perlas');
    if (cold) go(r, 'llave');
    go(r, 'mechero', () => stop(r));
    return r;
  };

  it('en básico exigen el orden y se completan', () => {
    const a = new InkRun();
    expect([a.begin('hoja'), a.begin('alcohol'), a.begin('agua')]).toEqual([false, false, false]);
    for (const t of ['plumon', 'alcohol', 'hoja']) go(a, t);
    const before = a.wrong.length;
    expect([a.begin('hoja'), a.wrong.length]).toEqual([false, before]);
    for (let i = 0; i < 3000; i++) a.tick(0.02);
    expect(a.front).toBeCloseTo(10, 0);
    go(a, 'hoja');
    expect([a.ready, a.step, a.slips, a.store('azul', 'rojo')]).toEqual([true, a.goals.length - 1, [], false]);
    close(a);
    const b = new MilkRun();
    expect([b.begin('vaso'), b.begin('bagueta')]).toEqual([false, false]);
    for (const t of ['vinagre', 'bagueta', 'vaso']) go(b, t);
    expect([b.ready, b.step]).toEqual([true, b.goals.length - 1]);
    close(b);
    const c = new StillRun();
    expect([c.begin('mechero'), c.begin('llave')]).toEqual([false, false]);
    for (const t of ['perlas', 'llave', 'mechero']) go(c, t);
    expect([c.ready, c.step, Math.round(c.collected)]).toEqual([true, c.goals.length - 1, 25]);
    expect(c.purity).toBeGreaterThan(0.7);
    close(c);
  });
  it('el Rf no depende de cuándo se saca el papel, salvo si llegó al borde', () => {
    for (const cm of [7.5, 9, 11]) {
      const r = ink(1, cm);
      go(r, 'hoja');
      expect(r.slips).toEqual([]);
      for (const id of INKS) expect(Math.abs(r.measured(id) - r.rf[id])).toBeLessThan(0.02);
      close(r);
      expect(r.rightCalculations).toBe(3);
    }
    const late = ink(1, 11.99);
    for (let i = 0; i < 300; i++) late.tick(0.02);
    go(late, 'hoja');
    expect(late.slips).toEqual(['borde']);
    expect(late.measured('azul')).toBeGreaterThan(late.rf.azul + 0.02);
    close(late);
    const early = ink(1, 4);
    go(early, 'hoja');
    expect(early.slips).toEqual(['pronto']);
    close(early);
    const deep = ink(2.5, 9);
    go(deep, 'hoja');
    expect([deep.slips, deep.washed > 0.3]).toEqual([['sumergida'], true]);
    close(deep);
  });
  it('la destilación conserva el volumen y concentra el alcohol', () => {
    expect([boil(0).temperature, boil(1).temperature, boil(0.5).vapor > 0.5]).toEqual([100, 78.4, true]);
    const good = still();
    expect([good.slips, good.ready]).toEqual([[], true]);
    expect(good.purity).toBeGreaterThan(0.7);
    expect(good.purity).toBeLessThan(0.956);
    for (const r of [good, still(false), still(true, false)]) expect(r.left + r.collected + r.lost).toBeCloseTo(60, 6);
    close(good);
    expect(good.rightCalculations).toBe(3);
  });
  it('cada descuido al destilar se nota', () => {
    const good = still();
    const jumpy = still(false);
    expect([jumpy.slips, jumpy.purity < good.purity - 0.03]).toEqual([['perlas'], true]);
    const warm = still(true, false);
    expect([warm.slips, warm.collected < good.collected / 2]).toEqual([['agua'], true]);
    const late = still(true, true, () => false);
    expect([late.slips, late.active, late.purity < 0.6, late.begin('mechero')]).toEqual([['tarde'], null, true, false]);
    const short = still(true, true, (r) => r.collected >= 7);
    expect(short.slips).toEqual(['poco']);
    // Se puede seguir mientras no se guarde nada.
    go(short, 'mechero', () => short.temperature > 90);
    expect(short.slips).toEqual([]);
    for (const r of [jumpy, warm, late, short]) close(r);
    const cold = still(true, true, (r) => r.heat > 0.5);
    expect([cold.ready, cold.collected, cold.products]).toEqual([false, 0, []]);
  });
  it('crean los reportes, completos y a medias', async () => {
    const done = ink();
    go(done, 'hoja');
    close(done);
    const full = still();
    close(full);
    const left = [new InkRun(), new MilkRun(), new StillRun(), new InkRun('avanzado'), new StillRun('avanzado')];
    for (const r of left) r.finish();
    for (const r of [done, full, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('tipos de reacciones', () => {
  type Any = TubeRun | TrioRun | BakeRun;
  const wait = (r: Any, seconds: number) => { for (let i = 0; i < seconds * 50; i++) r.tick(0.02); };
  const go = (r: Any, tool: string, until: () => boolean = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 3000 && r.active && !until(); i++) r.tick(0.02);
    if (r.active) r.end();
  };
  const close = (r: Any) => {
    for (const p of r.products) expect(r.store(p, p)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      expect([r.calculation.question, r.calculation.options.length, new Set(r.calculation.options.map((o) => o.text)).size]).toEqual([r.calculation.question, 3, 3]);
      r.answer(r.calculation.options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const into = (r: TrioRun, place: Place, tool: string) => { r.place = place; go(r, tool); };
  const bake = (grams: number, minutes = 20, cool = 8) => {
    const r = new BakeRun();
    go(r, 'cuaderno');
    go(r, 'bicarbonato', () => r.soda >= grams);
    for (const t of ['cuaderno', 'capsula']) go(r, t);
    go(r, 'mechero', () => r.minutes >= minutes);
    wait(r, cool);
    for (const t of ['capsula', 'cuaderno']) go(r, t);
    return r;
  };

  it('en básico cada tubo exige su orden y se completa', () => {
    for (const item of Object.keys(TUBES) as TubeId[]) {
      const r = new TubeRun(item);
      for (const t of TUBES[item].rack.filter((x) => x !== TUBES[item].steps[0])) expect([item, t, r.begin(t), r.message.length > 5]).toEqual([item, t, false, true]);
      r.wrong.length = 0;
      for (const t of TUBES[item].steps) {
        if (item === 'redox' && t === 'astilla') {
          expect([r.begin(t), r.wrong.length]).toEqual([false, 0]);
          wait(r, 4);
        }
        go(r, t);
      }
      expect([r.ready, r.step, r.products, r.slotIds.includes(item)]).toEqual([true, r.goals.length - 1, [item], true]);
      expect(r.store(item, r.slotIds.find((s) => s !== item)!)).toBe(false);
      close(r);
    }
  });
  it('si se retira antes el mechero, se puede seguir', () => {
    const r = new TubeRun('descomposicion');
    go(r, 'bicarbonato');
    go(r, 'mechero', () => r.extent > 0.4);
    expect([r.step, r.begin('astilla')]).toEqual([1, false]);
    go(r, 'mechero');
    expect(r.step).toBe(2);
  });
  it('los tres tubos se clasifican, y sin indicador no se ve la neutralización', () => {
    const r = new TrioRun();
    into(r, 0, 'fenol');
    expect(r.pink).toBe(1);
    into(r, 0, 'hcl');
    into(r, 1, 'naoh');
    into(r, 2, 'aluminio');
    expect(r.ready).toBe(false);
    wait(r, 7);
    expect([r.ready, r.pink, r.slips]).toEqual([true, 0, []]);
    close(r);
    expect([r.hits, r.rightCalculations]).toEqual([3, 3]);
    const blind = new TrioRun();
    into(blind, 2, 'aluminio');
    into(blind, 0, 'hcl');
    into(blind, 1, 'naoh');
    wait(blind, 7);
    expect([blind.ready, blind.slips]).toEqual([true, ['ciega']]);
    close(blind);
  });
  it('en los tres tubos lo que no reacciona se explica, y lo que falta se completa en su tubo', () => {
    const r = new TrioRun();
    const works = ['0fenol', '0hcl', '1naoh', '2aluminio'];
    for (const p of [0, 1, 2] as Place[]) for (const t of TRIO_RACK) if (!works.includes(`${p}${t}`)) { r.place = p; expect([p, t, r.begin(t), r.message.length > 5]).toEqual([p, t, false, true]); }
    r.place = 1;
    go(r, 'naoh', () => r.amount(1, 'naoh') > 0.4);
    r.place = 0;
    expect([r.begin('naoh'), r.begin('fenol'), r.message]).toEqual([false, false, 'Falta un poco de NaOH en el tubo 2.']);
    into(r, 1, 'naoh');
    expect(r.seen[1]).not.toBeNull();
  });
  it('la masa que se va es la que predice la ecuación', () => {
    for (const g of [0.5, 0.9, 1.4, 2]) {
      const r = bake(g);
      expect([r.slips, r.ready]).toEqual([[], true]);
      expect(r.lost).toBeCloseTo(r.soda * GONE, 6);
      expect(Math.abs(r.result! - 1)).toBeLessThan(0.07);
      close(r);
      expect(r.rightCalculations).toBe(3);
    }
    const raw = bake(1.5, 6);
    expect([raw.slips, raw.result! < 0.8]).toEqual([['crudo'], true]);
    close(raw);
    const hot = bake(1.5, 20, 0);
    expect([hot.slips, hot.result! > 1.05]).toEqual([['caliente'], true]);
    close(hot);
    const r = new BakeRun();
    expect([r.begin('bicarbonato'), r.begin('mechero'), r.begin('capsula')]).toEqual([false, false, false]);
  });
  it('crean los reportes, completos y a medias', async () => {
    const done = bake(1);
    close(done);
    const left = [...(Object.keys(TUBES) as TubeId[]).map((i) => new TubeRun(i)), new TrioRun(), new BakeRun()];
    for (const r of left) r.finish();
    for (const r of [done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('precisión y exactitud', () => {
  type Any = WeighRun | VolumeRun;
  const go = (r: Any, tool: string, until: () => boolean = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 3000 && r.active && !until(); i++) r.tick(0.02);
    if (r.active) r.end();
  };
  const weigh = (r: WeighRun, place: Seat, until?: () => boolean) => { r.place = place; go(r, 'pesa', until); };
  const fill = (r: VolumeRun, v: VesselId, ml = MARK_ML) => { r.near = v; go(r, v === 'pipeta' ? 'pera' : 'agua', () => r.level[v] >= ml); };
  const close = (r: Any) => {
    for (const p of r.products) expect(r.store(p as never, p as never)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      const { question, options } = r.calculation;
      expect([question, options.length >= 3, new Set(options.map((o) => o.text)).size]).toEqual([question, true, options.length]);
      r.answer(options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const range = (v: number[]) => Math.max(...v) - Math.min(...v);

  it('cada balanza se comporta como dice su tipo', () => {
    for (let n = 0; n < 60; n++) {
      const r = new WeighRun('balanzas');
      for (const i of [0, 1, 2] as Seat[]) for (let k = 0; k < 3; k++) weigh(r, i);
      const of = (k: string) => r.readings[r.kinds.indexOf(k as never)];
      expect(Math.abs(mean(of('ambas')) - 50) < 0.1 && range(of('ambas')) < 0.1).toBe(true);
      expect(Math.abs(mean(of('precisa')) - 50) > 1 && range(of('precisa')) < 0.1).toBe(true);
      expect(Math.abs(mean(of('exacta')) - 50) < 0.1 && range(of('exacta')) > 2).toBe(true);
      expect([r.ready, r.slips]).toEqual([true, []]);
      close(r);
      expect([r.hits, r.rightCalculations]).toEqual([3, 3]);
    }
  });
  it('en avanzado, quitar la pesa antes anota un número que no es', () => {
    for (let n = 0; n < 60; n++) {
      const r = new WeighRun('balanzas');
      const early = 0.25 + Math.random() * 0.5;
      for (const i of [2, 0, 1] as Seat[]) for (let k = 0; k < 3; k++) { let t = 0; weigh(r, i, () => (t += 0.01) > early); }
      expect([r.ready, r.slips]).toEqual([true, ['prisa']]);
      close(r);
    }
  });
  it('en básico se pesa primero en A, y soltar antes no anota nada', () => {
    const r = new WeighRun('pesadas');
    for (const t of WEIGH_RACK.slice(1)) expect([t, r.begin(t), r.message.length > 5]).toEqual([t, false, true]);
    r.place = 1;
    expect(r.begin('pesa')).toBe(false);
    weigh(r, 0, () => true);
    expect([r.readings[0].length, r.step]).toEqual([0, 0]);
    for (const i of [0, 1] as Seat[]) for (let k = 0; k < 3; k++) weigh(r, i);
    expect([r.ready, r.step]).toEqual([true, r.goals.length - 1]);
    expect(r.store(r.kinds[0], 'exacta')).toBe(false);
    close(r);
  });
  it('poner en cero quita el error sistemático', () => {
    const r = new WeighRun('tara');
    expect(r.begin('tarar')).toBe(false);
    weigh(r, 0);
    expect([r.readings[0], r.begin('pesa')]).toEqual([[52], false]);
    go(r, 'tarar');
    weigh(r, 0);
    expect([r.readings[0], r.ready]).toEqual([[52, 50], true]);
    close(r);
  });
  it('el vaso se equivoca más que la probeta, y la probeta más que la pipeta', () => {
    for (let n = 0; n < 60; n++) {
      const r = new VolumeRun(n % 2 ? 'avanzado' : 'basico');
      for (const v of VESSELS) { fill(r, v); go(r, v); }
      expect([r.ready, r.slips, r.error('vaso') > r.error('probeta'), r.error('probeta') > r.error('pipeta')]).toEqual([true, [], true, true]);
      close(r);
    }
  });
  it('en avanzado se puede llenar mal, y repetirlo', () => {
    for (let n = 0; n < 200; n++) {
      const r = new VolumeRun('avanzado');
      for (const v of VESSELS) { fill(r, v, 16 + Math.random() * 14); go(r, v); }
      expect(r.ready).toBe(true);
      close(r);
    }
    const r = new VolumeRun('avanzado');
    fill(r, 'vaso', 29.9);
    go(r, 'vaso');
    expect(r.slips).toEqual(['raya']);
    fill(r, 'vaso');
    go(r, 'vaso');
    expect(r.slips).toEqual([]);
  });
  it('explica lo que no sirve al medir el volumen', () => {
    const r = new VolumeRun();
    for (const v of VESSELS) for (const t of VOLUME_RACK) if (`${v}${t}` !== 'vasoagua') { r.near = v; expect([v, t, r.begin(t), r.message.length > 5]).toEqual([v, t, false, true]); }
    for (const v of VESSELS) expect(r.begin(v)).toBe(false);
  });
  it('crean los reportes, completos y a medias', async () => {
    const done = new VolumeRun('avanzado');
    for (const v of VESSELS) { fill(done, v); go(done, v); }
    close(done);
    const left = [new WeighRun('pesadas'), new WeighRun('tara'), new WeighRun('balanzas'), new VolumeRun(), new VolumeRun('avanzado')];
    for (const r of left) r.finish();
    for (const r of [done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('estados de la materia', () => {
  type Any = CurveRun | LensRun | IodineRun | MeltRun | VacuumRun;
  const go = (r: Any, tool: string, until: () => boolean = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 6000 && r.active && !until(); i++) r.tick(0.02);
    if (r.active) r.end();
  };
  const close = (r: Any) => {
    for (const p of r.products) expect(r.store(p as never, p as never)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      const { question, options } = r.calculation;
      expect([question, options.length, new Set(options.map((o) => o.text)).size]).toEqual([question, 3, 3]);
      r.answer(options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const refuses = (r: Any, tools: string[]) => { for (const t of tools) expect([t, r.begin(t as never), r.message.length > 5]).toEqual([t, false, true]); };
  /** Calienta fuerte hasta `soft` y suave después; anota cuando se fundió `part`. */
  const melt = (soft: number, part: number, random = Math.random) => {
    const r = new MeltRun('avanzado', random);
    go(r, 'muestra');
    go(r, 'termometro');
    expect(r.begin('mechero')).toBe(true);
    for (let i = 0; i < 9000 && r.melted <= part; i++) {
      if (r.strong && r.bath > r.melts - soft) expect(r.begin('llama')).toBe(true);
      r.tick(0.02);
    }
    expect([r.begin('cuaderno'), r.active, r.ready]).toEqual([true, null, true]);
    return r;
  };
  const flask = (r: VacuumRun, i: 0 | 1, stop: () => boolean) => { r.near = i; go(r, 'tapon'); go(r, 'bomba', stop); };

  it('la temperatura se detiene a 0 y a 100 °C', () => {
    expect([curve(0), curve(0.1), curve(0.35), curve(0.72), curve(1)].map(Math.round)).toEqual([-10, 0, 0, 100, 100]);
    for (let q = 0; q < 1; q += 0.01) expect(curve(q + 0.01)).toBeGreaterThanOrEqual(curve(q));
    const r = new CurveRun();
    refuses(r, CURVE_RACK.slice(1));
    go(r, 'hielo');
    refuses(r, ['mechero', 'sal']);
    go(r, 'termometro');
    go(r, 'mechero', () => r.heat > 0.5);
    expect([r.ready, r.step]).toEqual([false, 2]);
    go(r, 'mechero');
    expect([r.ready, r.store('derrite', 'calienta')]).toEqual([true, false]);
    close(r);
  });
  it('la superlupa se usa en los tres frascos, en cualquier orden', () => {
    const r = new LensRun();
    refuses(r, LENS_RACK.slice(1));
    for (const p of [...PHASES].reverse()) { r.near = p; go(r, 'lupa'); if (!r.ready) refuses(r, ['lupa']); }
    close(r);
  });
  it('el yodo se tapa antes de calentarlo y pasa al vidrio', () => {
    const r = new IodineRun();
    refuses(r, IODINE_RACK.slice(1));
    go(r, 'yodo');
    refuses(r, ['mechero']);
    go(r, 'vidrio');
    go(r, 'mechero');
    expect([r.extent, r.ready]).toEqual([1, true]);
    close(r);
  });
  it('con calma se reconoce el sólido; con prisa, el termómetro engaña', () => {
    for (const seed of [0.1, 0.5, 0.9]) {
      const calm = melt(8, 0.08, () => seed);
      expect([calm.slips, Math.abs(calm.noted! - calm.melts) < 3]).toEqual([[], true]);
      close(calm);
      expect([calm.right, calm.rightCalculations]).toEqual([true, 3]);
      const rush = melt(-90, 0.08, () => seed);
      expect([rush.slips, rush.noted! - rush.melts > 3.5]).toEqual([['rapido'], true]);
      close(rush);
      const late = melt(8, 0.99, () => seed);
      expect(late.slips).toEqual(['tarde']);
      close(late);
    }
    const r = new MeltRun();
    refuses(r, MELT_RACK.filter((t) => t !== 'muestra' && t !== 'termometro'));
    refuses(r, ['cuaderno']);
  });
  it('el agua más tibia necesita menos presión para hervir', () => {
    for (let n = 0; n < 20; n++) {
      const r = new VacuumRun();
      refuses(r, VACUUM_RACK.slice(1));
      for (const i of [1, 0] as const) flask(r, i, () => r.boiling(i));
      const [hot, warm] = [r.holds.indexOf('nevado'), r.holds.indexOf('avion')];
      expect([r.ready, r.slips, r.noted[hot]! > r.noted[warm]!]).toEqual([true, [], true]);
      close(r);
      expect([r.hits, r.rightCalculations]).toEqual([2, 3]);
    }
    const r = new VacuumRun();
    flask(r, 0, () => r.pressure[0] < 80);
    expect([r.noted[0], r.slips]).toEqual([null, []]);
    go(r, 'bomba');
    expect(r.slips).toEqual(['pasado']);
    flask(r, 1, () => false);
    close(r);
  });
  it('crean los reportes, completos y a medias', async () => {
    const left = [new CurveRun(), new LensRun(), new IodineRun(), new MeltRun(), new VacuumRun()];
    for (const r of left) r.finish();
    const done = melt(8, 0.1);
    close(done);
    for (const r of [done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('el mol', () => {
  type Any = ClipRun | MoleRun | FormulaRun;
  const go = (r: Any, tool: string, until: () => boolean = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 6000 && r.active && !until(); i++) r.tick(0.02);
    if (r.active) r.end();
  };
  const close = (r: Any) => {
    for (const p of r.products) expect(r.store(p as never, p as never)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      const { question, options } = r.calculation;
      expect([question, options.length, new Set(options.map((o) => o.text)).size]).toEqual([question, 3, 3]);
      r.answer(options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const refuses = (r: Any, tools: string[]) => { for (const t of tools) expect([t, r.begin(t as never), r.message.length > 5]).toEqual([t, false, true]); };
  const find = (item: FormulaItem, mass: number, { minutes = 14, cool = 8, lid = true } = {}) => {
    const r = new FormulaRun(item);
    go(r, 'cuaderno');
    go(r, 'muestra', () => r.sample >= mass);
    for (const t of ['cuaderno', 'recipiente']) go(r, t);
    if (item === 'oxido' && lid) go(r, 'tapa');
    go(r, 'mechero', () => r.minutes >= minutes);
    for (let i = 0; i < cool * 50; i++) r.tick(0.02);
    for (const t of ['recipiente', 'cuaderno']) go(r, t);
    expect(r.ready).toBe(true);
    return r;
  };

  it('el montón se cuenta con dos pesadas', () => {
    for (let n = 0; n < 40; n++) {
      const r = new ClipRun();
      refuses(r, CLIP_RACK.slice(1));
      go(r, 'diez');
      go(r, 'monton');
      expect(Math.round((r.noted.monton! / r.noted.diez!) * 10)).toBe(r.count);
      expect(r.store(r.pile, r.pile === 'c50' ? 'c100' : 'c50')).toBe(false);
      close(r);
    }
  });
  it('se pesa un mol de cada sustancia, en cualquier orden', () => {
    const r = new MoleRun();
    refuses(r, MOLAR_RACK.slice(3));
    go(r, 'hierro', () => r.amount.hierro > 0.4);
    expect(r.step).toBe(0);
    for (const m of [...MOLARS].reverse()) { go(r, m); if (!r.ready) refuses(r, [m]); }
    expect(MOLARS.map((m) => r.mass(m))).toEqual([18.02, 32.06, 55.85]);
    close(r);
  });
  it('con cuidado, las masas dan la fórmula', () => {
    for (const mass of [0.5, 0.8, 1.3, 2]) {
      const [blue, white] = [find('hidrato', mass), find('oxido', mass)];
      expect([blue.slips, white.slips]).toEqual([[], []]);
      expect(Math.abs(blue.ratio! - 5)).toBeLessThan(0.6);
      expect(Math.abs(white.ratio! - 1)).toBeLessThan(0.06);
      for (const r of [blue, white]) { close(r); expect([r.right, r.rightCalculations]).toEqual([true, 3]); }
    }
  });
  it('los errores cambian el resultado', () => {
    const cases: [FormulaRun, string, boolean][] = [
      [find('hidrato', 1.5, { minutes: 6 }), 'crudo', false], [find('hidrato', 1.5, { minutes: 24 }), 'quemado', true], [find('hidrato', 1.5, { cool: 0 }), 'caliente', true],
      [find('oxido', 1.5, { minutes: 6 }), 'crudo', false], [find('oxido', 1.5, { lid: false }), 'humo', false], [find('oxido', 1.5, { cool: 0 }), 'caliente', false],
    ];
    for (const [r, slip, more] of cases) {
      expect([r.item, slip, r.slips, r.ratio! > (r.item === 'hidrato' ? 5 : 1)]).toEqual([r.item, slip, [slip], more]);
      close(r);
    }
    for (const item of Object.keys(CASES) as FormulaItem[]) {
      for (let minutes = 4; minutes < 24; minutes += 0.5) for (const mass of [0.5, 1.1, 2]) close(find(item, mass, { minutes, lid: minutes % 1 === 0 }));
      refuses(new FormulaRun(item), FORMULA_RACK);
    }
  });
  it('no se anota un cambio que la balanza no ve', () => {
    const r = new FormulaRun('oxido');
    go(r, 'cuaderno');
    go(r, 'muestra', () => r.sample >= 0.5);
    for (const t of ['cuaderno', 'recipiente']) go(r, t);
    go(r, 'mechero', () => r.minutes >= 3);
    go(r, 'recipiente');
    refuses(r, ['cuaderno']);
  });
  it('crean los reportes, completos y a medias', async () => {
    const left: Any[] = [new ClipRun(), new MoleRun(), new FormulaRun('hidrato'), new FormulaRun('oxido')];
    for (const r of left) r.finish();
    const done = [find('hidrato', 1), find('oxido', 1)];
    done.forEach(close);
    for (const r of [...done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('química ambiental', () => {
  type Any = TurbidRun | RainRun | ColorRun | PlasticRun | CopperRun;
  const go = (r: Any, tool: string, until: () => boolean = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 6000 && r.active && !until(); i++) r.tick(0.02, 0.02);
    if (r.active) r.end();
  };
  const wait = (r: Any, seconds: number) => { for (let i = 0; i < seconds * 50; i++) r.tick(0.02, 0); };
  const close = (r: Any) => {
    for (const p of r.products) expect(r.store(p as never, p as never)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      const { question, options } = r.calculation;
      expect([question, options.length, new Set(options.map((o) => o.text)).size]).toEqual([question, 3, 3]);
      r.answer(options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const refuses = (r: Any, tools: string[]) => { for (const t of tools) expect([t, r.begin(t as never), r.message.length > 5]).toEqual([t, false, true]); };
  const turbid = () => {
    const r = new TurbidRun();
    refuses(r, TURBID_RACK.filter((t) => t !== 'alumbre').concat('vaso'));
    go(r, 'alumbre');
    refuses(r, ['vaso', 'alumbre']);
    go(r, 'bagueta');
    refuses(r, ['vaso']);
    wait(r, 5);
    expect(r.step).toBe(3);
    go(r, 'vaso');
    return r;
  };
  const rain = () => {
    const r = new RainRun();
    refuses(r, RAIN_RACK.filter((t) => t !== 'indicador'));
    for (const t of ['indicador', 'azufre', 'fosforo']) go(r, t);
    expect([r.step, r.burning]).toEqual([3, true]);
    refuses(r, ['marmol', 'fosforo']);
    wait(r, 6);
    expect(r.pH).toBeLessThan(3.5);
    go(r, 'marmol');
    return r;
  };
  const color = () => {
    const r = new ColorRun();
    refuses(r, ['tenida', 'sal', 'papel', 'bagueta']);
    for (const b of BEDS) go(r, b);
    for (const b of [...BEDS].reverse()) { r.near = b; go(r, 'tenida'); if (!r.ready) refuses(r, ['tenida']); }
    return r;
  };
  const plastics = (shake = true) => {
    const r = new PlasticRun();
    refuses(r, ['bagueta', 'papel', 'cuaderno']);
    for (const l of LIQUID_IDS) {
      r.near = l;
      for (const p of PIECES) go(r, p);
      if (shake) go(r, 'bagueta');
    }
    go(r, 'cuaderno');
    return r;
  };
  const copper = (lime: number, mix = true) => {
    const r = new CopperRun();
    refuses(r, COPPER_RACK.filter((t) => t !== 'cal').concat('vaso'));
    go(r, 'cal', () => r.lime >= lime);
    go(r, 'bagueta', mix ? undefined : () => r.mixed > lime * 0.7);
    go(r, 'vaso');
    go(r, 'tira');
    expect(r.ready).toBe(true);
    return r;
  };

  it('el agua turbia se aclara, pero no es para beber', () => {
    const r = turbid();
    expect([r.store('agua', 'beber'), r.message.includes('microbios')]).toEqual([false, true]);
    close(r);
  });
  it('el azufre quemado vuelve ácida el agua', () => close(rain()));
  it('el carbón retiene el tinte y la arena no', () => close(color()));
  it('cada plástico se reconoce por dónde flota', () => {
    for (let n = 0; n < 20; n++) {
      const r = plastics();
      const pattern = Object.fromEntries(PIECES.map((p) => [r.plastic(p), LIQUID_IDS.map((l: LiquidId) => (r.seen[p][l] ? 1 : 0)).join('')]));
      expect(pattern).toEqual({ pp: '111', pead: '011', ps: '001', pet: '000' });
      close(r);
      expect([r.hits, r.slips]).toEqual([4, []]);
    }
    const hasty = plastics(false);
    expect([hasty.slips, PIECES.every((p) => hasty.seen[p].agua)]).toEqual([['burbujas'], true]);
  });
  it('la cal justa limpia el agua; poca o demasiada, no', () => {
    for (let lime = 0.06; lime < 2; lime += 0.03) {
      const r = copper(lime);
      const good = r.mixed >= 1 && r.pH <= 9;
      expect([lime, r.clean, r.slips]).toEqual([lime, good, good ? [] : r.mixed < 1 ? ['poca'] : ['exceso']]);
      close(r);
      expect([r.right, r.rightCalculations]).toEqual([true, 3]);
    }
    expect([1.05, 1.15, 1.22].map((l) => copper(l).clean)).toEqual([true, true, true]);
    expect(copper(1.2, false).slips).toEqual(['grumos', 'poca']);
  });
  it('crean los reportes, completos y a medias', async () => {
    const left: Any[] = [new TurbidRun(), new RainRun(), new ColorRun(), new PlasticRun(), new CopperRun()];
    for (const r of left) r.finish();
    const done: Any[] = [turbid(), rain(), color(), plastics(), copper(1.1)];
    done.forEach(close);
    for (const r of [...done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
  });
});

describe('química orgánica y polímeros', () => {
  type Any = StarchRun | SlimeRun | SoapRun | AspirinRun | RightRun;
  const go = (r: Any, tool: string, until: () => boolean = () => false) => {
    expect([tool, r.begin(tool as never), r.message]).toEqual([tool, true, r.message]);
    for (let i = 0; i < 6000 && r.active && !until(); i++) r.tick(0.02, 0.02);
    if (r.active) r.end();
  };
  const wait = (r: Any, until: () => boolean) => { for (let i = 0; i < 6000 && !until(); i++) r.tick(0.02, 0); };
  const close = (r: Any) => {
    for (const p of r.products) expect(r.store(p as never, p as never)).toBe(true);
    if (r.mode === 'avanzado') r.calculate();
    while (r.calculation) {
      const { question, options } = r.calculation;
      expect([question, options.length, new Set(options.map((o) => o.text)).size]).toEqual([question, 3, 3]);
      r.answer(options.find((o) => o.correct)!);
    }
    expect(r.complete).toBe(true);
  };
  const refuses = (r: Any, tools: string[]) => { for (const t of tools) expect([t, r.begin(t as never), r.message.length > 5]).toEqual([t, false, true]); };
  const starch = () => {
    const r = new StarchRun();
    refuses(r, ['bagueta', 'mechero', 'sal']);
    for (const t of ['glicerina', 'almidon', 'vinagre']) { go(r, t); refuses(r, [t]); }
    for (const t of ['bagueta', 'mechero']) go(r, t);
    expect(r.canGrab('seca')).toBe(false);
    wait(r, () => r.dry >= 1);
    refuses(r, STARCH_RACK);
    for (const t of ['seca', 'blanda']) go(r, t);
    return r;
  };
  const slime = () => {
    const r = new SlimeRun();
    refuses(r, SLIME_RACK.slice(1));
    for (const t of ['cola', 'borax', 'bagueta', 'lupa']) go(r, t);
    return r;
  };
  const soap = () => {
    const r = new SoapRun();
    refuses(r, SOAP_RACK.slice(1).concat('vaso', 'tubos'));
    for (const t of ['aceite', 'naoh', 'mechero', 'bagueta', 'vaso', 'tubos']) go(r, t);
    wait(r, () => r.ready);
    return r;
  };
  const aspirin = ({ powder = 1.5, minutes = 16, acid = true, ice = true, wash = 6 } = {}) => {
    const r = new AspirinRun();
    refuses(r, ['hielo', 'piceta', 'fecl', 'placa', 'vaso']);
    go(r, 'salicilico', () => r.powder >= powder);
    go(r, 'anhidrido');
    if (acid) go(r, 'acido');
    go(r, 'placa');
    refuses(r, ['vaso', 'hielo']);
    wait(r, () => r.minutes >= minutes);
    if (r.on) go(r, 'placa');
    if (ice) go(r, 'hielo');
    go(r, 'vaso');
    if (wash) go(r, 'piceta', () => r.wash >= wash);
    go(r, 'fecl');
    expect(r.ready).toBe(true);
    return r;
  };
  const right = (amounts: number[], mix = 1) => {
    const r = new RightRun();
    refuses(r, RIGHT_RACK.slice(1));
    CUP_IDS.forEach((c, i) => {
      r.near = c;
      go(r, 'borax', () => r.borax[c] >= amounts[i]);
      go(r, 'bagueta', () => r.mixed[c] >= r.borax[c] * mix);
      go(r, 'regla');
      if (!r.ready) refuses(r, ['borax', 'bagueta', 'regla']);
    });
    return r;
  };

  it('los tres ejercicios guiados se completan', () => { for (const r of [starch(), slime(), soap()]) { expect(r.step).toBe(r.goals.length - 1); close(r); } });
  it('con cuidado sale aspirina pura y con buen rendimiento', () => {
    for (const powder of [0.5, 1, 1.5, 2]) for (const wash of [5, 8]) {
      const r = aspirin({ powder, wash });
      expect([r.slips, r.pure]).toEqual([[], true]);
      expect(r.yield!).toBeGreaterThan(0.8);
      expect(r.yield!).toBeLessThan(1);
      close(r);
    }
  });
  it('cada descuido cambia la aspirina', () => {
    const cases: [Parameters<typeof aspirin>[0], string, boolean][] = [[{ minutes: 5 }, 'corto', false], [{ acid: false, minutes: 30 }, 'sinacido', false], [{ ice: false }, 'tibio', true], [{ wash: 0 }, 'sinlavar', true], [{ wash: 14 }, 'mucha', true]];
    for (const [how, slip, pure] of cases) {
      const r = aspirin(how);
      expect([slip, r.slips, r.pure]).toEqual([slip, [slip], pure]);
      close(r);
      expect(r.right).toBe(true);
    }
    for (let powder = 0.5; powder <= 2; powder += 0.05) for (const minutes of [1.5, 9, 20]) for (const wash of [0, 2, 9]) close(aspirin({ powder, minutes, wash }));
  });
  it('el slime se estira más con la cantidad intermedia', () => {
    const r = right([1, 4, 8]);
    expect([r.best, r.slips, r.products]).toEqual(['b', [], ['menos', 'mas', 'medio'].map((_, i) => r.rank(CUP_IDS[i]))]);
    close(r);
    expect(r.right).toBe(true);
    expect(right([1, 1, 8]).slips).toEqual(['lejos']);
    expect(right([5, 5.5, 6], 0.7).slips).toContain('grumos');
    for (let b = 0.1; b < 10; b += 0.3) close(right([b, b, b]));
  });
  it('crean los reportes, completos y a medias', async () => {
    const left: Any[] = [new StarchRun(), new SlimeRun(), new SoapRun(), new AspirinRun(), new RightRun()];
    for (const r of left) r.finish();
    const done: Any[] = [starch(), slime(), soap(), aspirin(), right([2, 4, 6])];
    done.forEach(close);
    for (const r of [...done, ...left]) expect((await buildReport(r, 'Ana')).length).toBeGreaterThan(1000);
    expect(ASPIRIN_RACK.length).toBe(6);
    // El rendimiento del PDF es el mismo que se ve en pantalla.
    const r = aspirin({ acid: false });
    const bytes = await buildReport(r, 'Ana');
    const raw = new TextDecoder('latin1').decode(bytes);
    let text = '';
    for (const { index, 0: block } of raw.matchAll(/(?<!end)stream\n[^]*?\nendstream/g)) {
      const body = new Blob([bytes.slice(index + 7, index + block.length - 10)]).stream().pipeThrough(new DecompressionStream('deflate'));
      text += await new Response(body).text().catch(() => '');
    }
    const hex = [...(r.yield! * 100).toFixed(1).replace('.', ',')].map((c) => c.charCodeAt(0).toString(16)).join('').toUpperCase();
    expect(text).toContain(`<${hex}`);
  });
});
