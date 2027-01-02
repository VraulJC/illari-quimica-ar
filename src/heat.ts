import type { Mode } from './materials';
import { type Chemistry, type Gauge, mmol, number, type Question, Routine } from './practice';

export type ReagentId = 'agua' | 'acido' | 'base' | 'amonio' | 'calcio' | 'sal' | 'zinc';
export type HeatToolId = ReagentId | 'termometro' | 'bagueta' | 'tapa' | 'tubo';

export interface Reagent {
  formula: string;
  name: string;
  /** Lo que dice la etiqueta, si no es solo la fórmula. */
  label?: string;
  unit: 'g' | 'mL';
  color: number;
  least: number;
  most: number;
  step: number;
}
export const REAGENTS: Record<ReagentId, Reagent> = {
  agua: { formula: 'H₂O', name: 'Agua', unit: 'mL', color: 0xc4dbe6, least: 30, most: 60, step: 1 },
  acido: { formula: 'HCl', label: 'HCl 0,8\u00a0M', name: 'Ácido clorhídrico', unit: 'mL', color: 0xdfe6d8, least: 20, most: 50, step: 1 },
  base: { formula: 'NaOH', label: 'NaOH 0,8\u00a0M', name: 'Hidróxido de sodio', unit: 'mL', color: 0xd8e2e8, least: 20, most: 50, step: 1 },
  amonio: { formula: 'NH₄Cl', name: 'Cloruro de amonio', unit: 'g', color: 0xf4f5f7, least: 4, most: 12, step: 0.5 },
  calcio: { formula: 'CaCl₂', name: 'Cloruro de calcio', unit: 'g', color: 0xf4f5f7, least: 4, most: 12, step: 0.5 },
  sal: { formula: 'NaCl', name: 'Sal común', unit: 'g', color: 0xf4f5f7, least: 5, most: 12, step: 0.5 },
  zinc: { formula: 'Zn', name: 'Zinc', unit: 'g', color: 0x9aa1aa, least: 10, most: 20, step: 0.5 },
};
const TOOL_NAMES: Record<Exclude<HeatToolId, ReagentId>, string> = { termometro: 'Termómetro', bagueta: 'Bagueta', tapa: 'Tapa', tubo: 'Tubo con zinc' };
export const isReagent = (id: HeatToolId): id is ReagentId => id in REAGENTS;
export const heatPlate = (id: HeatToolId) => (isReagent(id) ? REAGENTS[id].name : TOOL_NAMES[id]);
export const heatToolName = (id: HeatToolId) => (isReagent(id) ? REAGENTS[id].formula : TOOL_NAMES[id]);
const quantity = (id: ReagentId, n: number) => `${number(n, REAGENTS[id].unit === 'mL' ? 0 : 1)}\u00a0${REAGENTS[id].unit}`;
export const degrees = (n: number) => `${number(n, 1)}\u00a0°C`;
const joules = (n: number) => `${number(n, 0)}\u00a0J`;
const perMole = (n: number) => `${n > 0 ? '+' : ''}${number(n, 1)}\u00a0kJ/mol`;
const specific = (n: number) => `${number(n, 2)}\u00a0J/g·°C`;

export type HeatId = 'neutralizacion' | 'disolucion' | 'metal';
export type FlowId = 'libera' | 'absorbe';
/** Los dos lugares del estante. */
export const FLOWS: { id: FlowId; name: string }[] = [{ id: 'libera', name: 'Libera\u00a0calor' }, { id: 'absorbe', name: 'Absorbe\u00a0calor' }];

export interface HeatTask {
  id: HeatId;
  name: string;
  /** Lo que se junta en el vaso. El zinc llega desde su tubo. */
  pair: [ReagentId, ReagentId];
  hint: string;
  products: { id: FlowId; name: string; hint: string }[];
  equation?: string;
  concepts: Question[];
  idea: string;
}

const METAL_PRODUCTS: HeatTask['products'] = [
  { id: 'libera', name: 'Zinc', hint: 'El zinc empezó muy caliente y se enfrió: cedió calor.' },
  { id: 'absorbe', name: 'Agua', hint: 'El agua se calentó: recibió calor.' },
];
const COLD_PRODUCTS: HeatTask['products'] = [{ id: 'absorbe', name: 'Vaso', hint: 'El agua se enfrió: la sal le quitó calor para disolverse.' }];

/** La de cada experimento en básico; en avanzado solo cambia la sal. */
export const HEATS: HeatTask[] = [
  {
    id: 'neutralizacion', name: 'Ácido con base', pair: ['acido', 'base'],
    hint: 'Aquí se juntan un ácido, HCl, y una base, NaOH.',
    products: [{ id: 'libera', name: 'Vaso', hint: 'La temperatura subió: la reacción entregó calor al agua.' }],
    equation: 'HCl + NaOH → NaCl + H₂O',
    concepts: [
      {
        question: '¿De dónde salió el calor?', data: 'H⁺ + OH⁻ → H₂O',
        method: 'Al unirse H⁺ y OH⁻ se forma agua y se libera calor',
        options: [
          ['De formarse agua'],
          ['Del aire', 'El aire estaba a la misma temperatura que los líquidos: no podía calentarlos.'],
          ['Del vaso', 'El vaso de tecnopor no da calor: solo evita que se escape.'],
        ],
      },
      {
        question: 'Con el doble de ácido y de base, ¿cuánto sube la temperatura?', data: 'Se libera el doble de calor, pero hay el doble de líquido.',
        method: 'El doble de calor se reparte en el doble de líquido: la temperatura sube lo mismo',
        options: [
          ['Lo mismo'],
          ['El doble', 'Sí hay el doble de calor, pero se reparte en el doble de líquido.'],
          ['La mitad', 'También se libera el doble de calor, no solo hay más líquido.'],
        ],
      },
    ],
    idea: 'Es una reacción exotérmica: libera calor. Sube más la temperatura si los reactivos están más concentrados, no si hay más volumen.',
  },
  {
    id: 'disolucion', name: 'Sal que enfría', pair: ['agua', 'amonio'],
    hint: 'Aquí se disuelve en agua una sal que la enfría: el cloruro de amonio, NH₄Cl.',
    products: COLD_PRODUCTS,
    equation: 'NH₄Cl(s) → NH₄⁺(ac) + Cl⁻(ac)',
    concepts: [
      {
        question: '¿De dónde tomó calor la sal?', data: 'La temperatura del agua bajó.',
        method: 'La sal tomó calor del agua, y por eso el agua se enfrió',
        options: [
          ['Del agua'],
          ['De la bagueta', 'No se usó bagueta, y de todos modos tendría muy poco calor que dar.'],
          ['De ningún lugar', 'Si el agua se enfrió, perdió calor: lo tomó la sal.'],
        ],
      },
      {
        question: '¿Para qué sirve este efecto?', data: 'Al disolverse, el NH₄Cl absorbe calor.',
        method: 'Las compresas frías instantáneas tienen una sal que absorbe calor al disolverse',
        options: [
          ['Compresas frías'],
          ['Calentar comida', 'Para eso hace falta un proceso que libere calor, no que lo absorba.'],
          ['Encender fuego', 'Un proceso que enfría no puede encender nada.'],
        ],
      },
    ],
    idea: 'Es un proceso endotérmico: absorbe calor. Otras sales, como el CaCl₂, hacen lo contrario.',
  },
  {
    id: 'metal', name: 'Metal caliente', pair: ['agua', 'zinc'],
    hint: 'Aquí el zinc caliente le da calor al agua.',
    products: METAL_PRODUCTS,
    concepts: [
      {
        question: '¿Por qué el agua subió tan pocos grados?', data: 'Calor específico: agua, 4,18 J/g·°C; zinc, 0,39 J/g·°C.',
        method: 'El agua necesita unas 10 veces más calor que el zinc para subir 1 °C por gramo',
        options: [
          ['Necesita más calor por grado'],
          ['Recibió menos calor', 'El calor que cedió el zinc es casi todo el que recibió el agua.'],
          ['El zinc es más pesado', 'Había menos gramos de zinc que de agua.'],
        ],
      },
      {
        question: '¿Cuándo dejan de intercambiar calor?', data: 'El zinc se enfría y el agua se calienta.',
        method: 'El calor pasa de lo caliente a lo frío hasta que las temperaturas se igualan',
        options: [
          ['A igual temperatura'],
          ['Cuando el zinc llega a 0 °C', 'El zinc no se enfría más que el agua que lo rodea.'],
          ['Nunca', 'Se detienen cuando los dos tienen la misma temperatura.'],
        ],
      },
    ],
    idea: 'El calor pasa de lo caliente a lo frío. El agua cambia poco de temperatura porque su calor específico es alto.',
  },
];
const SALT: Pick<HeatTask, 'pair' | 'equation' | 'products'> = {
  pair: ['agua', 'sal'], equation: 'NaCl(s) → Na⁺(ac) + Cl⁻(ac)', products: COLD_PRODUCTS,
};

const SHORT_RACK: HeatToolId[] = ['acido', 'base', 'agua', 'amonio', 'calcio', 'termometro'];
export function heatRack({ mode, task }: HeatRun): HeatToolId[] {
  if (mode === 'basico') return SHORT_RACK;
  return task.id === 'metal' ? ['agua', 'zinc', 'sal', 'acido', 'termometro', 'bagueta'] : ['acido', 'base', 'agua', 'sal', 'termometro', 'bagueta'];
}

export type HeatSlipId = 'tapa' | 'agitar' | 'frio';
export const HEAT_SLIPS: Record<HeatSlipId, { short: string; text: string }> = {
  tapa: { short: 'medir sin tapa', text: 'Se midió sin tapar el vaso. Parte del calor se intercambió con el aire y la temperatura cambió menos.' },
  agitar: { short: 'no agitar bien', text: 'No se agitó lo suficiente antes de medir. La temperatura no era la misma en todo el vaso.' },
  frio: { short: 'medir el zinc antes de que se calentara', text: 'Se midió la temperatura del zinc antes de que terminara de calentarse. El zinc entró al agua a otra temperatura.' },
};

const WATER = 4.184;
const ZINC = 0.39;
const MOLAR = 0.8;
/** kJ por mol, y g/mol de cada sal. */
const ENTHALPY = { neutralizacion: -55.9, amonio: 14.8, sal: 3.9 };
const G_MOL = { amonio: 53.5, sal: 58.44 };
/** Temperatura del baño de agua hirviendo. */
const BATH = 98;
const BATH_S = 4;
const WARM = 80;
const TEPID = 60;
const POUR_S = 3.2;
const TIP_S = 1;
const READ_S = 1.5;
const COVER_S = 0.5;
const SETTLE_S = 1.2;
const STIR_TRAVEL = 4;
const STIR_SPEED = 4;
/** Cuánto del cambio se pierde sin tapa. */
const OPEN = 0.84;
const round1 = (n: number) => Math.round(n * 10) / 10;

export class HeatRun extends Routine<HeatToolId, FlowId> {
  readonly task: HeatTask;
  /** Gramos o mililitros de cada cosa. El zinc está en su tubo hasta que se vierte. */
  readonly added = new Map<ReagentId, number>();
  /** Dónde se pondrá el termómetro. */
  probe: 'vaso' | 'tubo' = 'vaso';
  /** Temperatura real del aire y de los reactivos, del zinc y del vaso. */
  readonly roomT: number;
  metalT: number;
  cupT: number;
  poured = 0;
  lid = 0;
  stir = 0;
  reading = 0;
  /** Lo que marcó el termómetro. */
  startT: number | null = null;
  hotT: number | null = null;
  finalT: number | null = null;
  private readonly recovery: number;

  constructor(id: HeatId = 'neutralizacion', mode: Mode = 'basico', random: () => number = Math.random) {
    const found = HEATS.find((h) => h.id === id)!;
    const task = mode === 'avanzado' && id === 'disolucion' ? { ...found, ...SALT } : found;
    super(mode, task.products, random);
    this.task = task;
    this.roomT = this.metalT = this.cupT = round1(20 + random() * 4);
    this.recovery = 0.95 + 0.04 * random();
    if (mode === 'basico' && id === 'metal') {
      // Ya lleva un buen rato en el agua hirviendo.
      this.added.set('zinc', REAGENTS.zinc.most);
      this.metalT = this.hotT = 96;
    }
  }

  get goals(): string[] {
    const metal = this.task.id === 'metal';
    return [
      this.task.id === 'neutralizacion' ? 'Pon uno de los dos líquidos en el vaso' : 'Pon agua en el vaso', 'Mide su temperatura',
      metal ? 'Vierte el zinc caliente' : this.task.id === 'disolucion' ? 'Agrega la sal que enfría' : 'Agrega el otro líquido',
      'Mide otra vez', metal ? 'Guarda: ¿cuál cedió calor y cuál lo recibió?' : 'Guarda el vaso: ¿liberó o absorbió calor?',
    ];
  }

  amount(id: ReagentId): number { return this.added.get(id) ?? 0; }
  has(id: ReagentId): boolean { return this.amount(id) >= REAGENTS[id].least; }
  /** Mililitros de líquido en el vaso, que son también sus gramos. */
  get liquid(): number { return this.amount('agua') + this.amount('acido') + this.amount('base'); }
  get mixed(): boolean { return this.task.id === 'metal' ? this.poured >= 1 : this.task.pair.every((id) => this.amount(id) > 0); }
  get lidded(): boolean { return this.lid >= 1; }
  get ready(): boolean { return this.finalT !== null; }
  get products(): FlowId[] { return this.ready ? this.task.products.map((p) => p.id) : []; }
  get salt(): 'amonio' | 'sal' | null { const [, b] = this.task.pair; return b === 'amonio' || b === 'sal' ? b : null; }

  /** Moles, en mmol, de agua formada o de sal disuelta. */
  get reacted(): number {
    const { salt } = this;
    return salt ? (this.amount(salt) / G_MOL[salt]) * 1000 : Math.min(this.amount('acido'), this.amount('base')) * MOLAR;
  }

  /** Temperatura a la que llega el vaso, con el calor que se escapa. */
  get settledT(): number {
    if (!this.mixed) return this.roomT;
    const { salt } = this;
    const water = this.liquid * WATER;
    const metal = this.amount('zinc') * ZINC;
    const change = this.task.id === 'metal' ? (metal * (this.metalT - this.roomT)) / (water + metal)
      : -(this.reacted * ENTHALPY[salt ?? 'neutralizacion']) / water;
    return this.roomT + change * this.recovery * (this.mode === 'avanzado' ? (this.lidded ? 1 : OPEN) * (0.6 + 0.4 * this.stir) : 1);
  }

  canGrab(tool: HeatToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    if (tool === 'tubo') return this.task.id === 'metal' && this.poured < 1;
    return tool !== 'tapa' || (this.mode === 'avanzado' && !this.lidded);
  }

  /** En básico, lo que toca usar. */
  private get next(): HeatToolId | null {
    const [a, b] = this.task.pair;
    switch (this.step) {
      case 0: return a;
      case 1: case 3: return 'termometro';
      case 2: return b === 'zinc' ? 'tubo' : this.has(a) ? b : a;
      default: return null;
    }
  }

  get reveal(): HeatToolId | null {
    if (this.phase !== 'practica') return null;
    if (this.refused && this.pending) return this.pending.tool;
    return this.mode === 'basico' && this.wrong.filter((w) => w.step === this.step).length >= 2 ? this.next : null;
  }

  protected problem(tool: HeatToolId): string | null { return this.mode === 'basico' ? this.mistake(tool) : this.impossible(tool); }

  private mistake(tool: HeatToolId): string | null {
    const { next, step, task } = this;
    if (tool === next) return null;
    if (tool === 'termometro') {
      return step === 0 ? 'El vaso está vacío. Primero pon el líquido.' : 'Ya tienes la temperatura inicial. Agrega lo que falta.';
    }
    if (step === 0) {
      if (task.id === 'neutralizacion' && tool === 'base') return null;
      return tool === 'tubo' || task.pair.includes(tool as ReagentId) ? 'Empieza con el agua: necesitas saber su temperatura antes de mezclar.' : this.hintFor(tool);
    }
    if (step === 1) return 'Primero mide la temperatura: después de mezclar ya no podrás saberla.';
    if (step === 3) return 'Ahora mide otra vez, para ver cuánto cambió la temperatura.';
    return task.pair.includes(tool as ReagentId) ? `Ya agregaste ${heatToolName(tool)}. Falta el otro.` : this.hintFor(tool);
  }

  private hintFor(tool: HeatToolId): string {
    if (tool === 'calcio' && this.task.id === 'disolucion') return 'El CaCl₂ hace lo contrario: calienta el agua al disolverse. Busca la sal que enfría.';
    return this.task.hint;
  }

  private impossible(tool: HeatToolId): string | null {
    const { task, mixed } = this;
    const lost = 'Falta una medida que después ya no se podrá tomar.';
    if (isReagent(tool)) {
      const { formula, most } = REAGENTS[tool];
      if (!task.pair.includes(tool)) {
        if (tool === 'acido') return 'El HCl reaccionaría con el zinc: el calor ya no vendría solo del metal.';
        return tool === 'agua' ? 'Los dos reactivos ya están disueltos. Más agua solo los diluiría.' : `El ${formula} no interviene en esta medida.`;
      }
      if (this.lidded) return 'El vaso está tapado.';
      if (mixed) return 'La mezcla ya está hecha. Agregar más cambiaría los datos.';
      if (this.amount(tool) >= most) return `Ya agregaste todo el ${formula} que se puede usar.`;
      if (tool === 'zinc') return null;
      if (tool === 'sal' && !this.has('agua')) return 'Todavía no hay agua en la que disolver la sal.';
      const other = task.pair.find((id) => id !== tool)!;
      return other !== 'zinc' && this.amount(other) > 0 && tool !== 'agua' && this.startT === null ? lost : null;
    }
    switch (tool) {
      case 'termometro':
        if (this.probe === 'tubo') return this.poured >= 1 || !this.has('zinc') ? 'El tubo está vacío: no hay nada que medir.' : null;
        return this.liquid > 0 ? null : 'El vaso está vacío: no hay nada que medir.';
      case 'tubo':
        return !this.has('zinc') ? 'El tubo todavía está vacío.' : !this.has('agua') ? 'El vaso todavía no tiene agua.'
          : this.startT === null || this.hotT === null ? lost
          : this.hotT < TEPID ? 'El zinc se midió apenas tibio: casi no calentaría el agua. Espera y mide otra vez.' : null;
      case 'tapa': return mixed ? null : 'Todavía falta agregar algo al vaso. Tapado no se podría.';
      case 'bagueta': return !mixed ? 'Todavía no hay una mezcla que agitar.' : this.stir >= 1 ? 'La mezcla ya está pareja.' : null;
    }
  }

  protected get pending(): { tool: HeatToolId; text: string } | null {
    for (const id of this.added.keys()) if (!this.has(id)) return { tool: id, text: `Hay muy poco ${REAGENTS[id].formula}. Agrega al menos ${quantity(id, REAGENTS[id].least)}.` };
    return null;
  }

  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (this.mode === 'avanzado' && this.amount('zinc') > 0 && active !== 'zinc' && active !== 'tubo' && this.poured < 1) {
      this.metalT = BATH + (this.metalT - BATH) * Math.exp(-dt / BATH_S);
    }
    this.cupT += (this.settledT - this.cupT) * (1 - Math.exp(-dt / SETTLE_S));
    if (!active || this.paused) return;
    if (isReagent(active)) {
      const { most } = REAGENTS[active];
      this.added.set(active, Math.min(most, this.amount(active) + (most * dt) / POUR_S));
    }
    switch (active) {
      case 'termometro': this.reading = Math.min(1, this.reading + dt / READ_S); break;
      case 'tubo': this.poured = Math.min(1, this.poured + dt / TIP_S); break;
      case 'tapa': this.lid = Math.min(1, this.lid + dt / COVER_S); break;
      case 'bagueta': this.stir = Math.min(1, this.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL);
    }
    if (this.enough) this.conclude(active);
  }

  get enough(): boolean {
    const { active } = this;
    if (!active) return false;
    if (isReagent(active)) return this.amount(active) >= REAGENTS[active].most;
    return { termometro: this.reading, tubo: this.poured, tapa: this.lid, bagueta: this.stir }[active] >= 1;
  }

  /** Lo que marca el termómetro en este momento. */
  get thermometer(): number {
    if (this.active !== 'termometro') return this.roomT;
    const goal = this.probe === 'tubo' ? this.metalT : this.settledT;
    return this.roomT + (goal - this.roomT) * (1 - (1 - this.reading) ** 2);
  }

  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const state = this.enough ? 'listo' : 'curso';
    if (isReagent(active)) {
      const { formula, most } = REAGENTS[active];
      const now = this.amount(active);
      return { text: `${formula}: ${quantity(active, now)}`, value: now / most, state: this.has(active) ? 'listo' : 'curso' };
    }
    if (active === 'termometro') return { text: degrees(this.thermometer), value: this.reading, state };
    const value = { tubo: this.poured, tapa: this.lid, bagueta: this.stir }[active];
    return { text: `${{ tubo: 'Zinc vertido', tapa: 'Tapa', bagueta: 'Mezcla' }[active]}: ${Math.floor(value * 100)} %`, value, state };
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || (isReagent(tool) && this.has(tool))) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    this.reading = 0;
    if (tool === 'tubo') this.poured = 0;
    this.message = this.pending?.text ?? (tool === 'bagueta' ? 'La mezcla todavía no está pareja.' : 'Mantenlo en su sitio hasta completar la barra.');
  }

  private conclude(tool: HeatToolId): void {
    this.active = null;
    this.paused = false;
    if (isReagent(tool)) {
      const { formula, unit, step } = REAGENTS[tool];
      const amount = Math.round(this.amount(tool) / step) * step;
      this.added.set(tool, amount);
      const again = this.used.some((text) => text.endsWith(`${unit} de ${formula}`));
      this.used.push(again ? `${formula} hasta ${quantity(tool, amount)}` : `${quantity(tool, amount)} de ${formula}`);
      this.message = tool === 'zinc' ? `El tubo tiene ${quantity(tool, amount)} de Zn y se está calentando.`
        : this.mixed ? 'Ya están juntos.' : `El vaso tiene ${quantity(tool, amount)} de ${formula}.`;
      return;
    }
    switch (tool) {
      case 'termometro': this.read(); break;
      case 'tubo': this.used.push('Zinc caliente al vaso'); this.message = 'El zinc quedó en el fondo del agua.'; break;
      case 'tapa': this.used.push('Tapa'); this.message = 'El vaso está tapado: el calor casi no se escapa.'; break;
      case 'bagueta': this.used.push('Bagueta'); this.message = this.salt ? 'La sal se disolvió por completo.' : 'La mezcla quedó pareja.';
    }
  }

  private read(): void {
    this.reading = 0;
    if (this.probe === 'tubo') {
      this.hotT = round1(this.metalT);
      this.used.push('Termómetro: zinc');
      this.message = `Zinc: ${degrees(this.hotT)}.`;
    } else if (!this.mixed) {
      this.startT = round1(this.roomT);
      this.used.push('Termómetro: antes de mezclar');
      this.message = `Antes de mezclar: ${degrees(this.startT)}.`;
    } else {
      this.finalT = round1(this.settledT);
      this.used.push('Termómetro: después de mezclar');
      this.message = `Pasó de ${degrees(this.startT!)} a ${degrees(this.finalT)}.`;
    }
  }

  get chemistry(): Chemistry {
    const { task, mixed } = this;
    if (task.id === 'metal') {
      return { now: false, note: mixed ? 'No se forma ninguna sustancia nueva: solo pasa calor del zinc al agua.' : 'El agua hirviendo calienta el zinc, que sigue siendo zinc.' };
    }
    const { equation } = task;
    if (!mixed) return { now: false, note: this.liquid ? 'En el vaso solo hay un líquido.' : 'El vaso está vacío.' };
    const note = this.salt ? 'Los iones se separan y toman calor del agua.' : 'El ácido y la base forman agua y una sal, y liberan calor.';
    return this.ready ? { now: false, equation, note: this.salt ? 'La sal ya se disolvió.' : 'Ya se acabó uno de los reactivos, o los dos.' } : { now: true, equation, note };
  }

  // ---------- Cálculos ----------

  /** Cuánto cambió la temperatura del líquido. */
  get change(): number { return this.finalT === null || this.startT === null ? 0 : round1(this.finalT - this.startT); }
  get heatJ(): number { return this.liquid * WATER * Math.abs(this.change); }
  /** Lo que se buscaba: kJ/mol, o J/g·°C del zinc. */
  get result(): number | null {
    if (this.finalT === null) return null;
    if (this.task.id === 'metal') return this.heatJ / (this.amount('zinc') * (this.hotT! - this.finalT));
    return (-Math.sign(this.change) * this.heatJ) / this.reacted;
  }
  get expected(): number { return this.task.id === 'metal' ? ZINC : ENTHALPY[this.salt ?? 'neutralizacion']; }
  /** El resultado con sus unidades. */
  show(n: number): string { return this.task.id === 'metal' ? specific(n) : perMole(n); }

  protected questions(): Question[] {
    if (this.mode === 'basico') return this.task.concepts;
    const { task, liquid, heatJ: q, change, salt, result } = this;
    const [start, final] = [this.startT!, this.finalT!];
    const up = change >= 0;
    const size = Math.abs(change);
    const mass = `${number(liquid, 0)}\u00a0g`;
    const product = (m: string, t: number) => `${m} × 4,184 J/g·°C × ${degrees(t)}`;
    const first: Question = {
      question: up ? '¿Cuánto calor absorbió el agua?' : '¿Cuánto calor perdió el agua?',
      data: `${number(liquid, 0)} mL pesan ${mass}. De ${degrees(start)} a ${degrees(final)}. Calor específico: 4,184 J/g·°C.`,
      method: `${product(mass, size)} = ${joules(q)}`,
      options: [
        [joules(q)],
        [joules(liquid * size), 'Falta multiplicar por el calor específico del agua, 4,184.'],
        [joules(liquid * WATER * final), 'Se multiplica por el cambio de temperatura, no por la temperatura final.'],
        [joules(WATER * size), 'Falta multiplicar por la masa del agua.'],
      ],
    };
    if (task.id === 'metal') {
      const m = this.amount('zinc');
      const fall = round1(this.hotT! - final);
      return [
        first,
        {
          question: '¿Cuántos grados bajó el zinc?', data: `Zinc caliente: ${degrees(this.hotT!)}. Agua antes: ${degrees(start)}. Juntos: ${degrees(final)}.`,
          method: `${degrees(this.hotT!)} − ${degrees(final)} = ${degrees(fall)}`,
          options: [
            [degrees(fall)],
            [degrees(round1(this.hotT! - start)), 'El zinc no llegó a la temperatura inicial del agua: se quedó en la final.'],
            [degrees(size), 'Eso es lo que subió el agua.'],
          ],
        },
        {
          question: '¿Cuál es el calor específico del zinc?', data: `El zinc cedió ${joules(q)}. Masa: ${quantity('zinc', m)}. Bajó ${degrees(fall)}.`,
          method: `${joules(q)} ÷ (${quantity('zinc', m)} × ${degrees(fall)}) = ${specific(result!)}`,
          options: [
            [specific(result!)],
            [specific(q / (m * Math.max(size, 0.1))), 'Ese es el cambio del agua. Usa los grados que bajó el zinc.'],
            [specific(q / fall), 'Falta dividir entre la masa del zinc.'],
            [specific(q / m), 'Falta dividir entre los grados que bajó.'],
          ],
        },
      ];
    }
    const n = this.reacted;
    const moles: Question = salt ? {
      question: `¿Cuánta ${REAGENTS[salt].name.toLowerCase()} se disolvió?`, data: `${quantity(salt, this.amount(salt))} de NaCl. Masa molar: 58,44 g/mol.`,
      method: `${quantity(salt, this.amount(salt))} ÷ 58,44 g/mol × 1000 = ${mmol(n)}`,
      options: [
        [mmol(n)],
        [mmol(this.amount(salt) * G_MOL[salt]), 'La masa se divide entre la masa molar, no se multiplica.'],
        [mmol((G_MOL[salt] / this.amount(salt)) * 1000), 'La división está al revés.'],
      ],
    } : {
      question: '¿Cuánta agua se formó?', data: `${quantity('acido', this.amount('acido'))} de HCl y ${quantity('base', this.amount('base'))} de NaOH, ambos 0,8 M. Reaccionan 1 a 1.`,
      method: `Del menor volumen: ${number(Math.min(this.amount('acido'), this.amount('base')), 0)} mL × 0,8 M = ${mmol(n)}`,
      options: [
        [mmol(n)],
        [mmol(liquid * MOLAR), 'Un H⁺ y un OH⁻ forman una sola molécula de agua: no se suman.'],
        [mmol(Math.max(this.amount('acido'), this.amount('base')) * MOLAR), 'Ese es el que sobró. Limita el que se acaba primero.'],
        [mmol(Math.min(this.amount('acido'), this.amount('base')) / MOLAR), 'El volumen se multiplica por la molaridad, no se divide.'],
      ],
    };
    return [
      first, moles,
      {
        question: salt ? '¿Cuál es el ΔH de disolución?' : '¿Cuál es el ΔH de neutralización?',
        data: `${joules(q)} ${up ? 'que ganó' : 'que perdió'} el agua, con ${mmol(n)}. 1 J/mmol = 1 kJ/mol.`,
        method: `${up ? '−' : ''}${joules(q)} ÷ ${mmol(n)} = ${perMole(result!)}. El signo es ${up ? 'negativo porque liberó' : 'positivo porque absorbió'} calor`,
        options: [
          [perMole(result!)],
          [perMole(-result!), up ? 'El valor es correcto, pero si libera calor el signo es negativo.' : 'El valor es correcto, pero si absorbe calor el signo es positivo.'],
          [perMole((Math.sign(result!) * q) / 1000), 'Ese es el calor total en kJ. Falta dividirlo entre los moles.'],
        ],
      },
    ];
  }

  get slips(): HeatSlipId[] {
    if (!this.ready || this.mode === 'basico') return [];
    const slips: HeatSlipId[] = [];
    if (this.hotT !== null && this.hotT < WARM) slips.push('frio');
    if (!this.lidded) slips.push('tapa');
    if (this.stir < 1) slips.push('agitar');
    return slips;
  }
}
