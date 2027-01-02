import { type Mode, shuffle } from './materials';

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const number = (n: number, digits: number) => n.toFixed(digits).replace('.', ',').replace('-', '−');
export const grams = (n: number) => `${number(n, 2)}\u00a0g`;

export interface Choice { text: string; correct: boolean; feedback: string }
export interface Calculation { question: string; data: string; method: string; options: Choice[]; wrong: Choice[]; done: boolean }

/** Avance de una acción, para la barra. `mark` señala el punto suficiente si la barra sigue más allá. */
export interface Gauge { text: string; value: number; mark?: number; state: 'curso' | 'listo' | 'exceso' }

/** Lo que muestra la ayuda: la reacción de este momento, o que no hay ninguna. */
export interface Chemistry {
  now: boolean;
  /** Ecuación de lo que ocurre, o de lo que ya ocurrió. */
  equation?: string;
  note: string;
}

/** Lo común a las prácticas sobre la mesa: se trabaja, se guardan los productos y se responden cálculos. */
export abstract class Practice {
  phase: 'practica' | 'calculo' | 'completo' = 'practica';
  /** Lo último que se observó, o por qué no se pudo usar algo. */
  message = '';
  refused = false;
  calculations: Calculation[] = [];
  complete = false;
  private readonly startedAt = Date.now();
  private finishedAt: number | null = null;

  constructor(readonly mode: Mode) {}

  abstract get chemistry(): Chemistry;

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
    this.finishedAt = Date.now();
  }

  /** Milisegundos desde que empezó hasta que terminó. */
  get duration(): number { return (this.finishedAt ?? Date.now()) - this.startedAt; }
}

/** Un nombre dentro de una frase. Las fórmulas conservan sus mayúsculas. */
export const inText = (name: string) => (/[A-Z].*[A-Z]|[₀-₉]/.test(name) ? name : name.toLowerCase());

export const percent = (part: number) => `${number(part * 100, 1)}\u00a0%`;

export interface Question {
  question: string;
  data: string;
  method: string;
  /** La primera es la correcta; las demás llevan su explicación. */
  options: [string, string?][];
}

// ---------- Reactivo limitante ----------

export interface Reactant { formula: string; mmol: number; coefficient: number }
export const mmol = (n: number) => `${String(round2(n)).replace('.', ',')}\u00a0mmol`;

/** Qué reactivo se acaba y cuánto sobra del otro. Sin limitante, están en proporción exacta. */
export function balance(a: Reactant, b: Reactant): { extent: number; limiting: Reactant | null; excess: Reactant | null; left: number } {
  const [x, y] = [a.mmol / a.coefficient, b.mmol / b.coefficient];
  if (Math.abs(x - y) < 0.005) return { extent: x, limiting: null, excess: null, left: 0 };
  const [limiting, excess] = x < y ? [a, b] : [b, a];
  const extent = Math.min(x, y);
  return { extent, limiting, excess, left: excess.mmol - extent * excess.coefficient };
}

const proportion = (a: Reactant, b: Reactant) => {
  if (a.coefficient === b.coefficient) return 'Reaccionan 1 a 1.';
  const [one, more] = a.coefficient < b.coefficient ? [a, b] : [b, a];
  return `Cada ${one.formula} usa ${more.coefficient} ${more.formula}.`;
};

export function limitingQuestion(a: Reactant, b: Reactant, observed?: string): Question {
  const { limiting, excess, left } = balance(a, b);
  const question = '¿Cuál fue el reactivo limitante?';
  const data = observed ?? `Había ${mmol(a.mmol)} de ${a.formula} y ${mmol(b.mmol)} de ${b.formula}. ${proportion(a, b)}`;
  if (!limiting || !excess) {
    const both = 'Ninguno se acabó antes: los dos se gastaron por completo.';
    return { question, data, method: 'Las cantidades estaban en la proporción exacta de la ecuación', options: [['Ninguno'], [a.formula, both], [b.formula, both]] };
  }
  const needed = (excess.mmol / excess.coefficient) * limiting.coefficient;
  return {
    question, data,
    method: `Para ${mmol(excess.mmol)} de ${excess.formula} hacían falta ${mmol(needed)} de ${limiting.formula}, y solo había ${mmol(limiting.mmol)}`,
    options: [
      [limiting.formula],
      [excess.formula, `De ese sobró: ${mmol(left)}. El limitante es el que se acaba primero.`],
      ['Ninguno', `Sobró ${excess.formula}: las cantidades no estaban en la proporción de la ecuación.`],
    ],
  };
}

/** Cuánto quedó del reactivo en exceso; null si no sobró nada. */
export function excessQuestion(a: Reactant, b: Reactant): Question | null {
  const { extent, limiting, excess, left } = balance(a, b);
  if (!limiting || !excess) return null;
  const used = extent * excess.coefficient;
  return {
    question: `¿Cuánto ${excess.formula} sobró?`,
    data: `Había ${mmol(a.mmol)} de ${a.formula} y ${mmol(b.mmol)} de ${b.formula}. ${proportion(a, b)}`,
    method: `${mmol(excess.mmol)} − ${mmol(used)} que reaccionaron = ${mmol(left)}`,
    options: [
      [mmol(left)],
      [mmol(Math.abs(excess.mmol - limiting.mmol)), 'No basta con restar: primero calcula cuánto reaccionó, con los coeficientes.'],
      [mmol(used), 'Eso es lo que reaccionó, no lo que sobró.'],
      [mmol(excess.mmol), 'Eso es todo lo que había al empezar.'],
      [mmol(excess.mmol + limiting.mmol), 'Se resta lo que reaccionó, no se suma.'],
    ],
  };
}

/** Qué se acabó y qué sobró, en una frase. */
export function summary(a: Reactant, b: Reactant): string {
  const { limiting, excess, left } = balance(a, b);
  return limiting && excess ? `Limitante: ${limiting.formula}. En exceso: ${excess.formula}, sobraron ${mmol(left)}.` : 'Estaban en proporción exacta: no sobró nada.';
}

/** Práctica en la que se usan cosas del estante y se guardan los productos en otro. */
export abstract class Routine<Tool extends string, Product extends string> extends Practice {
  /** Lo que se está usando sobre la mesa. */
  active: Tool | null = null;
  /** Lo que calienta está en la mano, sin actuar. */
  paused = false;
  readonly stored = new Map<Product, Product>();
  /** En básico, lugares equivocados que se intentaron. */
  readonly misstored: { product: Product; slot: Product }[] = [];
  /** Operaciones hechas, con su detalle. */
  readonly used: string[] = [];
  readonly wrong: { step: number; tool: Tool }[] = [];

  constructor(mode: Mode, private readonly outcomes: { id: Product; name: string; hint: string }[], private readonly random: () => number) { super(mode); }

  /** Pasos del nivel básico. */
  abstract get goals(): string[];
  /** Ya no queda nada por hacer sobre la mesa, salvo guardar. */
  abstract get ready(): boolean;
  abstract get products(): Product[];
  abstract canGrab(tool: Tool): boolean;
  /** Por qué no se puede usar algo ahora. */
  protected abstract problem(tool: Tool): string | null;
  /** Acción que quedó a medias y debe completarse antes de usar otra cosa. */
  protected abstract get pending(): { tool: Tool; text: string } | null;
  protected abstract questions(): Question[];

  get step(): number { return this.used.length; }
  get unfinished(): boolean { return this.pending !== null; }

  /** Empieza a usar algo sobre la mesa. Devuelve si la acción arrancó. */
  begin(tool: Tool): boolean {
    if (this.active || !this.canGrab(tool)) return false;
    const { pending } = this;
    if (pending && pending.tool !== tool) {
      // No es un error: solo falta terminar lo anterior.
      this.refused = true;
      this.message = pending.text;
      return false;
    }
    const problem = this.problem(tool);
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

  productName(id: Product): string { return this.outcomes.find((o) => o.id === id)!.name; }

  canTake(product: Product): boolean {
    return this.phase === 'practica' && !this.active && this.products.includes(product) && (this.mode === 'avanzado' || !this.stored.has(product));
  }

  /** En básico cada producto solo entra en su lugar; en avanzado, en cualquiera que esté libre. */
  store(product: Product, slot: Product): boolean { return this.storeWith(product, slot, this.outcomes.find((o) => o.id === product)?.hint ?? ''); }

  /** `hint` explica por qué no es su lugar. */
  protected storeWith(product: Product, slot: Product, hint: string): boolean {
    if (!this.canTake(product) || [...this.stored].some(([p, s]) => s === slot && p !== product)) return false;
    this.refused = this.mode === 'basico' && product !== slot;
    if (this.refused) {
      this.misstored.push({ product, slot });
      this.message = hint;
      return false;
    }
    this.stored.set(product, slot);
    this.message = this.mode === 'basico' ? `Guardaste: ${inText(this.productName(product))}.` : '';
    if (this.allStored && this.mode === 'basico') this.calculate();
    return true;
  }

  get allStored(): boolean { return this.ready && this.products.every((p) => this.stored.has(p)); }

  calculate(): void {
    if (!this.allStored || this.phase !== 'practica') return;
    this.phase = 'calculo';
    this.message = '';
    this.calculations = this.questions().map(({ question, data, method, options }) => {
      // Con algunas masas dos opciones darían el mismo número: se usa la siguiente.
      const distinct = options.filter(([text], i) => options.findIndex(([t]) => t === text) === i).slice(0, 3);
      return {
        question, data, method, wrong: [], done: false,
        options: shuffle(distinct.map(([text, feedback]) => ({ text, correct: !feedback, feedback: feedback ?? '' })), this.random),
      };
    });
  }

  override finish(): void {
    this.active = null;
    super.finish();
  }
}
