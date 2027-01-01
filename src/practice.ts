import type { Mode } from './materials';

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
