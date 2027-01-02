import type { Mode } from './materials';
import { type Chemistry, type Gauge, number, percent, type Question, Routine } from './practice';

export type StateSlipId = 'rapido' | 'tarde' | 'pasado';
export const STATE_SLIPS: Record<StateSlipId, { short: string; text: string }> = {
  rapido: { short: 'calentar muy rápido', text: 'La muestra se fundió con la llama fuerte. El agua se calentaba más rápido que el sólido, y el termómetro marcó de más.' },
  tarde: { short: 'anotar tarde', text: 'Se anotó la temperatura cuando la muestra llevaba tiempo fundiéndose. El agua ya estaba más caliente.' },
  pasado: { short: 'bombear de más', text: 'Se siguió bombeando después de que el agua empezó a hervir. La presión anotada quedó por debajo de la real.' },
};
const HOLD = 'Mantenlo en su sitio hasta completar la barra.';
const degrees = (t: number) => `${number(t, 0)}\u00a0°C`;
const degrees1 = (t: number) => `${number(t, 1)}\u00a0°C`;
export const kpa = (p: number) => `${number(p, 0)}\u00a0kPa`;
const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));

abstract class Changing<Tool extends string, Product extends string> extends Routine<Tool, Product> {
  protected work = 0;
  protected abstract next(): Tool;
  protected abstract get notes(): string;
  protected get basic(): boolean { return this.mode === 'basico'; }
  get reveal(): Tool | null {
    if (this.phase !== 'practica' || this.ready) return null;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.next();
  }
  get hits(): number { return [...this.stored].filter(([p, s]) => p === s).length; }
  override store(product: Product, slot: Product): boolean {
    const done = super.store(product, slot);
    if (done && !this.basic && this.phase === 'practica') this.message = this.notes;
    return done;
  }
  protected get pending(): { tool: Tool; text: string } | null { return null; }
}

// ---------- De hielo a vapor ----------

export type CurveToolId = 'hielo' | 'termometro' | 'mechero' | 'agua' | 'sal' | 'bagueta';
export type CurveProduct = 'derrite' | 'calienta' | 'hierve';
const CURVE_TOOLS: Record<CurveToolId, string> = { hielo: 'Hielo', termometro: 'Termómetro', mechero: 'Mechero', agua: 'Agua', sal: 'Sal', bagueta: 'Bagueta' };
export const CURVE_RACK: CurveToolId[] = ['hielo', 'termometro', 'mechero', 'agua', 'sal', 'bagueta'];
export const curveName = (id: CurveToolId) => CURVE_TOOLS[id];
export const CURVE_SLOTS: { id: CurveProduct; name: string }[] = [{ id: 'derrite', name: 'Se\u00a0derrite' }, { id: 'calienta', name: 'Se\u00a0calienta' }, { id: 'hierve', name: 'Hierve' }];
/** Parte del calor en que termina cada tramo: hielo, fusión, agua. El último es la ebullición. */
export const LEGS = [0.07, 0.36, 0.72];
export const COLD = -10;
/** Temperatura después de dar esa parte del calor. */
export function curve(q: number): number {
  if (q < LEGS[0]) return COLD * (1 - q / LEGS[0]);
  if (q < LEGS[1]) return 0;
  return q < LEGS[2] ? ((q - LEGS[1]) / (LEGS[2] - LEGS[1])) * 100 : 100;
}

export class CurveRun extends Changing<CurveToolId, CurveProduct> {
  readonly item = 'curva' as const;
  ice = 0;
  measured = false;
  /** Parte del calor ya entregado. */
  heat = 0;

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [
      { id: 'derrite', name: 'Tramo a 0\u00a0°C', hint: 'Mira en la curva a qué temperatura está ese tramo, y qué había en el vaso.' },
      { id: 'hierve', name: 'Tramo a 100\u00a0°C', hint: 'Mira en la curva a qué temperatura está ese tramo, y qué había en el vaso.' },
    ], random);
  }
  get goals(): string[] { return ['Pon hielo en el vaso', 'Coloca el termómetro', 'Calienta y mira la curva', 'Guarda cada tramo plano']; }
  protected next(): CurveToolId { return CURVE_RACK[Math.min(2, this.step)]; }
  get temperature(): number { return curve(this.heat); }
  get melted(): number { return clamp((this.heat - LEGS[0]) / (LEGS[1] - LEGS[0])); }
  get boiling(): boolean { return this.heating && this.heat >= LEGS[2]; }
  get heating(): boolean { return this.active === 'mechero' && !this.paused; }
  get stage(): string { return `${LEGS.filter((l) => this.heat >= l).length}`; }
  get ready(): boolean { return !this.active && this.heat >= 1; }
  get products(): CurveProduct[] { return this.ready ? ['derrite', 'hierve'] : []; }
  canGrab(tool: CurveToolId): boolean { return this.phase === 'practica' && !this.ready && (!this.active || (this.active === tool && tool === 'mechero')); }
  protected problem(tool: CurveToolId): string | null {
    switch (tool) {
      case 'hielo': return this.ice ? 'Ya hay suficiente hielo.' : null;
      case 'termometro': return !this.ice ? 'Primero pon el hielo que vas a medir.' : this.measured ? 'Ya está en el vaso.' : null;
      case 'mechero': return !this.ice ? 'El vaso está vacío.' : this.measured ? null : 'Sin termómetro no sabrás a qué temperatura cambia.';
      case 'agua': return 'El agua tibia derretiría el hielo antes de empezar.';
      case 'sal': return 'La sal cambia la temperatura a la que se derrite. Úsalo puro.';
      case 'bagueta': return 'No hace falta mezclar.';
    }
  }
  override begin(tool: CurveToolId): boolean { const ok = super.begin(tool); if (ok) this.work = 0; return ok; }
  tick(dt: number): void {
    if (!this.active || this.paused) return;
    if (this.active === 'mechero') this.heat = Math.min(1, this.heat + dt / 15);
    else {
      this.work = Math.min(1, this.work + dt / 1.1);
      if (this.active === 'hielo') this.ice = this.work;
    }
    if (this.enough) this.conclude();
  }
  get enough(): boolean { return this.active !== null && (this.active === 'mechero' ? this.heat >= 1 : this.work >= 1); }
  get gauge(): Gauge | null {
    if (!this.active) return null;
    return this.active === 'mechero' ? { text: `Temperatura: ${degrees(this.temperature)}`, value: this.heat, state: 'curso' } : { text: curveName(this.active), value: this.work, state: 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude();
    this.active = null;
    if (tool === 'hielo') this.ice = 0;
    this.message = tool === 'mechero' ? 'Todavía falta. Vuelve a poner el mechero.' : HOLD;
  }
  private conclude(): void {
    const tool = this.active!;
    this.active = null;
    this.paused = false;
    if (tool === 'hielo') this.ice = 1; else if (tool === 'termometro') this.measured = true;
    this.used.push({ hielo: 'Hielo en el vaso', termometro: 'Termómetro en el vaso' }[tool as 'hielo'] ?? 'Calentado de −10 a 100 °C');
    this.message = tool === 'hielo' ? 'El hielo viene del congelador, a −10\u00a0°C.' : tool === 'termometro' ? 'Marca −10\u00a0°C.' : 'La curva quedó plana dos veces.';
  }
  protected get notes(): string { return ''; }
  get chemistry(): Chemistry { return { now: this.heating && this.temperature % 100 === 0, equation: 'H₂O(s) → H₂O(l) → H₂O(g)', note: 'Mientras cambia de estado, el calor se usa en separar las partículas y no en subir la temperatura. Sigue siendo agua.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Por qué se detuvo en 0\u00a0°C?', data: 'El mechero seguía encendido.', method: 'El calor se usó en derretir el hielo, no en calentarlo',
      options: [['El calor derretía el hielo'], ['El mechero se apagó', 'Siguió encendido todo el tiempo.'], ['El termómetro falló', 'Después siguió subiendo: funcionaba bien.']],
    }, {
      question: '¿Y si pones más fuego cuando hierve?', data: 'El agua hervía a 100\u00a0°C.', method: 'Hierve más rápido, pero sigue a 100 °C',
      options: [['Hierve más rápido'], ['Sube a 120\u00a0°C', 'En un vaso abierto no pasa de 100 °C mientras quede agua.'], ['Deja de hervir', 'Con más calor se forma más vapor.']],
    }];
  }
}

// ---------- Partículas ----------

export type LensToolId = 'lupa' | 'mechero' | 'agua' | 'bagueta' | 'papel' | 'embudo';
export type Phase = 'solido' | 'liquido' | 'gas';
const LENS_TOOLS: Record<LensToolId, string> = { lupa: 'Superlupa', mechero: 'Mechero', agua: 'Agua', bagueta: 'Bagueta', papel: 'Papel absorbente', embudo: 'Embudo' };
export const LENS_RACK: LensToolId[] = ['lupa', 'mechero', 'agua', 'bagueta', 'papel', 'embudo'];
export const lensName = (id: LensToolId) => LENS_TOOLS[id];
export const PHASES: Phase[] = ['solido', 'liquido', 'gas'];
export const PHASE_NAMES: Record<Phase, string> = { solido: 'Hielo', liquido: 'Agua', gas: 'Vapor' };
export const LENS_SLOTS: { id: Phase; name: string }[] = [{ id: 'liquido', name: 'Juntas, se\u00a0mueven' }, { id: 'gas', name: 'Separadas, muy\u00a0rápidas' }, { id: 'solido', name: 'Ordenadas, vibran' }];

export class LensRun extends Changing<LensToolId, Phase> {
  readonly item = 'particulas' as const;
  near: Phase = 'solido';
  at: Phase = 'solido';
  readonly seen: Record<Phase, number> = { solido: 0, liquido: 0, gas: 0 };
  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, PHASES.map((id) => ({ id, name: PHASE_NAMES[id], hint: 'Mira su círculo: ¿están ordenadas?, ¿se tocan?' })), random);
  }
  get goals(): string[] { return ['Mira un frasco con la superlupa', 'Ahora mira otro', 'Mira el que falta', 'Guarda cada uno según sus partículas']; }
  protected next(): LensToolId { return 'lupa'; }
  get ready(): boolean { return !this.active && PHASES.every((p) => this.seen[p] >= 1); }
  get products(): Phase[] { return this.ready ? PHASES : []; }
  canGrab(_tool: LensToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  protected problem(tool: LensToolId): string | null {
    switch (tool) {
      case 'lupa': return this.seen[this.near] >= 1 ? `Ya miraste ${{ solido: 'el hielo', liquido: 'el agua', gas: 'el vapor' }[this.near]}. Prueba con otro.` : null;
      case 'mechero': return 'El calor cambiaría lo que hay en los frascos.';
      case 'agua': return 'Los frascos están cerrados.';
      case 'bagueta': case 'embudo': return 'No hay que abrir los frascos.';
      case 'papel': return 'Los frascos están secos por fuera.';
    }
  }
  override begin(tool: LensToolId): boolean { const ok = super.begin(tool); if (ok) this.at = this.near; return ok; }
  tick(dt: number): void {
    if (!this.active) return;
    this.seen[this.at] = Math.min(1, this.seen[this.at] + dt / 2.2);
    if (this.enough) this.conclude();
  }
  get enough(): boolean { return this.active !== null && this.seen[this.at] >= 1; }
  get gauge(): Gauge | null { return this.active ? { text: `Mirando: ${PHASE_NAMES[this.at].toLowerCase()}`, value: this.seen[this.at], state: 'curso' } : null; }
  end(): void {
    if (!this.active) return;
    if (this.enough) return this.conclude();
    this.active = null;
    this.seen[this.at] = 0;
    this.message = HOLD;
  }
  private conclude(): void {
    this.active = null;
    this.used.push(`Miró: ${PHASE_NAMES[this.at].toLowerCase()}`);
    this.message = { solido: 'Hielo: cada partícula vibra en su lugar.', liquido: 'Agua: se tocan, pero cambian de lugar.', gas: 'Vapor: casi todo es espacio vacío.' }[this.at];
  }
  protected get notes(): string { return ''; }
  get chemistry(): Chemistry { return { now: false, equation: 'H₂O(s) ⇌ H₂O(l) ⇌ H₂O(g)', note: 'Las partículas son las mismas en los tres frascos. Cambia cuánto se mueven y qué tan juntas están. El dibujo es un modelo: las reales son muchísimo más pequeñas.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Qué hay entre las partículas del vapor?', data: 'Están muy separadas.', method: 'Nada: espacio vacío',
      options: [['Nada, está vacío'], ['Aire', 'El aire también son partículas. En este frasco solo hay agua.'], ['Agua líquida', 'Cada círculo ya es una partícula de agua. Entre ellas no hay nada.']],
    }, {
      question: '¿Qué les pasa al derretirse el hielo?', data: 'Compara los dos primeros círculos.', method: 'Se sueltan de su lugar, pero siguen siendo las mismas',
      options: [['Se sueltan de su lugar'], ['Se hacen más grandes', 'Tienen el mismo tamaño en los dos círculos.'], ['Se convierten en otras', 'El hielo y el agua tienen las mismas partículas: H₂O.']],
    }];
  }
}

// ---------- Yodo ----------

export type IodineToolId = 'yodo' | 'vidrio' | 'mechero' | 'agua' | 'bagueta' | 'papel';
export type IodineProduct = 'sublima' | 'funde' | 'hierve';
const IODINE_TOOLS: Record<IodineToolId, string> = { yodo: 'Yodo', vidrio: 'Vidrio con\u00a0hielo', mechero: 'Mechero', agua: 'Agua', bagueta: 'Bagueta', papel: 'Papel absorbente' };
export const IODINE_RACK: IodineToolId[] = ['yodo', 'vidrio', 'mechero', 'agua', 'bagueta', 'papel'];
export const iodineName = (id: IodineToolId) => IODINE_TOOLS[id].replace('\u00a0', ' ');
export const IODINE_SLOTS: { id: IodineProduct; name: string }[] = [{ id: 'funde', name: 'Sólido a\u00a0líquido' }, { id: 'sublima', name: 'Sólido a\u00a0gas' }, { id: 'hierve', name: 'Líquido a\u00a0gas' }];

export class IodineRun extends Changing<IodineToolId, IodineProduct> {
  readonly item = 'yodo' as const;
  iodine = 0;
  covered = false;
  warm = 0;
  extent = 0;
  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [{ id: 'sublima', name: 'Vidrio', hint: 'Recuerda: ¿viste yodo líquido en el vaso?' }], random);
  }
  get goals(): string[] { return ['Pon yodo en el vaso', 'Tápalo con el vidrio frío', 'Calienta suavemente', 'Guarda el vidrio según el cambio']; }
  protected next(): IodineToolId { return IODINE_RACK[Math.min(2, this.step)]; }
  get heating(): boolean { return this.active === 'mechero' && !this.paused; }
  get stage(): string { return `${this.warm > 0.4} ${this.extent > 0.4}`; }
  get ready(): boolean { return !this.active && this.extent >= 1; }
  get products(): IodineProduct[] { return this.ready ? ['sublima'] : []; }
  canGrab(tool: IodineToolId): boolean { return this.phase === 'practica' && !this.ready && (!this.active || (this.active === tool && tool === 'mechero')); }
  protected problem(tool: IodineToolId): string | null {
    switch (tool) {
      case 'yodo': return this.iodine ? 'Con unos pocos cristales basta.' : null;
      case 'vidrio': return !this.iodine ? 'Primero pon el yodo.' : this.covered ? 'El vaso ya está tapado.' : null;
      case 'mechero': return !this.iodine ? 'El vaso está vacío.' : this.covered ? null : 'Tápalo antes: el vapor de yodo es tóxico y se escaparía.';
      case 'agua': return 'El yodo se calienta seco.';
      case 'bagueta': return 'No hay nada que mezclar.';
      case 'papel': return 'El vaso ya está seco.';
    }
  }
  override begin(tool: IodineToolId): boolean { const ok = super.begin(tool); if (ok) this.work = 0; return ok; }
  tick(dt: number): void {
    this.warm = clamp(this.warm + (this.heating ? dt / 2.5 : -dt / 5));
    if (!this.active || this.paused) return;
    if (this.active === 'mechero') { if (this.warm > 0.4) this.extent = Math.min(1, this.extent + dt / 7); } else {
      this.work = Math.min(1, this.work + dt / 1.1);
      if (this.active === 'yodo') this.iodine = this.work;
    }
    if (this.enough) this.conclude();
  }
  get enough(): boolean { return this.active !== null && (this.active === 'mechero' ? this.extent >= 1 : this.work >= 1); }
  get gauge(): Gauge | null {
    if (!this.active) return null;
    return this.active === 'mechero' ? { text: 'Calentando suavemente', value: this.extent, state: 'curso' } : { text: iodineName(this.active), value: this.work, state: 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude();
    this.active = null;
    if (tool === 'yodo') this.iodine = 0;
    this.message = tool === 'mechero' ? 'Todavía queda yodo abajo. Vuelve a poner el mechero.' : HOLD;
  }
  private conclude(): void {
    const tool = this.active!;
    this.active = null;
    this.paused = false;
    if (tool === 'yodo') this.iodine = 1; else if (tool === 'vidrio') this.covered = true;
    this.used.push({ yodo: 'Yodo en el vaso', vidrio: 'Vidrio con hielo encima' }[tool as 'yodo'] ?? 'Calentado suavemente');
    this.message = tool === 'yodo' ? 'Son cristales grises y brillantes.' : tool === 'vidrio' ? 'El hielo mantiene frío el vidrio.' : 'El yodo pasó de abajo al vidrio frío, sin verse líquido.';
  }
  protected get notes(): string { return ''; }
  get chemistry(): Chemistry { return { now: this.heating && this.warm > 0.4, equation: 'I₂(s) → I₂(g) → I₂(s)', note: 'Con poco calor, el yodo suelta vapor antes de llegar a fundirse, a 114\u00a0°C. Si se calienta fuerte, también se ve líquido. En el laboratorio se hace en campana: su vapor es tóxico.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Qué era el vapor violeta?', data: 'En el vaso solo había yodo.', method: 'Yodo en estado gaseoso',
      options: [['Yodo'], ['Humo', 'Nada se quemó: en el vidrio volvió a aparecer yodo.'], ['Vapor de agua', 'El vapor de agua no tiene color, y el vaso estaba seco.']],
    }, {
      question: '¿Por qué hay cristales en el vidrio?', data: 'El vidrio tenía hielo encima.', method: 'El vapor se enfrió y volvió a ser sólido',
      options: [['El vapor se enfrió'], ['El hielo cayó adentro', 'El hielo estaba por fuera, y los cristales son grises.'], ['El vidrio se rompió', 'El vidrio está entero.']],
    }];
  }
}

// ---------- Punto de fusión ----------

export type AcidId = 'laurico' | 'palmitico' | 'estearico';
export type MeltToolId = 'muestra' | 'termometro' | 'mechero' | 'llama' | 'cuaderno' | 'agua' | 'sal' | 'bagueta';
const MELT_TOOLS: Record<MeltToolId, string> = { muestra: 'Muestra desconocida', termometro: 'Termómetro', mechero: 'Mechero', llama: 'Perilla', cuaderno: 'Cuaderno', agua: 'Agua', sal: 'Sal', bagueta: 'Bagueta' };
export const MELT_RACK: MeltToolId[] = ['muestra', 'termometro', 'mechero', 'agua', 'sal', 'bagueta'];
export const meltName = (id: MeltToolId) => MELT_TOOLS[id];
export const ACIDS: Record<AcidId, { name: string; melts: number }> = { laurico: { name: 'Ácido láurico', melts: 44 }, palmitico: { name: 'Ácido palmítico', melts: 63 }, estearico: { name: 'Ácido esteárico', melts: 69 } };
export const ACID_IDS: AcidId[] = ['laurico', 'palmitico', 'estearico'];
export const meltSlots = () => ACID_IDS.map((id) => ({ id, name: `${ACIDS[id].name.replace('Ácido ', '').replace(/^./, (c) => c.toUpperCase())} ${degrees(ACIDS[id].melts)}` }));
const ROOM = 25;
/** Cuánto sube el baño por segundo con cada llama, y qué tan rápido lo sigue la muestra. */
const FIRE = { strong: 6, soft: 1.1, follow: 1.2 };
const HOTTEST = 95;

export class MeltRun extends Changing<MeltToolId, AcidId> {
  readonly item = 'incognita' as const;
  readonly sample: AcidId;
  amount = 0;
  measured = false;
  bath = ROOM;
  inner = ROOM;
  strong = true;
  melted = 0;
  noted: number | null = null;
  private rushed = false;
  private readonly slipped = new Set<StateSlipId>();

  constructor(mode: Mode = 'avanzado', random: () => number = Math.random) {
    const sample = ACID_IDS[Math.floor(random() * 3) % 3];
    super(mode, ACID_IDS.map((id) => ({ id, name: 'Muestra', hint: '' })), random);
    this.sample = sample;
  }
  get melts(): number { return ACIDS[this.sample].melts; }
  get goals(): string[] { return ['Pon la muestra en el tubo', 'Coloca el termómetro', 'Calienta y anota al fundirse', 'Guarda la muestra con su nombre']; }
  protected next(): MeltToolId { return 'muestra'; }
  get heating(): boolean { return this.active === 'mechero' && !this.paused; }
  get stage(): string { return `${this.strong} ${this.melted > 0.03} ${this.melted >= 1} ${this.noted}`; }
  get ready(): boolean { return !this.active && this.noted !== null; }
  get products(): AcidId[] { return this.ready ? [this.sample] : []; }
  canGrab(tool: MeltToolId): boolean { return this.phase === 'practica' && !this.ready && (!this.active || (this.active === 'mechero' && (tool === 'mechero' || tool === 'llama' || tool === 'cuaderno'))); }
  protected problem(tool: MeltToolId): string | null {
    switch (tool) {
      case 'muestra': return this.amount ? 'Con esa cantidad basta.' : null;
      case 'termometro': return this.measured ? 'Ya está en el agua.' : null;
      case 'mechero': return !this.amount ? 'Primero pon la muestra en el tubo.' : this.measured ? null : 'Falta el termómetro: no sabrás a qué temperatura se funde.';
      case 'llama': return null;
      case 'cuaderno': return this.melted > 0.03 ? null : this.amount ? 'Todavía está todo sólido. Anota cuando empiece a fundirse.' : 'Aún no hay nada que anotar.';
      case 'agua': return 'El vaso ya tiene agua.';
      case 'sal': return 'Una mezcla se funde a otra temperatura. La muestra debe estar pura.';
      case 'bagueta': return 'No hace falta mezclar.';
    }
  }
  /** La perilla y el cuaderno se tocan también mientras calienta. */
  override begin(tool: MeltToolId): boolean {
    if (tool === 'llama' && this.canGrab(tool)) {
      this.strong = !this.strong;
      this.refused = false;
      if (!this.active) this.message = this.strong ? 'La llama será fuerte.' : 'La llama será suave.';
      return true;
    }
    const during = tool === 'cuaderno' && this.active === 'mechero';
    if (during) {
      if (this.problem(tool)) return false;
      this.active = null;
    }
    if (!super.begin(tool)) return false;
    this.work = 0;
    if (tool === 'cuaderno') this.note();
    return true;
  }
  tick(dt: number): void {
    const { heating } = this;
    this.bath = clamp(this.bath + (heating ? (this.strong ? FIRE.strong : FIRE.soft) : -0.4) * dt, ROOM, HOTTEST);
    if (this.amount >= 1 && !this.ready) {
      const melting = this.inner >= this.melts - 0.01 && this.melted < 1 && this.bath > this.melts;
      if (melting) {
        if (this.melted === 0) this.rushed = this.strong && heating;
        this.melted = Math.min(1, this.melted + (this.bath - this.melts) * 0.09 * dt);
      } else {
        const goal = this.inner + (this.bath - this.inner) * (1 - Math.exp(-FIRE.follow * dt));
        this.inner = this.melted < 1 ? Math.min(goal, this.melts) : goal;
      }
    }
    if (!this.active || this.paused || this.active === 'mechero') return;
    this.work = Math.min(1, this.work + dt / 1.1);
    if (this.active === 'muestra') this.amount = this.work;
    if (this.enough) this.conclude();
  }
  get enough(): boolean { return this.active !== null && this.active !== 'mechero' && this.work >= 1; }
  get gauge(): Gauge | null {
    if (!this.active) return null;
    return this.active === 'mechero' ? { text: `Agua: ${degrees1(this.bath)}`, value: (this.bath - ROOM) / (HOTTEST - ROOM), state: 'curso' } : { text: meltName(this.active), value: this.work, state: 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude();
    this.active = null;
    if (tool === 'muestra') this.amount = 0;
    this.message = tool === 'mechero' ? 'Sin el mechero, el agua se enfría despacio.' : HOLD;
  }
  private conclude(): void {
    const tool = this.active!;
    this.active = null;
    if (tool === 'muestra') this.amount = 1; else this.measured = true;
    this.used.push(tool === 'muestra' ? 'Muestra en el tubo' : 'Termómetro en el agua');
    this.message = tool === 'muestra' ? 'Es un sólido blanco en escamas.' : `El agua está a ${degrees(this.bath)}.`;
  }
  private note(): void {
    this.active = null;
    this.paused = false;
    this.noted = Math.round(this.bath * 10) / 10;
    if (this.rushed) this.slipped.add('rapido');
    else if (this.noted - this.melts > 3) this.slipped.add('tarde');
    this.used.push(`Anotó la fusión: ${degrees1(this.noted)}`);
    this.message = this.notes;
  }
  protected get notes(): string { return `Anotaste ${degrees1(this.noted!)}. Compáralo con los nombres.`; }
  get right(): boolean { return this.stored.get(this.sample) === this.sample; }
  get slips(): StateSlipId[] { return [...this.slipped]; }
  get chemistry(): Chemistry { return { now: this.melted > 0.03 && this.melted < 1, note: 'Cada sustancia pura se funde a una temperatura propia. Por eso sirve para reconocerla, como una huella. Estos ácidos grasos están en velas y jabones.' }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return [
      { name: 'Temperatura anotada', value: this.noted === null ? 'Sin medir' : degrees1(this.noted), bad: this.slipped.size > 0 },
      { name: 'La muestra era', value: `${ACIDS[this.sample].name}, se funde a ${degrees(this.melts)}` },
    ];
  }
  protected questions(): Question[] {
    const noted = this.noted!;
    const off = Math.abs(noted - this.melts);
    return [{
      question: '¿Cuánto te alejaste de la tabla?', data: `Era ${ACIDS[this.sample].name.toLowerCase()}: se funde a ${degrees(this.melts)}. Anotaste ${degrees1(noted)}.`, method: `${number(Math.max(noted, this.melts), 1)} − ${number(Math.min(noted, this.melts), 1)} = ${degrees1(off)}`,
      options: [[degrees1(off)], [degrees1(noted + this.melts), 'Se resta, no se suma.'], [degrees1(noted), 'Eso es lo que anotaste. Falta restar.']],
    }, {
      question: '¿Cuánto es en kelvin?', data: `Anotaste ${degrees1(noted)}. Un kelvin es igual de grande que un grado Celsius.`, method: `${number(noted, 1)} + 273 = ${number(noted + 273, 1)} K`,
      options: [[`${number(noted + 273, 1)}\u00a0K`], [`${number(273 - noted, 1)}\u00a0K`, 'Se suma 273, no se resta.'], [`${number(noted * 1.8 + 32, 1)}\u00a0K`, 'Eso es en grados Fahrenheit.']],
    }, {
      question: '¿Y si la muestra fuera impura?', data: 'Piensa en la sal sobre el hielo.', method: 'Se fundiría a menos temperatura, y poco a poco',
      options: [['Se fundiría antes'], ['Se fundiría igual', 'Otra sustancia mezclada cambia el punto de fusión.'], ['No se fundiría', 'Sí se funde, pero a otra temperatura.']],
    }];
  }
}

// ---------- Hervir con menos presión ----------

export type VacuumToolId = 'tapon' | 'bomba' | 'mechero' | 'agua' | 'sal' | 'bagueta';
export type PlaceId = 'mar' | 'nevado' | 'avion';
export type FlaskId = 0 | 1;
const VACUUM_TOOLS: Record<VacuumToolId, string> = { tapon: 'Tapón', bomba: 'Bomba de\u00a0vacío', mechero: 'Mechero', agua: 'Agua', sal: 'Sal', bagueta: 'Bagueta' };
export const VACUUM_RACK: VacuumToolId[] = ['tapon', 'bomba', 'mechero', 'agua', 'sal', 'bagueta'];
export const vacuumName = (id: VacuumToolId) => VACUUM_TOOLS[id].replace('\u00a0', ' ');
export const AIR = 101.3;
/** Temperatura del agua y presión a la que hierve. Es la del aire a esa altura. */
const PLACES: Record<Exclude<PlaceId, 'mar'>, { warm: number; boils: number }> = { nevado: { warm: 80, boils: 47.4 }, avion: { warm: 60, boils: 19.9 } };
export const VACUUM_SLOTS: { id: PlaceId; name: string }[] = [{ id: 'mar', name: 'Nivel\u00a0del\u00a0mar 101\u00a0kPa' }, { id: 'nevado', name: '6\u00a0000\u00a0m 47\u00a0kPa' }, { id: 'avion', name: '12\u00a0000\u00a0m 20\u00a0kPa' }];
const LEAST = 6;

export class VacuumRun extends Changing<VacuumToolId, PlaceId> {
  readonly item = 'presion' as const;
  /** Qué hay en A y en B. */
  readonly holds: Exclude<PlaceId, 'mar'>[];
  readonly closed = [false, false];
  readonly pressure = [AIR, AIR];
  readonly noted: (number | null)[] = [null, null];
  near: FlaskId = 0;
  at: FlaskId = 0;
  private readonly slipped = new Set<StateSlipId>();

  constructor(mode: Mode = 'avanzado', random: () => number = Math.random) {
    const holds: Exclude<PlaceId, 'mar'>[] = random() < 0.5 ? ['nevado', 'avion'] : ['avion', 'nevado'];
    super(mode, holds.map((id, i) => ({ id, name: `Matraz ${'AB'[i]}`, hint: '' })), random);
    this.holds = holds;
  }
  get goals(): string[] { return ['Tapa el matraz A', 'Saca aire de A', 'Tapa el matraz B', 'Saca aire de B', 'Guárdalos según la altura']; }
  protected next(): VacuumToolId { return 'tapon'; }
  warmth(i: number): number { return PLACES[this.holds[i]].warm; }
  boils(i: number): number { return PLACES[this.holds[i]].boils; }
  boiling(i: number): boolean { return this.pressure[i] <= this.boils(i); }
  get stage(): string { return `${this.boiling(0)} ${this.boiling(1)}`; }
  get ready(): boolean { return !this.active && this.noted.every((p) => p !== null); }
  get products(): PlaceId[] { return this.ready ? this.holds : []; }
  canGrab(_tool: VacuumToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  protected problem(tool: VacuumToolId): string | null {
    const i = this.near;
    switch (tool) {
      case 'tapon': return this.closed[i] ? 'Ese matraz ya tiene tapón.' : null;
      case 'bomba': return !this.closed[i] ? 'Sin tapón, el aire vuelve a entrar.' : this.noted[i] !== null ? `El matraz ${'AB'[i]} ya hirvió. Usa el otro.` : null;
      case 'mechero': return 'La idea es que hierva sin calentar más.';
      case 'agua': return 'Ya tienen suficiente agua.';
      case 'sal': return 'Con sal herviría a otra presión.';
      case 'bagueta': return 'No hace falta mezclar.';
    }
  }
  override begin(tool: VacuumToolId): boolean {
    if (!super.begin(tool)) return false;
    this.at = this.near;
    this.work = 0;
    return true;
  }
  tick(dt: number): void {
    if (!this.active) return;
    if (this.active === 'bomba') this.pressure[this.at] = Math.max(LEAST, this.pressure[this.at] * Math.exp(-dt * 0.3));
    else this.work = Math.min(1, this.work + dt / 1.1);
    if (this.enough) this.conclude();
  }
  get enough(): boolean { return this.active !== null && (this.active === 'bomba' ? this.pressure[this.at] <= LEAST : this.work >= 1); }
  get gauge(): Gauge | null {
    if (!this.active) return null;
    return this.active === 'bomba' ? { text: `Presión: ${kpa(this.pressure[this.at])}`, value: 1 - this.pressure[this.at] / AIR, state: 'curso' } : { text: 'Tapando', value: this.work, state: 'curso' };
  }
  end(): void {
    if (!this.active) return;
    if (this.enough || (this.active === 'bomba' && this.boiling(this.at))) return this.conclude();
    const tool = this.active;
    this.active = null;
    this.message = tool === 'bomba' ? `El matraz ${'AB'[this.at]} está a ${kpa(this.pressure[this.at])}, y todavía no hierve.` : HOLD;
  }
  private conclude(): void {
    const { at, active } = this;
    const letter = 'AB'[at];
    this.active = null;
    if (active === 'tapon') {
      this.closed[at] = true;
      this.used.push(`Tapón en ${letter}`);
      this.message = `El matraz ${letter} está cerrado, con agua a ${degrees(this.warmth(at))}.`;
      return;
    }
    const p = Math.round(this.pressure[at] * 10) / 10;
    this.noted[at] = p;
    if (p < this.boils(at) * 0.78) this.slipped.add('pasado');
    this.used.push(`${letter}, a ${degrees(this.warmth(at))}: anotó ${kpa(p)}`);
    this.message = this.ready ? this.notes : `Agua a ${degrees(this.warmth(at))}: anotaste ${kpa(p)}.`;
  }
  protected get notes(): string { return this.holds.map((_, i) => `${'AB'[i]}, a ${degrees(this.warmth(i))}: ${kpa(this.noted[i]!)}.`).join(' '); }
  get slips(): StateSlipId[] { return [...this.slipped]; }
  get chemistry(): Chemistry { return { now: this.active === 'bomba' && this.boiling(this.at), equation: 'H₂O(l) → H₂O(g)', note: 'El aire empuja el agua y no deja que se formen burbujas. Con menos aire encima, se forman a menor temperatura. Por eso en la altura el agua hierve antes de llegar a 100\u00a0°C.' }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return this.holds.map((_, i) => ({ name: `Matraz ${'AB'[i]}, agua a ${degrees(this.warmth(i))}`, value: this.noted[i] === null ? 'Sin medir' : `Presión anotada: ${kpa(this.noted[i]!)}`, bad: this.noted[i] !== null && this.noted[i]! < this.boils(i) * 0.78 }));
  }
  protected questions(): Question[] {
    const i = this.holds.indexOf('nevado');
    const p = this.noted[i]!;
    return [{
      question: `¿Qué parte de la presión normal es ${kpa(p)}?`, data: 'Al nivel del mar la presión es de 101 kPa.', method: `${number(Math.round(p), 0)} ÷ 101 × 100 = ${percent(Math.round(p) / 101)}`,
      options: [[percent(Math.round(p) / 101)], [percent(1 - Math.round(p) / 101), 'Eso es lo que falta para llegar a 101 kPa.'], [percent(Math.round(p) / 1010), 'Divide entre 101 y multiplica por 100.'], [percent(1), 'Compara las dos presiones.']],
    }, {
      question: '¿A cuánto hierve el agua a 3\u00a0600\u00a0m?', data: 'Ahí la presión es de unos 65 kPa. A 47 kPa hierve a 80\u00a0°C, y a 101 kPa, a 100\u00a0°C.', method: '65 kPa está entre 47 y 101: hierve entre 80 y 100 °C, cerca de 88 °C',
      options: [['Cerca de 88\u00a0°C'], ['Cerca de 75\u00a0°C', '65 kPa es más que 47: debe pasar de 80 °C.'], ['A 100\u00a0°C', 'Eso ocurre a 101 kPa, al nivel del mar.']],
    }, {
      question: '¿Por qué ahí una papa tarda más en cocinarse?', data: 'El agua hierve cerca de 88\u00a0°C.', method: 'El agua que hierve está menos caliente',
      options: [['El agua está menos caliente'], ['El agua no hierve', 'Sí hierve, y antes que al nivel del mar.'], ['La papa pesa más', 'Su masa es la misma en todas partes.']],
    }];
  }
}
