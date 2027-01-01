import { shuffle, type Mode } from './materials';

export type ToolId = 'piceta' | 'acido' | 'bagueta' | 'embudo' | 'mechero' | 'estufa';
export const TOOLS: { id: ToolId; name: string; called: string }[] = [
  { id: 'piceta', name: 'Agua destilada', called: 'agua destilada' },
  { id: 'acido', name: 'HCl 4 M', called: 'HCl 4 M' },
  { id: 'bagueta', name: 'Bagueta', called: 'bagueta' },
  { id: 'embudo', name: 'Embudo con papel', called: 'embudo con papel' },
  { id: 'mechero', name: 'Mechero', called: 'mechero' },
  { id: 'estufa', name: 'Estufa 90 °C', called: 'estufa' },
];
export const toolName = (id: ToolId) => TOOLS.find((t) => t.id === id)!.called;

export const SAMPLE_G = 3;
export const WATER_ML = 20;
export const ACID_ML = 15;
export const ALIQUOT_ML = 5;
/** Gramos de CaCl₂ que deja cada gramo de CaCO₃ al reaccionar con HCl. */
const CACL2_PER_CACO3 = 110.98 / 100.09;
/** Parte de la sal que alcanza a disolverse sin agitar. */
const UNSTIRRED = 0.7;
/** Restos que quedan en el sólido si no se lava, en gramos. */
const UNWASHED_G = 0.06;

const round2 = (n: number) => Math.round(n * 100) / 100;
const number = (n: number, digits: number) => n.toFixed(digits).replace('.', ',').replace('-', '−');
export const grams = (n: number) => `${number(n, 2)}\u00a0g`;
export const percent = (n: number) => `${number((n / SAMPLE_G) * 100, 1)}\u00a0%`;

export interface Composition { sal: number; caliza: number; arena: number }

export interface Step { tool: ToolId; goal: string; hint: string }
/** El procedimiento que se sigue en básico. */
export const STEPS: Step[] = [
  { tool: 'piceta', goal: 'Disuelve la sal sin afectar la caliza ni la arena', hint: 'De los tres, solo la sal se disuelve en agua. El HCl también atacaría la caliza.' },
  { tool: 'bagueta', goal: 'Haz que la sal se disuelva por completo', hint: 'Hay que mover la mezcla sin agregar nada más.' },
  { tool: 'embudo', goal: 'Separa el líquido de los sólidos', hint: 'Busca algo que deje pasar la solución y retenga los granos.' },
  { tool: 'mechero', goal: 'Recupera la sal de 5,00 mL del filtrado', hint: 'El agua tiene que hervir y evaporarse de la cápsula.' },
  { tool: 'acido', goal: 'Disuelve la caliza que quedó con la arena', hint: 'La caliza es CaCO₃. Un ácido la disuelve y libera CO₂.' },
  { tool: 'piceta', goal: 'Quita de la arena los restos de CaCl₂ y ácido', hint: 'Esos restos se disuelven en agua.' },
  { tool: 'estufa', goal: 'Seca la arena para poder pesarla', hint: 'Necesitas calor suave y sin llama, para no quemar el papel.' },
];

export type FaultId = 'agitar' | 'acidoAntes' | 'sinAcido' | 'lavar';
export const FAULTS: Record<FaultId, { short: string; text: string }> = {
  agitar: { short: 'no agitar', text: 'No se agitó antes de filtrar. Parte de la sal quedó sin disolver y se obtuvo menos sal.' },
  acidoAntes: { short: 'usar HCl antes de filtrar', text: 'Se agregó HCl antes de filtrar. La caliza pasó al filtrado como CaCl₂ y se pesó junto con la sal.' },
  sinAcido: { short: 'no usar HCl', text: 'No se usó HCl. La caliza quedó mezclada con la arena y se pesó como si fuera arena.' },
  lavar: { short: 'no lavar el sólido', text: 'No se lavó el sólido al final. Quedaron restos disueltos que, al secarse, aumentaron la masa de arena.' },
};

export interface Choice { text: string; correct: boolean; feedback: string }
export interface Calculation { question: string; data: string; method: string; options: Choice[]; wrong: Choice[]; done: boolean }

const DURATION: Record<ToolId, number> = { piceta: 2.4, acido: 3.2, bagueta: 2.8, embudo: 4, mechero: 3.8, estufa: 2.8 };

export class Mixture {
  phase: 'practica' | 'calculo' | 'completo' = 'practica';
  readonly sample: Composition;
  /** `vaso`: todo junto. `papel`: ya filtrado, con el sólido en el papel y el filtrado aparte. */
  station: 'vaso' | 'papel' = 'vaso';
  water = false;
  acidInBeaker = false;
  stirred = false;
  acidOnPaper = false;
  washed = false;
  /** Masas pesadas; null si aún no se pesan. */
  saltG: number | null = null;
  sandG: number | null = null;
  /** Acción en curso. */
  busy: { tool: ToolId; time: number } | null = null;
  /** Lo último que se observó, o por qué no se pudo usar algo. */
  message = '';
  refused = false;
  readonly used: ToolId[] = [];
  /** En básico, herramientas equivocadas en cada paso. En avanzado, las que no servían en ese momento. */
  readonly wrong: { step: number; tool: ToolId }[] = [];
  calculations: Calculation[] = [];
  complete = false;
  private readonly startedAt = Date.now();
  private finishedAt: number | null = null;

  constructor(readonly mode: Mode = 'basico', private readonly random: () => number = Math.random) {
    const pick = (from: number, step: number, count: number) => round2(from + step * Math.floor(random() * count));
    // Múltiplos de 0,04: la sal de 5 de los 20 mL se pesa exacta con dos decimales.
    const sal = pick(0.8, 0.04, 11);
    const caliza = pick(0.6, 0.05, 9);
    this.sample = { sal, caliza, arena: round2(SAMPLE_G - sal - caliza) };
  }

  /** Paso actual en básico. */
  get step(): number { return this.used.length; }
  get progress(): number { return this.busy ? Math.min(1, this.busy.time / DURATION[this.busy.tool]) : 0; }
  get solutionMl(): number { return (this.water ? WATER_ML : 0) + (this.acidInBeaker ? ACID_ML : 0); }

  canGrab(tool: ToolId): boolean {
    if (this.phase !== 'practica' || this.busy) return false;
    // Ya forman parte del montaje.
    return !(tool === 'embudo' && this.station === 'papel') && !(tool === 'mechero' && this.saltG !== null);
  }

  /** En básico, tras dos errores en un paso se ilumina lo que toca usar. */
  get reveal(): ToolId | null {
    if (this.mode !== 'basico' || this.phase !== 'practica') return null;
    return this.wrong.filter((w) => w.step === this.step).length >= 2 ? STEPS[this.step].tool : null;
  }

  /** Empieza a usar algo sobre la mesa. Devuelve si la acción arrancó. */
  use(tool: ToolId): boolean {
    if (!this.canGrab(tool)) return false;
    const problem = this.mode === 'basico'
      ? (tool === STEPS[this.step].tool ? null : STEPS[this.step].hint)
      : this.impossible(tool);
    this.refused = problem !== null;
    if (problem) {
      this.message = problem;
      this.wrong.push({ step: this.step, tool });
      return false;
    }
    this.busy = { tool, time: 0 };
    return true;
  }

  /** En avanzado solo se rechaza lo que no tendría efecto; lo demás ocurre, aunque arruine el resultado. */
  private impossible(tool: ToolId): string | null {
    const liquid = this.solutionMl > 0;
    if (this.station === 'vaso') {
      switch (tool) {
        case 'piceta': return this.water ? 'El vaso ya tiene sus 20 mL de agua.' : null;
        case 'acido': return this.acidInBeaker ? 'El vaso ya tiene HCl.' : null;
        case 'bagueta': return !liquid ? 'No hay ningún líquido que agitar.' : this.stirred ? 'La mezcla ya está agitada.' : null;
        case 'embudo': return liquid ? null : 'No hay ningún líquido que filtrar.';
        default: return 'Calentarías los tres sólidos juntos, sin separarlos.';
      }
    }
    switch (tool) {
      case 'bagueta': return 'Agitar aquí rompería el papel de filtro.';
      case 'acido': return this.acidOnPaper ? 'El sólido ya recibió HCl.' : null;
      case 'piceta': return this.washed ? 'El sólido ya está lavado.' : null;
      case 'estufa': return this.saltG === null ? 'Todavía falta obtener la sal del filtrado.' : null;
      default: return null;
    }
  }

  tick(dt: number): void {
    if (!this.busy) return;
    this.busy.time += dt;
    if (this.busy.time < DURATION[this.busy.tool]) return;
    const { tool } = this.busy;
    this.busy = null;
    this.message = this.apply(tool);
    this.used.push(tool);
  }

  /** Masa de sal, y de CaCl₂ si hubo ácido, en todo el filtrado. */
  private get dissolvedG(): number {
    const { sal, caliza } = this.sample;
    return sal * (this.stirred ? 1 : UNSTIRRED) + (this.acidInBeaker ? caliza * CACL2_PER_CACO3 : 0);
  }

  private apply(tool: ToolId): string {
    const inBeaker = this.station === 'vaso';
    switch (tool) {
      case 'piceta':
        if (inBeaker) { this.water = true; return 'Se agregaron 20 mL de agua destilada.'; }
        this.washed = true;
        return 'El agua arrastró lo que quedaba disuelto entre los granos.';
      case 'acido':
        if (inBeaker) { this.acidInBeaker = true; return 'Se agregaron 15 mL de HCl 4 M. Hubo burbujas.'; }
        this.acidOnPaper = true;
        this.washed = false;
        return this.acidInBeaker ? 'Se agregaron 15 mL de HCl 4 M. Casi no hubo burbujas.'
          : 'CaCO₃ + 2 HCl → CaCl₂ + H₂O + CO₂. Las burbujas eran CO₂.';
      case 'bagueta':
        this.stirred = true;
        return 'Parte del sólido desapareció: la sal se disolvió. El resto sigue en el fondo.';
      case 'embudo':
        this.station = 'papel';
        return `Se recogieron ${this.solutionMl} mL de filtrado. Se pasaron 5,00 mL a la cápsula.`;
      case 'mechero':
        this.saltG = round2((this.dissolvedG * ALIQUOT_ML) / this.solutionMl);
        return `En la cápsula quedaron ${grams(this.saltG)} de sólido blanco.`;
      case 'estufa': {
        const { sal, caliza, arena } = this.sample;
        const left = this.washed ? 0 : UNWASHED_G + sal * (this.stirred ? 0 : 1 - UNSTIRRED);
        this.sandG = round2(arena + (this.acidInBeaker || this.acidOnPaper ? 0 : caliza) + left);
        this.phase = 'calculo';
        this.calculations = this.buildCalculations();
        return `Se secó y pesó hasta que la masa no cambió: ${grams(this.sandG)}.`;
      }
    }
  }

  /** Composición que se deduce de las masas pesadas. */
  get result(): Composition | null {
    if (this.saltG === null || this.sandG === null) return null;
    const sal = round2((this.saltG * this.solutionMl) / ALIQUOT_ML);
    return { sal, arena: this.sandG, caliza: round2(SAMPLE_G - sal - this.sandG) };
  }

  /** Errores del procedimiento que alteraron las masas. Solo se evalúan si se llegó a pesar. */
  get faults(): FaultId[] {
    const faults: FaultId[] = [];
    if (this.station === 'papel' && !this.stirred) faults.push('agitar');
    if (this.acidInBeaker) faults.push('acidoAntes');
    if (this.sandG !== null && !this.acidInBeaker && !this.acidOnPaper) faults.push('sinAcido');
    if (this.sandG !== null && !this.washed) faults.push('lavar');
    return faults;
  }

  private buildCalculations(): Calculation[] {
    const m = this.saltG!;
    const v = this.solutionMl;
    const { sal, arena, caliza } = this.result!;
    const make = (question: string, data: string, method: string, options: [string, string?][]): Calculation => ({
      question, data, method, wrong: [], done: false,
      // Con algunas muestras dos opciones darían el mismo número: se usa la siguiente.
      options: shuffle(options.filter(([text], i) => options.findIndex(([t]) => t === text) === i).slice(0, 3).map(([text, feedback]) => ({ text, correct: !feedback, feedback: feedback ?? '' })), this.random),
    });
    return [
      make('¿Cuánta sal había en todo el filtrado?',
        `${grams(m)} de sal en 5,00 mL. El filtrado midió ${v} mL.`,
        `${grams(m)} × ${v} mL ÷ 5,00 mL = ${grams(sal)}`, [
          [grams(sal)],
          [grams(m), `Esa es solo la sal de 5,00 mL. El filtrado completo tenía ${v} mL.`],
          [grams(round2(m * 5)), `No se multiplica por 5. Calcula cuántas veces caben 5,00 mL en ${v} mL.`],
        ]),
      make('¿Qué porcentaje de la muestra es arena?',
        `${grams(arena)} de arena seca. La muestra pesaba 3,00 g.`,
        `${grams(arena)} ÷ 3,00 g × 100 = ${percent(arena)}`, [
          [percent(arena)],
          [`${number(arena * 10, 1)} %`, 'Divide la masa de arena entre la masa total de la muestra y multiplica por 100.'],
          [`${number((arena / (SAMPLE_G + arena)) * 100, 1)} %`, 'La arena ya está incluida en los 3,00 g: no la sumes otra vez al total.'],
        ]),
      make('La caliza no se pesó. ¿Cuánta había?',
        `Muestra 3,00 g; sal ${grams(sal)}; arena ${grams(arena)}.`,
        `3,00 g − ${grams(sal)} − ${grams(arena)} = ${grams(caliza)}`, [
          [grams(caliza)],
          [grams(round2(SAMPLE_G - arena)), 'Ahí falta restar la sal.'],
          [grams(round2(SAMPLE_G - sal)), 'Ahí falta restar la arena.'],
          [grams(round2(sal + arena)), 'Esa es la suma de sal y arena. Falta restarla de los 3,00 g.'],
          [grams(SAMPLE_G), 'Esa es la muestra completa. Falta restar la sal y la arena.'],
        ]),
    ];
  }

  get calculation(): Calculation | null { return this.phase === 'calculo' ? this.calculations.find((c) => !c.done)! : null; }

  /** En básico se responde hasta acertar; en avanzado hay un solo intento por cálculo. */
  answer(choice: Choice): void {
    const current = this.calculation;
    if (!current) return;
    if (!choice.correct && !current.wrong.includes(choice)) current.wrong.push(choice);
    if (!choice.correct && this.mode === 'basico') return;
    current.done = true;
    if (this.calculations.every((c) => c.done)) {
      this.complete = true;
      this.finish();
    }
  }

  /** Cálculos resueltos sin errores. */
  get rightCalculations(): number { return this.calculations.filter((c) => c.done && !c.wrong.length).length; }

  /** Corta la práctica donde esté. */
  finish(): void {
    if (this.phase === 'completo') return;
    this.phase = 'completo';
    this.busy = null;
    this.finishedAt = Date.now();
  }

  /** Milisegundos desde que empezó hasta que terminó. */
  get duration(): number { return (this.finishedAt ?? Date.now()) - this.startedAt; }
}
