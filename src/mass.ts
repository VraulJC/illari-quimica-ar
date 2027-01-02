import type { Mode } from './materials';
import { type Chemistry, type Gauge, grams, mmol, number, type Question, round2, Routine } from './practice';

export type FateId = 'menos' | 'igual' | 'mas';
export const FATES: { id: FateId; name: string }[] = [{ id: 'menos', name: 'Pesa\u00a0menos' }, { id: 'igual', name: 'Pesa\u00a0igual' }, { id: 'mas', name: 'Pesa\u00a0más' }];
const outcomes = (name: string) => FATES.map(({ id }) => ({ id, name, hint: 'Compara las masas que anotaste en el cuaderno.' }));

export type MassSlipId = 'tapa' | 'abierta' | 'prisa' | 'apretada' | 'caliente';
export const MASS_SLIPS: Record<MassSlipId, { short: string; text: string }> = {
  tapa: { short: 'anotar la primera masa sin la tapa', text: 'La primera masa se anotó sin la tapa. Después la tapa también se pesó, y parece que la masa aumentó.' },
  abierta: { short: 'mezclar sin la tapa', text: 'Se mezcló con la botella abierta. El gas salió desde el principio y no se pudo comprobar que cerrada pesa igual.' },
  prisa: { short: 'anotar antes de tiempo', text: 'Se anotó la masa mientras todavía salía gas. El número seguía cambiando.' },
  apretada: { short: 'quemar la lana apretada', text: 'La lana estaba apretada. El aire casi no entró y ardió solo una parte.' },
  caliente: { short: 'pesar en caliente', text: 'Se pesó caliente. El aire tibio que sube empuja el plato y la balanza marca de menos.' },
};

const HOLD = 'Mantenlo en su sitio hasta completar la barra.';
/** Lo escrito en el cuaderno. */
export interface Line { name: string; mass: number | null }

/** Lo común: una balanza que no se vacía y un cuaderno donde se anota lo que marca. */
abstract class Ledger<Tool extends string> extends Routine<Tool, FateId> {
  protected work = 0;
  protected readonly slipped = new Set<MassSlipId>();

  constructor(mode: Mode, name: string, random: () => number) { super(mode, outcomes(name), random); }

  protected get basic(): boolean { return this.mode === 'basico'; }
  get slips(): MassSlipId[] { return [...this.slipped]; }
  /** Lo que marca la balanza. */
  abstract get scale(): number;
  abstract get lines(): Line[];
  /** Cómo quedó la masa al final. */
  abstract get fate(): FateId;
  protected abstract next(): Tool;
  get products(): FateId[] { return this.ready ? [this.fate] : []; }
  protected get notes(): string { return this.lines.filter((l) => l.mass !== null).map((l) => `${l.name}: ${grams(l.mass!)}.`).join(' '); }

  get reveal(): Tool | null {
    if (this.phase !== 'practica' || this.ready) return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.next();
  }
  /** En avanzado las masas siguen a la vista mientras se guarda. */
  override store(product: FateId, slot: FateId): boolean {
    const done = super.store(product, slot);
    if (done && !this.basic && this.phase === 'practica') this.message = this.notes;
    return done;
  }
}

// ---------- La botella ----------

export type BottleId = 'azucar' | 'abierto' | 'cerrado' | 'gas';
export type BottleToolId = 'caco3' | 'agua' | 'tubo' | 'tapa' | 'bagueta' | 'embudo' | 'papel' | 'botella' | 'cuaderno';
const NAMES: Record<BottleToolId, string> = { caco3: 'Carbonato de calcio', agua: 'Agua', tubo: 'Tubo con HCl', tapa: 'Tapa', bagueta: 'Bagueta', embudo: 'Embudo', papel: 'Papel absorbente', botella: 'Botella', cuaderno: 'Cuaderno' };
export const bottlePlate = (item: BottleId, id: BottleToolId) => (id === 'tubo' && item === 'azucar' ? 'Tubo con azúcar' : NAMES[id]);
export const bottleToolName = (item: BottleId) => (id: BottleToolId) => (id === 'caco3' ? 'CaCO₃' : bottlePlate(item, id));
export const bottleRack = (item: BottleId): BottleToolId[] => (item === 'azucar' ? ['agua', 'tubo', 'bagueta', 'embudo', 'papel']
  : item === 'abierto' ? ['caco3', 'tubo', 'agua', 'bagueta', 'embudo', 'papel'] : ['caco3', 'tubo', 'tapa', 'agua', 'bagueta', 'embudo']);

/** Gramos de CaCO₃ que se pueden poner, y los que se usan en básico. */
export const SOLID = { least: 0.5, most: 1.5, basic: 0.8, rate: 0.45 };
export const WATER_ML = 50;
const SUGAR = 5;
const MOLAR = { caco3: 100, co2: 44 };
/** mmol de HCl en el tubo: 10 mL de solución 2 M. */
export const ACID_MMOL = 20;
const WEIGHT = { acid: 10.3, tube: 6.2, cap: 2.6 };
/** Segundos que dura el burbujeo, y que tarda en salir el gas al abrir. */
const FIZZ = 4;
const ESCAPE = 1.6;

/** CO₂ que puede formarse, en gramos: se acaba el CaCO₃ o se acaba el HCl. */
export const gasOf = (solid: number) => (Math.min((solid / MOLAR.caco3) * 1000, ACID_MMOL / 2) * MOLAR.co2) / 1000;

/** Una botella sobre la balanza: se pesa, se mezcla sin sacar nada y se vuelve a pesar. */
export class BottleRun extends Ledger<BottleToolId> {
  readonly empty: number;
  solid = 0;
  water = 0;
  tube = false;
  cap: 'estante' | 'puesta' | 'plato' = 'estante';
  mixed = false;
  /** Avance de la reacción, o de la disolución. */
  extent = 0;
  /** Gramos de CO₂ que ya salieron de la botella. */
  lost = 0;
  before: number | null = null;
  closed: number | null = null;
  after: number | null = null;
  /** Se mezcló con la tapa puesta. */
  sealed = false;

  constructor(readonly item: BottleId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, 'Botella', random);
    this.empty = round2(24 + random() * 3);
  }

  get goals(): string[] {
    if (this.item === 'azucar') return ['Pon agua en la botella', 'Mete el tubo con azúcar', 'Anota la masa', 'Inclina la botella para mezclar', 'Anota la masa otra vez', 'Guárdala según su masa'];
    return ['Pon CaCO₃ en la botella', 'Mete el tubo con HCl', ...(this.item === 'cerrado' ? ['Ponle la tapa'] : []), 'Anota la masa', 'Inclina la botella para mezclar', 'Anota la masa otra vez', 'Guárdala según su masa'];
  }
  protected next(): BottleToolId {
    return ([this.item === 'azucar' ? 'agua' : 'caco3', 'tubo', ...(this.item === 'cerrado' ? ['tapa'] : []), 'cuaderno', 'botella', 'cuaderno'] as BottleToolId[])[this.step] ?? 'cuaderno';
  }

  private get sugar(): boolean { return this.item === 'azucar'; }
  /** CO₂ formado hasta ahora. */
  get gas(): number { return this.sugar || !this.mixed ? 0 : gasOf(this.solid) * this.extent; }
  /** Sale gas, o todavía se disuelve el azúcar. */
  get busy(): boolean { return this.mixed && (this.extent < 1 || (this.cap !== 'puesta' && !this.sugar && this.gas - this.lost > 0.003)); }
  get scale(): number {
    const cap = this.cap === 'estante' ? 0 : WEIGHT.cap;
    // Mientras se inclina en la mano, en el plato solo queda lo demás.
    if (this.active === 'botella') return this.cap === 'plato' ? cap : 0;
    return round2(this.empty + this.solid + this.water + (this.tube ? WEIGHT.tube + (this.sugar ? SUGAR : WEIGHT.acid) : 0) + cap - this.lost);
  }
  get lines(): Line[] {
    return this.item === 'gas'
      ? [{ name: 'Antes', mass: this.before }, { name: 'Cerrada', mass: this.closed }, { name: 'Abierta', mass: this.after }]
      : [{ name: 'Antes', mass: this.before }, { name: 'Después', mass: this.item === 'cerrado' ? this.closed : this.after }];
  }
  get fate(): FateId { return this.item === 'azucar' || this.item === 'cerrado' ? 'igual' : 'menos'; }
  get ready(): boolean { return !this.active && (this.item === 'cerrado' ? this.closed : this.after) !== null; }

  canGrab(tool: BottleToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    if (tool === 'tubo') return !this.tube;
    if (tool === 'tapa') return this.cap === 'estante' || !this.basic;
    return tool !== 'botella' || (!this.mixed && this.tube);
  }

  protected problem(tool: BottleToolId): string | null {
    const filled = this.sugar ? this.water >= WATER_ML : this.solid >= SOLID.least;
    const mixed = this.mixed ? 'Ya se mezcló todo. Ahora solo se pesa.' : null;
    switch (tool) {
      case 'caco3':
        if (this.cap === 'puesta') return 'La botella está tapada.';
        return mixed ?? (this.solid >= (this.basic ? SOLID.basic : SOLID.most) ? 'Ya hay suficiente CaCO₃.' : this.before !== null ? 'Ya anotaste la masa: no agregues nada más.' : null);
      case 'agua':
        if (!this.sugar) return 'El HCl ya viene disuelto en agua. No hace falta más.';
        return mixed ?? (this.water >= WATER_ML ? 'Ya tiene sus 50 mL de agua.' : null);
      case 'tubo': return !filled ? (this.sugar ? 'Primero pon el agua.' : 'Primero pon el CaCO₃.') : this.cap === 'puesta' ? 'La botella está tapada.' : this.before !== null ? 'Ya anotaste la masa sin el tubo. Tiene que pesarse todo junto.' : null;
      case 'tapa':
        if (this.cap === 'puesta') return !this.mixed ? 'Todavía no se mezcla nada: déjala puesta.' : this.closed === null ? 'Antes de abrirla, anota cuánto pesa cerrada.' : null;
        if (!this.tube) return 'Primero pon todo dentro de la botella.';
        return this.mixed ? 'El gas ya salió: taparla ahora no lo devuelve.' : null;
      case 'botella':
        if (this.item === 'cerrado' && this.cap !== 'puesta') return 'Primero ponle la tapa.';
        return this.before === null ? 'Primero anota la masa: después de mezclar ya no podrás saberla.' : null;
      case 'cuaderno':
        if (!this.tube) return 'Todavía no están las dos sustancias sobre la balanza.';
        if (this.basic && this.item === 'cerrado' && this.cap !== 'puesta') return 'Falta la tapa: también tiene que pesarse.';
        if (this.basic && this.before !== null && !this.mixed) return 'Esa masa ya está anotada. Ahora inclina la botella.';
        return this.basic && this.busy ? (this.sugar ? 'Espera a que el azúcar se disuelva.' : 'Espera: todavía salen burbujas.') : null;
      case 'bagueta': return 'Si metes la bagueta, se lleva gotas y la masa cambia. Aquí se mezcla inclinando la botella.';
      case 'embudo': return 'Cae bien sin embudo.';
      case 'papel': return 'No hay nada mojado por fuera.';
    }
  }
  protected get pending(): { tool: BottleToolId; text: string } | null {
    if (this.water > 0 && this.water < WATER_ML) return { tool: 'agua', text: 'Falta agua: se usan 50 mL.' };
    return this.solid > 0 && this.solid < (this.basic ? SOLID.basic : SOLID.least) ? { tool: 'caco3', text: 'Falta CaCO₃.' } : null;
  }

  override begin(tool: BottleToolId): boolean {
    if (!super.begin(tool)) return false;
    this.work = 0;
    if (tool === 'tubo' || tool === 'tapa' || tool === 'cuaderno') this.conclude(tool);
    return true;
  }

  tick(dt: number): void {
    if (this.mixed && this.active !== 'botella') {
      this.extent = Math.min(1, this.extent + dt / FIZZ);
      if (this.cap !== 'puesta' && !this.sugar) {
        // Lo que se forma sale enseguida; lo acumulado con la tapa sale al abrir.
        this.lost = this.sealed ? Math.min(this.gas, this.lost + (gasOf(this.solid) * dt) / ESCAPE) : this.gas;
      }
    }
    const { active } = this;
    if (!active || this.paused) return;
    if (active === 'agua') this.water = Math.min(WATER_ML, this.water + 22 * dt);
    else if (active === 'caco3') this.solid = Math.min(this.basic ? SOLID.basic : SOLID.most, this.solid + SOLID.rate * dt);
    else this.work = Math.min(1, this.work + dt / 1.5);
    if (this.enough) this.conclude(active);
  }

  get enough(): boolean {
    const { active } = this;
    if (active === 'agua') return this.water >= WATER_ML;
    if (active === 'caco3') return this.solid >= (this.basic ? SOLID.basic : SOLID.most);
    return active !== null && this.work >= 1;
  }
  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    if (active === 'agua') return { text: `Agua: ${number(this.water, 0)}\u00a0mL`, value: this.water / WATER_ML, state: this.enough ? 'listo' : 'curso' };
    if (active === 'caco3') return { text: `CaCO₃: ${grams(this.solid)}`, value: this.solid / (this.basic ? SOLID.basic : SOLID.most), state: this.enough || (!this.basic && this.solid >= SOLID.least) ? 'listo' : 'curso' };
    return { text: 'Mezclando', value: this.work, state: this.enough ? 'listo' : 'curso' };
  }
  /** Cuánto lleva de inclinada, de 0 a 1. */
  get tilt(): number { return this.active === 'botella' ? this.work : 0; }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || (tool === 'caco3' && !this.basic && this.solid >= SOLID.least)) return this.conclude(tool);
    this.active = null;
    this.message = this.pending?.text ?? (tool === 'botella' ? 'No alcanzó a mezclarse. Mantenla levantada hasta completar la barra.' : HOLD);
  }

  private conclude(tool: BottleToolId): void {
    this.paused = false;
    this.active = null;
    switch (tool) {
      case 'agua': this.used.push(`Agua: ${WATER_ML} mL`); this.message = 'Hay 50 mL de agua, que pesan 50 g.'; break;
      case 'caco3':
        this.solid = round2(this.solid);
        this.used.push(`CaCO₃: ${grams(this.solid)}`);
        this.message = `Hay ${grams(this.solid)} de CaCO₃.`;
        break;
      case 'tubo':
        this.tube = true;
        this.used.push(bottlePlate(this.item, 'tubo'));
        this.message = 'El tubo quedó adentro, de pie. Todavía no se mezcla nada.';
        break;
      case 'tapa':
        this.cap = this.cap === 'puesta' ? 'plato' : 'puesta';
        this.used.push(this.cap === 'puesta' ? 'Tapa puesta' : 'Tapa retirada');
        this.message = this.cap === 'puesta' ? 'La botella quedó cerrada.' : 'La tapa quedó sobre el plato, para que se siga pesando.';
        break;
      case 'botella':
        this.mixed = true;
        this.sealed = this.cap === 'puesta';
        if (this.item === 'gas' && !this.sealed) this.slipped.add('abierta');
        this.used.push('Botella inclinada: se mezcló');
        this.message = this.sugar ? 'El azúcar cayó al agua y se está disolviendo.' : 'Salen burbujas de CO₂. Mira la balanza.';
        break;
      case 'cuaderno': this.note(); break;
    }
  }
  private note(): void {
    const mass = this.scale;
    const tooSoon = this.busy;
    if (!this.mixed) {
      this.before = mass;
      if (this.item === 'gas') { if (this.cap === 'estante') this.slipped.add('tapa'); else this.slipped.delete('tapa'); }
    } else {
      if (tooSoon) this.slipped.add('prisa');
      if (this.cap === 'puesta') this.closed = mass; else this.after = mass;
      // Sin tapa desde el principio, la tapa no cambió ninguna de las dos masas.
      if (!this.sealed) this.slipped.delete('tapa');
    }
    const when = !this.mixed ? 'Antes' : this.item !== 'gas' ? 'Después' : this.cap === 'puesta' ? 'Cerrada' : 'Abierta';
    this.used.push(`${when}: ${grams(mass)}`);
    this.message = this.ready ? this.notes : `${when}: ${grams(mass)}.`;
  }

  get chemistry(): Chemistry {
    if (this.sugar) return { now: false, note: 'No hay reacción: el azúcar se disuelve. Sus moléculas se reparten entre las del agua.' };
    return {
      now: this.mixed && this.extent < 1, equation: 'CaCO₃ + 2 HCl → CaCl₂ + H₂O + CO₂',
      note: 'Los átomos se reordenan, pero son los mismos. El CO₂ es un gas: si la botella está abierta, se va al aire. Se hace con poca cantidad y en botella de plástico, porque el gas encerrado hace presión.',
    };
  }

  // ---------- Resultados ----------

  /** CO₂ que salió, según la balanza. */
  get result(): number | null { return this.after === null || this.before === null ? null : round2((this.closed ?? this.before) - this.after); }
  get expected(): number { return gasOf(this.solid); }
  show(n: number): string { return grams(n); }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    const value = (n: number | null) => (n === null ? 'Sin medir' : grams(n));
    return [
      { name: 'CaCO₃', value: grams(this.solid) },
      { name: 'Masa antes de mezclar', value: value(this.before), bad: this.slipped.has('tapa') },
      { name: 'Masa después, cerrada', value: value(this.closed), bad: this.slipped.has('abierta') },
      { name: 'Masa después, abierta', value: value(this.after) },
      { name: `CO₂ que salió (calculado: ${grams(this.expected)})`, value: value(this.result), bad: this.result !== null && Math.abs(this.result - this.expected) > 0.02 },
    ];
  }

  protected questions(): Question[] {
    if (this.item !== 'gas') return CONCEPTS[this.item];
    const from = this.closed ?? this.before!;
    const out = this.result!;
    const n = (this.solid / MOLAR.caco3) * 1000;
    const short = n > ACID_MMOL / 2;
    return [{
      question: '¿Cuánto CO₂ salió?', data: `${this.closed === null ? 'Antes' : 'Cerrada'}: ${grams(from)}. Abierta: ${grams(this.after!)}.`,
      method: `${number(from, 2)} − ${number(this.after!, 2)} = ${grams(out)}`,
      options: [[grams(out)], [grams(this.after!), 'Eso es lo que pesa todo lo que quedó.'], [grams(from + this.after!), 'Lo que salió es la diferencia entre las dos masas.']],
    }, {
      question: '¿Cuánto CO₂ debía formarse?', data: `Había ${mmol(n)} de CaCO₃ y ${ACID_MMOL} mmol de HCl. Cada CaCO₃ usa 2 HCl y da 1 CO₂, de 44 g/mol.`,
      method: `${short ? `El HCl alcanza para ${ACID_MMOL / 2} mmol` : `Reacciona todo el CaCO₃: ${mmol(n)}`}, y ${mmol(Math.min(n, ACID_MMOL / 2))} × 44 g/mol = ${grams(this.expected)}`,
      options: [
        [grams(this.expected)],
        ...(short ? [[grams(n * 0.044), 'El HCl se acaba antes: no reacciona todo el CaCO₃.'] as [string, string]] : []),
        [grams(ACID_MMOL * 0.044), 'Se gastan 2 HCl por cada CO₂.'],
        [grams(this.solid), 'Esa es la masa del CaCO₃. Solo una parte sale como gas.'],
        [grams(this.expected / 2), 'Cada CaCO₃ da un CO₂ completo.'],
      ],
    }, {
      question: 'Con la tapa puesta, ¿por qué no cambia la masa?', data: 'CaCO₃ + 2 HCl → CaCl₂ + H₂O + CO₂',
      method: 'Están los mismos átomos, ordenados de otra forma, y ninguno sale de la botella',
      options: [['No sale ningún átomo'], ['No hubo reacción', 'Sí la hubo: salieron burbujas.'], ['El gas no pesa', 'El CO₂ sí pesa: al abrir, la balanza bajó.']],
    }];
  }
}

const CONCEPTS: Record<Exclude<BottleId, 'gas'>, Question[]> = {
  azucar: [{
    question: '¿Qué pasó con el azúcar?', data: 'Ya no se ve, pero la balanza marca lo mismo.',
    method: 'Se disolvió: sigue ahí, repartida en partes que no se ven',
    options: [['Sigue en el agua'], ['Desapareció', 'Entonces la masa habría bajado.'], ['Se volvió agua', 'Sigue siendo azúcar: el agua queda dulce.']],
  }, {
    question: 'Juntas 50 g de agua y 5 g de azúcar. ¿Cuánto pesa?', data: 'Nada sale del vaso.',
    method: '50 g + 5 g = 55 g',
    options: [['55 g'], ['50 g', 'El azúcar disuelta también pesa.'], ['45 g', 'Las masas se suman.']],
  }],
  abierto: [{
    question: '¿Por qué bajó la masa?', data: 'Salieron burbujas y la botella no tenía tapa.',
    method: 'El CO₂ es un gas y se fue al aire',
    options: [['Se fue el gas'], ['Se destruyó algo', 'La materia no se destruye. Lo que falta está en el aire.'], ['Falló la balanza', 'La balanza marcó bien lo que quedó.']],
  }, {
    question: '¿Cómo comprobarías que no se perdió nada?', data: 'Hay que pesar también el gas.',
    method: 'Con la botella tapada, el gas se queda y se pesa junto con lo demás',
    options: [['Con una tapa'], ['Con más HCl', 'Saldría gas igual.'], ['Con menos CaCO₃', 'Saldría menos gas, pero también se iría.']],
  }],
  cerrado: [{
    question: 'Salió gas. ¿Por qué pesa igual?', data: 'La botella estaba tapada.',
    method: 'El gas quedó adentro y también pesa',
    options: [['El gas quedó adentro'], ['El gas no pesa', 'Todo gas pesa, aunque poco.'], ['No hubo reacción', 'Las burbujas muestran que sí.']],
  }, {
    question: 'Si quitas la tapa, ¿qué marcará la balanza?', data: 'La tapa se queda sobre el plato.',
    method: 'El CO₂ sale al aire y la masa baja',
    options: [['Menos'], ['Lo mismo', 'El gas encerrado saldría.'], ['Más', 'Nada pesado entra: el gas sale.']],
  }],
};

// ---------- La lana de acero ----------

export type WoolToolId = 'lana' | 'pinza' | 'fosforo' | 'tapa' | 'agua' | 'bagueta' | 'plato' | 'cuaderno';
const WOOL: Record<WoolToolId, string> = { lana: 'Lana de acero', pinza: 'Pinza', fosforo: 'Fósforo', tapa: 'Tapa', agua: 'Agua', bagueta: 'Bagueta', plato: 'Plato', cuaderno: 'Cuaderno' };
export const WOOL_RACK: WoolToolId[] = ['lana', 'pinza', 'fosforo', 'tapa', 'agua', 'bagueta'];
export const woolName = (id: WoolToolId) => WOOL[id];
const TRAY = 18.4;
/** Gramos de oxígeno que toma cada gramo de hierro al pasar a Fe₃O₄. */
const GAIN = (4 * 16) / (3 * 55.85);
const BURN = 5;
const COOL = 4;
/** Lo que marca de menos la balanza con el plato recién quemado. */
const LIFT = 0.12;

/** La lana de acero arde, toma oxígeno del aire y pesa más. */
export class WoolRun extends Ledger<WoolToolId> {
  readonly item = 'lana' as const;
  readonly wool: number;
  placed = false;
  /** Qué tan suelta está, de 0 a 1. */
  fluff = 0;
  lit = false;
  burned = 0;
  /** Calor que queda, de 0 a 1. */
  heat = 0;
  before: number | null = null;
  after: number | null = null;

  constructor(mode: Mode = 'avanzado', random: () => number = Math.random) {
    super(mode, 'Lana quemada', random);
    this.wool = round2(2 + random());
  }

  get goals(): string[] { return []; }
  protected next(): WoolToolId { return 'cuaderno'; }
  /** Parte del hierro que alcanza a arder. */
  private get share(): number { return 0.25 + 0.45 * this.fluff; }
  get expected(): number { return round2(this.wool * this.share * GAIN); }
  get burning(): boolean { return this.lit && this.burned < 1; }
  get scale(): number { return round2(TRAY + (this.placed ? this.wool : 0) + this.wool * this.share * GAIN * this.burned - LIFT * this.heat); }
  get lines(): Line[] { return [{ name: 'Antes', mass: this.before }, { name: 'Después', mass: this.after }]; }
  get fate(): FateId { return 'mas'; }
  get ready(): boolean { return !this.active && this.after !== null; }

  canGrab(tool: WoolToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready && tool !== 'plato' && (tool !== 'lana' || !this.placed); }

  protected problem(tool: WoolToolId): string | null {
    if (tool === 'agua') return 'Mojada no arde, y el agua cambiaría la masa.';
    if (tool === 'tapa') return 'Tapada no entra aire, y sin oxígeno no arde.';
    if (tool === 'bagueta') return 'El vidrio caliente se puede romper. Usa la pinza.';
    if (!this.placed && tool !== 'lana') return 'Primero pon la lana sobre el plato.';
    if (tool === 'pinza') return this.lit ? 'Ya ardió: si la mueves, caen pedazos y la masa cambia.' : this.fluff >= 1 ? 'La lana ya está bien suelta.' : null;
    if (tool === 'fosforo') return this.lit ? 'Ya ardió.' : this.before === null ? 'Primero anota la masa: después de quemarla ya no podrás saberla.' : null;
    return tool === 'cuaderno' && this.burning ? 'Todavía arde: espera a que se apague.' : null;
  }
  protected get pending(): null { return null; }

  override begin(tool: WoolToolId): boolean {
    if (!super.begin(tool)) return false;
    this.work = tool === 'pinza' ? this.fluff : 0;
    if (tool === 'lana' || tool === 'cuaderno') this.conclude(tool);
    return true;
  }
  tick(dt: number): void {
    if (this.burning) {
      this.burned = Math.min(1, this.burned + dt / BURN);
      this.heat = 1;
    } else this.heat = Math.max(0, this.heat - dt / COOL);
    const { active } = this;
    if (!active || this.paused) return;
    this.work = Math.min(1, this.work + dt / (active === 'pinza' ? 2 : 0.9));
    if (active === 'pinza') this.fluff = this.work;
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean { return this.active !== null && this.work >= 1; }
  get gauge(): Gauge | null {
    return this.active && { text: this.active === 'pinza' ? 'Separando la lana' : 'Encendiendo', value: this.work, state: this.enough ? 'listo' : 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || (tool === 'pinza' && this.work > 0.2)) return this.conclude(tool);
    this.active = null;
    this.message = tool === 'fosforo' ? 'No alcanzó a encender.' : HOLD;
  }
  private conclude(tool: WoolToolId): void {
    this.paused = false;
    this.active = null;
    if (tool === 'lana') {
      this.placed = true;
      this.used.push(`Lana de acero: ${grams(this.wool)}`);
      this.message = 'La lana está sobre el plato. Viene apretada.';
    } else if (tool === 'pinza') {
      this.used.push(`Lana separada: ${number(this.fluff * 100, 0)} %`);
      this.message = this.fluff >= 1 ? 'Quedó suelta: el aire puede pasar entre los hilos.' : 'Se soltó un poco. Todavía hay partes apretadas.';
    } else if (tool === 'fosforo') {
      this.lit = true;
      if (this.fluff < 0.8) this.slipped.add('apretada');
      this.used.push('Lana encendida');
      this.message = 'La lana arde. Mira la balanza.';
    } else {
      const mass = this.scale;
      if (this.lit) {
        this.after = mass;
        if (this.heat > 0.1) this.slipped.add('caliente');
      } else this.before = mass;
      const when = this.lit ? 'Después' : 'Antes';
      this.used.push(`${when}: ${grams(mass)}`);
      this.message = this.ready ? this.notes : `${when}: ${grams(mass)}.`;
    }
  }

  get chemistry(): Chemistry {
    return { now: this.burning, equation: '3 Fe + 2 O₂ → Fe₃O₄', note: 'El hierro se une con oxígeno del aire. Ese oxígeno no estaba sobre la balanza, y ahora sí.' };
  }

  get result(): number | null { return this.after === null || this.before === null ? null : round2(this.after - this.before); }
  show(n: number): string { return grams(n); }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    const value = (n: number | null) => (n === null ? 'Sin medir' : grams(n));
    return [
      { name: 'Lana de acero', value: grams(this.wool) },
      { name: 'Masa antes de arder', value: value(this.before) },
      { name: 'Masa después de arder', value: value(this.after), bad: this.slipped.has('caliente') },
      { name: 'Oxígeno que se unió', value: value(this.result), bad: this.slips.length > 0 },
    ];
  }
  protected questions(): Question[] {
    const gain = this.result!;
    const moles = (gain / 32) * 1000;
    return [{
      question: '¿Cuánto oxígeno se unió al hierro?', data: `Antes: ${grams(this.before!)}. Después: ${grams(this.after!)}.`,
      method: `${number(this.after!, 2)} − ${number(this.before!, 2)} = ${grams(gain)}`,
      options: [[grams(gain)], [grams(this.after!), 'Eso es todo lo que hay sobre la balanza.'], [grams(this.wool), 'Esa es la masa de la lana.']],
    }, {
      question: '¿Cuántos mmol de O₂ son?', data: `${grams(gain)} de O₂, de 32 g/mol.`,
      method: `${number(gain, 2)} ÷ 32 × 1000 = ${number(moles, 1)} mmol`,
      options: [[`${number(moles, 1)} mmol`], [`${number(moles * 2, 1)} mmol`, 'Usaste 16, que es un solo átomo de oxígeno. El gas es O₂.'], [`${number(gain * 32, 1)} mmol`, 'Se divide entre la masa molar, no se multiplica.'], [`${number(moles * 10, 1)} mmol`, 'Revisa la coma.']],
    }, {
      question: 'Si arde en un frasco cerrado, ¿qué pasa con la masa total?', data: 'Se pesa el frasco con la lana y el aire de adentro.',
      method: 'El oxígeno ya estaba adentro y se pesaba: solo cambia de lugar',
      options: [['Queda igual'], ['Sube', 'El oxígeno ya se pesaba desde el principio, dentro del frasco.'], ['Baja', 'Nada sale del frasco.']],
    }];
  }
}
