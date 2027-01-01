import {
  balance, type Chemistry, excessQuestion, type Gauge, grams, limitingQuestion, mmol, number, percent, type Question, type Reactant, round2, Routine,
} from './practice';

export type ReagentId = 'yoduro' | 'plomo' | 'cobre' | 'soda' | 'calcio' | 'carbonato';
export type InstrumentId = ReagentId | 'vaso' | 'piceta' | 'bagueta' | 'mechero' | 'estufa';

export interface Reagent { formula: string; name: string; molar: number }
export const REAGENTS: Record<ReagentId, Reagent> = {
  yoduro: { formula: 'KI', name: 'Yoduro de potasio', molar: 0.5 },
  plomo: { formula: 'Pb(NO₃)₂', name: 'Nitrato de plomo(II)', molar: 0.5 },
  cobre: { formula: 'CuSO₄', name: 'Sulfato de cobre(II)', molar: 0.5 },
  soda: { formula: 'NaOH', name: 'Hidróxido de sodio', molar: 0.5 },
  calcio: { formula: 'CaCl₂', name: 'Cloruro de calcio', molar: 0.5 },
  carbonato: { formula: 'Na₂CO₃', name: 'Carbonato de sodio', molar: 0.4 },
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
  coefficients: [number, number];
  goal: string;
  hint: string;
  equation: string;
  /** Pregunta propia; todas llevan además la del reactivo limitante. */
  concept?: Question;
  /** Idea que queda al terminar. */
  idea: string;
}
export const REACTIONS: Reaction[] = [
  {
    id: 'amarillo', name: 'Sólido amarillo', solid: 'PbI₂', color: 0xf7c815, reagents: ['plomo', 'yoduro'], coefficients: [1, 2],
    goal: 'Forma PbI₂: elige dos reactivos', hint: 'El PbI₂ lleva Pb²⁺ e I⁻. Busca esos elementos en las fórmulas de los frascos.',
    equation: 'Pb(NO₃)₂ + 2 KI → PbI₂ + 2 KNO₃',
    concept: {
      question: '¿Qué indica que hubo una reacción química?', data: 'Pb(NO₃)₂ + 2 KI → PbI₂ + 2 KNO₃',
      method: 'Al mezclar dos líquidos incoloros apareció un sólido amarillo',
      options: [
        ['Apareció un sólido'],
        ['Subió el nivel', 'El nivel sube siempre que se agrega líquido, aunque nada reaccione.'],
        ['Se movió el líquido', 'Mover un líquido no forma sustancias nuevas.'],
      ],
    },
    idea: 'Los dos líquidos eran incoloros. El sólido amarillo es una sustancia nueva: eso es un precipitado.',
  },
  {
    id: 'azul', name: 'Sólido azul', solid: 'Cu(OH)₂', color: 0x3f9fe0, reagents: ['cobre', 'soda'], coefficients: [1, 2],
    goal: 'Forma Cu(OH)₂: elige dos reactivos', hint: 'El Cu(OH)₂ lleva Cu²⁺ y OH⁻. Busca esos iones en las fórmulas de los frascos.',
    equation: 'CuSO₄ + 2 NaOH → Cu(OH)₂ + Na₂SO₄',
    concept: {
      question: '¿Qué producto pasó por el papel?', data: 'CuSO₄ + 2 NaOH → Cu(OH)₂ + Na₂SO₄',
      method: 'El Na₂SO₄ es soluble: sigue disuelto en el filtrado',
      options: [
        ['Na₂SO₄'],
        ['Cu(OH)₂', 'Ese es el sólido azul que quedó en el papel.'],
        ['Ninguno', 'Los iones Na⁺ y SO₄²⁻ no se ven, pero siguen disueltos en el filtrado.'],
      ],
    },
    idea: 'El papel retiene el sólido. Lo que sigue disuelto lo atraviesa, aunque no se vea.',
  },
  {
    id: 'blanco', name: 'Sólido blanco', solid: 'CaCO₃', color: 0xf3f2ec, reagents: ['calcio', 'carbonato'], coefficients: [1, 1],
    goal: 'Forma CaCO₃: elige dos reactivos', hint: 'El CaCO₃ lleva Ca²⁺ y CO₃²⁻. Busca esos iones en las fórmulas de los frascos.',
    equation: 'CaCl₂ + Na₂CO₃ → CaCO₃ + 2 NaCl',
    idea: 'Cuando se acaba el reactivo limitante, la reacción se detiene y el otro reactivo sobra.',
  },
];

export type OutcomeId = 'precipitado' | 'filtrado';
export const OUTCOMES: { id: OutcomeId; name: string; hint: string }[] = [
  { id: 'precipitado', name: 'Precipitado', hint: 'El precipitado es el sólido que retuvo el papel.' },
  { id: 'filtrado', name: 'Filtrado', hint: 'El filtrado es el líquido que atravesó el papel.' },
];

export type SlipId = 'agitar' | 'lavar';
export const SLIPS: Record<SlipId, { short: string; text: string }> = {
  agitar: { short: 'agitar muy poco', text: 'No se agitó lo suficiente. Parte de los reactivos no se encontró y se formó menos PbI₂.' },
  lavar: { short: 'no lavar el sólido', text: 'No se lavó el sólido. Quedaron sales disueltas que, al secarse, aumentaron la masa.' },
};

export const WASH_ML = 10;
export const DROPS = 5;
/** mL que se pueden verter de cada reactivo: la cantidad la decide quien hace la práctica. */
export const LEAST_ML = 3;
export const MOST_ML = 25;
/** Al soltar el frasco, el volumen se lee de medio en medio mililitro. */
const STEP_ML = 0.5;
const POUR_ML_S = 5.8;
const FILTER_S = 2.7;
const DRY_S = 3.6;
const STIR_TRAVEL = 5.4;
const STIR_SPEED = 4;
/** Parte que reacciona sin agitar. */
const UNSTIRRED = 0.88;
const UNWASHED_G = 0.12;
const PBI2_G_MOL = 461;

const some = (amount: number, total: number) => amount > 0 && amount < total;

export class Precipitation extends Routine<InstrumentId, OutcomeId> {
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
  /** Siempre se pierde algo de sólido en el papel. */
  private readonly recovery: number;

  constructor(reaction: ReactionId | null = null, random: () => number = Math.random) {
    super(reaction ? 'basico' : 'avanzado', OUTCOMES, random);
    this.reaction = REACTIONS.find((r) => r.id === (reaction ?? 'amarillo'))!;
    this.recovery = 0.93 + 0.04 * random();
  }

  get goals(): string[] {
    return [this.reaction.goal, 'Agrega el reactivo que falta', 'Separa el sólido del líquido', 'Guarda cada producto en su lugar'];
  }
  ml(id: ReagentId): number { return this.poured.get(id) ?? 0; }
  private full(id: ReagentId): boolean { return this.ml(id) >= LEAST_ML; }
  /** Los dos reactivos se tocan, y por eso ya hay sólido. */
  get mixed(): boolean { return this.reaction.reagents.every((id) => this.ml(id) > 0); }
  get reactants(): [Reactant, Reactant] {
    const { reagents, coefficients } = this.reaction;
    const [a, b] = reagents.map((id, i) => ({ formula: REAGENTS[id].formula, mmol: this.ml(id) * REAGENTS[id].molar, coefficient: coefficients[i] }));
    return [a, b];
  }
  /** El reactivo que queda disuelto en el filtrado. */
  get excess(): ReagentId | null {
    const { excess } = balance(...this.reactants);
    return excess && this.reaction.reagents.find((id) => REAGENTS[id].formula === excess.formula)!;
  }
  get solutionMl(): number { return [...this.poured.values()].reduce((a, b) => a + b, 0); }
  get filtered(): boolean { return this.filter >= 1 && this.active !== 'vaso'; }
  get washed(): boolean { return this.washMl >= WASH_ML; }
  private get tested(): boolean { return this.reaction.reagents.every((id) => (this.drops.get(id) ?? 0) >= DROPS); }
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
    if (this.phase !== 'practica') return null;
    // No es una pista: señala lo que quedó a medias.
    if (this.refused && this.pending) return this.pending.tool;
    if (this.mode !== 'basico' || this.step > 1) return null;
    return this.wrong.filter((w) => w.step === this.step).length >= 2 ? this.reaction.reagents.find((id) => !this.full(id))! : null;
  }

  protected problem(tool: InstrumentId): string | null { return this.mode === 'basico' ? this.mistake(tool) : this.impossible(tool); }

  private mistake(tool: InstrumentId): string | null {
    if (this.step === 2) return tool === 'vaso' ? null : 'Ya se formó el sólido. Ahora toma el vaso y llévalo sobre el embudo.';
    if (!isReagent(tool) || !this.reaction.reagents.includes(tool)) return this.reaction.hint;
    return this.full(tool) ? `Ya agregaste ${REAGENTS[tool].formula}. Falta el otro reactivo.` : null;
  }

  private impossible(tool: InstrumentId): string | null {
    const both = this.reaction.reagents.every((id) => this.full(id));
    if (!this.filtered) {
      switch (tool) {
        case 'vaso': return both ? null : 'Todavía no hay ningún sólido que filtrar.';
        case 'bagueta': return !both ? 'Todavía falta un reactivo en el vaso.' : this.stir >= 1 ? 'La mezcla ya está agitada.' : null;
        case 'piceta': return 'El agua se necesita después, para lavar el sólido.';
        case 'mechero': case 'estufa': return 'Primero hay que separar el sólido del líquido.';
        default: return this.ml(tool as ReagentId) >= MOST_ML ? 'Ya vertiste todo lo que había de ese reactivo.' : null;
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

  protected get pending(): { tool: InstrumentId; text: string } | null {
    for (const [id, ml] of this.poured) {
      if (some(ml, LEAST_ML)) return { tool: id, text: `Hay muy poco ${REAGENTS[id].formula}. Vierte al menos ${LEAST_ML} mL.` };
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
    if (isReagent(active)) {
      if (this.filtered) this.drops.set(active, Math.min(DROPS, (this.drops.get(active) ?? 0) + dt * 3.3));
      else this.poured.set(active, Math.min(MOST_ML, this.ml(active) + dt * POUR_ML_S));
    }
    switch (active) {
      case 'bagueta': this.stir = Math.min(1, this.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL); break;
      case 'vaso': this.filter = Math.min(1, this.filter + dt / FILTER_S); break;
      case 'piceta': this.washMl = Math.min(WASH_ML, this.washMl + dt * POUR_ML_S); break;
      case 'estufa': this.dry = Math.min(1, this.dry + dt / DRY_S); break;
    }
    // La estufa siempre se retira a mano.
    if (this.enough && active !== 'estufa') this.conclude(active);
  }

  /** La acción en curso ya hizo su efecto. */
  get enough(): boolean {
    const { active } = this;
    if (!active) return false;
    if (isReagent(active)) return this.filtered ? (this.drops.get(active) ?? 0) >= DROPS : this.ml(active) >= MOST_ML;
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
      const { formula } = REAGENTS[active];
      if (this.filtered) {
        const n = this.drops.get(active) ?? 0;
        return { text: `${formula}: ${Math.floor(n)} de ${DROPS} gotas`, value: n / DROPS, state };
      }
      const now = this.ml(active);
      return { text: `${formula}: ${number(now, 1)} mL`, value: now / MOST_ML, state: now >= LEAST_ML ? 'listo' : 'curso' };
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
    if (this.enough || (isReagent(tool) && !this.filtered && this.full(tool))) return this.conclude(tool);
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
        // Lo que quedó disuelto precipita al recibir el otro reactivo.
        this.message = `Con ${formula}, el filtrado ${this.turns(tool) ? 'se puso amarillo' : 'no cambió'}.`;
      } else {
        const ml = Math.round(this.ml(tool) / STEP_ML) * STEP_ML;
        this.poured.set(tool, ml);
        const total = `${number(ml, 1)} mL`;
        const again = this.used.some((text) => text.endsWith(`mL de ${formula}`));
        this.note(again ? `${formula} hasta ${total}` : `${total} de ${formula}`);
        this.message = this.mixed ? `Apareció un ${reaction.name.toLowerCase()}.` : `El vaso tiene ${total} de ${formula}.`;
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
        const made = (balance(...this.reactants).extent * PBI2_G_MOL) / 1000;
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

  /** El tubo con filtrado que recibe este reactivo forma sólido: del otro había de más. */
  turns(id: ReagentId): boolean { return this.excess !== null && this.excess !== id; }

  get chemistry(): Chemistry {
    const { equation, solid } = this.reaction;
    if (!this.mixed) {
      const [only] = this.poured.keys();
      return { now: false, note: only ? `En el vaso solo hay ${REAGENTS[only].formula} disuelto en agua.` : 'El vaso está vacío.' };
    }
    const { active } = this;
    if (this.filtered && active && isReagent(active) && this.turns(active)) return { now: true, equation, note: 'Las gotas reaccionan con lo que sobró en el filtrado.' };
    if (this.filtered && active && isReagent(active)) return { now: false, equation, note: `En el filtrado ya no queda nada que reaccione con ${REAGENTS[active].formula}.` };
    if (this.filter <= 0 && active !== 'vaso') return { now: true, equation, note: `Se forma ${solid}, un sólido que no se disuelve en agua.` };
    return { now: false, equation, note: 'Filtrar, lavar y secar separan sustancias, pero no forman otras nuevas.' };
  }

  /** Masa de PbI₂ que corresponde a las cantidades vertidas. */
  get theoreticalG(): number { return round2((balance(...this.reactants).extent * PBI2_G_MOL) / 1000); }
  /** Rendimiento según la masa pesada, de 0 a 1. */
  get yielded(): number | null { return this.massG === null ? null : this.massG / this.theoreticalG; }

  protected questions(): Question[] {
    const [a, b] = this.reactants;
    const limit = limitingQuestion(a, b);
    const spare = excessQuestion(a, b);
    if (this.mode === 'basico') return this.reaction.concept ? [this.reaction.concept, limit] : spare ? [limit, spare] : [limit];
    const t = this.theoreticalG;
    const m = this.massG!;
    const { extent, limiting } = balance(a, b);
    const mass = (n: number) => grams(round2((n * PBI2_G_MOL) / 1000));
    const [lead, iodide] = [a.mmol, b.mmol];
    const byIodide = limiting?.formula === b.formula;
    const observed = `Gotas de KI: ${this.turns('yoduro') ? 'se puso amarillo' : 'no cambió'}. Gotas de Pb(NO₃)₂: ${this.turns('plomo') ? 'se puso amarillo' : 'no cambió'}.`;
    return [
      limitingQuestion(a, b, observed),
      ...(spare ? [spare] : []),
      {
        question: '¿Cuánto PbI₂ se podía formar como máximo?',
        data: `${byIodide ? `Se acaba el KI: ${mmol(iodide)}. Se usan 2 KI` : `Se acaba el Pb(NO₃)₂: ${mmol(lead)}. Se usa 1 Pb(NO₃)₂`} por cada PbI₂ (461 g/mol).`,
        method: `${byIodide ? `${mmol(iodide)} ÷ 2` : mmol(lead)} × 461 g/mol = ${grams(t)}`,
        options: [
          [grams(t)],
          byIodide ? [mass(iodide), 'Falta dividir entre 2: cada PbI₂ necesita 2 KI.'] : [mass(lead * 2), 'Cada Pb(NO₃)₂ da un solo PbI₂, no dos.'],
          byIodide ? [mass(lead), 'Ese cálculo usa el reactivo que sobra.'] : [mass(iodide / 2), 'Ese cálculo usa el reactivo que sobra.'],
          [mass(extent / 2), 'Dividiste entre 2 una vez de más.'],
        ],
      },
      {
        question: '¿Cuál fue el rendimiento?', data: `Obtenido: ${grams(m)}. Máximo posible: ${grams(t)}.`,
        method: `${grams(m)} ÷ ${grams(t)} × 100 = ${percent(m / t)}`,
        options: [
          [percent(m / t)],
          [percent(t / m), 'Es al revés: la masa obtenida se divide entre la máxima.'],
          [percent((t - m) / t), 'Esa es la parte que faltó, no la que se obtuvo.'],
          [percent(m / (m + t)), 'Se divide entre la masa máxima, no entre la suma.'],
        ],
      },
    ];
  }

  /** Errores que alteraron la masa. Solo se evalúan si se llegó a pesar. */
  get slips(): SlipId[] {
    if (this.massG === null || this.mode === 'basico') return [];
    const slips: SlipId[] = [];
    if (this.stir < 1) slips.push('agitar');
    if (!this.washed) slips.push('lavar');
    return slips;
  }
}
