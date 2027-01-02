import type { Mode } from './materials';
import { type Chemistry, type Gauge, number, type Question, Routine } from './practice';

export type KineticsId = 'concentracion' | 'temperatura' | 'catalizador';
export type TubeId = 'tubo1' | 'tubo2' | 'tubo3';
export type DropId = 'cobre' | 'plata' | 'agua';
export type KineticsToolId = 'persulfato' | 'yoduro' | 'agua' | 'bagueta' | 'hielo' | 'bano' | 'cobre' | 'plata' | 'cronometro' | TubeId;
export type PaceId = 'rapido' | 'medio' | 'lento';

const NAMES: Record<KineticsToolId, string> = {
  persulfato: 'Persulfato de\u00a0potasio', yoduro: 'Yoduro de\u00a0potasio', agua: 'Agua', bagueta: 'Bagueta', hielo: 'Hielo', bano: 'Baño caliente',
  cobre: 'Nitrato de\u00a0cobre', plata: 'Nitrato de\u00a0plata', cronometro: 'Cronómetro', tubo1: 'Tubo A1', tubo2: 'Tubo A2', tubo3: 'Tubo A3',
};
const FORMULAS: Partial<Record<KineticsToolId, string>> = { persulfato: 'K₂S₂O₈', yoduro: 'KI', agua: 'H₂O', cobre: 'Cu(NO₃)₂', plata: 'AgNO₃' };
export const kineticsPlate = (id: KineticsToolId) => NAMES[id];
export const kineticsToolName = (id: KineticsToolId) => FORMULAS[id] ?? NAMES[id];
export const kineticsRack = (item: KineticsId): KineticsToolId[] => ({
  concentracion: ['persulfato', 'yoduro', 'agua', 'bagueta', 'hielo', 'cobre'],
  temperatura: ['persulfato', 'yoduro', 'agua', 'bagueta', 'bano', 'cobre'],
  catalizador: ['persulfato', 'yoduro', 'agua', 'bagueta', 'cobre', 'plata'],
} satisfies Record<KineticsId, KineticsToolId[]>)[item];
/** Ensayos de cada experimento. */
export const trialCount = (item: KineticsId, mode: Mode) => (mode === 'avanzado' && item !== 'temperatura' ? 3 : 2);
const paces = (n: number): PaceId[] => (n === 2 ? ['rapido', 'lento'] : ['rapido', 'medio', 'lento']);
const PACE_NAMES: Record<PaceId, string> = { rapido: 'Más\u00a0rápido', medio: 'Intermedio', lento: 'Más\u00a0lento' };
export const paceSlots = (n: number) => paces(n).map((id) => ({ id, name: PACE_NAMES[id] }));

export type KineticsSlipId = 'cronometro' | 'agitar' | 'agua' | 'frio';
export const KINETICS_SLIPS: Record<KineticsSlipId, { short: string; text: string }> = {
  cronometro: { short: 'iniciar o detener el cronómetro a destiempo', text: 'El cronómetro no se inició al mezclar o no se detuvo al aparecer el azul. El tiempo anotado no es el de la reacción.' },
  agitar: { short: 'no agitar la mezcla', text: 'Una mezcla no se agitó. Los reactivos tardaron en encontrarse y el azul apareció después.' },
  agua: { short: 'no igualar los volúmenes con agua', text: 'Faltó el agua que iguala los volúmenes. Cambiaron todas las concentraciones, y no solo la que se quería comparar.' },
  frio: { short: 'mezclar antes de que los tubos se calentaran', text: 'Los tubos del baño se mezclaron antes de llegar a 45 °C. La reacción fue más lenta de lo debido.' },
};

/** mL de K₂S₂O₈ 0,1 M, KI 0,1 M y agua en cada ensayo. */
interface Mix { s: number; i: number; w: number }
const MIXES: Mix[] = [{ s: 2.5, i: 2.5, w: 0 }, { s: 2.5, i: 2, w: 0.5 }, { s: 1.5, i: 2, w: 1.5 }];
/** mL de almidón con tiosulfato, que ya están en los tubos B. */
const STARCH = 5;
const VOLUME = 10;
/** Constante de velocidad a 25 °C, en L/(mol·s), y cuánto depende de la temperatura, en kelvin. */
const K = 0.0033;
const ACTIVATION = 6300;
const ROOM = 25;
export const HOT = 45;
const WARM_S = 6;
const COPPER = 3.2;
/** La gota de plata retira un cuarto del yoduro. */
const SILVER = 0.75;
const SERVE_S = 0.8;
const POUR_S = 0.9;
const DROP_S = 0.8;
const STIR_TRAVEL = 1.6;
const STIR_SPEED = 2.2;
const BLUE_S = 0.35;
/** Sin agitar, el azul tarda este tanto más. */
const UNSTIRRED = 1.2;
/** En básico el cronómetro se detiene solo si pasa este tiempo desde el azul. */
const GRACE_S = 3;

const round1 = (n: number) => Math.round(n * 10) / 10;
const seconds = (n: number) => `${number(n, 1)}\u00a0s`;
const times = (n: number) => `${number(n, 1)}\u00a0veces`;
const speed = (n: number) => `${number(n * 1e6, 2)}\u00a0×\u00a010⁻⁶\u00a0M/s`;
const rateConstant = (n: number) => `${number(n * 1000, 2)}\u00a0×\u00a010⁻³\u00a0L/(mol·s)`;
const heatFactor = (t: number) => Math.exp(ACTIVATION * (1 / 298.15 - 1 / (t + 273.15)));

interface Trial {
  poured: number;
  stir: number;
  /** Segundos desde que se juntaron los líquidos. */
  clock: number;
  /** Avance de la reacción: al llegar a 1 se acaba el tiosulfato. */
  progress: number;
  blue: number;
  blueAt: number | null;
  time: number | null;
  temperature: number;
  drop: DropId | null;
}
const fresh = (): Trial => ({ poured: 0, stir: 0, clock: 0, progress: 0, blue: 0, blueAt: null, time: null, temperature: ROOM, drop: null });
const tubeIndex = (tool: KineticsToolId) => (tool.startsWith('tubo') ? Number(tool.slice(4)) - 1 : -1);

/** Reacción reloj del yodo: se mide cuánto tarda en aparecer el azul. */
export class KineticsRun extends Routine<KineticsToolId, PaceId> {
  readonly count: number;
  readonly mixes: Mix[];
  readonly trials: Trial[];
  /** Cuántos tubos se han servido con cada líquido. */
  readonly served = { persulfato: 0, yoduro: 0, agua: 0 };
  /** Par de tubos sobre el que se trabaja, para las gotas. */
  probe = 0;
  dropping = 0;
  /** El agua que se está vertiendo completa los tubos B: no es una gota. */
  private filling = false;
  /** Baño puesto, y temperatura de los tubos que están en él. */
  mount = 0;
  bath = ROOM;
  running = false;
  elapsed = 0;
  private readonly noise: number[];
  private readonly thiosulfate: number;

  constructor(readonly item: KineticsId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, paces(3).map((id) => ({ id, name: id, hint: 'Compara los tiempos: el que tardó menos en ponerse azul fue el más rápido.' })), random);
    const basic = mode === 'basico';
    this.count = trialCount(item, mode);
    this.mixes = item !== 'concentracion' ? Array<Mix>(this.count).fill(MIXES[2]) : basic ? [MIXES[0], MIXES[2]] : MIXES;
    this.trials = this.mixes.map(fresh);
    this.noise = this.mixes.map(() => 1 + (random() - 0.5) * 0.02);
    // Con menos tiosulfato, el azul aparece antes.
    this.thiosulfate = basic || item === 'catalizador' ? 3e-4 : 5e-4;
    if (basic) this.served.yoduro = this.served.agua = this.count;
    if (basic && item === 'catalizador') this.served.persulfato = this.count;
  }

  private get basic(): boolean { return this.mode === 'basico'; }
  get goals(): string[] {
    const measure = ['Vierte un tubo A en su tubo B', 'Inicia el cronómetro', 'Detenlo cuando veas azul', 'Vierte el otro tubo A', 'Inicia el cronómetro', 'Detenlo cuando veas azul', 'Guarda: ¿cuál fue más rápida?'];
    return {
      concentracion: ['Sirve persulfato en los tubos A', ...measure],
      temperatura: ['Sirve persulfato en los tubos A', 'Pon un par de tubos en el baño', ...measure],
      catalizador: ['Pon una gota de cobre en un tubo A', 'Pon una gota de agua en el otro', ...measure],
    }[this.item];
  }
  private get plan(): (KineticsToolId | 'tubo')[] {
    const measure = ['tubo', 'cronometro', 'cronometro', 'tubo', 'cronometro', 'cronometro'] as const;
    return [...({ concentracion: ['persulfato'], temperatura: ['persulfato', 'bano'], catalizador: ['cobre', 'agua'] } as const)[this.item], ...measure];
  }

  /** mL servidos de un líquido en un par de tubos. */
  ml(liquid: 'persulfato' | 'yoduro' | 'agua', pair: number): number {
    const part = Math.min(1, Math.max(0, this.served[liquid] - pair));
    return part * { persulfato: this.mixes[pair].s, yoduro: this.mixes[pair].i, agua: this.mixes[pair].w }[liquid];
  }
  get starch(): number { return STARCH; }
  private full(liquid: keyof KineticsRun['served']): boolean { return this.served[liquid] >= this.count; }

  /** Par que ya se mezcló y falta medir, o -1. */
  get current(): number { return this.trials.findIndex((t) => t.poured > 0 && t.time === null); }
  get ready(): boolean { return this.trials.every((t) => t.time !== null && t.blue >= 1); }

  /** Segundos que tarda de verdad un ensayo bien agitado. */
  expectedTime(pair: number): number {
    const { s, i } = this.mixes[pair];
    const trial = this.trials[pair];
    const volume = this.ml('persulfato', pair) + this.ml('yoduro', pair) + STARCH + this.ml('agua', pair);
    const factor = heatFactor(trial.temperature) * (trial.drop === 'cobre' ? COPPER : trial.drop === 'plata' ? SILVER : 1);
    return (this.noise[pair] * 0.5 * this.thiosulfate * volume) / (K * 0.1 * i * 0.1 * s * factor);
  }
  /** Ensayos, del más rápido al más lento. */
  get order(): number[] { return this.trials.map((_, i) => i).sort((a, b) => this.expectedTime(a) - this.expectedTime(b)); }
  paceOf(pair: number): PaceId { return paces(this.count)[this.order.indexOf(pair)]; }
  get products(): PaceId[] { return this.ready ? paces(this.count) : []; }
  label(pair: number): string {
    if (this.item === 'temperatura') return pair ? 'Caliente' : 'Ambiente';
    const { drop } = this.trials[pair];
    return this.item === 'catalizador' && drop ? { cobre: 'Cobre', plata: 'Plata', agua: 'Agua' }[drop] : `Ensayo\u00a0${pair + 1}`;
  }
  override productName(id: PaceId): string {
    const pair = this.order[paces(this.count).indexOf(id)] ?? 0;
    return this.item === 'temperatura' ? (pair ? 'Mezcla caliente' : 'Mezcla sin calentar') : this.item === 'catalizador' ? `Mezcla con ${this.label(pair).toLowerCase()}` : `Ensayo ${pair + 1}`;
  }

  /** El agua cae de a gota cuando los tubos B ya están completos. */
  isDrop(tool: KineticsToolId | null): boolean {
    return this.item === 'catalizador' && (tool === 'cobre' || tool === 'plata' || (tool === 'agua' && this.full('agua') && !(this.filling && this.active === 'agua')));
  }

  canGrab(tool: KineticsToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    const pair = tubeIndex(tool);
    if (pair >= 0) return pair < this.count && this.trials[pair].poured < 1 && this.ml('persulfato', pair) > 0;
    return tool !== 'bano' || this.mount < 1;
  }

  get reveal(): KineticsToolId | null {
    if (this.phase !== 'practica') return null;
    if (this.refused && this.pending) return this.pending.tool;
    if (!this.basic || this.wrong.filter((w) => w.step === this.step).length < 2) return null;
    const next = this.plan[this.step] ?? null;
    return next === 'tubo' ? null : next;
  }

  override begin(tool: KineticsToolId): boolean {
    if (tool !== 'cronometro') {
      if (!this.active) this.filling = tool === 'agua' && !this.full('agua');
      return super.begin(tool);
    }
    if (!this.canGrab(tool)) return false;
    this.tap();
    return true;
  }

  /** Inicia o detiene el cronómetro. */
  private tap(): void {
    const pair = this.current;
    const trial = this.trials[pair];
    const mixed = trial && trial.poured >= 1;
    const refuse = (text: string) => {
      this.refused = true;
      this.message = text;
      this.wrong.push({ step: this.step, tool: 'cronometro' });
    };
    if (this.basic && !mixed) return refuse('Primero vierte un tubo A en su tubo B.');
    this.refused = false;
    if (!this.running) {
      if (mixed && trial.blueAt !== null) {
        // Nadie midió el ensayo: se sirven otra vez sus tubos.
        this.trials[pair] = { ...fresh(), drop: trial.drop };
        this.used.push(`${this.label(pair).replace('\u00a0', ' ')}: se repite, no se midió`);
        this.message = 'El azul apareció sin medir el tiempo. Los tubos están servidos otra vez.';
        return;
      }
      this.running = true;
      this.elapsed = 0;
      if (this.basic) this.used.push('Cronómetro en marcha');
      this.message = mixed ? (this.basic ? '' : trial.stir >= 1 ? 'Mira el tubo B.' : 'Falta agitar.') : 'El cronómetro ya corre, y todavía no hay mezcla.';
      return;
    }
    if (this.basic && trial.blueAt === null) return refuse('Todavía no está azul. Espera el cambio.');
    this.running = false;
    if (!mixed) {
      this.elapsed = 0;
      this.message = 'El cronómetro volvió a cero.';
      return;
    }
    this.record(pair, trial.blueAt === null ? 'Se detuvo antes de ver el azul.' : '');
  }

  private record(pair: number, note: string): void {
    this.running = false;
    const time = this.trials[pair].time = Math.max(0.1, round1(this.elapsed));
    this.used.push(`${this.label(pair).replace('\u00a0', ' ')}: ${seconds(time)}`);
    this.message = `${note} ${this.label(pair)}: ${seconds(time)}.`.trim();
  }

  protected problem(tool: KineticsToolId): string | null {
    const { current, item, basic } = this;
    const pair = tubeIndex(tool);
    if (tool === 'hielo') return 'El frío haría más lentas las dos mezclas. Aquí solo cambia la concentración.';
    if (tool === 'cobre' && item !== 'catalizador') return `El cobre también cambia la velocidad. Aquí solo cambia la ${item === 'temperatura' ? 'temperatura' : 'concentración'}.`;
    if (tool === 'plata' && basic) return 'La plata forma un sólido con el yoduro. Prueba con el cobre.';
    if (basic && tool === 'yoduro') return 'Los tubos B ya tienen yoduro, almidón y tiosulfato.';
    if (basic && tool === 'bagueta') return 'No hace falta: al verter de golpe ya se mezcla.';
    if (basic && tool === 'agua' && item !== 'catalizador') return 'Los tubos B ya tienen el agua que iguala los volúmenes.';
    if (this.isDrop(tool)) {
      if (!this.full('persulfato')) return 'Primero sirve persulfato en los tubos A.';
      const trial = this.trials[this.probe];
      if (trial.poured > 0) return 'Ese tubo ya se vertió.';
      if (trial.drop) return 'Ese tubo ya tiene su gota. Usa otro.';
      if (this.trials.some((t) => t.drop === tool)) return `Ya hay un tubo con ${{ cobre: 'cobre', plata: 'plata', agua: 'agua' }[tool as DropId]}. Cada uno lleva una gota distinta.`;
      return basic && tool === 'agua' && this.step === 0 ? 'Empieza por el cobre. El agua va en el otro tubo.' : null;
    }
    switch (tool) {
      case 'persulfato': return this.full(tool) ? 'Los tubos A ya están servidos.' : null;
      case 'yoduro': return this.full(tool) ? 'Los tubos B ya tienen yoduro.' : null;
      case 'agua': return this.full(tool) ? 'Los volúmenes ya están igualados.' : this.trials.some((t) => t.poured > 0) ? 'Ya empezaste a mezclar: el agua iba antes.' : null;
      case 'bano': return !this.full('persulfato') || !this.full('yoduro') ? 'Primero sirve los tubos.' : this.trials[1].poured > 0 ? 'Esos tubos ya se mezclaron.' : null;
      case 'bagueta': return current < 0 || this.trials[current].poured < 1 ? 'Todavía no hay una mezcla que agitar.' : this.trials[current].stir >= 1 ? 'La mezcla ya está agitada.' : null;
      default:
    }
    // Lo que queda es verter un tubo A.
    if (current >= 0 && current !== pair) {
      return this.trials[current].blueAt !== null && !this.running ? 'Falta el tiempo del otro ensayo. Toca el cronómetro para repetirlo.' : 'Primero termina de medir la otra mezcla.';
    }
    if (!this.full('yoduro')) return 'Falta yoduro en los tubos B.';
    if (item !== 'concentracion' && !this.full('agua')) return 'Falta el agua que iguala los volúmenes.';
    if (item === 'catalizador' && !this.trials[pair].drop) return 'Ese tubo A no tiene su gota. Cada uno lleva una distinta.';
    if (item === 'temperatura' && this.mount < 1 && (pair === 1 || basic)) return 'Primero pon ese par de tubos en el baño caliente.'.replace('ese par', basic ? 'un par' : 'ese par');
    return basic && item === 'temperatura' && pair === 1 && this.bath < HOT ? 'Espera a que los tubos lleguen a 45 °C.' : null;
  }

  protected get pending(): { tool: KineticsToolId; text: string } | null {
    for (const id of ['persulfato', 'yoduro', 'agua'] as const) if (this.served[id] > 0 && !this.full(id)) return { tool: id, text: `Falta servir ${kineticsToolName(id)} en algún tubo.` };
    const half = this.trials.findIndex((t) => t.poured > 0 && t.poured < 1);
    return half >= 0 ? { tool: `tubo${half + 1}` as TubeId, text: 'Falta verter el resto del tubo A.' } : null;
  }

  tick(dt: number, motion = 0): void {
    if (this.phase !== 'practica') return;
    if (this.running) this.elapsed += dt;
    if (this.mount >= 1) this.bath = Math.min(HOT, this.bath + ((HOT - ROOM) * dt) / WARM_S);
    this.react(dt);
    const { active } = this;
    if (!active || this.paused) return;
    const pair = tubeIndex(active);
    if (pair >= 0) {
      const trial = this.trials[pair];
      if (!trial.poured) trial.temperature = this.item === 'temperatura' && pair === 1 ? this.bath : ROOM;
      trial.poured = Math.min(1, trial.poured + dt / POUR_S);
    } else if (this.isDrop(active)) this.dropping = Math.min(1, this.dropping + dt / DROP_S);
    else if (active === 'bano') this.mount = Math.min(1, this.mount + dt / 0.5);
    else if (active === 'bagueta') {
      const trial = this.trials[this.current];
      if (trial) trial.stir = Math.min(1, trial.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL);
    } else if (active === 'persulfato' || active === 'yoduro' || active === 'agua') this.served[active] = Math.min(this.count, this.served[active] + dt / SERVE_S);
    if (this.enough) this.conclude(active);
  }

  private react(dt: number): void {
    this.trials.forEach((trial, pair) => {
      if (trial.poured < 1 || trial.blue >= 1) return;
      // En básico la reacción espera a que el cronómetro esté en marcha.
      if (this.basic && trial.blueAt === null && !(this.running && this.current === pair)) return;
      trial.clock += dt;
      if (trial.blueAt === null) {
        trial.progress += dt / this.expectedTime(pair);
        if (trial.progress >= (this.basic || trial.stir >= 1 ? 1 : UNSTIRRED)) trial.blueAt = trial.clock;
      } else trial.blue = Math.min(1, trial.blue + dt / BLUE_S);
    });
    const { current } = this;
    const trial = this.trials[current];
    if (this.basic && this.running && trial?.blueAt != null && this.elapsed > trial.blueAt + GRACE_S) this.record(current, 'Ya estaba azul, así que el cronómetro se detuvo.');
  }

  get enough(): boolean {
    const { active } = this;
    if (!active) return false;
    const pair = tubeIndex(active);
    if (pair >= 0) return this.trials[pair].poured >= 1;
    if (this.isDrop(active)) return this.dropping >= 1;
    if (active === 'bano') return this.mount >= 1;
    if (active === 'bagueta') return !this.trials[this.current] || this.trials[this.current].stir >= 1;
    return active === 'persulfato' || active === 'yoduro' || active === 'agua' ? this.full(active) : false;
  }

  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const state = this.enough ? 'listo' : 'curso';
    const pair = tubeIndex(active);
    if (pair >= 0) return { text: 'Vertiendo', value: this.trials[pair].poured, state };
    if (this.isDrop(active)) return { text: 'Una gota', value: this.dropping, state };
    if (active === 'bano') return { text: 'Colocando', value: this.mount, state };
    if (active === 'bagueta') { const value = this.trials[this.current]?.stir ?? 1; return { text: `Mezcla: ${Math.floor(value * 100)} %`, value, state }; }
    const done = this.served[active as 'agua'];
    return { text: `${kineticsToolName(active)}: ${Math.floor(done)} de ${this.count} tubos`, value: done / this.count, state };
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    this.dropping = 0;
    this.message = this.pending?.text ?? (tool === 'bagueta' ? 'La mezcla todavía no está pareja.' : 'Mantenlo en su sitio hasta completar la barra.');
  }

  private conclude(tool: KineticsToolId): void {
    const pair = tubeIndex(tool);
    const drop = this.isDrop(tool);
    this.active = null;
    this.paused = false;
    this.dropping = 0;
    if (pair >= 0) {
      this.used.push(`${NAMES[tool]} vertido en B${pair + 1}`);
      this.message = this.running ? 'La reacción empezó.' : 'La reacción empezó: inicia el cronómetro.';
    } else if (drop) {
      this.trials[this.probe].drop = tool as DropId;
      this.used.push(`Gota de ${kineticsToolName(tool)} en A${this.probe + 1}`);
      this.message = `El tubo A${this.probe + 1} tiene una gota de ${kineticsToolName(tool)}.`;
    } else if (tool === 'bano') {
      this.used.push('Baño caliente en el par 2');
      this.message = 'Los tubos se calientan hasta 45 °C. Aquí tarda segundos; en el laboratorio, unos 5 minutos.';
    } else if (tool === 'bagueta') {
      this.used.push('Bagueta');
      this.message = 'La mezcla está pareja. Espera el azul.';
    } else {
      const amounts = this.mixes.map((m) => number({ persulfato: m.s, yoduro: m.i, agua: m.w }[tool as 'agua'], 1)).join('; ');
      this.used.push(`${kineticsToolName(tool)}: ${amounts} mL`);
      this.message = tool === 'persulfato' ? 'Los tubos A están servidos.' : tool === 'yoduro' ? 'Los tubos B tienen yoduro, almidón y tiosulfato.' : 'Todas las mezclas tendrán 10 mL.';
    }
  }

  get chemistry(): Chemistry {
    const equation = '2 I⁻ + S₂O₈²⁻ → I₂ + 2 SO₄²⁻';
    if (this.trials.some((t) => t.poured > 0 && t.blueAt === null)) return { now: true, equation, note: 'El tiosulfato gasta el I₂ apenas se forma. Cuando se acabe, el almidón se pondrá azul.' };
    return this.trials.some((t) => t.blueAt !== null)
      ? { now: false, equation, note: 'Se acabó el tiosulfato y el I₂ tiñó el almidón de azul.' }
      : { now: false, note: 'Los reactivos siguen separados: el persulfato en los tubos A y el yoduro en los B.' };
  }

  // ---------- Resultados ----------

  /** Velocidad de aparición del I₂ según el tiempo anotado: la mitad de la del tiosulfato. */
  private velocity(pair: number): number { return (0.5 * this.thiosulfate) / VOLUME / this.trials[pair].time!; }
  private find(drop: DropId): number { return this.trials.findIndex((t) => t.drop === drop); }
  /** Ensayo lento y rápido que se comparan. */
  private get pair(): [number, number] { return this.item === 'catalizador' ? [this.find('agua'), this.find('cobre')] : [0, 1]; }
  /** Constante k, o cuántas veces más rápida fue la reacción. */
  get result(): number | null {
    if (!this.ready) return null;
    if (this.item === 'concentracion') return this.velocity(0) / (0.025 * 0.025);
    const [slow, fast] = this.pair;
    return this.trials[slow].time! / this.trials[fast].time!;
  }
  get expected(): number { return this.item === 'concentracion' ? K : this.item === 'temperatura' ? heatFactor(HOT) : COPPER; }
  show(n: number): string { return this.item === 'concentracion' ? rateConstant(n) : times(n); }

  /** Cuánto debió marcar el cronómetro. */
  private mistimed(pair: number): boolean {
    const { time, blueAt } = this.trials[pair];
    const real = blueAt ?? this.expectedTime(pair);
    return time !== null && Math.abs(time - real) > Math.max(0.9, real * 0.07);
  }
  get slips(): KineticsSlipId[] {
    if (this.basic) return [];
    const slips: KineticsSlipId[] = [];
    if (this.trials.some((_, i) => this.mistimed(i))) slips.push('cronometro');
    if (this.trials.some((t) => t.blueAt !== null && t.stir < 1)) slips.push('agitar');
    if (this.trials.some((t) => t.poured > 0) && !this.full('agua')) slips.push('agua');
    if (this.item === 'temperatura' && this.trials[1].poured > 0 && this.trials[1].temperature < HOT - 3) slips.push('frio');
    return slips;
  }

  get measures(): { name: string; value: string; bad?: boolean }[] {
    const rows = this.trials.map((t, i) => ({ name: this.item === 'temperatura' ? `Tiempo a ${number(t.temperature, 0)} °C` : this.item === 'catalizador' ? `Tiempo con ${t.drop ? this.label(i).toLowerCase() : 'otra gota'}` : `Tiempo del ensayo ${i + 1}`, value: t.time === null ? 'Sin medir' : seconds(t.time), bad: this.mistimed(i) }));
    const what = this.item === 'concentracion'
      ? this.mixes.map((m, i) => ({ name: `Ensayo ${i + 1}: I⁻ y S₂O₈²⁻ en la mezcla`, value: `${number(m.i / 100, 3)} M y ${number(m.s / 100, 3)} M` }))
      : [{ name: 'I⁻ y S₂O₈²⁻ en cada mezcla', value: '0,020 M y 0,015 M' }];
    return [...what, ...rows, { name: this.item === 'concentracion' ? 'k esperada a 25 °C' : 'Diferencia esperada', value: this.show(this.expected) }];
  }

  protected questions(): Question[] { return this.basic ? CONCEPTS[this.item] : this.sums(); }

  private sums(): Question[] {
    const t = (i: number) => this.trials[i].time!;
    const thio = `${number(this.thiosulfate / VOLUME, 5)} M`;
    const velocity = (i: number, name: string): Question => {
      const v = this.velocity(i);
      return {
        question: `¿Velocidad del I₂ ${name}?`, data: `En ${seconds(t(i))} se gastó el tiosulfato, ${thio}. El I₂ se forma a la mitad de esa velocidad.`,
        method: `½ × ${thio} ÷ ${seconds(t(i))} = ${speed(v)}`,
        options: [
          [speed(v)],
          [speed(v * 2), 'Esa es la velocidad del tiosulfato. La del I₂ es la mitad.'],
          [speed(v * 4), 'Se divide entre 2, no se multiplica.'],
        ],
      };
    };
    const factor = (slow: number, fast: number, question: string): Question => {
      const f = t(slow) / t(fast);
      return {
        question, data: `Tardaron ${seconds(t(slow))} y ${seconds(t(fast))}. La velocidad es inversa al tiempo.`,
        method: `${seconds(t(slow))} ÷ ${seconds(t(fast))} = ${times(f)}`,
        options: [
          [times(f)],
          [times(1 / f), 'Está al revés: menos tiempo significa más velocidad.'],
          [times(Math.abs(t(slow) - t(fast))), 'Esa es la diferencia en segundos. Se compara dividiendo.'],
          [times(f + 1), 'Solo hay que dividir los tiempos.'],
        ],
      };
    };
    if (this.item === 'temperatura') {
      return [velocity(0, 'a 25 °C'), factor(0, 1, '¿Cuántas veces más rápida fue la mezcla caliente?'), {
        question: 'Si cada 10 °C la velocidad se duplica, ¿cuánto crece de 25 °C a 45 °C?', data: 'Es una regla aproximada, útil para muchas reacciones.',
        method: 'Son dos aumentos de 10 °C: 2 × 2 = 4 veces',
        options: [['4 veces'], ['2 veces', 'Eso es para un solo aumento de 10 °C, y aquí hay dos.'], ['20 veces', 'Esos son los grados que subió, no las veces.']],
      }];
    }
    if (this.item === 'catalizador') {
      const [water, copper] = this.pair;
      return [velocity(water, 'sin catalizador'), factor(water, copper, '¿Cuántas veces más rápida fue con cobre?'), {
        question: '¿Por qué la plata no aceleró?', data: 'Se puso turbia: Ag⁺ + I⁻ → AgI.',
        method: 'La plata retira parte del I⁻ como AgI sólido, y con menos I⁻ la reacción es más lenta',
        options: [['Retiró I⁻'], ['Era poca', 'La gota de cobre era igual de pequeña y sí aceleró la reacción.'], ['Enfrió todo', 'Una gota no cambia la temperatura: las tres mezclas estaban igual.']],
      }];
    }
    const order = (ion: string, a: number, b: number, c1: string, c2: string, ratio: number): Question => {
      const r = t(b) / t(a);
      const n = Math.log(r) / Math.log(ratio);
      return {
        question: `¿Cuál es el orden de la reacción respecto al ${ion}?`,
        data: `Ensayo ${a + 1}: ${c1} y ${seconds(t(a))}. Ensayo ${b + 1}: ${c2} y ${seconds(t(b))}. Orden = log(v₁/v₂) ÷ log(C₁/C₂).`,
        method: `v₁/v₂ = ${seconds(t(b))} ÷ ${seconds(t(a))} = ${number(r, 2)}. log(${number(r, 2)}) ÷ log(${number(ratio, 2)}) = ${number(n, 2)}. El valor esperado es 1`,
        options: [
          [number(n, 2)],
          [number(r, 2), 'Ese es el cociente de velocidades. Faltan los logaritmos.'],
          [number(n + 1, 2), 'Se dividen los logaritmos, sin sumar nada.'],
          [number(ratio, 2), 'Ese es el cociente de concentraciones. Faltan los logaritmos.'],
        ],
      };
    };
    const v = this.velocity(0);
    return [velocity(0, 'en el ensayo 1'), order('I⁻', 0, 1, '0,025 M', '0,020 M', 1.25), order('S₂O₈²⁻', 1, 2, '0,025 M', '0,015 M', 2.5 / 1.5), {
      question: '¿Cuánto vale k?', data: `v = k × [I⁻] × [S₂O₈²⁻]. En el ensayo 1, v = ${speed(v)} y los dos están a 0,025 M.`,
      method: `${speed(v)} ÷ (0,025 M × 0,025 M) = ${rateConstant(v / 0.000625)}`,
      options: [
        [rateConstant(v / 0.000625)],
        [rateConstant(v / 0.025), 'Se divide entre las dos concentraciones, no solo entre una.'],
        [rateConstant(v / 0.05), 'Las concentraciones se multiplican, no se suman.'],
        [rateConstant(v / 0.000625 * 2), 'Revisa la división: ese es el doble.'],
      ],
    }];
  }
}

const CONCEPTS: Record<KineticsId, Question[]> = {
  concentracion: [
    {
      question: '¿Por qué la más concentrada fue más rápida?', data: 'Para reaccionar, las partículas tienen que chocar.',
      method: 'Con más partículas en el mismo volumen hay más choques por segundo',
      options: [['Hay más choques'], ['Hay más calor', 'Las dos estaban a la misma temperatura.'], ['Hay más volumen', 'Las dos mezclas tenían 10 mL.']],
    },
    {
      question: '¿Qué hizo que apareciera el azul?', data: 'Los tubos B tenían yoduro, almidón y tiosulfato.',
      method: 'El I₂ tiñe el almidón cuando ya no queda tiosulfato que lo gaste',
      options: [['I₂ con almidón'], ['El agua', 'El agua solo iguala los volúmenes.'], ['El cronómetro', 'El cronómetro solo mide el tiempo.']],
    },
  ],
  temperatura: [
    {
      question: '¿Por qué la mezcla caliente fue más rápida?', data: 'Las dos mezclas tenían las mismas cantidades.',
      method: 'Con calor las partículas se mueven más rápido: chocan más y con más energía',
      options: [['Choques con más energía'], ['Había más reactivo', 'Las cantidades eran iguales.'], ['El baño agregó agua', 'El agua del baño queda fuera de los tubos.']],
    },
    {
      question: '¿Para qué sirve guardar los alimentos en frío?', data: 'Los alimentos se malogran por reacciones químicas.',
      method: 'A menor temperatura, las reacciones son más lentas',
      options: [['Hace lentas las reacciones'], ['Evita toda reacción', 'No se detienen: solo van más despacio.'], ['Acelera las reacciones', 'El calor las acelera; el frío hace lo contrario.']],
    },
  ],
  catalizador: [
    {
      question: '¿Qué hizo la gota de cobre?', data: 'Las dos mezclas tenían las mismas cantidades y la misma temperatura.',
      method: 'Un catalizador ofrece un camino que necesita menos energía, y la reacción va más rápido',
      options: [['Aceleró la reacción'], ['Dio más yoduro', 'La gota no tenía yoduro.'], ['Calentó la mezcla', 'La temperatura no cambió.']],
    },
    {
      question: '¿Para qué se puso una gota de agua en el otro tubo?', data: 'El agua no es un catalizador.',
      method: 'Así las dos mezclas tienen el mismo volumen, y la única diferencia es el cobre',
      options: [['Para comparar bien'], ['Para hacerla lenta', 'Una gota de agua casi no cambia la velocidad.'], ['Para dar color', 'El color lo da el I₂ con el almidón.']],
    },
  ],
};
