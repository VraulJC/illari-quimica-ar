import { EXERCISES, type ExerciseId, Mixture } from './mixture';
import type { Mode } from './materials';

/** El nivel básico: separaciones cortas, cada una con su propia muestra y en el orden que se quiera. */
export class Basics {
  readonly mode: Mode = 'basico';
  readonly runs = new Map<ExerciseId, Mixture>();
  /** La separación en curso. Antes de elegir se muestra la primera, sin empezarla. */
  current: Mixture;
  choosing = true;
  private readonly startedAt = Date.now();
  private finishedAt: number | null = null;

  constructor(private readonly random: () => number = Math.random) {
    this.current = new Mixture(EXERCISES[0].id, random);
  }

  get phase(): 'practica' | 'completo' { return this.finishedAt === null ? 'practica' : 'completo'; }
  /** Las que aún no se hacen. */
  get left(): ExerciseId[] { return EXERCISES.map((e) => e.id).filter((id) => !this.runs.has(id)); }
  /** Las terminadas, con su cálculo. */
  get done(): number { return [...this.runs.values()].filter((run) => run.complete).length; }
  get complete(): boolean { return this.done === EXERCISES.length; }

  choose(id: ExerciseId): void {
    if (!this.choosing || this.runs.has(id) || this.phase === 'completo') return;
    this.current = new Mixture(id, this.random);
    this.runs.set(id, this.current);
    this.choosing = false;
  }

  /** Tras terminar una separación, pasa a elegir otra o cierra la práctica. */
  next(): void {
    if (!this.current.complete) return;
    if (this.complete) this.finish();
    else this.choosing = true;
  }

  finish(): void {
    if (this.phase === 'completo') return;
    this.current.finish();
    this.choosing = false;
    this.finishedAt = Date.now();
  }

  get duration(): number { return (this.finishedAt ?? Date.now()) - this.startedAt; }
}
