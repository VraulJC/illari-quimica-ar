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

/** Segundos sobre el mechero hasta que la cápsula queda seca, y dentro de la estufa hasta que la arena lo está. */
export const HEAT_S = 8;
export const DRY_S = 6;
const FILTER_S = 4;
const POUR_S = 3;
/** Recorrido de la bagueta, en unidades de la escena, para disolver toda la sal; y el máximo que cuenta por segundo. */
const STIR_TRAVEL = 9;
const STIR_SPEED = 4;
/** Calor, respecto del necesario para secar, desde el que la sal empieza a saltar de la cápsula. */
export const OVERHEAT = 1.6;

const round2 = (n: number) => Math.round(n * 100) / 100;
const number = (n: number, digits: number) => n.toFixed(digits).replace('.', ',').replace('-', '−');
export const grams = (n: number) => `${number(n, 2)}\u00a0g`;
export const percent = (n: number) => `${number((n / SAMPLE_G) * 100, 1)}\u00a0%`;

export interface Composition { sal: number; caliza: number; arena: number }

export interface Step { tool: ToolId; goal: string; hint: string }
const STIR: Step = { tool: 'bagueta', goal: 'Haz que la sal se disuelva por completo', hint: 'Hay que mover la mezcla sin agregar nada más.' };
const DRY: Step = { tool: 'estufa', goal: 'Seca la arena para poder pesarla', hint: 'Necesitas calor suave y sin llama, para no quemar el papel.' };

export type ExerciseId = 'arena-sal' | 'agua-salada' | 'caliza-arena';
export interface Exercise {
  id: ExerciseId;
  name: string;
  /** Con qué se empieza. */
  start: string;
  steps: Step[];
  /** Idea que queda al terminar. */
  idea: string;
}
/** En básico se hace cada separación por su cuenta. Siempre termina guardando los productos. */
export const EXERCISES: Exercise[] = [
  {
    id: 'arena-sal', name: 'Arena y sal', start: 'El vaso tiene 3,00 g de arena con sal.',
    steps: [
      { tool: 'piceta', goal: 'Disuelve la sal sin afectar la arena', hint: 'La sal se disuelve en agua; la arena no.' },
      STIR,
      { tool: 'embudo', goal: 'Separa el líquido de la arena', hint: 'Busca algo que deje pasar la solución y retenga los granos.' },
      DRY,
    ],
    idea: 'El papel retiene la arena, pero no la sal, porque está disuelta.',
  },
  {
    id: 'agua-salada', name: 'Agua salada', start: 'El vaso tiene 20 mL de agua salada. En la cápsula hay 5,00 mL.',
    steps: [{ tool: 'mechero', goal: 'Recupera la sal de los 5,00 mL', hint: 'El agua tiene que hervir y evaporarse de la cápsula.' }],
    idea: 'El agua se evapora y la sal no. Por eso un filtro no basta: hace falta evaporar.',
  },
  {
    id: 'caliza-arena', name: 'Caliza y arena', start: 'El papel tiene 3,00 g de caliza con arena. Ninguna se disuelve en agua.',
    steps: [
      { tool: 'acido', goal: 'Disuelve la caliza sin afectar la arena', hint: 'La caliza es CaCO₃. Un ácido la disuelve y libera CO₂.' },
      { tool: 'piceta', goal: 'Quita de la arena los restos de CaCl₂ y ácido', hint: 'Esos restos se disuelven en agua.' },
      DRY,
    ],
    idea: 'La caliza reacciona con el ácido y pasa al líquido como CaCl₂. La arena no reacciona.',
  },
];
/** El último paso no usa herramientas: se guardan los productos. */
export const STORE_GOAL = 'Guarda cada producto en su lugar';

/** Lo que se obtiene, y el lugar del estante que le corresponde. */
export type ProductId = 'sal' | 'arena' | 'caliza';
export const PRODUCTS: { id: ProductId; name: string; hint: string }[] = [
  { id: 'sal', name: 'Sal', hint: 'El sólido blanco de la cápsula quedó al evaporar el filtrado.' },
  { id: 'arena', name: 'Arena', hint: 'Lo que secaste en la estufa es lo que no se disolvió.' },
  { id: 'caliza', name: 'Caliza disuelta', hint: 'El líquido del vaso es lo que pasó por el papel después del HCl: lleva CaCl₂.' },
];

/** Avance de una acción, para la barra. `mark` señala el punto suficiente si la barra sigue más allá. */
export interface Gauge { text: string; value: number; mark?: number; state: 'curso' | 'listo' | 'exceso' }

export type FaultId = 'agitar' | 'recalentar' | 'acidoAntes' | 'sinAcido' | 'lavar';
export const FAULTS: Record<FaultId, { short: string; text: string }> = {
  agitar: { short: 'agitar muy poco', text: 'No se agitó lo suficiente antes de filtrar. Parte de la sal quedó sin disolver y se obtuvo menos sal.' },
  recalentar: { short: 'dejar el mechero demasiado tiempo', text: 'El mechero siguió calentando la cápsula ya seca. Parte de la sal saltó y se pesó menos.' },
  acidoAntes: { short: 'usar HCl antes de filtrar', text: 'Se agregó HCl antes de filtrar. La caliza pasó al filtrado como CaCl₂ y se pesó junto con la sal.' },
  sinAcido: { short: 'no usar HCl', text: 'No se usó HCl. La caliza quedó mezclada con la arena y se pesó como si fuera arena.' },
  lavar: { short: 'no lavar el sólido', text: 'No se lavó el sólido al final. Quedaron restos disueltos que, al secarse, aumentaron la masa de arena.' },
};

export interface Choice { text: string; correct: boolean; feedback: string }
export interface Calculation { question: string; data: string; method: string; options: Choice[]; wrong: Choice[]; done: boolean }

export class Mixture {
  phase: 'practica' | 'calculo' | 'completo' = 'practica';
  readonly mode: Mode;
  /** La separación corta que se hace en básico; null si es la mezcla completa. */
  readonly exercise: Exercise | null;
  readonly sample: Composition;
  /** `vaso`: todo junto. `papel`: ya filtrado, con el sólido en el papel y el filtrado aparte. */
  station: 'vaso' | 'papel' = 'vaso';
  /** Líquido agregado al vaso y, ya filtrado, al sólido del papel. */
  waterMl = 0;
  acidMl = 0;
  paperAcidMl = 0;
  washMl = 0;
  /** Parte de la sal del papel que ya arrastró el agua. */
  rinsed = 0;
  /** Avance de cada acción: 1 es suficiente. `heat` puede pasarse. */
  stir = 0;
  filter = 0;
  heat = 0;
  dry = 0;
  /** Masas pesadas; null si aún no se pesan. */
  saltG: number | null = null;
  sandG: number | null = null;
  /** Lo que se está usando sobre la mesa. */
  active: ToolId | null = null;
  /** El mechero o la estufa están en la mano: no calientan. */
  paused = false;
  /** Lugar donde está guardado cada producto. */
  readonly stored = new Map<ProductId, ProductId>();
  /** En básico, lugares equivocados que se intentaron. */
  readonly misstored: { product: ProductId; slot: ProductId }[] = [];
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

  /** Sin separación elegida, es la mezcla completa del nivel avanzado. */
  constructor(exercise: ExerciseId | null = null, private readonly random: () => number = Math.random) {
    this.exercise = EXERCISES.find((e) => e.id === exercise) ?? null;
    this.mode = exercise ? 'basico' : 'avanzado';
    const pick = (from: number, step: number, count: number) => round2(from + step * Math.floor(random() * count));
    // Múltiplos de 0,04: la sal de 5 de los 20 mL se pesa exacta con dos decimales.
    const sal = exercise === 'caliza-arena' ? 0 : pick(0.8, 0.04, 11);
    const caliza = exercise === 'arena-sal' || exercise === 'agua-salada' ? 0 : pick(0.6, 0.05, 9);
    this.sample = { sal, caliza, arena: exercise === 'agua-salada' ? 0 : round2(SAMPLE_G - sal - caliza) };
    if (exercise === 'agua-salada' || exercise === 'caliza-arena') {
      this.station = 'papel';
      this.stir = this.filter = 1;
      if (exercise === 'agua-salada') this.waterMl = WATER_ML;
    }
  }

  /** Paso actual en básico. */
  get step(): number { return this.used.length; }
  private get steps(): Step[] { return this.exercise?.steps ?? []; }
  /** Pasos de la separación, con el de guardar. */
  get totalSteps(): number { return this.steps.length + 1; }
  /** Lo que hay montado sobre la mesa después de filtrar. */
  get hasFunnel(): boolean { return this.station === 'papel' && this.exercise?.id !== 'agua-salada'; }
  get hasCapsule(): boolean { return this.station === 'papel' && (!this.exercise || this.exercise.id === 'agua-salada'); }
  /** Ya se obtuvo y pesó todo. */
  get weighed(): boolean { return (this.exercise?.id === 'agua-salada' ? this.saltG : this.sandG) !== null; }

  get solutionMl(): number { return this.waterMl + this.acidMl; }
  get acidInBeaker(): boolean { return this.acidMl > 0; }
  get acidOnPaper(): boolean { return this.paperAcidMl > 0; }
  get washed(): boolean { return this.washMl >= WATER_ML; }

  canGrab(tool: ToolId): boolean {
    if (this.phase !== 'practica') return false;
    // Lo único que se toma durante una acción es lo que calienta, para retirarlo.
    if (this.active) return this.active === tool && (tool === 'mechero' || tool === 'estufa');
    return !this.weighed && !(tool === 'embudo' && this.hasFunnel);
  }

  /** En básico, tras dos errores en un paso se ilumina lo que toca usar. */
  get reveal(): ToolId | null {
    if (this.mode !== 'basico' || this.phase !== 'practica') return null;
    return this.step < this.steps.length && this.wrong.filter((w) => w.step === this.step).length >= 2 ? this.steps[this.step].tool : null;
  }

  /** Empieza a usar algo sobre la mesa. Devuelve si la acción arrancó. */
  begin(tool: ToolId): boolean {
    if (this.active || !this.canGrab(tool)) return false;
    const pending = this.pending;
    if (pending && pending.tool !== tool) {
      // No es un error: solo falta terminar lo anterior.
      this.refused = true;
      this.message = pending.text;
      return false;
    }
    const problem = this.mode === 'basico'
      ? (tool === this.steps[this.step].tool ? null : this.steps[this.step].hint)
      : this.impossible(tool);
    this.refused = problem !== null;
    if (problem) {
      this.message = problem;
      this.wrong.push({ step: this.step, tool });
      return false;
    }
    this.active = tool;
    this.paused = false;
    return true;
  }

  /** Hay una acción a medias. */
  get unfinished(): boolean { return this.pending !== null; }

  /** Acción que quedó a medias y debe completarse antes de usar otra cosa. */
  private get pending(): { tool: ToolId; text: string } | null {
    const some = (amount: number, total: number) => amount > 0 && amount < total;
    const missing = (amount: number, total: number, what: string) => `Van ${Math.round(amount)} de ${total} mL. Completa ${what}.`;
    if (some(this.waterMl, WATER_ML)) return { tool: 'piceta', text: missing(this.waterMl, WATER_ML, 'el agua') };
    if (some(this.washMl, WATER_ML)) return { tool: 'piceta', text: missing(this.washMl, WATER_ML, 'el lavado') };
    if (some(this.acidMl, ACID_ML)) return { tool: 'acido', text: missing(this.acidMl, ACID_ML, 'el HCl') };
    if (some(this.paperAcidMl, ACID_ML)) return { tool: 'acido', text: missing(this.paperAcidMl, ACID_ML, 'el HCl') };
    if (this.sandG === null && this.dry > 0) return { tool: 'estufa', text: 'La arena sigue húmeda. Vuelve a poner la estufa.' };
    // En avanzado se puede dejar a medias la agitación o el calentamiento.
    if (this.mode === 'avanzado') return null;
    if (some(this.stir, 1)) return { tool: 'bagueta', text: `La agitación va en ${Math.floor(this.stir * 100)} %. Sigue hasta completar la barra.` };
    if (this.saltG === null && this.heat > 0) return { tool: 'mechero', text: 'Todavía queda agua en la cápsula. Vuelve a poner el mechero.' };
    return null;
  }

  /** En avanzado solo se rechaza lo que no tendría efecto; lo demás ocurre, aunque arruine el resultado. */
  private impossible(tool: ToolId): string | null {
    const liquid = this.solutionMl > 0;
    if (this.station === 'vaso') {
      switch (tool) {
        case 'piceta': return this.waterMl ? 'El vaso ya tiene sus 20 mL de agua.' : null;
        case 'acido': return this.acidInBeaker ? 'El vaso ya tiene HCl.' : null;
        case 'bagueta': return !liquid ? 'No hay ningún líquido que agitar.' : this.stir >= 1 ? 'La mezcla ya está agitada.' : null;
        case 'embudo': return liquid ? null : 'No hay ningún líquido que filtrar.';
        default: return 'Calentarías los tres sólidos juntos, sin separarlos.';
      }
    }
    switch (tool) {
      case 'bagueta': return 'Agitar aquí rompería el papel de filtro.';
      case 'acido': return this.acidOnPaper ? 'El sólido ya recibió HCl.' : null;
      case 'piceta': return this.washed ? 'El sólido ya está lavado.' : null;
      case 'estufa': return this.saltG === null ? 'Todavía falta obtener la sal del filtrado.' : null;
      case 'mechero': return this.saltG === null ? null : 'La cápsula ya está seca.';
      default: return null;
    }
  }

  /** Avanza la acción en curso. `motion` es cuánto se movió la bagueta. */
  tick(dt: number, motion = 0): void {
    if (!this.active || this.paused) return;
    const inBeaker = this.station === 'vaso';
    const pour = (amount: number, total: number) => Math.min(total, amount + (total * dt) / POUR_S);
    switch (this.active) {
      case 'piceta':
        if (inBeaker) this.waterMl = pour(this.waterMl, WATER_ML);
        else {
          this.washMl = pour(this.washMl, WATER_ML);
          this.rinsed = Math.max(this.rinsed, this.washMl / WATER_ML);
        }
        break;
      case 'acido':
        if (inBeaker) this.acidMl = pour(this.acidMl, ACID_ML);
        else this.paperAcidMl = pour(this.paperAcidMl, ACID_ML);
        break;
      case 'bagueta': this.stir = Math.min(1, this.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL); break;
      case 'embudo': this.filter = Math.min(1, this.filter + dt / FILTER_S); break;
      case 'mechero': this.heat = Math.min(OVERHEAT + 0.6, this.heat + dt / HEAT_S); break;
      case 'estufa': this.dry = Math.min(1, this.dry + dt / DRY_S); break;
    }
    // Lo que calienta termina cuando se retira.
    if (this.enough && this.active !== 'mechero' && this.active !== 'estufa') this.conclude(this.active);
  }

  /** La acción en curso ya hizo su efecto. */
  get enough(): boolean {
    const inBeaker = this.station === 'vaso';
    switch (this.active) {
      case 'piceta': return inBeaker ? this.waterMl >= WATER_ML : this.washed;
      case 'acido': return (inBeaker ? this.acidMl : this.paperAcidMl) >= ACID_ML;
      case 'bagueta': return this.stir >= 1;
      case 'embudo': return this.filter >= 1;
      case 'mechero': return this.heat >= 1;
      case 'estufa': return this.dry >= 1;
      default: return false;
    }
  }

  get gauge(): Gauge | null {
    const inBeaker = this.station === 'vaso';
    const state = this.enough ? 'listo' : 'curso';
    const ml = (what: string, amount: number, total: number): Gauge => ({ text: `${what}: ${Math.floor(amount)} de ${total} mL`, value: amount / total, state });
    const part = (what: string, value: number, done: string): Gauge => ({ text: value >= 1 ? done : `${what}: ${Math.floor(value * 100)} %`, value: Math.min(1, value), state });
    switch (this.active) {
      case 'piceta': return inBeaker ? ml('Agua', this.waterMl, WATER_ML) : ml('Agua de lavado', this.washMl, WATER_ML);
      case 'acido': return ml('HCl 4 M', inBeaker ? this.acidMl : this.paperAcidMl, ACID_ML);
      case 'bagueta': return part('Agitación', this.stir, 'Agitación completa');
      case 'embudo': return part('Filtración', this.filter, 'Filtración completa');
      case 'estufa': return part('Secado', this.dry, 'Arena seca');
      case 'mechero': {
        const gauge = part('Evaporación', this.heat, 'Cápsula seca');
        if (this.mode === 'basico') return gauge;
        const over = this.heat > OVERHEAT;
        return { text: over ? 'La sal está saltando' : gauge.text, value: Math.min(1, this.heat / OVERHEAT), mark: 1 / OVERHEAT, state: over ? 'exceso' : state };
      }
      default: return null;
    }
  }

  /** Se retiró lo que estaba en uso: se alejó de la mesa o se devolvió al estante. */
  end(): void {
    const tool = this.active;
    if (!tool || tool === 'embudo') return;
    if (this.enough) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    // En avanzado, agitar a medias cuenta como una operación hecha.
    if (tool === 'bagueta' && this.mode === 'avanzado' && this.stir > 0) {
      if (this.used.at(-1) !== 'bagueta') this.used.push('bagueta');
      this.message = 'La mezcla sigue en el vaso, con sólido en el fondo.';
      return;
    }
    this.message = tool === 'mechero' ? 'Todavía queda agua en la cápsula. Vuelve a poner el mechero.'
      : this.pending?.text ?? (tool === 'bagueta' ? 'Mueve la bagueta dentro del vaso, sin soltarla.' : 'Mantén el frasco sobre la mesa hasta completar la barra.');
  }

  private conclude(tool: ToolId): void {
    const message = this.apply(tool);
    this.active = null;
    this.paused = false;
    this.message = message;
    if (!(tool === 'bagueta' && this.used.at(-1) === 'bagueta')) this.used.push(tool);
  }

  /** Parte de la sal que llegó a disolverse en el vaso. */
  private get dissolvedPart(): number { return UNSTIRRED + (1 - UNSTIRRED) * this.stir; }

  /** Masa de sal, y de CaCl₂ si hubo ácido, en todo el filtrado. */
  private get dissolvedG(): number {
    const { sal, caliza } = this.sample;
    return sal * this.dissolvedPart + (this.acidInBeaker ? caliza * CACL2_PER_CACO3 : 0);
  }

  /** Parte de la sal que saltó por calentar de más. En básico no se pierde. */
  private get spilled(): number {
    return this.mode === 'avanzado' && this.heat > OVERHEAT ? 0.08 + 0.2 * (this.heat - OVERHEAT) : 0;
  }

  private apply(tool: ToolId): string {
    const inBeaker = this.station === 'vaso';
    switch (tool) {
      case 'piceta':
        if (inBeaker) return 'Se agregaron 20 mL de agua destilada.';
        return 'El agua arrastró lo que quedaba disuelto entre los granos.';
      case 'acido':
        if (inBeaker) return 'Se agregaron 15 mL de HCl 4 M. Hubo burbujas.';
        // El ácido deja restos nuevos: hay que volver a lavar.
        this.washMl = 0;
        return this.acidInBeaker ? 'Se agregaron 15 mL de HCl 4 M. Casi no hubo burbujas.'
          : 'CaCO₃ + 2 HCl → CaCl₂ + H₂O + CO₂. Las burbujas eran CO₂.';
      case 'bagueta':
        return 'Parte del sólido desapareció: la sal se disolvió. El resto sigue en el fondo.';
      case 'embudo':
        this.station = 'papel';
        if (this.exercise) return 'La arena quedó en el papel. El agua salada pasó al vaso.';
        return `Se recogieron ${this.solutionMl} mL de filtrado. Se pasaron 5,00 mL a la cápsula.`;
      case 'mechero':
        this.saltG = round2((this.dissolvedG * ALIQUOT_ML * (1 - this.spilled)) / this.solutionMl);
        return `En la cápsula quedaron ${grams(this.saltG)} de sólido blanco.${this.exercise ? '' : ' Ya puedes guardarla en el estante vacío.'}`;
      case 'estufa': {
        const { sal, caliza, arena } = this.sample;
        const left = this.washed || this.exercise ? 0 : UNWASHED_G + sal * (1 - this.dissolvedPart) * (1 - this.rinsed);
        this.sandG = round2(arena + (this.acidInBeaker || this.acidOnPaper ? 0 : caliza) + left);
        return `Se secó y pesó hasta que la masa no cambió: ${grams(this.sandG)}.`;
      }
    }
  }

  /** Productos que ya se pueden guardar. */
  get products(): ProductId[] {
    if (this.exercise) {
      const made: Record<ExerciseId, ProductId[]> = { 'arena-sal': ['sal', 'arena'], 'agua-salada': ['sal'], 'caliza-arena': ['arena', 'caliza'] };
      return this.weighed ? made[this.exercise.id] : [];
    }
    return PRODUCTS.map((p) => p.id).filter((id) => (id === 'sal' ? this.saltG !== null : this.sandG !== null && (id === 'arena' || this.acidOnPaper)));
  }

  /** Al separar arena y sal, la sal se guarda todavía disuelta. */
  get saltDissolved(): boolean { return this.exercise?.id === 'arena-sal'; }

  productName(id: ProductId): string {
    return id === 'sal' && this.saltDissolved ? 'Sal disuelta' : PRODUCTS.find((p) => p.id === id)!.name;
  }

  canTake(product: ProductId): boolean {
    return this.phase === 'practica' && !this.active && this.products.includes(product) && (this.mode === 'avanzado' || !this.stored.has(product));
  }

  /** Guarda un producto. En básico solo entra en su lugar; en avanzado, en cualquiera que esté libre. */
  store(product: ProductId, slot: ProductId): boolean {
    if (!this.canTake(product) || [...this.stored].some(([p, s]) => s === slot && p !== product)) return false;
    this.refused = this.mode === 'basico' && product !== slot;
    if (this.refused) {
      this.misstored.push({ product, slot });
      this.message = product === 'sal' && this.saltDissolved ? 'El líquido del vaso pasó por el papel: lleva la sal.' : PRODUCTS.find((p) => p.id === product)!.hint;
      return false;
    }
    this.stored.set(product, slot);
    this.message = this.mode === 'basico' ? `Guardaste: ${this.productName(product).toLowerCase()}.` : '';
    if (this.allStored && this.mode === 'basico') this.calculate();
    return true;
  }

  get allStored(): boolean { return this.weighed && this.products.every((p) => this.stored.has(p)); }

  /** Con todo guardado se pasa a los cálculos. */
  calculate(): void {
    if (!this.allStored || this.phase !== 'practica') return;
    this.phase = 'calculo';
    this.message = '';
    this.calculations = this.buildCalculations();
  }

  /** Composición que se deduce de las masas pesadas. */
  get result(): Composition | null {
    if (this.saltG === null || this.sandG === null) return null;
    const sal = round2((this.saltG * this.solutionMl) / ALIQUOT_ML);
    return { sal, arena: this.sandG, caliza: round2(SAMPLE_G - sal - this.sandG) };
  }

  /** Errores del procedimiento que alteraron las masas. Solo se evalúan si se llegó a pesar. */
  get faults(): FaultId[] {
    if (this.exercise) return [];
    const faults: FaultId[] = [];
    if (this.station === 'papel' && this.stir < 1) faults.push('agitar');
    if (this.saltG !== null && this.spilled > 0) faults.push('recalentar');
    if (this.acidInBeaker) faults.push('acidoAntes');
    if (this.sandG !== null && !this.acidInBeaker && !this.acidOnPaper) faults.push('sinAcido');
    if (this.sandG !== null && !this.washed) faults.push('lavar');
    return faults;
  }

  private buildCalculations(): Calculation[] {
    const make = (question: string, data: string, method: string, options: [string, string?][]): Calculation => ({
      question, data, method, wrong: [], done: false,
      // Con algunas muestras dos opciones darían el mismo número: se usa la siguiente.
      options: shuffle(options.filter(([text], i) => options.findIndex(([t]) => t === text) === i).slice(0, 3).map(([text, feedback]) => ({ text, correct: !feedback, feedback: feedback ?? '' })), this.random),
    });
    const total = (m: number, v: number) => {
      const liquid = this.exercise ? 'vaso de agua salada' : 'filtrado';
      const sal = round2((m * v) / ALIQUOT_ML);
      return make(`¿Cuánta sal había en todo el ${liquid}?`,
      `${grams(m)} de sal en 5,00 mL. El ${liquid} tenía ${v} mL.`,
      `${grams(m)} × ${v} mL ÷ 5,00 mL = ${grams(sal)}`, [
        [grams(sal)],
        [grams(m), `Esa es solo la sal de 5,00 mL, no la de los ${v} mL.`],
        [grams(round2(m * 5)), `No se multiplica por 5. Calcula cuántas veces caben 5,00 mL en ${v} mL.`],
      ]);
    };
    const share = (arena: number) => make('¿Qué porcentaje de la muestra es arena?',
      `${grams(arena)} de arena seca. La muestra pesaba 3,00 g.`,
      `${grams(arena)} ÷ 3,00 g × 100 = ${percent(arena)}`, [
        [percent(arena)],
        [`${number(arena * 10, 1)} %`, 'Divide la masa de arena entre la masa total de la muestra y multiplica por 100.'],
        [`${number((arena / (SAMPLE_G + arena)) * 100, 1)} %`, 'La arena ya está incluida en los 3,00 g: no la sumes otra vez al total.'],
      ]);
    if (this.exercise) {
      const arena = this.sandG ?? 0;
      const sal = round2(SAMPLE_G - arena);
      switch (this.exercise.id) {
        case 'agua-salada': return [total(this.saltG!, this.solutionMl)];
        case 'caliza-arena': return [share(arena)];
        case 'arena-sal': return [make('La sal no se pesó. ¿Cuánta había?',
          `Muestra 3,00 g; arena seca ${grams(arena)}.`,
          `3,00 g − ${grams(arena)} = ${grams(sal)}`, [
            [grams(sal)],
            [grams(arena), 'Esa es la arena. La sal es lo que falta para llegar a 3,00 g.'],
            [grams(round2(SAMPLE_G + arena)), 'La arena es parte de los 3,00 g: se resta, no se suma.'],
          ])];
      }
    }
    const { sal, arena, caliza } = this.result!;
    return [
      total(this.saltG!, this.solutionMl),
      share(arena),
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
    this.active = null;
    this.finishedAt = Date.now();
  }

  /** Milisegundos desde que empezó hasta que terminó. */
  get duration(): number { return (this.finishedAt ?? Date.now()) - this.startedAt; }
}
