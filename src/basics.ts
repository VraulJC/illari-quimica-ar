import { GASES, type GasId, GasRun } from './gas';
import type { Mode } from './materials';
import { EXERCISES, type ExerciseId, Mixture } from './mixture';
import { Precipitation, REACTIONS, type ReactionId } from './precipitation';

/** El nivel básico: ejercicios cortos, cada uno por su cuenta y en el orden que se quiera. */
export class Series<Id extends string, Run extends { complete: boolean; finish(): void }> {
  readonly mode: Mode = 'basico';
  readonly runs = new Map<Id, Run>();
  /** El ejercicio en curso. Antes de elegir se muestra el primero, sin empezarlo. */
  current: Run;
  choosing = true;
  private readonly startedAt = Date.now();
  private finishedAt: number | null = null;

  constructor(private readonly ids: Id[], private readonly make: (id: Id) => Run) {
    this.current = make(ids[0]);
  }

  get phase(): 'practica' | 'completo' { return this.finishedAt === null ? 'practica' : 'completo'; }
  /** Los que aún no se hacen. */
  get left(): Id[] { return this.ids.filter((id) => !this.runs.has(id)); }
  /** Los terminados, con su pregunta. */
  get done(): number { return [...this.runs.values()].filter((run) => run.complete).length; }
  get complete(): boolean { return this.done === this.ids.length; }

  choose(id: Id): void {
    if (!this.choosing || this.runs.has(id) || this.phase === 'completo') return;
    this.current = this.make(id);
    this.runs.set(id, this.current);
    this.choosing = false;
  }

  /** Tras terminar un ejercicio, pasa a elegir otro o cierra la práctica. */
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

export class Basics extends Series<ExerciseId, Mixture> {
  constructor(random: () => number = Math.random) { super(EXERCISES.map((e) => e.id), (id) => new Mixture(id, random)); }
}

export class Precipitations extends Series<ReactionId, Precipitation> {
  constructor(random: () => number = Math.random) { super(REACTIONS.map((r) => r.id), (id) => new Precipitation(id, random)); }
}

export class Gases extends Series<GasId, GasRun> {
  constructor(random: () => number = Math.random) { super(GASES.map((g) => g.id), (id) => new GasRun(id, random)); }
}
