import type { Mode } from './materials';
import { type Chemistry, type Gauge, number, percent, type Question, Routine } from './practice';

const ml = (n: number) => `${number(n, 1)}\u00a0mL`;
const cm = (n: number) => `${number(n, 1)}\u00a0cm`;
const round1 = (n: number) => Math.round(n * 10) / 10;
const HOLD = 'Mantenlo en su sitio hasta completar la barra.';

export type StillSlipId = 'sumergida' | 'borde' | 'pronto' | 'perlas' | 'agua' | 'tarde' | 'poco';
export const STILL_SLIPS: Record<StillSlipId, { short: string; text: string }> = {
  sumergida: { short: 'poner demasiado alcohol', text: 'El alcohol cubrió la línea de partida. Parte de la tinta se fue al líquido en vez de subir por el papel.' },
  borde: { short: 'sacar tarde el papel', text: 'El alcohol llegó al borde del papel y dejó de avanzar, pero los colores siguieron subiendo. El Rf sale más alto.' },
  pronto: { short: 'sacar el papel muy pronto', text: 'El alcohol avanzó poco y los colores casi no se separaron. Un error pequeño al medir cambia mucho el Rf.' },
  perlas: { short: 'hervir sin perlas', text: 'Sin perlas de ebullición el líquido hirvió a saltos, y parte pasó al destilado sin evaporarse.' },
  agua: { short: 'destilar sin agua fría', text: 'El refrigerante no tenía agua fría. Parte del vapor no se condensó y se perdió.' },
  tarde: { short: 'retirar tarde el mechero', text: 'El vapor pasó de 92 °C. A esa temperatura sale sobre todo agua, y el destilado se diluye.' },
  poco: { short: 'retirar pronto el mechero', text: 'Se recogió muy poco. Buena parte del alcohol quedó en el balón.' },
};

/** Lo común: avisos de ayuda y notas a la vista mientras se guarda. */
abstract class Separation<Tool extends string, Product extends string> extends Routine<Tool, Product> {
  protected work = 0;
  protected get basic(): boolean { return this.mode === 'basico'; }
  protected abstract next(): Tool;
  protected abstract get notes(): string;
  get reveal(): Tool | null {
    if (this.phase !== 'practica' || this.ready) return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.next();
  }
  override store(product: Product, slot: Product): boolean {
    const done = super.store(product, slot);
    if (done && !this.basic && this.phase === 'practica') this.message = this.notes;
    return done;
  }
}

// ---------- Cromatografía ----------

export type InkId = 'azul' | 'rojo' | 'amarillo';
export type InkToolId = 'plumon' | 'alcohol' | 'hoja' | 'agua' | 'bagueta' | 'embudo' | 'papel';
const INK_TOOLS: Record<InkToolId, string> = { plumon: 'Plumón negro', alcohol: 'Alcohol', hoja: 'Tira de papel', agua: 'Agua', bagueta: 'Bagueta', embudo: 'Embudo', papel: 'Papel absorbente' };
export const INK_RACK: InkToolId[] = ['plumon', 'alcohol', 'agua', 'bagueta', 'embudo', 'papel'];
export const inkName = (id: InkToolId) => INK_TOOLS[id];
/** Parte del camino del alcohol que recorre cada colorante. */
const TYPICAL: Record<InkId, number> = { azul: 0.3, rojo: 0.58, amarillo: 0.86 };
export const INKS: InkId[] = ['azul', 'rojo', 'amarillo'];
const INK_NAMES: Record<InkId, string> = { azul: 'Azul', rojo: 'Rojo', amarillo: 'Amarillo' };
export const inkSlots = (mode: Mode) => INKS.map((id, i) => ({ id, name: mode === 'basico' ? ['Subió\u00a0menos', 'En\u00a0medio', 'Subió\u00a0más'][i] : `Rf\u00a0${number(TYPICAL[id], 2)}` }));
/** Medidas de la tira, en cm desde abajo. */
export const STRIP = { length: 12, start: 2, stop: 10 };
/** Altura del alcohol en el vaso, en cm. */
export const DEPTH = { basic: 1, least: 0.5, most: 3 };
const RUN_S = 12;

export class InkRun extends Separation<InkToolId, InkId> {
  readonly item = 'tinta' as const;
  readonly rf: Record<InkId, number>;
  dotted = false;
  depth = 0;
  hung = false;
  out = false;
  private time = 0;
  /** Cuánto de más subieron los colores con el alcohol ya en el borde. */
  private drift = 0;
  /** Tinta que se fue al alcohol, de 0 a 1. */
  washed = 0;

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, INKS.map((id) => ({ id, name: INK_NAMES[id], hint: 'Fíjate a qué altura de la regla quedó.' })), random);
    const near = (id: InkId) => TYPICAL[id] + (random() - 0.5) * 0.04;
    this.rf = { azul: near('azul'), rojo: near('rojo'), amarillo: near('amarillo') };
  }
  get goals(): string[] { return ['Marca un punto de tinta', 'Pon alcohol en el vaso', 'Cuelga la tira en el vaso', 'Saca la tira a tiempo', 'Guarda cada color según cuánto subió']; }
  protected next(): InkToolId { return (['plumon', 'alcohol', 'hoja', 'hoja'] as const)[this.step] ?? 'hoja'; }

  /** Hasta dónde llegó el alcohol, en cm. */
  get front(): number { return this.hung || this.out ? Math.min(STRIP.length, this.depth + (STRIP.length - this.depth) * Math.sqrt(this.time / RUN_S)) : 0; }
  /** Cuánto avanzó el alcohol desde la línea de partida. */
  get run(): number { return Math.max(0, this.front - STRIP.start); }
  /** Cuánto subió un color desde la línea de partida. */
  rise(id: InkId): number { return Math.min(STRIP.length - STRIP.start, this.rf[id] * this.run * (1 + this.drift)); }
  measured(id: InkId): number { return round1(this.rise(id)) / round1(this.run); }

  /** Cambia cuando el aviso debe cambiar aunque nadie toque nada. */
  get stage(): boolean { return this.hung && this.front >= STRIP.stop; }
  get ready(): boolean { return !this.active && this.out; }
  get products(): InkId[] { return this.ready ? INKS : []; }
  canGrab(_tool: InkToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }

  protected problem(tool: InkToolId): string | null {
    const late = this.hung ? 'La tira ya está en el alcohol.' : null;
    switch (tool) {
      case 'plumon': return late ?? (this.dotted ? 'El punto ya está marcado.' : null);
      case 'alcohol': return late ?? (this.basic && !this.dotted ? 'Primero marca el punto de tinta.' : this.depth >= (this.basic ? DEPTH.basic : DEPTH.most) ? 'El vaso ya tiene suficiente alcohol.' : null);
      case 'hoja':
        if (this.hung) return this.front < (this.basic ? STRIP.stop : 3.5) ? 'El alcohol todavía está subiendo. Espera un poco.' : null;
        return !this.dotted ? 'La tira no tiene tinta. Primero marca el punto.' : this.depth < DEPTH.least ? 'El vaso no tiene alcohol.' : null;
      case 'agua': return 'Esta tinta es permanente: el agua no la mueve.';
      case 'bagueta': return 'Si agitas, el alcohol salpica el papel. Hay que dejarlo quieto.';
      case 'embudo': return 'El alcohol cae bien sin embudo.';
      case 'papel': return 'Ese papel absorbe muy rápido. Usa la tira que está sobre la mesa.';
    }
  }
  protected get pending(): { tool: InkToolId; text: string } | null { return this.depth > 0 && this.depth < (this.basic ? DEPTH.basic : DEPTH.least) ? { tool: 'alcohol', text: 'Falta alcohol: la punta de la tira tiene que mojarse.' } : null; }

  override begin(tool: InkToolId): boolean {
    if (tool === 'hoja' && this.hung && !this.active && this.problem(tool)) {
      // Apurarse no es un error: solo falta esperar.
      this.refused = true;
      this.message = this.problem(tool)!;
      return false;
    }
    if (!super.begin(tool)) return false;
    this.work = 0;
    if (tool === 'hoja') this.conclude(tool);
    return true;
  }
  tick(dt: number): void {
    if (this.hung) {
      // En básico el alcohol se detiene en la línea de arriba hasta que se saca la tira.
      if (!this.basic || this.front < STRIP.stop) this.time += dt;
      if (this.time > RUN_S) this.drift = Math.min(0.3, this.drift + 0.035 * dt);
      if (this.depth >= STRIP.start) this.washed = Math.min(0.75, this.washed + 0.2 * dt);
    }
    const { active } = this;
    if (!active || this.paused) return;
    if (active === 'alcohol') this.depth = Math.min(this.basic ? DEPTH.basic : DEPTH.most, this.depth + 0.7 * dt);
    else this.work = Math.min(1, this.work + dt / 0.9);
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean { return this.active === 'alcohol' ? this.depth >= (this.basic ? DEPTH.basic : DEPTH.most) : this.active !== null && this.work >= 1; }
  get gauge(): Gauge | null {
    if (!this.active) return null;
    if (this.active !== 'alcohol') return { text: 'Marcando', value: this.work, state: 'curso' };
    return { text: `Alcohol: ${cm(this.depth)} de alto`, value: this.depth / (this.basic ? DEPTH.basic : DEPTH.most), state: this.depth >= STRIP.start ? 'exceso' : this.depth >= (this.basic ? DEPTH.basic : DEPTH.least) ? 'listo' : 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || (tool === 'alcohol' && !this.basic && this.depth >= DEPTH.least)) return this.conclude(tool);
    this.active = null;
    this.message = this.pending?.text ?? HOLD;
  }
  private conclude(tool: InkToolId): void {
    this.active = null;
    this.paused = false;
    if (tool === 'plumon') {
      this.dotted = true;
      this.used.push('Punto de tinta a 2,0 cm');
      this.message = 'El punto quedó en la línea de partida, a 2,0 cm.';
    } else if (tool === 'alcohol') {
      this.depth = round1(this.depth);
      this.used.push(`Alcohol: ${cm(this.depth)} de alto`);
      this.message = `El alcohol llega a ${cm(this.depth)}.`;
    } else if (!this.hung) {
      this.hung = true;
      this.used.push('Tira colgada en el vaso');
      this.message = 'El alcohol sube por el papel y arrastra la tinta.';
    } else {
      this.hung = false;
      this.out = true;
      this.used.push(`Tira retirada: el alcohol llegó a ${cm(this.front)}`);
      this.message = this.notes;
    }
  }
  protected get notes(): string { return this.basic ? 'La tinta negra era una mezcla de tres colores.' : `Alcohol: ${cm(this.front)}. Desde la línea: ${INKS.map((id) => `${INK_NAMES[id].toLowerCase()} ${cm(round1(this.rise(id)))}`).join(', ')}.`; }
  get slips(): StillSlipId[] {
    if (!this.out) return [];
    return [...(this.depth >= STRIP.start ? ['sumergida' as const] : []), ...(this.time > RUN_S ? ['borde' as const] : this.front < 7 ? ['pronto' as const] : [])];
  }
  get chemistry(): Chemistry { return { now: false, note: 'No hay reacción: los colores ya estaban en la tinta. El que se pega menos al papel y se disuelve mejor en alcohol sube más. Rf = lo que subió el color ÷ lo que avanzó el alcohol.' }; }

  get result(): number | null { return this.out ? this.measured('amarillo') : null; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return [
      { name: 'Altura del alcohol en el vaso', value: this.depth ? cm(this.depth) : 'Sin medir', bad: this.depth >= STRIP.start },
      { name: 'Avance del alcohol desde la línea', value: this.out ? cm(this.run) : 'Sin medir', bad: this.slips.some((s) => s !== 'sumergida') },
      ...INKS.map((id) => ({ name: `${INK_NAMES[id]}: avance y Rf (típico: ${number(TYPICAL[id], 2)})`, value: this.out ? `${cm(this.rise(id))} y ${number(this.measured(id), 2)}` : 'Sin medir' })),
    ];
  }
  protected questions(): Question[] {
    if (this.basic) {
      return [{
        question: '¿De dónde salieron los colores?', data: 'La tinta se veía negra.',
        method: 'El negro era una mezcla: el alcohol solo los separó',
        options: [['Estaban en la tinta'], ['Del alcohol', 'El alcohol no tiene color.'], ['Del papel', 'El papel es blanco.']],
      }, {
        question: '¿Por qué el punto no toca el alcohol?', data: 'La línea está a 2 cm y el alcohol a 1 cm.',
        method: 'Si lo toca, la tinta se disuelve en el vaso en vez de subir',
        options: [['Se iría al vaso'], ['Se secaría', 'Al contrario: se mojaría.'], ['Se pondría azul', 'El color no cambia: se disuelve.']],
      }];
    }
    const [front, run, rise] = [round1(this.front), round1(this.run), round1(this.rise('amarillo'))];
    const two = (n: number) => number(n, 2);
    return [{
      question: '¿Cuánto avanzó el alcohol?', data: `La línea de partida está a 2,0 cm. El alcohol llegó a ${cm(front)}.`,
      method: `${number(front, 1)} − 2,0 = ${cm(run)}`,
      options: [[cm(run)], [cm(front), 'Se mide desde la línea de partida, no desde el borde.'], [cm(front + 2), 'Los 2,0 cm se restan.']],
    }, {
      question: '¿Cuál es el Rf del amarillo?', data: `Subió ${cm(rise)} y el alcohol avanzó ${cm(run)}.`,
      method: `${number(rise, 1)} ÷ ${number(run, 1)} = ${two(rise / run)}`,
      options: [[two(rise / run)], [two(run / rise), 'Está al revés: el Rf nunca pasa de 1.'], [two(rise / front), 'El avance del alcohol se cuenta desde la línea de partida.'], [two(rise / 20), 'Se divide entre lo que avanzó el alcohol.']],
    }, {
      question: '¿Qué color se pega más al papel?', data: 'El papel retiene y el alcohol arrastra.',
      method: 'El azul es el que menos subió: el papel lo retiene más',
      options: [['El azul'], ['El amarillo', 'Fue el que más subió: casi no se pega.'], ['Los tres igual', 'Entonces habrían subido lo mismo.']],
    }];
  }
}

// ---------- Leche ----------

export type MilkToolId = 'vinagre' | 'bagueta' | 'vaso' | 'agua' | 'papel' | 'luna';
export type MilkProduct = 'cuajada' | 'suero';
const MILK: Record<MilkToolId, string> = { vinagre: 'Vinagre', bagueta: 'Bagueta', vaso: 'Vaso con leche', agua: 'Agua', papel: 'Papel absorbente', luna: 'Luna de reloj' };
export const MILK_RACK: MilkToolId[] = ['bagueta', 'vinagre', 'agua', 'papel', 'luna'];
export const MILK_SLOTS: { id: MilkProduct; name: string }[] = [{ id: 'cuajada', name: 'Sólido' }, { id: 'suero', name: 'Líquido' }];
export const milkName = (id: MilkToolId) => MILK[id];
export const VINEGAR_ML = 5;

/** La leche se corta con vinagre y se filtra. */
export class MilkRun extends Separation<MilkToolId, MilkProduct> {
  readonly item = 'leche' as const;
  vinegar = 0;
  stir = 0;
  filter = 0;
  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [{ id: 'cuajada', name: 'Cuajada', hint: 'Mira si conserva su forma o si fluye.' }, { id: 'suero', name: 'Suero', hint: 'Mira si conserva su forma o si fluye.' }], random);
  }
  get goals(): string[] { return ['Agrega vinagre a la leche tibia', 'Mezcla con la bagueta', 'Filtra la leche cortada', 'Guarda el sólido y el líquido']; }
  protected next(): MilkToolId { return (['vinagre', 'bagueta', 'vaso'] as const)[this.step] ?? 'vaso'; }
  get ready(): boolean { return !this.active && this.filter >= 1; }
  get products(): MilkProduct[] { return this.ready ? ['cuajada', 'suero'] : []; }
  canGrab(_tool: MilkToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  protected problem(tool: MilkToolId): string | null {
    switch (tool) {
      case 'vinagre': return this.vinegar >= VINEGAR_ML ? 'Ya tiene suficiente vinagre.' : null;
      case 'bagueta': return this.vinegar < VINEGAR_ML ? 'Primero agrega el vinagre.' : this.stir >= 1 ? 'Ya está bien mezclado.' : null;
      case 'vaso': return this.vinegar < VINEGAR_ML ? 'La leche todavía pasa entera por el filtro. Primero agrega el vinagre.' : this.stir < 1 ? 'Falta mezclar, para que se junten los grumos.' : null;
      case 'agua': return 'El agua solo la diluye: no la corta.';
      case 'papel': return 'El filtro ya está en el embudo.';
      case 'luna': return 'La usarás para el sólido, al final.';
    }
  }
  protected get pending(): { tool: MilkToolId; text: string } | null {
    if (this.vinegar > 0 && this.vinegar < VINEGAR_ML) return { tool: 'vinagre', text: 'Falta vinagre.' };
    return this.stir > 0 && this.stir < 1 ? { tool: 'bagueta', text: 'Falta mezclar.' } : this.filter > 0 && this.filter < 1 ? { tool: 'vaso', text: 'Falta filtrar el resto.' } : null;
  }
  protected get notes(): string { return ''; }
  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (!active || this.paused) return;
    if (active === 'vinagre') this.vinegar = Math.min(VINEGAR_ML, this.vinegar + 2.6 * dt);
    else if (active === 'bagueta') this.stir = Math.min(1, this.stir + motion * 0.22);
    else this.filter = Math.min(1, this.filter + dt / 3);
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean { return this.active === 'vinagre' ? this.vinegar >= VINEGAR_ML : this.active === 'bagueta' ? this.stir >= 1 : this.active !== null && this.filter >= 1; }
  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const state = this.enough ? 'listo' : 'curso';
    return active === 'vinagre' ? { text: `Vinagre: ${ml(this.vinegar)}`, value: this.vinegar / VINEGAR_ML, state } : { text: active === 'bagueta' ? 'Mezclando' : 'Filtrando', value: active === 'bagueta' ? this.stir : this.filter, state };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude(tool);
    this.active = null;
    this.message = tool === 'bagueta' ? 'Mueve la bagueta dentro del vaso, sin soltarla.' : this.pending?.text ?? HOLD;
  }
  private conclude(tool: MilkToolId): void {
    this.active = null;
    this.paused = false;
    this.used.push(tool === 'vinagre' ? 'Vinagre: 5,0 mL' : tool === 'bagueta' ? 'Mezcla con la bagueta' : 'Leche cortada filtrada');
    this.message = tool === 'vinagre' ? 'Empiezan a formarse grumos.' : tool === 'bagueta' ? 'La leche se cortó: hay grumos blancos en un líquido amarillento.' : 'Los grumos quedaron en el papel y el líquido pasó.';
  }
  get chemistry(): Chemistry { return { now: this.vinegar > 0 && this.stir < 1, note: 'El ácido del vinagre hace que las proteínas de la leche, sobre todo la caseína, se junten en grumos. Así el papel puede retenerlas.' }; }
  get slips(): StillSlipId[] { return []; }
  protected questions(): Question[] {
    return [{
      question: '¿Para qué sirvió el vinagre?', data: 'Antes, la leche pasaba entera por el papel.',
      method: 'Su ácido junta las proteínas en grumos, y esos sí quedan en el papel',
      options: [['Para formar grumos'], ['Para dar sabor', 'Cambia el sabor, pero no se usó por eso.'], ['Para enfriarla', 'La leche estaba tibia, y eso ayuda.']],
    }, {
      question: '¿Qué separa un filtro?', data: 'Los grumos quedaron arriba y el suero abajo.',
      method: 'El papel retiene lo que es más grande que sus poros',
      options: [['Sólidos de líquidos'], ['Cualquier mezcla', 'La sal disuelta pasa por el papel.'], ['Dos líquidos mezclados', 'Los dos pasarían. Para eso se destila.']],
    }];
  }
}

// ---------- Destilación ----------

export type StillToolId = 'perlas' | 'mechero' | 'llave' | 'agua' | 'bagueta' | 'embudo' | 'papel';
export type StillProduct = 'destilado' | 'residuo';
const STILL: Record<StillToolId, string> = { perlas: 'Perlas de ebullición', mechero: 'Mechero', llave: 'Agua fría', agua: 'Agua', bagueta: 'Bagueta', embudo: 'Embudo', papel: 'Papel absorbente' };
export const STILL_RACK: StillToolId[] = ['perlas', 'mechero', 'agua', 'bagueta', 'embudo', 'papel'];
export const STILL_SLOTS: { id: StillProduct; name: string }[] = [{ id: 'destilado', name: 'Más\u00a0alcohol' }, { id: 'residuo', name: 'Más\u00a0agua' }];
export const stillName = (id: StillToolId) => STILL[id];
/** mL de mezcla, y su parte de alcohol. */
export const LOAD = { total: 60, alcohol: 0.4 };
/** mL que se recogen en básico, y lo mínimo que debe quedar en el balón. */
const GOAL_ML = 25;
const LEFT_ML = 14;
const LEAST_ML = 5;
const MOLAR_ML = { alcohol: 58.5, agua: 18 };
/** Equilibrio alcohol-agua a 1 atm: fracción molar en el líquido, en el vapor, y temperatura de ebullición. */
const BOIL: [number, number, number][] = [[0, 0, 100], [0.019, 0.17, 95.5], [0.0721, 0.3891, 89], [0.0966, 0.4375, 86.7], [0.1238, 0.4704, 85.3], [0.1661, 0.5089, 84.1], [0.2337, 0.5445, 82.7], [0.3273, 0.5826, 81.5], [0.3965, 0.6122, 80.7], [0.5198, 0.6599, 79.7], [0.6763, 0.7385, 78.7], [0.8943, 0.8943, 78.2], [1, 1, 78.4]];
export function boil(x: number): { vapor: number; temperature: number } {
  const i = Math.max(1, BOIL.findIndex(([liquid]) => liquid >= x));
  const [a, b] = [BOIL[i - 1], BOIL[i]];
  const k = (x - a[0]) / (b[0] - a[0]);
  return { vapor: a[1] + k * (b[1] - a[1]), temperature: a[2] + k * (b[2] - a[2]) };
}
const ROOM = 22;
const HOT = 92;

/** Destilación simple de alcohol y agua con colorante. */
export class StillRun extends Separation<StillToolId, StillProduct> {
  readonly item = 'alcohol' as const;
  /** mL de cada líquido en el balón y en la probeta. */
  readonly pot = { alcohol: LOAD.total * LOAD.alcohol, agua: LOAD.total * (1 - LOAD.alcohol) };
  readonly got = { alcohol: 0, agua: 0 };
  lost = 0;
  beads = false;
  cold = false;
  /** Calor del balón, de 0 a 1; desde 1 hierve. */
  heat = 0;
  /** Mezcla que saltó al destilado, en mL. */
  splash = 0;
  /** Temperatura más alta del vapor mientras se recogía. */
  peak = 0;
  private bump = 0;

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [{ id: 'destilado', name: 'Destilado', hint: 'El alcohol hierve antes que el agua: sale primero.' }, { id: 'residuo', name: 'Balón', hint: 'El alcohol hierve antes que el agua: sale primero.' }], random);
  }
  get goals(): string[] { return ['Echa las perlas de ebullición', 'Abre el agua fría', 'Calienta con el mechero', 'Guarda cada líquido']; }
  protected next(): StillToolId { return (['perlas', 'llave', 'mechero'] as const)[this.step] ?? 'mechero'; }

  private share({ alcohol, agua }: { alcohol: number; agua: number }): number { return alcohol / MOLAR_ML.alcohol / (alcohol / MOLAR_ML.alcohol + agua / MOLAR_ML.agua); }
  get left(): number { return this.pot.alcohol + this.pot.agua; }
  get collected(): number { return this.got.alcohol + this.got.agua; }
  /** Parte de alcohol en el destilado, en volumen. */
  get purity(): number { return this.collected > 0 ? this.got.alcohol / this.collected : 0; }
  get temperature(): number { return ROOM + (boil(this.share(this.pot)).temperature - ROOM) * Math.min(1, this.heat); }
  get boiling(): boolean { return this.active === 'mechero' && !this.paused && this.heat >= 1; }
  /** Cambia cuando el aviso debe cambiar aunque nadie toque nada. */
  get stage(): boolean { return this.boiling; }
  /** Salta líquido del balón. */
  get jumping(): boolean { return this.boiling && !this.beads && this.bump > 0.72; }

  get ready(): boolean { return !this.active && this.collected >= (this.basic ? GOAL_ML - 0.01 : LEAST_ML); }
  get products(): StillProduct[] { return this.ready ? ['destilado', 'residuo'] : []; }
  canGrab(tool: StillToolId): boolean {
    if (this.phase !== 'practica') return false;
    if (this.active) return this.active === tool && tool === 'mechero';
    // En avanzado se puede seguir destilando mientras no se guarde nada.
    return !this.ready || (!this.basic && !this.stored.size);
  }
  protected problem(tool: StillToolId): string | null {
    switch (tool) {
      case 'perlas': return this.beads ? 'Las perlas ya están en el balón.' : this.heat > 0.4 ? 'El balón está caliente: si las echas ahora, el líquido salta. Van antes de calentar.' : null;
      case 'llave': return this.cold ? 'El agua fría ya está corriendo.' : this.basic && !this.beads ? 'Primero echa las perlas en el balón.' : null;
      case 'mechero':
        if (this.basic && !this.beads) return 'Primero echa las perlas: evitan que el líquido salte.';
        if (this.basic && !this.cold) return 'Primero abre el agua fría: sin ella el vapor se escapa.';
        return this.left <= LEFT_ML ? 'Queda muy poco en el balón. Si se seca, se puede romper.' : null;
      case 'agua': return 'El balón ya tiene 60 mL de mezcla.';
      case 'bagueta': return 'El equipo está cerrado: no se agita.';
      case 'embudo': return 'El balón ya está cargado.';
      case 'papel': return 'El alcohol y el agua pasan juntos por el papel: no se separan así.';
    }
  }
  protected get pending(): null { return null; }

  override begin(tool: StillToolId): boolean {
    if (!super.begin(tool)) return false;
    if (tool !== 'mechero') this.conclude(tool);
    return true;
  }
  tick(dt: number): void {
    const heating = this.active === 'mechero' && !this.paused;
    if (!heating) { this.heat = Math.max(0, this.heat - dt / 9); return; }
    if (this.heat < 1) { this.heat = Math.min(1, this.heat + dt / 3.2); return; }
    const { vapor, temperature } = boil(this.share(this.pot));
    this.peak = Math.max(this.peak, temperature);
    // mL de vapor condensado en este instante, repartidos según el equilibrio.
    const volume = 2.6 * dt;
    const size = vapor * MOLAR_ML.alcohol + (1 - vapor) * MOLAR_ML.agua;
    const out = { alcohol: Math.min(this.pot.alcohol, (volume * vapor * MOLAR_ML.alcohol) / size), agua: (volume * (1 - vapor) * MOLAR_ML.agua) / size };
    const kept = this.cold ? 1 : 0.35;
    for (const k of ['alcohol', 'agua'] as const) {
      this.pot[k] -= out[k];
      this.got[k] += out[k] * kept;
      this.lost += out[k] * (1 - kept);
    }
    this.bump = (this.bump + dt / 1.6) % 1;
    if (this.jumping) {
      const part = (1.9 * dt) / this.left;
      for (const k of ['alcohol', 'agua'] as const) {
        const moved = this.pot[k] * part;
        this.pot[k] -= moved;
        this.got[k] += moved;
        this.splash += moved;
      }
    }
    if (this.enough) this.conclude('mechero');
  }
  get enough(): boolean { return this.active === 'mechero' && (this.basic ? this.collected >= GOAL_ML : this.left <= LEFT_ML); }
  get gauge(): Gauge | null {
    if (this.active !== 'mechero') return null;
    if (this.heat < 1) return { text: 'Calentando', value: this.heat, state: 'curso' };
    return this.basic ? { text: `Destilado: ${ml(this.collected)}`, value: this.collected / GOAL_ML, state: 'curso' }
      : { text: `Destilado: ${ml(this.collected)}`, value: this.collected / 46, state: this.temperature > HOT ? 'exceso' : this.collected >= 12 ? 'listo' : 'curso' };
  }
  end(): void { if (this.active === 'mechero') this.conclude('mechero'); }

  private conclude(tool: StillToolId): void {
    const dry = this.enough && !this.basic;
    const paused = this.active;
    this.active = null;
    this.paused = false;
    if (tool === 'perlas') {
      this.beads = true;
      this.used.push('Perlas de ebullición');
      this.message = 'Las perlas están en el fondo. Harán que hierva parejo.';
    } else if (tool === 'llave') {
      this.cold = true;
      this.used.push('Agua fría abierta');
      this.message = 'El agua fría rodea el tubo. Ahí el vapor volverá a ser líquido.';
    } else if (paused && this.collected < LEAST_ML) this.message = this.collected ? `Solo hay ${ml(this.collected)}. Falta destilar.` : 'Todavía no sale nada. Vuelve a poner el mechero.';
    else if (this.basic && this.collected < GOAL_ML - 0.01) this.message = `Hay ${ml(this.collected)}. Faltan algunos mL: vuelve a poner el mechero.`;
    else {
      this.used.push(`Destilado: ${ml(this.collected)}, hasta ${number(this.peak, 0)} °C`);
      this.message = `${dry ? 'El mechero se retiró para que el balón no quede seco. ' : ''}${this.notes}`;
    }
  }
  protected get notes(): string { return this.basic ? 'El destilado salió sin color.' : `Hay ${ml(this.collected)} de destilado. El alcoholímetro marca ${percent(this.purity)}.`; }

  get slips(): StillSlipId[] {
    if (this.collected < LEAST_ML) return [];
    return [...(this.beads ? [] : ['perlas' as const]), ...(this.lost > 1 ? ['agua' as const] : []), ...(this.peak > HOT ? ['tarde' as const] : this.collected + this.lost < 12 ? ['poco' as const] : [])];
  }
  get chemistry(): Chemistry { return { now: false, note: 'No hay reacción: el alcohol hierve a 78 °C y el agua a 100 °C. El vapor de la mezcla lleva más alcohol que el líquido, y al enfriarse vuelve a ser líquido. Una sola destilación no da alcohol puro.' }; }

  get result(): number | null { return this.collected >= LEAST_ML ? this.purity : null; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    const done = this.collected > 0;
    return [
      { name: 'Mezcla inicial', value: '60,0 mL, con 40 % de alcohol' },
      { name: 'Temperatura más alta del vapor', value: done ? `${number(this.peak, 1)} °C` : 'Sin medir', bad: this.peak > HOT },
      { name: 'Destilado', value: done ? ml(this.collected) : 'Sin medir', bad: this.slips.includes('poco') },
      { name: 'Alcohol en el destilado', value: done ? percent(this.purity) : 'Sin medir', bad: this.splash > 0.5 },
      { name: 'Vapor que se perdió', value: ml(this.lost), bad: this.lost > 1 },
    ];
  }
  protected questions(): Question[] {
    if (this.basic) {
      return [{
        question: '¿Por qué salió primero el alcohol?', data: 'Alcohol: hierve a 78 °C. Agua: a 100 °C.',
        method: 'Hierve a menor temperatura, y el vapor lleva más alcohol',
        options: [['Hierve antes'], ['Pesa menos', 'Lo que importa es a qué temperatura hierve.'], ['Tiene color', 'El alcohol no tiene color.']],
      }, {
        question: '¿Dónde quedó el colorante?', data: 'El destilado salió transparente.',
        method: 'El colorante no se evapora: se queda en el balón',
        options: [['En el balón'], ['Se quemó', 'El líquido del balón sigue rojo.'], ['En el agua fría', 'Esa agua corre por fuera: no toca la mezcla.']],
      }];
    }
    const start = LOAD.total * LOAD.alcohol;
    const volume = round1(this.collected);
    const pure = Math.round(this.purity * 1000) / 1000;
    const got = round1(volume * pure);
    return [{
      question: '¿Cuánto alcohol había al empezar?', data: '60,0 mL de mezcla con 40 % de alcohol en volumen.',
      method: `60,0 × 0,40 = ${ml(start)}`,
      options: [[ml(start)], [ml(LOAD.total - start), 'Eso es el agua.'], [ml(40), 'El 40 es el porcentaje, no los mL.']],
    }, {
      question: '¿Cuánto alcohol recuperaste?', data: `Hay ${ml(volume)} de destilado con ${percent(pure)} de alcohol.`,
      method: `${number(volume, 1)} × ${number(pure, 3)} = ${ml(got)}`,
      options: [[ml(got)], [ml(volume), 'Una parte del destilado es agua.'], [ml(volume - got), 'Eso es el agua del destilado.'], [ml(got / 2), 'Multiplica el volumen por el porcentaje.']],
    }, {
      question: '¿Qué parte del alcohol recuperaste?', data: `Había ${ml(start)} y recuperaste ${ml(got)}.`,
      method: `${number(got, 1)} ÷ ${number(start, 1)} × 100 = ${percent(got / start)}`,
      options: [[percent(got / start)], [percent(got / LOAD.total), 'Compara con el alcohol inicial, no con toda la mezcla.'], [percent(1 - got / start), 'Esa es la parte que no recuperaste.'], [percent(volume / LOAD.total), 'Compara alcohol con alcohol.']],
    }];
  }
}
