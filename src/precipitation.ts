import { shuffle } from './materials';
import { type Calculation, type Gauge, grams, number, Practice, round2 } from './practice';

export type ReagentId = 'yoduro' | 'plomo' | 'cobre' | 'soda' | 'calcio' | 'carbonato';
export type InstrumentId = ReagentId | 'vaso' | 'piceta' | 'bagueta' | 'mechero' | 'estufa';

export interface Reagent { formula: string; name: string; molar: number; ml: number }
export const REAGENTS: Record<ReagentId, Reagent> = {
  yoduro: { formula: 'KI', name: 'Yoduro de potasio', molar: 0.5, ml: 15 },
  plomo: { formula: 'Pb(NO₃)₂', name: 'Nitrato de plomo(II)', molar: 0.5, ml: 15 },
  cobre: { formula: 'CuSO₄', name: 'Sulfato de cobre(II)', molar: 0.5, ml: 15 },
  soda: { formula: 'NaOH', name: 'Hidróxido de sodio', molar: 1, ml: 20 },
  calcio: { formula: 'CaCl₂', name: 'Cloruro de calcio', molar: 0.5, ml: 15 },
  carbonato: { formula: 'Na₂CO₃', name: 'Carbonato de sodio', molar: 0.5, ml: 25 },
};
const TOOL_NAMES: Record<Exclude<InstrumentId, ReagentId>, string> = {
  vaso: 'Vaso', piceta: 'Agua destilada', bagueta: 'Bagueta', mechero: 'Mechero', estufa: 'Estufa 90 °C',
};
export const isReagent = (id: InstrumentId): id is ReagentId => id in REAGENTS;
/** Nombre en su placa del estante. */
export const plateName = (id: InstrumentId) => (isReagent(id) ? REAGENTS[id].name : TOOL_NAMES[id]);
/** Nombre corto, para mensajes y reporte. */
export const instrumentName = (id: InstrumentId) => (isReagent(id) ? REAGENTS[id].formula : TOOL_NAMES[id]);

/** Lo que hay en el estante en cada nivel, de izquierda a derecha y de arriba abajo. */
export const RACKS: Record<'basico' | 'avanzado', InstrumentId[]> = {
  basico: ['yoduro', 'cobre', 'calcio', 'soda', 'carbonato', 'plomo'],
  avanzado: ['yoduro', 'plomo', 'piceta', 'bagueta', 'mechero', 'estufa'],
};

export type ReactionId = 'amarillo' | 'azul' | 'blanco';
export interface Reaction {
  id: ReactionId;
  name: string;
  solid: string;
  color: number;
  reagents: [ReagentId, ReagentId];
  goal: string;
  hint: string;
  equation: string;
  question: string;
  data: string;
  method: string;
  options: [string, string?][];
  /** Idea que queda al terminar. */
  idea: string;
}
export const REACTIONS: Reaction[] = [
  {
    id: 'amarillo', name: 'Sólido amarillo', solid: 'PbI₂', color: 0xf7c815, reagents: ['plomo', 'yoduro'],
    goal: 'Forma PbI₂: elige dos reactivos', hint: 'El PbI₂ lleva Pb²⁺ e I⁻. Busca esos elementos en las fórmulas de los frascos.',
    equation: 'Pb(NO₃)₂ + 2 KI → PbI₂ + 2 KNO₃',
    question: '¿Qué indica que hubo una reacción química?', data: 'Pb(NO₃)₂ + 2 KI → PbI₂ + 2 KNO₃',
    method: 'Al mezclar dos líquidos incoloros apareció un sólido amarillo',
    options: [
      ['Apareció un sólido'],
      ['Subió el nivel', 'El nivel sube siempre que se agrega líquido, aunque nada reaccione.'],
      ['Se movió el líquido', 'Mover un líquido no forma sustancias nuevas.'],
    ],
    idea: 'Los dos líquidos eran incoloros. El sólido amarillo es una sustancia nueva: eso es un precipitado.',
  },
  {
    id: 'azul', name: 'Sólido azul', solid: 'Cu(OH)₂', color: 0x3f9fe0, reagents: ['cobre', 'soda'],
    goal: 'Forma Cu(OH)₂: elige dos reactivos', hint: 'El Cu(OH)₂ lleva Cu²⁺ y OH⁻. Busca esos iones en las fórmulas de los frascos.',
    equation: 'CuSO₄ + 2 NaOH → Cu(OH)₂ + Na₂SO₄',
    question: '¿Qué producto pasó por el papel?', data: 'CuSO₄ + 2 NaOH → Cu(OH)₂ + Na₂SO₄',
    method: 'El Na₂SO₄ es soluble: sigue disuelto en el filtrado',
    options: [
      ['Na₂SO₄'],
      ['Cu(OH)₂', 'Ese es el sólido azul que quedó en el papel.'],
      ['Ninguno', 'Los iones Na⁺ y SO₄²⁻ no se ven, pero siguen disueltos en el filtrado.'],
    ],
    idea: 'El papel retiene el sólido. Lo que sigue disuelto lo atraviesa, aunque no se vea.',
  },
  {
    id: 'blanco', name: 'Sólido blanco', solid: 'CaCO₃', color: 0xf3f2ec, reagents: ['calcio', 'carbonato'],
    goal: 'Forma CaCO₃: elige dos reactivos', hint: 'El CaCO₃ lleva Ca²⁺ y CO₃²⁻. Busca esos iones en las fórmulas de los frascos.',
    equation: 'CaCl₂ + Na₂CO₃ → CaCO₃ + 2 NaCl',
    question: '¿Cuál fue el reactivo limitante?', data: 'CaCl₂: 7,5 mmol. Na₂CO₃: 12,5 mmol. Reaccionan 1 a 1.',
    method: 'Los 7,5 mmol de CaCl₂ se acaban primero y sobran 5,0 mmol de Na₂CO₃',
    options: [
      ['CaCl₂'],
      ['Na₂CO₃', 'De ese hay más: sobran 5,0 mmol. El limitante es el que se acaba primero.'],
      ['Ninguno', 'Solo no habría limitante si las cantidades fueran iguales, porque reaccionan 1 a 1.'],
    ],
    idea: 'Cuando se acaba el reactivo limitante, la reacción se detiene y el otro reactivo sobra.',
  },
];

export type OutcomeId = 'precipitado' | 'filtrado';
export const OUTCOMES: { id: OutcomeId; name: string; hint: string }[] = [
  { id: 'precipitado', name: 'Precipitado', hint: 'El precipitado es el sólido que retuvo el papel.' },
  { id: 'filtrado', name: 'Filtrado', hint: 'El filtrado es el líquido que atravesó el papel.' },
];

export type SlipId = 'volumen' | 'agitar' | 'lavar';
export const SLIPS: Record<SlipId, { short: string; text: string }> = {
  volumen: { short: 'agregar KI de más', text: 'Se agregaron más de 15 mL de KI. Como era el limitante, se formó más PbI₂ que el calculado para 15 mL.' },
  agitar: { short: 'agitar muy poco', text: 'No se agitó lo suficiente. Parte de los reactivos no se encontró y se formó menos PbI₂.' },
  lavar: { short: 'no lavar el sólido', text: 'No se lavó el sólido. Quedaron sales disueltas que, al secarse, aumentaron la masa.' },
};

export const WASH_ML = 10;
export const DROPS = 5;
/** Lo que cabe si se sigue vertiendo de más, en avanzado. */
const MOST_ML = 22;
/** Diferencia de volumen que no se considera un error. */
const TOLERANCE_ML = 1;
const POUR_ML_S = 5.8;
/** En avanzado se vierte rápido y, cerca de la marca, despacio: así da tiempo de detenerse. */
const FAST_ML_S = 7.5;
const SLOW_ML_S = 3;
const SLOW_FROM = 0.8;
const FILTER_S = 2.7;
const DRY_S = 3.6;
const STIR_TRAVEL = 5.4;
const STIR_SPEED = 4;
/** Parte que reacciona sin agitar. */
const UNSTIRRED = 0.88;
const UNWASHED_G = 0.12;
const PBI2_G_MOL = 461;

const some = (amount: number, total: number) => amount > 0 && amount < total;
const percent = (part: number) => `${number(part * 100, 1)}\u00a0%`;

export class Precipitation extends Practice {
  /** La reacción corta que se hace en básico. En avanzado siempre es la de PbI₂, completa. */
  readonly reaction: Reaction;
  /** mL de cada reactivo en el vaso. */
  readonly poured = new Map<ReagentId, number>();
  /** Gotas de cada reactivo en los tubos con filtrado. */
  readonly drops = new Map<ReagentId, number>();
  stir = 0;
  filter = 0;
  washMl = 0;
  dry = 0;
  /** Masa seca de PbI₂; null si aún no se pesa. */
  massG: number | null = null;
  active: InstrumentId | null = null;
  paused = false;
  readonly stored = new Map<OutcomeId, OutcomeId>();
  readonly misstored: { product: OutcomeId; slot: OutcomeId }[] = [];
  /** Operaciones hechas, con su detalle. */
  readonly used: string[] = [];
  readonly wrong: { step: number; tool: InstrumentId }[] = [];
  /** Siempre se pierde algo de sólido en el papel. */
  private readonly recovery: number;

  constructor(reaction: ReactionId | null = null, private readonly random: () => number = Math.random) {
    super(reaction ? 'basico' : 'avanzado');
    this.reaction = REACTIONS.find((r) => r.id === (reaction ?? 'amarillo'))!;
    this.recovery = 0.93 + 0.04 * random();
  }

  get step(): number { return this.used.length; }
  get goals(): string[] {
    return [this.reaction.goal, 'Agrega el reactivo que falta', 'Separa el sólido del líquido', 'Guarda cada producto en su lugar'];
  }
  ml(id: ReagentId): number { return this.poured.get(id) ?? 0; }
  private full(id: ReagentId): boolean { return this.ml(id) >= REAGENTS[id].ml; }
  /** Cuánto de la reacción ya pudo ocurrir, de 0 a 1. */
  get formed(): number { return Math.min(1, ...this.reaction.reagents.map((id) => this.ml(id) / REAGENTS[id].ml)); }
  get solutionMl(): number { return [...this.poured.values()].reduce((a, b) => a + b, 0); }
  get filtered(): boolean { return this.filter >= 1 && this.active !== 'vaso'; }
  get washed(): boolean { return this.washMl >= WASH_ML; }
  private get tested(): boolean { return this.reaction.reagents.every((id) => (this.drops.get(id) ?? 0) >= DROPS); }
  /** Ya no queda nada por hacer sobre la mesa, salvo guardar. */
  get ready(): boolean { return this.mode === 'basico' ? this.filtered : this.massG !== null && this.tested; }

  canGrab(tool: InstrumentId): boolean {
    if (this.phase !== 'practica') return false;
    if (this.active) return this.active === tool && tool === 'estufa';
    if (this.ready) return false;
    // En básico el vaso se toma recién cuando hay algo que filtrar.
    return tool !== 'vaso' || (!this.filtered && (this.mode === 'avanzado' || this.step === 2));
  }

  /** En básico, tras dos errores en un paso se ilumina lo que toca usar. */
  get reveal(): InstrumentId | null {
    if (this.mode !== 'basico' || this.phase !== 'practica' || this.step > 1) return null;
    return this.wrong.filter((w) => w.step === this.step).length >= 2 ? this.reaction.reagents.find((id) => !this.full(id))! : null;
  }

  begin(tool: InstrumentId): boolean {
    if (this.active || !this.canGrab(tool)) return false;
    const pending = this.pending;
    if (pending && pending.tool !== tool) {
      this.refused = true;
      this.message = pending.text;
      return false;
    }
    const problem = this.mode === 'basico' ? this.mistake(tool) : this.impossible(tool);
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

  private mistake(tool: InstrumentId): string | null {
    if (this.step === 2) return tool === 'vaso' ? null : 'Ya se formó el sólido. Ahora toma el vaso y llévalo sobre el embudo.';
    if (!isReagent(tool) || !this.reaction.reagents.includes(tool)) return this.reaction.hint;
    return this.full(tool) ? `Ya agregaste ${REAGENTS[tool].formula}. Falta el otro reactivo.` : null;
  }

  private impossible(tool: InstrumentId): string | null {
    const both = this.formed >= 1;
    if (!this.filtered) {
      switch (tool) {
        case 'vaso': return both ? null : 'Todavía no hay ningún sólido que filtrar.';
        case 'bagueta': return !both ? 'Todavía falta un reactivo en el vaso.' : this.stir >= 1 ? 'La mezcla ya está agitada.' : null;
        case 'piceta': return 'El agua se necesita después, para lavar el sólido.';
        case 'mechero': case 'estufa': return 'Primero hay que separar el sólido del líquido.';
        default: return this.full(tool as ReagentId) ? 'El vaso ya tiene ese reactivo.' : null;
      }
    }
    switch (tool) {
      case 'bagueta': return 'Agitar aquí rompería el papel de filtro.';
      case 'mechero': return 'La llama quemaría el papel. Hace falta un calor más suave.';
      case 'piceta': return this.massG !== null ? 'El sólido ya está seco y pesado.' : this.washed ? 'El sólido ya está lavado.' : null;
      case 'estufa': return this.massG !== null ? 'El sólido ya está seco y pesado.' : null;
      case 'vaso': return null;
      default: return (this.drops.get(tool as ReagentId) ?? 0) >= DROPS ? 'Ese tubo ya tiene sus gotas.' : null;
    }
  }

  get unfinished(): boolean { return this.pending !== null; }

  /** Acción que quedó a medias y debe completarse antes de usar otra cosa. */
  private get pending(): { tool: InstrumentId; text: string } | null {
    for (const [id, ml] of this.poured) {
      if (some(ml, REAGENTS[id].ml)) return { tool: id, text: `Van ${Math.floor(ml)} de ${REAGENTS[id].ml} mL. Completa el ${REAGENTS[id].formula}.` };
    }
    for (const [id, n] of this.drops) if (some(n, DROPS)) return { tool: id, text: `Faltan gotas de ${REAGENTS[id].formula} en su tubo.` };
    if (some(this.filter, 1)) return { tool: 'vaso', text: 'Falta filtrar parte de la mezcla.' };
    if (some(this.washMl, WASH_ML)) return { tool: 'piceta', text: `Van ${Math.floor(this.washMl)} de ${WASH_ML} mL. Completa el lavado.` };
    if (this.massG === null && this.dry > 0) return { tool: 'estufa', text: 'El sólido sigue húmedo. Vuelve a poner la estufa.' };
    return null;
  }

  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (!active || this.paused) return;
    const advanced = this.mode === 'avanzado';
    if (isReagent(active)) {
      if (this.filtered) this.drops.set(active, Math.min(DROPS, (this.drops.get(active) ?? 0) + dt * 3.3));
      else {
        const { ml } = REAGENTS[active];
        const rate = !advanced ? POUR_ML_S : this.ml(active) < ml * SLOW_FROM ? FAST_ML_S : SLOW_ML_S;
        this.poured.set(active, Math.min(advanced ? MOST_ML : ml, this.ml(active) + dt * rate));
      }
    }
    switch (active) {
      case 'bagueta': this.stir = Math.min(1, this.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL); break;
      case 'vaso': this.filter = Math.min(1, this.filter + dt / FILTER_S); break;
      case 'piceta': this.washMl = Math.min(WASH_ML, this.washMl + dt * POUR_ML_S); break;
      case 'estufa': this.dry = Math.min(1, this.dry + dt / DRY_S); break;
    }
    // En avanzado uno mismo deja de verter; la estufa siempre se retira a mano.
    const own = active === 'estufa' || (advanced && isReagent(active) && !this.filtered && this.ml(active) < MOST_ML);
    if (this.enough && !own) this.conclude(active);
  }

  /** La acción en curso ya hizo su efecto. */
  get enough(): boolean {
    const { active } = this;
    if (!active) return false;
    if (isReagent(active)) return this.filtered ? (this.drops.get(active) ?? 0) >= DROPS : this.full(active);
    switch (active) {
      case 'bagueta': return this.stir >= 1;
      case 'vaso': return this.filter >= 1;
      case 'piceta': return this.washed;
      case 'estufa': return this.dry >= 1;
      default: return false;
    }
  }

  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const state = this.enough ? 'listo' : 'curso';
    if (isReagent(active)) {
      const { formula, ml } = REAGENTS[active];
      if (this.filtered) {
        const n = this.drops.get(active) ?? 0;
        return { text: `${formula}: ${Math.floor(n)} de ${DROPS} gotas`, value: n / DROPS, state };
      }
      const now = this.ml(active);
      if (this.mode === 'basico') return { text: `${formula}: ${Math.floor(now)} de ${ml} mL`, value: now / ml, state };
      return { text: `${formula}: ${number(now, 1)} mL. Detente en ${ml} mL`, value: now / MOST_ML, mark: ml / MOST_ML, state: now > ml + TOLERANCE_ML ? 'exceso' : state };
    }
    const part = (what: string, value: number, done: string): Gauge => ({ text: value >= 1 ? done : `${what}: ${Math.floor(value * 100)} %`, value, state });
    switch (active) {
      case 'bagueta': return part('Agitación', this.stir, 'Agitación completa');
      case 'vaso': return part('Filtración', this.filter, 'Filtración completa');
      case 'estufa': return part('Secado', this.dry, 'Sólido seco');
      case 'piceta': return { text: `Agua de lavado: ${Math.floor(this.washMl)} de ${WASH_ML} mL`, value: this.washMl / WASH_ML, state };
      default: return null;
    }
  }

  /** Se retiró lo que estaba en uso. */
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    if (tool === 'bagueta' && this.stir > 0) {
      this.note('Bagueta');
      this.message = 'La mezcla sigue en el vaso.';
      return;
    }
    this.message = this.pending?.text ?? (tool === 'bagueta' ? 'Mueve la bagueta dentro del vaso, sin soltarla.' : 'Mantenlo en su sitio hasta completar la barra.');
  }

  private note(text: string): void { if (this.used.at(-1) !== text || text !== 'Bagueta') this.used.push(text); }

  private conclude(tool: InstrumentId): void {
    const { reaction } = this;
    const testing = this.filtered;
    this.active = null;
    this.paused = false;
    if (isReagent(tool)) {
      const { formula } = REAGENTS[tool];
      if (testing) {
        this.note(`${DROPS} gotas de ${formula} al filtrado`);
        // El KI se acabó: queda Pb²⁺ disuelto, que precipita con más I⁻.
        this.message = tool === 'yoduro' ? 'Con KI, el filtrado se puso amarillo.' : 'Con Pb(NO₃)₂, el filtrado no cambió.';
      } else {
        this.note(`${number(this.ml(tool), this.mode === 'avanzado' ? 1 : 0)} mL de ${formula}`);
        this.message = this.formed >= 1 ? `Apareció un ${reaction.name.toLowerCase()}.` : `El vaso tiene ${formula}.`;
      }
      return;
    }
    switch (tool) {
      case 'bagueta': this.note('Bagueta'); this.message = 'El color quedó parejo en todo el vaso.'; break;
      case 'vaso':
        this.note('Filtración');
        this.message = this.mode === 'basico' ? `El papel retuvo el ${reaction.name.toLowerCase()}.`
          : 'El sólido quedó en el papel. Parte del filtrado se repartió en tres tubos.';
        break;
      case 'piceta': this.note('Agua destilada'); this.message = 'El agua arrastró las sales disueltas entre los granos.'; break;
      case 'estufa': {
        const mmol = (this.ml('yoduro') * REAGENTS.yoduro.molar) / 2;
        const made = (mmol * PBI2_G_MOL) / 1000;
        this.massG = round2(made * this.recovery * (UNSTIRRED + (1 - UNSTIRRED) * this.stir) + (this.washed ? 0 : UNWASHED_G));
        this.note('Estufa 90 °C');
        this.message = `Se secó y pesó: ${grams(this.massG)} de sólido amarillo.`;
      }
    }
  }

  // ---------- Productos ----------

  get products(): OutcomeId[] {
    if (!this.filtered) return [];
    return this.mode === 'basico' || this.massG !== null ? ['precipitado', 'filtrado'] : ['filtrado'];
  }

  productName(id: OutcomeId): string { return OUTCOMES.find((o) => o.id === id)!.name; }

  canTake(product: OutcomeId): boolean {
    return this.phase === 'practica' && !this.active && this.products.includes(product) && (this.mode === 'avanzado' || !this.stored.has(product));
  }

  /** En básico cada producto solo entra en su lugar; en avanzado, en cualquiera que esté libre. */
  store(product: OutcomeId, slot: OutcomeId): boolean {
    if (!this.canTake(product) || [...this.stored].some(([p, s]) => s === slot && p !== product)) return false;
    this.refused = this.mode === 'basico' && product !== slot;
    if (this.refused) {
      this.misstored.push({ product, slot });
      this.message = OUTCOMES.find((o) => o.id === product)!.hint;
      return false;
    }
    this.stored.set(product, slot);
    this.message = this.mode === 'basico' ? `Guardaste: ${this.productName(product).toLowerCase()}.` : '';
    if (this.allStored && this.mode === 'basico') this.calculate();
    return true;
  }

  get allStored(): boolean { return this.ready && this.products.every((p) => this.stored.has(p)); }

  calculate(): void {
    if (!this.allStored || this.phase !== 'practica') return;
    this.phase = 'calculo';
    this.message = '';
    this.calculations = this.mode === 'basico' ? [this.ask(this.reaction)] : this.fullCalculations();
  }

  override finish(): void {
    this.active = null;
    super.finish();
  }

  // ---------- Preguntas ----------

  private ask({ question, data, method, options }: Pick<Reaction, 'question' | 'data' | 'method' | 'options'>): Calculation {
    // Con algunas masas dos opciones darían el mismo número: se usa la siguiente.
    const distinct = options.filter(([text], i) => options.findIndex(([t]) => t === text) === i).slice(0, 3);
    return {
      question, data, method, wrong: [], done: false,
      options: shuffle(distinct.map(([text, feedback]) => ({ text, correct: !feedback, feedback: feedback ?? '' })), this.random),
    };
  }

  /** Masa de PbI₂ que corresponde a los 15 mL de KI del procedimiento. */
  get theoreticalG(): number { return round2((REAGENTS.yoduro.ml * REAGENTS.yoduro.molar * PBI2_G_MOL) / 2 / 1000); }
  /** Rendimiento según la masa pesada, de 0 a 1. */
  get yielded(): number | null { return this.massG === null ? null : this.massG / this.theoreticalG; }

  private fullCalculations(): Calculation[] {
    const t = this.theoreticalG;
    const m = this.massG!;
    return [
      this.ask({
        question: '¿Cuál era el reactivo limitante?', data: 'El filtrado se puso amarillo con KI y no cambió con Pb(NO₃)₂.',
        method: 'Al agregar KI se formó más PbI₂: en el filtrado sobraba Pb²⁺ y el KI se había acabado',
        options: [['KI'], ['Pb(NO₃)₂', 'Ese sobraba: reaccionó cuando recibió más KI.'], ['Ninguno', 'Si se hubieran acabado los dos, ningún tubo habría cambiado.']],
      }),
      this.ask({
        question: '¿Cuánto PbI₂ se podía formar como máximo?', data: 'KI: 15 mL × 0,5 mol/L = 7,5 mmol. Se usan 2 KI por cada PbI₂ (461 g/mol).',
        method: `7,5 mmol ÷ 2 × 461 g/mol = ${grams(t)}`,
        options: [
          [grams(t)],
          [grams(round2(t * 2)), 'Falta dividir entre 2: cada PbI₂ necesita 2 KI.'],
          [grams(round2(t * 4)), 'Es al revés: se divide entre 2, no se multiplica.'],
        ],
      }),
      this.ask({
        question: '¿Cuál fue el rendimiento?', data: `Obtenido: ${grams(m)}. Máximo posible: ${grams(t)}.`,
        method: `${grams(m)} ÷ ${grams(t)} × 100 = ${percent(m / t)}`,
        options: [
          [percent(m / t)],
          [percent(t / m), 'Es al revés: la masa obtenida se divide entre la máxima.'],
          [percent((t - m) / t), 'Esa es la parte que faltó, no la que se obtuvo.'],
          [percent(m / (m + t)), 'Se divide entre la masa máxima, no entre la suma.'],
        ],
      }),
    ];
  }

  /** Errores que alteraron la masa. Solo se evalúan si se llegó a pesar. */
  get slips(): SlipId[] {
    if (this.massG === null || this.mode === 'basico') return [];
    const slips: SlipId[] = [];
    if (this.ml('yoduro') > REAGENTS.yoduro.ml + TOLERANCE_ML) slips.push('volumen');
    if (this.stir < 1) slips.push('agitar');
    if (!this.washed) slips.push('lavar');
    return slips;
  }
}
