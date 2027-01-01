import { type Mode, shuffle } from './materials';

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const number = (n: number, digits: number) => n.toFixed(digits).replace('.', ',').replace('-', '−');
export const grams = (n: number) => `${number(n, 2)}\u00a0g`;

export interface Choice { text: string; correct: boolean; feedback: string }
export interface Calculation { question: string; data: string; method: string; options: Choice[]; wrong: Choice[]; done: boolean }

/** Avance de una acción, para la barra. `mark` señala el punto suficiente si la barra sigue más allá. */
export interface Gauge { text: string; value: number; mark?: number; state: 'curso' | 'listo' | 'exceso' }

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

export const percent = (part: number) => `${number(part * 100, 1)}\u00a0%`;

export interface Question {
  question: string;
  data: string;
  method: string;
  /** La primera es la correcta; las demás llevan su explicación. */
  options: [string, string?][];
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
  store(product: Product, slot: Product): boolean {
    if (!this.canTake(product) || [...this.stored].some(([p, s]) => s === slot && p !== product)) return false;
    this.refused = this.mode === 'basico' && product !== slot;
    if (this.refused) {
      this.misstored.push({ product, slot });
      this.message = this.outcomes.find((o) => o.id === product)!.hint;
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
