import type { Mode } from './materials';
import { type Chemistry, type Gauge, number, type Question, Routine } from './practice';

/** Los dos electrodos de una celda, y el lugar de cada producto en el estante. */
export type PoleId = 'anodo' | 'catodo';
export type ClipId = 'rojo' | 'negro';
export const other = (clip: ClipId): ClipId => (clip === 'rojo' ? 'negro' : 'rojo');

const ml = (n: number) => `${number(n, 0)}\u00a0mL`;
const volts = (n: number) => `${number(n, 2)}\u00a0V`;
const CLIPS = { rojo: 'Cable rojo', negro: 'Cable negro' };
const HOLD = 'Mantenlo en su sitio hasta completar la barra.';

// ---------- Pila de zinc y cobre ----------

export type GalvanicToolId = 'cobre' | 'zinc' | 'cuso4' | 'znso4' | 'agua' | 'lija' | 'pocillo' | ClipId | 'voltimetro';
const GALVANIC: Record<GalvanicToolId, string> = {
  cobre: 'Barra de cobre', zinc: 'Barra de\u00a0zinc', cuso4: 'Sulfato de\u00a0cobre', znso4: 'Sulfato de\u00a0zinc', agua: 'Agua', lija: 'Lija',
  pocillo: 'Vaso de cerámica', ...CLIPS, voltimetro: 'Voltímetro',
};
export const GALVANIC_RACK: GalvanicToolId[] = ['cuso4', 'znso4', 'agua', 'cobre', 'zinc', 'lija'];
export const galvanicPlate = (id: GalvanicToolId) => GALVANIC[id];
export const galvanicToolName = (id: GalvanicToolId) => ({ cuso4: 'CuSO₄', znso4: 'ZnSO₄', agua: 'H₂O' } as Partial<Record<GalvanicToolId, string>>)[id] ?? GALVANIC[id].replace('\u00a0', ' ');
export const GALVANIC_POLES: { id: PoleId; name: string }[] = [{ id: 'catodo', name: 'Cátodo\u00a0(+)' }, { id: 'anodo', name: 'Ánodo\u00a0(−)' }];

export type GalvanicSlipId = 'lija' | 'polaridad';
export const GALVANIC_SLIPS: Record<GalvanicSlipId, { short: string; text: string }> = {
  lija: { short: 'no limpiar las barras', text: 'Las barras entraron sin lijar. La capa de óxido estorba el paso de la corriente y el voltaje sale más bajo.' },
  polaridad: { short: 'conectar los cables al revés', text: 'El cable rojo (+) quedó en el zinc y el negro (−) en el cobre. Por eso el voltímetro marcó un número negativo.' },
};

/** Potencial estándar de la pila, y cuánto lo cambia cada factor de 10 en Q, a 25 °C. */
export const STANDARD = 1.1;
const NERNST = 0.0296;
const MOLAR = 0.1;
export const BEAKER = { least: 40, most: 150, all: 200, rate: 45 };
export const POT = { least: 20, most: 50, rate: 20 };
const RUST = 0.09;

/** Pila de Daniell: se arma, se conecta y se mide su voltaje. */
export class GalvanicRun extends Routine<GalvanicToolId, PoleId> {
  readonly item = 'pila' as const;
  copper = 0;
  water = 0;
  zincSolution = 0;
  readonly bars = { cobre: false, zinc: false };
  clean = false;
  inside = false;
  /** Barra a la que llega cada cable. */
  readonly clips: Record<ClipId, 'cobre' | 'zinc' | null> = { rojo: null, negro: null };
  /** Barra más cercana a la mano. */
  probe: 'cobre' | 'zinc' = 'cobre';
  private work = 0;
  reading: number | null = null;
  /** Lo que muestra la pantalla mientras se mide. */
  shown = 0;
  private readonly noise: number;

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [
      { id: 'anodo', name: 'Barra de zinc', hint: 'El zinc pierde electrones. Donde se pierden electrones está el ánodo.' },
      { id: 'catodo', name: 'Barra de cobre', hint: 'En el cobre se ganan electrones. Ahí está el cátodo.' },
    ], random);
    this.noise = (random() - 0.5) * 0.02;
    if (mode === 'basico') {
      this.copper = 100;
      this.zincSolution = POT.most;
      this.clean = true;
    }
  }

  private get basic(): boolean { return this.mode === 'basico'; }
  get goals(): string[] { return ['Pon una barra en su solución', 'Pon la otra barra', 'Mete el vaso de cerámica en el otro', 'Conecta un cable', 'Conecta el otro cable', 'Enciende el voltímetro', 'Guarda cada barra en su polo']; }
  private get plan(): GalvanicToolId[] {
    return [
      ...(['cobre', 'zinc'] as const).filter((b) => !this.bars[b]), ...(this.inside ? [] : ['pocillo' as const]),
      ...(['rojo', 'negro'] as const).filter((c) => !this.clips[c]), 'voltimetro'];
  }

  get ready(): boolean { return this.reading !== null; }
  get products(): PoleId[] { return this.ready ? ['catodo', 'anodo'] : []; }

  /** Molaridad del CuSO₄ en el vaso: el agua lo diluye. */
  get molar(): number { return this.copper ? (MOLAR * this.copper) / (this.copper + this.water) : 0; }
  get quotient(): number { return Number((MOLAR / Number(this.molar.toFixed(3))).toPrecision(3)); }
  /** Voltaje según la ecuación de Nernst. */
  get expected(): number { return Number((STANDARD - NERNST * Math.log10(this.quotient)).toFixed(2)); }

  canGrab(tool: GalvanicToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    return tool === 'cobre' || tool === 'zinc' ? !this.bars[tool] : tool === 'pocillo' ? !this.inside : this.basic && this.clips[tool as ClipId] ? false : true;
  }

  get reveal(): GalvanicToolId | null {
    if (this.phase !== 'practica' || this.ready) return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.plan[0];
  }

  protected problem(tool: GalvanicToolId): string | null {
    const { bars, basic } = this;
    switch (tool) {
      case 'cuso4': return this.inside ? 'Con la pila armada ya no se agrega solución.' : this.copper >= BEAKER.most || (basic && this.copper) ? 'El vaso ya tiene CuSO₄.' : null;
      case 'znso4': return this.inside ? 'Con la pila armada ya no se agrega solución.' : this.zincSolution >= POT.most ? 'El vaso de cerámica ya tiene ZnSO₄.' : null;
      case 'agua': return basic ? 'Las soluciones ya están listas.' : this.inside ? 'Con la pila armada ya no se agrega agua.' : !this.copper ? 'Primero sirve el CuSO₄.' : this.copper + this.water >= BEAKER.all ? 'El vaso ya está lleno.' : null;
      case 'lija': return this.clean ? 'Las barras ya están limpias.' : bars.cobre || bars.zinc ? 'Ya hay una barra dentro de la solución.' : null;
      case 'cobre': return this.copper ? null : 'Falta el CuSO₄: la barra de cobre va dentro de esa solución.';
      case 'zinc': return this.zincSolution ? null : 'Falta el ZnSO₄ en el vaso de cerámica. Directo en CuSO₄, el zinc se cubriría de cobre.';
      case 'pocillo':
        if (!this.copper || !this.zincSolution) return 'Faltan soluciones: CuSO₄ en el vaso grande y ZnSO₄ en el de cerámica.';
        return basic && !(bars.cobre && bars.zinc) ? 'Primero pon las dos barras en sus soluciones.' : null;
      case 'rojo': case 'negro': {
        if (basic && !this.inside) return 'Primero arma la pila: el vaso de cerámica va dentro del otro.';
        if (!bars[this.probe]) return 'Ahí todavía no hay una barra para conectar.';
        const right = tool === 'rojo' ? 'cobre' : 'zinc';
        return basic && this.probe !== right ? (tool === 'rojo' ? 'El rojo es el positivo: va en el cobre, que recibe electrones.' : 'El negro es el negativo: va en el zinc, que entrega electrones.') : null;
      }
      default:
        if (!this.clips.rojo || !this.clips.negro) return 'Marca 0,00 V: faltan cables por conectar.';
        return this.inside ? null : 'Marca 0,00 V: los dos vasos están separados y los iones no pueden pasar.';
    }
  }

  protected get pending(): { tool: GalvanicToolId; text: string } | null {
    if (this.copper > 0 && this.copper < BEAKER.least) return { tool: 'cuso4', text: 'Es muy poco CuSO₄: no cubre la barra.' };
    return this.zincSolution > 0 && this.zincSolution < POT.least ? { tool: 'znso4', text: 'Es muy poco ZnSO₄: no cubre la barra.' } : null;
  }

  override begin(tool: GalvanicToolId): boolean {
    if (!super.begin(tool)) return false;
    this.work = 0;
    // Poner una barra o un cable no toma tiempo.
    if (tool === 'cobre' || tool === 'zinc' || tool === 'pocillo' || tool === 'rojo' || tool === 'negro') this.conclude(tool);
    return true;
  }

  tick(dt: number): void {
    const { active } = this;
    if (!active || this.paused) return;
    if (active === 'cuso4') this.copper = Math.min(BEAKER.most, this.copper + BEAKER.rate * dt);
    else if (active === 'znso4') this.zincSolution = Math.min(POT.most, this.zincSolution + POT.rate * dt);
    else if (active === 'agua') this.water = Math.min(BEAKER.all - this.copper, this.water + BEAKER.rate * dt);
    else this.work = Math.min(1, this.work + dt / (active === 'lija' ? 1.6 : 1.8));
    if (active === 'voltimetro') this.shown = this.voltage * (1 - Math.exp(-this.work * 6));
    if (this.enough) this.conclude(active);
  }

  /** Lo que da la pila de verdad, con su signo según los cables. */
  private get voltage(): number {
    const real = STANDARD - NERNST * Math.log10(MOLAR / this.molar) + this.noise - (this.clean ? 0 : RUST);
    return this.clips.rojo === 'cobre' ? real : -real;
  }

  get enough(): boolean {
    switch (this.active) {
      case null: return false;
      case 'cuso4': return this.copper >= BEAKER.most;
      case 'znso4': return this.zincSolution >= POT.most;
      case 'agua': return this.copper + this.water >= BEAKER.all;
      default: return this.work >= 1;
    }
  }

  get gauge(): Gauge | null {
    const state = this.enough ? 'listo' : 'curso';
    switch (this.active) {
      case 'cuso4': return { text: `CuSO₄: ${ml(this.copper)}`, value: this.copper / BEAKER.most, mark: 100 / BEAKER.most, state: this.copper >= BEAKER.least ? 'listo' : 'curso' };
      case 'znso4': return { text: `ZnSO₄: ${ml(this.zincSolution)}`, value: this.zincSolution / POT.most, state: this.zincSolution >= POT.least ? 'listo' : 'curso' };
      case 'agua': return { text: `CuSO₄: ${number(this.molar, 3)}\u00a0M`, value: (this.copper + this.water) / BEAKER.all, state: 'listo' };
      case 'lija': return { text: 'Lijando', value: this.work, state };
      case 'voltimetro': return { text: 'Midiendo', value: this.work, state };
      default: return null;
    }
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    const free = { cuso4: this.copper >= BEAKER.least, znso4: this.zincSolution >= POT.least, agua: this.water > 0 } as Partial<Record<GalvanicToolId, boolean>>;
    if (this.enough || free[tool]) return this.conclude(tool);
    this.active = null;
    this.message = this.pending?.text ?? HOLD;
  }

  private conclude(tool: GalvanicToolId): void {
    this.active = null;
    this.paused = false;
    const say = (used: string, message: string) => { this.used.push(used); this.message = message; };
    switch (tool) {
      case 'cuso4': this.copper = Math.round(this.copper); say(`CuSO₄ 0,1 M: ${ml(this.copper)}`, `El vaso tiene ${ml(this.copper)} de CuSO₄ 0,1 M.`); break;
      case 'znso4': this.zincSolution = Math.round(this.zincSolution); say(`ZnSO₄ 0,1 M: ${ml(this.zincSolution)}`, `El vaso de cerámica tiene ${ml(this.zincSolution)} de ZnSO₄ 0,1 M.`); break;
      case 'agua': this.water = Math.round(this.water); say(`Agua en el CuSO₄: ${ml(this.water)}`, `El CuSO₄ quedó ${number(this.molar, 3)} M.`); break;
      case 'lija': this.clean = true; say('Barras lijadas', 'Las barras quedaron brillantes.'); break;
      case 'cobre': this.bars.cobre = true; say('Barra de cobre en CuSO₄', 'El cobre está en su solución.'); break;
      case 'zinc': this.bars.zinc = true; say('Barra de zinc en ZnSO₄', 'El zinc está en su solución.'); break;
      case 'pocillo': this.inside = true; say('Vaso de cerámica dentro del vaso', 'La cerámica deja pasar iones sin que las soluciones se mezclen.'); break;
      case 'rojo': case 'negro': {
        // Si ahí estaba el otro cable, cambian de lugar.
        if (this.clips[other(tool)] === this.probe) this.clips[other(tool)] = this.clips[tool];
        this.clips[tool] = this.probe;
        say(`${CLIPS[tool]} en el ${this.probe}`, `El ${CLIPS[tool].toLowerCase()} quedó en el ${this.probe}.`);
        break;
      }
      default:
        this.reading = Number(this.voltage.toFixed(2));
        this.shown = this.reading;
        say(`Voltímetro: ${volts(this.reading)}`, `El voltímetro marca ${volts(this.reading)}.`);
    }
  }

  get chemistry(): Chemistry {
    const equation = 'Zn + Cu²⁺ → Zn²⁺ + Cu';
    return this.clips.rojo && this.clips.negro && this.inside
      ? { now: true, equation, note: 'El zinc entrega electrones, que viajan por el cable hasta el cobre. Ahí los toma el Cu²⁺ y se vuelve cobre.' }
      : { now: false, note: 'El zinc entrega electrones con más facilidad que el cobre. Si el circuito se cierra, esos electrones dan corriente.' };
  }

  get result(): number | null { return this.reading; }
  show(n: number): string { return volts(n); }
  get slips(): GalvanicSlipId[] {
    return !this.ready || this.basic ? [] : [...(this.clean ? [] : ['lija' as const]), ...(this.reading! < 0 ? ['polaridad' as const] : [])];
  }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return [
      { name: 'CuSO₄ 0,1 M en el vaso', value: ml(this.copper) },
      { name: 'Concentración final del CuSO₄', value: `${number(this.molar, 3)} M` },
      { name: 'ZnSO₄ 0,1 M en la cerámica', value: ml(this.zincSolution) },
      { name: 'Voltaje medido', value: this.reading === null ? 'Sin medir' : volts(this.reading), bad: this.slips.length > 0 },
      { name: 'Voltaje según Nernst', value: this.copper ? volts(this.expected) : 'Sin datos' },
    ];
  }

  protected questions(): Question[] {
    const travel: Question = {
      question: '¿Hacia dónde van los electrones?', data: 'Zn → Zn²⁺ + 2 e⁻',
      method: 'El zinc los entrega y viajan por el cable hasta el cobre, donde los toma el Cu²⁺',
      options: [['Al cobre'], ['Al zinc', 'El zinc es quien los entrega.'], ['Al agua', 'Viajan por el cable, no por la solución.']],
    };
    if (this.basic) {
      return [{
        question: '¿Qué barra se gasta?', data: 'Zn + Cu²⁺ → Zn²⁺ + Cu',
        method: 'El zinc pasa a la solución como Zn²⁺, y sobre el cobre se deposita más cobre',
        options: [['La de zinc'], ['La de cobre', 'Sobre ella se deposita cobre: gana masa.'], ['Ninguna', 'Mira la ecuación: uno de los metales pasa a ser ion.']],
      }, travel];
    }
    const { quotient: q, expected } = this;
    const shift = NERNST * Math.log10(q);
    return [{
      question: '¿Cuánto vale E° de la pila?', data: 'E° del Cu²⁺/Cu: 0,34 V. E° del Zn²⁺/Zn: −0,76 V.',
      method: 'E° = E° del cátodo − E° del ánodo = 0,34 − (−0,76) = 1,10 V',
      options: [['1,10\u00a0V'], ['−0,42\u00a0V', 'Se resta el ánodo: menos por menos da más.'], ['−1,10\u00a0V', 'Es el cátodo menos el ánodo. Una pila que funciona da positivo.']],
    }, {
      question: '¿Qué voltaje da Nernst?', data: `E = E° − 0,0296 × log Q. Q = [Zn²⁺] ÷ [Cu²⁺] = 0,1 ÷ ${number(this.molar, 3)} = ${String(q).replace('.', ',')}.`,
      method: `E = 1,10 − 0,0296 × log ${String(q).replace('.', ',')} = ${volts(expected)}`,
      options: [
        [volts(expected)],
        [volts(STANDARD + shift), 'El término con log Q se resta.'],
        ['0,00\u00a0V', 'Con log Q = 0 todavía queda E°.'],
        [volts(STANDARD * q), 'Q entra como logaritmo; no multiplica a E°.'],
        [volts(STANDARD - NERNST), 'Ese sería el valor con Q = 10.'],
      ],
    }, travel];
  }
}

// ---------- Electrólisis del KI ----------

export type ElectrolysisId = 'catodo' | 'anodo' | 'electrolisis';
export type ElectrolysisToolId = 'ki' | 'grafito' | 'pipeta' | 'fenolftaleina' | 'cloroformo' | 'bagueta' | ClipId | 'fuente';
const ELECTROLYSIS: Record<ElectrolysisToolId, string> = {
  ki: 'Yoduro de\u00a0potasio', grafito: 'Barras de grafito', pipeta: 'Pipeta', fenolftaleina: 'Fenolftaleína', cloroformo: 'Cloroformo', bagueta: 'Bagueta', ...CLIPS, fuente: 'Fuente',
};
export const ELECTROLYSIS_RACK: ElectrolysisToolId[] = ['ki', 'grafito', 'pipeta', 'fenolftaleina', 'cloroformo', 'bagueta'];
export const electrolysisPlate = (id: ElectrolysisToolId) => ELECTROLYSIS[id];
export const electrolysisToolName = (id: ElectrolysisToolId) => ({ ki: 'KI', cloroformo: 'CHCl₃' } as Partial<Record<ElectrolysisToolId, string>>)[id] ?? ELECTROLYSIS[id];
export const ELECTROLYSIS_POLES: { id: PoleId; name: string }[] = [{ id: 'catodo', name: 'Cátodo\u00a0(−)' }, { id: 'anodo', name: 'Ánodo\u00a0(+)' }];

export type ElectrolysisSlipId = 'tiempo' | 'prueba';
export const ELECTROLYSIS_SLIPS: Record<ElectrolysisSlipId, { short: string; text: string }> = {
  tiempo: { short: 'apagar la fuente muy pronto', text: 'La corriente pasó menos de 5 minutos. Se formó poco producto y los colores salieron pálidos.' },
  prueba: { short: 'probar una muestra con el reactivo equivocado', text: 'Una muestra se probó con el reactivo que no le tocaba. No cambió, y hubo que tomar otra.' },
};

export const TUBE = { enough: 30, most: 50, rate: 16 };
/** Minutos que pide la guía, y el máximo. */
export const MINUTES = 7;
const LONGEST = 10;
/** Minutos de la práctica que pasan en cada segundo. */
const PACE = 1.3;
const FARADAY = 96485;
const STIR_TRAVEL = 3.2;
const STIR_SPEED = 2.6;

export interface Sample { side: PoleId | null; level: number; reagent: 'fenolftaleina' | 'cloroformo' | null; added: number; stir: number }
const empty = (): Sample => ({ side: null, level: 0, reagent: null, added: 0, stir: 0 });

/** Electrólisis de KI 0,5 M en un tubo en U, y pruebas de lo que se forma. */
export class ElectrolysisRun extends Routine<ElectrolysisToolId, PoleId> {
  solution = 0;
  rods = false;
  /** Rama del tubo, 0 o 1, a la que llega cada cable. */
  readonly clips: Record<ClipId, 0 | 1 | null> = { rojo: null, negro: null };
  /** Rama y tubo de ensayo más cercanos a la mano. */
  limb: 0 | 1 = 0;
  at = 0;
  minutes = 0;
  /** Muestra que lleva la pipeta, y cuánto tiene. */
  loaded: PoleId | null = null;
  drawn = 0;
  readonly samples: Sample[];
  readonly amps: number;
  private readonly slipped = new Set<ElectrolysisSlipId>();

  constructor(readonly item: ElectrolysisId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [
      { id: 'catodo', name: 'Tubo rosado', hint: 'El rosa muestra OH⁻, que se forma en el lado negativo: el cátodo.' },
      { id: 'anodo', name: 'Tubo violeta', hint: 'El violeta muestra yodo, que se forma en el lado positivo: el ánodo.' },
    ], random);
    this.amps = mode === 'basico' ? 0.1 : Math.round(8 + random() * 7) / 100;
    this.samples = item === 'electrolisis' ? [empty(), empty()] : [empty()];
    if (mode === 'basico') {
      this.solution = 45;
      this.clips.negro = 0;
      this.clips.rojo = 1;
    }
  }

  private get basic(): boolean { return this.mode === 'basico'; }
  get goals(): string[] {
    const pink = this.item === 'catodo';
    return ['Pon las barras de grafito', 'Enciende la fuente', `Toma muestra del lado ${pink ? 'negativo' : 'positivo'}`, 'Pásala al tubo de ensayo',
      ...(pink ? ['Agrega fenolftaleína'] : ['Agrega cloroformo', 'Agita con la bagueta']), 'Guarda el tubo en su polo'];
  }
  private get plan(): ElectrolysisToolId[] { return ['grafito', 'fuente', 'pipeta', 'pipeta', ...(this.item === 'catodo' ? ['fenolftaleina' as const] : ['cloroformo' as const, 'bagueta' as const])]; }

  private tested(s: Sample): boolean { return s.side === 'catodo' ? s.reagent === 'fenolftaleina' && s.added >= 1 : s.side === 'anodo' && s.reagent === 'cloroformo' && s.stir >= 1; }
  get ready(): boolean { return this.samples.every((s) => this.tested(s)); }
  get products(): PoleId[] { return this.ready ? this.samples.map((s) => s.side!) : []; }

  /** Qué polo es una rama; null si aún no está conectada. */
  pole(limb: number): PoleId | null { return this.clips.rojo === limb ? 'anodo' : this.clips.negro === limb ? 'catodo' : null; }
  /** Cuánto producto hay en las ramas, de 0 a 1. */
  get strength(): number { return Math.min(1, this.minutes / MINUTES); }
  get running(): boolean { return this.active === 'fuente'; }
  /** Tubo de ensayo que recibe lo que se usa. */
  get target(): number {
    const free = this.samples.findIndex((s) => !s.side);
    return this.active === 'pipeta' || this.loaded ? Math.max(0, free) : Math.min(this.at, this.samples.length - 1);
  }

  canGrab(tool: ElectrolysisToolId): boolean {
    if (this.phase !== 'practica' || this.ready) return false;
    // En avanzado, la fuente se apaga cuando se quiera.
    if (this.active) return tool === 'fuente' && this.running && !this.basic;
    return tool === 'grafito' ? !this.rods : tool === 'rojo' || tool === 'negro' ? !this.basic && !this.minutes : true;
  }

  get reveal(): ElectrolysisToolId | null {
    if (this.phase !== 'practica' || this.ready) return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.plan[this.step] ?? null;
  }

  protected problem(tool: ElectrolysisToolId): string | null {
    const { basic, minutes } = this;
    const sample = this.samples[this.target];
    switch (tool) {
      case 'ki': return minutes ? 'La electrólisis ya empezó.' : this.solution >= TUBE.most || basic ? 'El tubo en U ya tiene KI.' : null;
      case 'grafito': return !this.solution ? 'Primero llena el tubo en U con KI.' : this.solution < TUBE.enough ? 'Falta KI: las barras no llegan a la solución.' : null;
      case 'rojo': case 'negro': return this.rods ? null : 'Todavía no hay barras para conectar.';
      case 'fuente':
        if (!this.rods) return 'Faltan las barras de grafito dentro del tubo.';
        if (this.clips.rojo === null || this.clips.negro === null) return 'Falta conectar un cable: la corriente no pasa.';
        return this.samples.some((s) => s.side) || this.loaded || minutes >= (basic ? MINUTES : LONGEST) ? 'La electrólisis ya terminó.' : null;
      case 'pipeta': {
        if (this.loaded) return null;
        if (!minutes) return 'Todavía no pasó corriente: no hay nada nuevo que probar.';
        const pole = this.pole(this.limb)!;
        if (this.samples.some((s) => s.side === pole)) return 'Ya tienes una muestra de ese lado.';
        return basic && pole !== this.item ? `Ese es el lado ${pole === 'anodo' ? 'positivo' : 'negativo'}. Toma la muestra del otro.` : null;
      }
      case 'bagueta': return !sample.side ? 'El tubo está vacío.' : sample.reagent !== 'cloroformo' ? 'Agitar sirve para que el cloroformo saque el yodo. Aquí no hace falta.' : sample.stir >= 1 ? 'Ese tubo ya está agitado.' : null;
      default: {
        if (!sample.side) return 'Primero pon una muestra en el tubo de ensayo.';
        if (sample.reagent) return 'Ese tubo ya tiene su reactivo.';
        if (basic && tool === 'fenolftaleina' && sample.side === 'anodo') return 'La fenolftaleína busca OH⁻, y en el ánodo se forma yodo.';
        return basic && tool === 'cloroformo' && sample.side === 'catodo' ? 'El cloroformo busca yodo, y en el cátodo se forma OH⁻.' : null;
      }
    }
  }

  protected get pending(): { tool: ElectrolysisToolId; text: string } | null {
    if (this.loaded) return { tool: 'pipeta', text: this.samples.some((s) => s.level > 0 && s.level < 1) ? 'La pipeta todavía tiene muestra.' : 'La pipeta tiene una muestra. Llévala a un tubo de ensayo.' };
    const half = this.samples.find((s) => s.reagent && s.added < 1);
    if (half) return { tool: half.reagent!, text: half.reagent === 'cloroformo' ? 'Falta cloroformo: es 1 mL.' : 'Falta la gota de fenolftaleína.' };
    return this.minutes > 0 && this.minutes < (this.basic ? MINUTES : 1) ? { tool: 'fuente', text: 'Pasó muy poca corriente. Enciende la fuente otra vez.' } : null;
  }

  override begin(tool: ElectrolysisToolId): boolean {
    if (this.running && tool === 'fuente') {
      if (this.basic) return false;
      this.end();
      return true;
    }
    // Lo que quedó a medias sigue en la misma rama y en el mismo tubo.
    const half = this.samples.findIndex((s) => s.reagent === tool && s.added < 1);
    if (half >= 0) this.at = half;
    else if (!super.begin(tool)) return false;
    if (half >= 0) { this.active = tool; this.refused = false; }
    if (tool === 'grafito' || tool === 'rojo' || tool === 'negro') this.conclude(tool);
    else if (tool === 'fenolftaleina' || tool === 'cloroformo') this.samples[this.target].reagent = tool;
    return true;
  }

  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (!active || this.paused) return;
    const sample = this.samples[this.target];
    switch (active) {
      case 'ki': this.solution = Math.min(TUBE.most, this.solution + TUBE.rate * dt); break;
      case 'fuente': this.minutes = Math.min(this.basic ? MINUTES : LONGEST, this.minutes + PACE * dt); break;
      case 'pipeta':
        if (!this.loaded) this.drawn = Math.min(1, this.drawn + dt / 1.1);
        else {
          this.drawn = Math.max(0, this.drawn - dt / 1.1);
          sample.level = 1 - this.drawn;
        }
        break;
      case 'bagueta': sample.stir = Math.min(1, sample.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL); break;
      default: sample.added = Math.min(1, sample.added + dt / 1.2);
    }
    if (this.enough) this.conclude(active);
  }

  get enough(): boolean {
    const sample = this.samples[this.target];
    switch (this.active) {
      case null: return false;
      case 'ki': return this.solution >= TUBE.most;
      case 'fuente': return this.minutes >= (this.basic ? MINUTES : LONGEST);
      case 'pipeta': return this.loaded ? this.drawn <= 0 : this.drawn >= 1;
      case 'bagueta': return sample.stir >= 1;
      default: return sample.added >= 1;
    }
  }

  get gauge(): Gauge | null {
    const state = this.enough ? 'listo' : 'curso';
    const sample = this.samples[this.target];
    switch (this.active) {
      case 'ki': return { text: `KI 0,5 M: ${ml(this.solution)}`, value: this.solution / TUBE.most, mark: TUBE.enough / TUBE.most, state: this.solution >= TUBE.enough ? 'listo' : 'curso' };
      case 'fuente': return { text: `Tiempo: ${number(this.minutes, 1)}\u00a0min`, value: this.minutes / (this.basic ? MINUTES : LONGEST), mark: this.basic ? undefined : MINUTES / LONGEST, state: this.minutes >= 5 ? 'listo' : 'curso' };
      case 'pipeta': return { text: `Pipeta: ${number(this.drawn, 1)}\u00a0mL`, value: this.drawn, state };
      case 'bagueta': return { text: `Agitado: ${Math.floor(sample.stir * 100)} %`, value: sample.stir, state };
      case 'cloroformo': return { text: `Cloroformo: ${number(sample.added, 1)}\u00a0mL`, value: sample.added, state };
      case 'fenolftaleina': return { text: 'Una gota', value: sample.added, state };
      default: return null;
    }
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    const free = (tool === 'ki' && this.solution > 0) || (tool === 'fuente' && !this.basic && this.minutes >= 1);
    if (this.enough || free) return this.conclude(tool);
    // Una muestra a medias vuelve al tubo en U.
    if (tool === 'pipeta' && !this.loaded) this.drawn = 0;
    this.active = null;
    this.paused = false;
    this.message = this.pending?.text ?? (tool === 'bagueta' ? 'Falta agitar un poco más.' : HOLD);
  }

  private conclude(tool: ElectrolysisToolId): void {
    const index = this.target;
    const sample = this.samples[index];
    this.active = null;
    this.paused = false;
    const say = (used: string, message: string) => { this.used.push(used); this.message = message; };
    const side = (pole: PoleId) => (pole === 'catodo' ? 'cátodo (−)' : 'ánodo (+)');
    switch (tool) {
      case 'ki': this.solution = Math.round(this.solution); say(`KI 0,5 M: ${ml(this.solution)}`, `El tubo en U tiene ${ml(this.solution)} de KI.`); break;
      case 'grafito': this.rods = true; say('Barras de grafito en el tubo', 'Las barras están dentro del KI.'); break;
      case 'rojo': case 'negro': {
        const twin = other(tool);
        if (this.clips[twin] === this.limb) this.clips[twin] = this.clips[tool];
        this.clips[tool] = this.limb;
        say(`${CLIPS[tool]} en la barra ${this.limb ? 'derecha' : 'izquierda'}`, `Esa barra será el ${tool === 'rojo' ? 'ánodo (+)' : 'cátodo (−)'}.`);
        break;
      }
      case 'fuente': this.minutes = Number(this.minutes.toFixed(1)); say(`Electrólisis: ${number(this.minutes, 1)} min`, `Pasó corriente durante ${number(this.minutes, 1)} min.`); break;
      case 'pipeta':
        if (!this.loaded) {
          this.loaded = this.pole(this.limb);
          say(`Muestra del ${side(this.loaded!)}`, `La pipeta tiene 1 mL del ${side(this.loaded!)}.`);
        } else {
          sample.side = this.loaded;
          sample.level = 1;
          this.at = index;
          this.loaded = null;
          this.drawn = 0;
          say('Muestra en el tubo de ensayo', 'La muestra está en el tubo de ensayo.');
        }
        break;
      case 'bagueta': say('Tubo agitado', 'El cloroformo se llevó el yodo y quedó violeta, abajo.'); break;
      default:
        if ((tool === 'fenolftaleina') === (sample.side === 'catodo')) {
          if (tool === 'fenolftaleina') say('Fenolftaleína: rosa', 'Se puso rosa: hay OH⁻.'); else say('Cloroformo: 1 mL', 'El cloroformo quedó abajo, sin mezclarse. Falta agitar.');
        } else {
          this.slipped.add('prueba');
          say(`${electrolysisPlate(tool)}: sin cambio`, `Con esa muestra no cambió nada. El tubo se vació en el frasco de desechos: toma otra del mismo lado.`);
          this.samples[index] = empty();
        }
    }
    if (this.ready && this.minutes < 5 && !this.basic) this.slipped.add('tiempo');
  }

  get chemistry(): Chemistry {
    if (this.running) return { now: true, equation: '2 I⁻ + 2 H₂O → I₂ + H₂ + 2 OH⁻', note: 'La corriente obliga a esta reacción, que sola no ocurre. En el lado (+) sale I₂; en el (−), H₂ y OH⁻.' };
    if (this.samples.some((s) => s.side === 'catodo' && s.reagent)) return { now: true, equation: '2 H₂O + 2 e⁻ → H₂ + 2 OH⁻', note: 'Esto ocurrió en el cátodo. El OH⁻ vuelve rosa a la fenolftaleína.' };
    if (this.samples.some((s) => s.side === 'anodo')) return { now: true, equation: '2 I⁻ → I₂ + 2 e⁻', note: 'Esto ocurrió en el ánodo. El yodo se disuelve mejor en cloroformo que en agua, y ahí se ve violeta.' };
    return { now: false, note: 'El KI disuelto tiene iones K⁺ e I⁻. Ellos llevan la corriente dentro del tubo.' };
  }

  // ---------- Resultados ----------

  private get charge(): number { return Number((this.amps * this.minutes * 60).toFixed(1)); }
  /** Milimoles de yodo que formó la corriente. */
  private get iodine(): number { return (this.charge / (2 * FARADAY)) * 1000; }
  get result(): number | null { return this.minutes > 0 ? this.iodine : null; }
  show(n: number): string { return `${number(n, 3)}\u00a0mmol`; }
  get chargeText(): string { return `${number(this.charge, 1)}\u00a0C`; }
  get slips(): ElectrolysisSlipId[] { return this.basic ? [] : [...this.slipped]; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return [
      { name: 'KI 0,5 M en el tubo en U', value: ml(this.solution) },
      { name: 'Corriente', value: `${number(this.amps, 2)} A` },
      { name: 'Tiempo', value: `${number(this.minutes, 1)} min`, bad: this.slips.includes('tiempo') },
      { name: 'Carga que pasó', value: this.chargeText },
      { name: 'Prueba del cátodo, con fenolftaleína', value: this.samples.some((s) => s.side === 'catodo' && this.tested(s)) ? 'Rosa: hay OH⁻' : 'Sin hacer' },
      { name: 'Prueba del ánodo, con cloroformo', value: this.samples.some((s) => s.side === 'anodo' && this.tested(s)) ? 'Violeta: hay I₂' : 'Sin hacer' },
    ];
  }

  protected questions(): Question[] {
    if (this.item !== 'electrolisis') return CONCEPTS[this.item];
    const { charge: q, amps, minutes } = this;
    const c = (n: number) => `${number(n, 1)}\u00a0C`;
    const time = number(minutes, 1);
    return [{
      question: '¿Qué ocurrió en el ánodo?', data: 'En el ánodo se pierden electrones.',
      method: '2 I⁻ → I₂ + 2 e⁻: cada yoduro entrega un electrón',
      options: [['I⁻ pasó a I₂'], ['K⁺ pasó a K', 'Eso sería ganar un electrón, y K⁺ no cambia en agua.'], ['Se formó H₂', 'El H₂ se forma donde se ganan electrones: el cátodo.']],
    }, {
      question: '¿Cuánta carga pasó?', data: `Corriente: ${number(amps, 2)} A durante ${time} min. Q = I × t, con t en segundos.`,
      method: `${number(amps, 2)} A × ${time} min × 60 = ${c(q)}`,
      options: [[c(q)], [c(amps * minutes), 'El tiempo va en segundos: multiplica por 60.'], [c(minutes * 60), 'Falta multiplicar por la corriente.']],
    }, {
      question: '¿Cuánto I₂ se formó?', data: `Pasaron ${c(q)}. Cada mol de I₂ necesita 2 mol de electrones, y 1 mol de electrones son 96 485 C.`,
      method: `${c(q)} ÷ (2 × 96 485 C/mol) × 1000 = ${this.show(this.iodine)}`,
      options: [
        [this.show(this.iodine)],
        [this.show(this.iodine * 2), 'Cada I₂ usa 2 electrones: falta dividir entre 2.'],
        [this.show(this.iodine * 4), 'Se divide entre 2 electrones, no se multiplica.'],
      ],
    }];
  }
}

const CONCEPTS: Record<'catodo' | 'anodo', Question[]> = {
  catodo: [
    {
      question: '¿Por qué se puso rosa?', data: '2 H₂O + 2 e⁻ → H₂ + 2 OH⁻',
      method: 'En el cátodo se forma OH⁻, y la fenolftaleína es rosa en base',
      options: [['Se formó OH⁻'], ['Se formó yodo', 'El yodo sale en el otro lado y es marrón.'], ['Hay un ácido', 'En ácido la fenolftaleína no tiene color.']],
    },
    {
      question: '¿Qué gas son las burbujas?', data: 'Salen de la barra conectada al negativo.',
      method: 'Es H₂: el agua gana electrones y suelta hidrógeno',
      options: [['Hidrógeno'], ['Oxígeno', 'Mira la ecuación: el agua que gana electrones da otro gas.'], ['Yodo', 'El yodo queda disuelto y se forma en el otro lado.']],
    },
  ],
  anodo: [
    {
      question: '¿Qué le da el color marrón?', data: '2 I⁻ → I₂ + 2 e⁻',
      method: 'El yoduro pierde electrones y se vuelve yodo, I₂',
      options: [['Yodo'], ['Potasio', 'K⁺ no cambia y no tiene color.'], ['Grafito', 'La barra solo lleva la corriente.']],
    },
    {
      question: '¿Por qué el yodo pasó al cloroformo?', data: 'Las dos capas no se mezclan.',
      method: 'El I₂ es apolar, como el cloroformo, y se disuelve mejor en él que en agua',
      options: [['Se disuelve mejor'], ['Pesa más', 'El peso no decide dónde se disuelve.'], ['Reacciona', 'No reacciona: sigue siendo I₂, con otro color.']],
    },
  ],
};
