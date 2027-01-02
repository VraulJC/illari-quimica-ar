import type { Line } from './mass';
import type { Mode } from './materials';
import { type Chemistry, type Gauge, grams, number, percent, type Question, round2, Routine } from './practice';

export type MoleSlipId = 'crudo' | 'caliente' | 'quemado' | 'humo';
export const MOLE_SLIPS: Record<MoleSlipId, { short: string; text: string }> = {
  crudo: { short: 'calentar poco', text: 'Se retiró el mechero antes de que terminara el cambio. Quedó parte de la muestra como al principio.' },
  caliente: { short: 'pesar en caliente', text: 'Se pesó caliente. El aire tibio que sube empuja el plato y la balanza marca de menos.' },
  quemado: { short: 'calentar de más', text: 'Se siguió calentando cuando ya no quedaba agua. El sólido se oscureció: empezó a descomponerse y perdió más masa.' },
  humo: { short: 'quemar sin tapa', text: 'El magnesio ardió sin tapa. Parte del óxido se fue como humo blanco y no se pesó.' },
};
const HOLD = 'Mantenlo en su sitio hasta completar la barra.';
const mol = (n: number) => `${number(n, 4)}\u00a0mol`;

export abstract class Counting<Tool extends string, Product extends string> extends Routine<Tool, Product> {
  protected work = 0;
  protected abstract next(): Tool;
  protected get notes(): string { return ''; }
  protected get basic(): boolean { return this.mode === 'basico'; }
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

// ---------- Contar pesando ----------

export type ClipToolId = 'diez' | 'monton' | 'agua' | 'papel' | 'bagueta' | 'embudo';
export type ClipProduct = 'c50' | 'c100' | 'c150';
const CLIP_TOOLS: Record<ClipToolId, string> = { diez: '10\u00a0clips', monton: 'Montón de\u00a0clips', agua: 'Agua', papel: 'Papel absorbente', bagueta: 'Bagueta', embudo: 'Embudo' };
export const CLIP_RACK: ClipToolId[] = ['diez', 'monton', 'agua', 'papel', 'bagueta', 'embudo'];
export const clipPlate = (id: ClipToolId) => CLIP_TOOLS[id];
export const clipName = (id: ClipToolId) => CLIP_TOOLS[id].replaceAll('\u00a0', ' ');
const COUNTS: Record<ClipProduct, number> = { c50: 50, c100: 100, c150: 150 };
export const CLIP_SLOTS = (Object.keys(COUNTS) as ClipProduct[]).map((id) => ({ id, name: `${COUNTS[id]}\u00a0clips` }));

export class ClipRun extends Counting<ClipToolId, ClipProduct> {
  readonly item = 'clips' as const;
  readonly pile: ClipProduct;
  /** Masa de un clip, en gramos. */
  readonly each: number;
  readonly noted: { diez: number | null; monton: number | null } = { diez: null, monton: null };

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, CLIP_SLOTS.map(({ id }) => ({ id, name: 'Montón', hint: 'Divide la masa del montón entre la de 10 clips. Luego multiplica por 10.' })), random);
    this.pile = CLIP_SLOTS[Math.floor(random() * 3) % 3].id;
    this.each = round2(0.4 + random() * 0.2);
  }
  get count(): number { return COUNTS[this.pile]; }
  get goals(): string[] { return ['Pesa 10 clips', 'Pesa el montón, sin contarlo', 'Guárdalo según cuántos hay']; }
  protected next(): ClipToolId { return this.step ? 'monton' : 'diez'; }
  get ready(): boolean { return !this.active && this.noted.monton !== null; }
  get products(): ClipProduct[] { return this.ready ? [this.pile] : []; }
  canGrab(_tool: ClipToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  private mass(tool: ClipToolId): number { return round2(this.each * (tool === 'diez' ? 10 : this.count)); }
  get scale(): number { return this.active ? round2(this.mass(this.active) * Math.min(1, this.work * 2)) : this.ready && !this.stored.size ? this.noted.monton! : 0; }
  protected problem(tool: ClipToolId): string | null {
    switch (tool) {
      case 'diez': return this.noted.diez === null ? null : 'Ya sabes cuánto pesan 10.';
      case 'monton': return this.noted.diez === null ? 'Primero pesa 10 clips: así sabrás cuánto pesa cada uno.' : null;
      case 'agua': return 'Los clips mojados pesarían más.';
      case 'papel': return 'Los clips están secos.';
      default: return 'Aquí solo hacen falta los clips y la balanza.';
    }
  }
  protected get pending(): null { return null; }
  override begin(tool: ClipToolId): boolean { const ok = super.begin(tool); if (ok) this.work = 0; return ok; }
  tick(dt: number): void {
    if (!this.active) return;
    this.work = Math.min(1, this.work + dt / 1.6);
    if (this.enough) this.conclude();
  }
  get enough(): boolean { return this.active !== null && this.work >= 1; }
  get gauge(): Gauge | null { return this.active ? { text: `Balanza: ${grams(this.scale)}`, value: this.work, state: 'curso' } : null; }
  end(): void {
    if (!this.active) return;
    if (this.enough) return this.conclude();
    this.active = null;
    this.message = HOLD;
  }
  private conclude(): void {
    const tool = this.active as 'diez' | 'monton';
    this.active = null;
    const mass = this.mass(tool);
    this.noted[tool] = mass;
    this.used.push(`${tool === 'diez' ? '10 clips' : 'Montón'}: ${grams(mass)}`);
    this.message = tool === 'diez' ? `10 clips pesan ${grams(mass)}.` : `El montón pesa ${grams(mass)}, y 10 clips, ${grams(this.noted.diez!)}.`;
  }
  get chemistry(): Chemistry { return { now: false, note: 'Los átomos son demasiado pequeños para contarlos uno por uno. Por eso se pesan, igual que el montón de clips. Un mol es un grupo fijo, como una docena: 6,02 × 10²³ partículas.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Cuánto pesa un clip?', data: `10 clips pesan ${grams(this.noted.diez!)}.`, method: `${number(this.noted.diez!, 2)} ÷ 10 = ${grams(this.each)}`,
      options: [[grams(this.each)], [grams(this.each * 10), 'Eso pesan los 10 juntos.'], [grams(this.each / 10), 'Divide entre 10, no entre 100.']],
    }, {
      question: 'Una docena son 12. ¿Qué es un mol?', data: 'Con los clips usaste grupos de 10.', method: 'Un grupo de 6,02 × 10²³ partículas',
      options: [['Un grupo con muchísimas partículas'], ['Un gramo de algo', 'El mol cuenta partículas. Su masa depende de la sustancia.'], ['Una partícula sola', 'Es un grupo enorme, no una sola.']],
    }];
  }
}

// ---------- Un mol de cada cosa ----------

export type MolarId = 'agua' | 'azufre' | 'hierro';
export type MolarToolId = MolarId | 'bagueta' | 'papel' | 'embudo';
const MOLAR_TOOLS: Record<MolarToolId, string> = { agua: 'Agua', azufre: 'Azufre', hierro: 'Hierro', bagueta: 'Bagueta', papel: 'Papel absorbente', embudo: 'Embudo' };
export const MOLAR_RACK: MolarToolId[] = ['hierro', 'agua', 'azufre', 'bagueta', 'papel', 'embudo'];
export const molarName = (id: MolarToolId) => MOLAR_TOOLS[id];
export const MOLARS: MolarId[] = ['agua', 'azufre', 'hierro'];
/** Masa de un mol, y cuánto ocupa lo que se vierte, en mL. */
export const MOLAR: Record<MolarId, { mass: number; volume: number }> = { agua: { mass: 18.02, volume: 18 }, azufre: { mass: 32.06, volume: 26 }, hierro: { mass: 55.85, volume: 20 } };
export const MOLAR_SLOTS: { id: MolarId; name: string }[] = [{ id: 'agua', name: 'Pesa\u00a0menos' }, { id: 'azufre', name: 'En\u00a0medio' }, { id: 'hierro', name: 'Pesa\u00a0más' }];

export class MolarRun extends Counting<MolarToolId, MolarId> {
  readonly item = 'moles' as const;
  /** Parte de un mol que hay en cada vaso. */
  readonly amount: Record<MolarId, number> = { agua: 0, azufre: 0, hierro: 0 };
  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, MOLARS.map((id) => ({ id, name: `Mol de ${MOLAR_TOOLS[id].toLowerCase()}`, hint: 'Compara lo que marcó cada balanza.' })), random);
  }
  get goals(): string[] { return ['Pesa 1 mol de una sustancia', 'Ahora 1 mol de otra', 'Y 1 mol de la que falta', 'Guárdalas según su masa']; }
  protected next(): MolarToolId { return MOLARS.find((m) => this.amount[m] < 1) ?? 'agua'; }
  get ready(): boolean { return !this.active && MOLARS.every((m) => this.amount[m] >= 1); }
  get products(): MolarId[] { return this.ready ? MOLARS : []; }
  canGrab(_tool: MolarToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  mass(id: MolarId): number { return round2(MOLAR[id].mass * this.amount[id]); }
  protected problem(tool: MolarToolId): string | null {
    switch (tool) {
      case 'bagueta': return 'No hay nada que mezclar.';
      case 'papel': return 'Los vasos están secos.';
      case 'embudo': return 'El vaso es ancho: no hace falta.';
      default: return this.amount[tool] >= 1 ? 'Ya tienes 1 mol. Prueba con otra sustancia.' : null;
    }
  }
  protected get pending(): null { return null; }
  tick(dt: number): void {
    const id = this.active as MolarId | null;
    if (!id) return;
    this.amount[id] = Math.min(1, this.amount[id] + dt / 2.4);
    if (this.enough) this.conclude();
  }
  get enough(): boolean { return this.active !== null && this.amount[this.active as MolarId] >= 1; }
  get gauge(): Gauge | null {
    const id = this.active as MolarId | null;
    return id ? { text: `${grams(this.mass(id))} = ${number(this.amount[id], 2)}\u00a0mol`, value: this.amount[id], state: 'curso' } : null;
  }
  end(): void {
    const id = this.active as MolarId | null;
    if (!id) return;
    if (this.enough) return this.conclude();
    this.active = null;
    this.message = `Todavía no llega a 1 mol. Sigue vertiendo ${MOLAR_TOOLS[id].toLowerCase()}.`;
  }
  private conclude(): void {
    const id = this.active as MolarId;
    this.active = null;
    this.used.push(`1 mol de ${MOLAR_TOOLS[id].toLowerCase()}: ${grams(MOLAR[id].mass)}`);
    this.message = `1 mol de ${MOLAR_TOOLS[id].toLowerCase()} pesa ${grams(MOLAR[id].mass)}.`;
  }
  get chemistry(): Chemistry { return { now: false, note: 'La masa de un mol se lee en la tabla periódica, en gramos. Hierro: 55,85. Azufre: 32,06. Agua, H₂O: 1,01 + 1,01 + 16,00 = 18,02.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿En qué vaso hay más partículas?', data: 'En cada uno hay 1 mol.', method: 'Hay las mismas: 1 mol siempre son 6,02 × 10²³',
      options: [['Hay las mismas en los tres'], ['En el de hierro', 'Pesa más, pero cada átomo de hierro también pesa más.'], ['En el de azufre', 'Ocupa más, pero tiene el mismo número de partículas.']],
    }, {
      question: '¿Por qué el hierro pesa más?', data: `Agua: ${grams(18.02)}. Azufre: ${grams(32.06)}. Hierro: ${grams(55.85)}.`, method: 'Cada átomo de hierro pesa más que una molécula de agua o un átomo de azufre',
      options: [['Sus átomos pesan más'], ['Tiene más átomos', 'Los tres tienen el mismo número de partículas.'], ['Ocupa más espacio', 'Ocupa menos que el azufre, y aun así pesa más.']],
    }];
  }
}

// ---------- Pesar, calentar y pesar otra vez ----------

export type FormulaToolId = 'muestra' | 'mechero' | 'recipiente' | 'cuaderno' | 'tapa' | 'agua' | 'bagueta' | 'embudo' | 'papel';
export type FormulaId = 'menos' | 'bien' | 'mas';
export type FormulaItem = 'hidrato' | 'oxido';
const FORMULA_TOOLS: Record<FormulaToolId, string> = { muestra: 'Muestra', mechero: 'Mechero', recipiente: 'Cápsula', cuaderno: 'Cuaderno', tapa: 'Tapa', agua: 'Agua', bagueta: 'Bagueta', embudo: 'Embudo', papel: 'Papel absorbente' };
export const FORMULA_RACK: FormulaToolId[] = ['muestra', 'mechero', 'agua', 'bagueta', 'embudo', 'papel'];
export const formulaToolName = (item: FormulaItem, id: FormulaToolId) => (id === 'muestra' ? (item === 'hidrato' ? 'Sulfato de\u00a0cobre' : 'Magnesio') : id === 'recipiente' && item === 'oxido' ? 'Crisol' : FORMULA_TOOLS[id]);
const WATER = 18.02;
const COPPER = 159.61;
const MAGNESIUM = 24.31;
const OXYGEN = 16;
interface Case { pot: string; the: string; sample: string; slots: Record<FormulaId, string>; change: number; equation: string; note: string }
export const CASES: Record<FormulaItem, Case> = {
  hidrato: {
    pot: 'Cápsula', the: 'la cápsula', sample: 'sulfato de cobre', slots: { menos: 'CuSO₄·3H₂O', bien: 'CuSO₄·5H₂O', mas: 'CuSO₄·7H₂O' }, change: -(5 * WATER) / (COPPER + 5 * WATER),
    equation: 'CuSO₄·5H₂O → CuSO₄ + 5 H₂O', note: 'El agua estaba dentro de los cristales, y el color azul depende de ella. Si se le echa agua al sólido blanco, vuelve a ser azul.',
  },
  oxido: {
    pot: 'Crisol', the: 'el crisol', sample: 'magnesio', slots: { menos: 'Mg₂O', bien: 'MgO', mas: 'MgO₂' }, change: OXYGEN / MAGNESIUM,
    equation: '2 Mg + O₂ → 2 MgO', note: 'El magnesio toma oxígeno del aire, y por eso pesa más. Con aire también se forma un poco de nitruro, que aquí no se cuenta. Nunca mires directo la luz del magnesio.',
  },
};
export const formulaSlots = (item: FormulaItem) => (Object.keys(CASES[item].slots) as FormulaId[]).map((id) => ({ id, name: CASES[item].slots[id] }));
export const LOAD = { least: 0.5, most: 2 };
/** Minutos por segundo al calentar, y hasta cuándo se puede. */
const PACE = 1.5;
const MOST_MIN = 24;
/** Lo que el aire tibio le quita a la balanza, en gramos. */
const LIFT = 0.06;

/** Hallar una fórmula con tres pesadas. */
export class FormulaRun extends Counting<FormulaToolId, FormulaId> {
  readonly pot: number;
  sample = 0;
  spot: 'balanza' | 'tripode' = 'balanza';
  /** Tapa entreabierta; en la balanza siempre se quita. */
  lid = false;
  heat = 0;
  extent = 0;
  /** Parte que se descompuso por calentar de más, o que se fue como humo. */
  spoiled = 0;
  minutes = 0;
  empty: number | null = null;
  full: number | null = null;
  after: number | null = null;
  private readonly slipped = new Set<MoleSlipId>();

  constructor(readonly item: FormulaItem, mode: Mode = 'avanzado', random: () => number = Math.random) {
    super(mode, (['menos', 'bien', 'mas'] as const).map((id) => ({ id, name: CASES[item].pot, hint: '' })), random);
    this.pot = round2((item === 'oxido' ? 24 : 32) + random() * 6);
  }
  private get oxide(): boolean { return this.item === 'oxido'; }
  private get the(): string { return CASES[this.item].the; }
  get goals(): string[] { return [`Anota ${this.the} sin nada`, 'Agrega la muestra', 'Anota la masa', 'Calienta', 'Anota la masa final', 'Guárdala con su fórmula']; }
  protected next(): FormulaToolId { return 'cuaderno'; }
  /** Masa de la muestra ahora. */
  get content(): number {
    const whole = this.sample * (1 + CASES[this.item].change * this.extent);
    return whole * (1 - this.spoiled * (this.oxide ? 0.2 : 0.14));
  }
  get scale(): number { return this.spot === 'tripode' || this.stored.size ? 0 : round2(this.pot + this.content - LIFT * this.heat); }
  get lines(): Line[] { return [{ name: 'Vacío', mass: this.empty }, { name: 'Con sólido', mass: this.full }, { name: 'Al final', mass: this.after }]; }
  get heating(): boolean { return this.active === 'mechero' && !this.paused; }
  /** Ocurre el cambio. */
  get reacting(): boolean { return this.heating && this.heat > 0.7 && this.extent < 1; }
  get hot(): boolean { return this.heat > 0.08; }
  get stage(): string { return `${this.reacting} ${this.hot} ${this.extent >= 1} ${this.spoiled > 0.15} ${this.lid}`; }
  get ready(): boolean { return !this.active && this.after !== null; }
  get products(): FormulaId[] { return this.ready ? ['bien'] : []; }
  canGrab(tool: FormulaToolId): boolean { return this.phase === 'practica' && !this.ready && (!this.active || (this.active === 'mechero' && (tool === 'mechero' || tool === 'tapa'))); }

  protected problem(tool: FormulaToolId): string | null {
    const away = this.spot === 'tripode';
    switch (tool) {
      case 'muestra': return this.empty === null ? `Primero anota cuánto pesa ${this.the} sin nada.` : away ? 'Se agrega sobre la balanza, para saber cuánto pones.' : this.full !== null ? 'Ya anotaste la masa: no agregues más.' : this.sample >= LOAD.most ? 'Ya hay suficiente.' : null;
      case 'mechero': return away ? null : `Primero lleva ${this.the} al trípode.`;
      case 'recipiente': return this.full === null ? 'Antes de moverlo, anota cuánto pesa con la muestra.' : null;
      case 'tapa': return away ? null : 'La tapa se usa al calentar. En la balanza, pesaría.';
      case 'cuaderno':
        if (away) return `La balanza está vacía. Devuelve ${this.the}.`;
        if (this.empty === null) return null;
        if (this.full === null) return this.sample < LOAD.least ? 'Primero agrega la muestra.' : null;
        if (this.minutes <= 0) return 'Todavía no se calienta: la masa es la misma.';
        // Sin un cambio claro no hay nada que calcular.
        return (this.scale - this.full) * Math.sign(CASES[this.item].change) < 0.025 ? 'La masa casi no cambió. Falta calentar.' : null;
      case 'agua': return this.oxide ? 'El agua también se pesaría.' : 'Justo queremos sacar el agua, no agregarla.';
      case 'bagueta': return 'Se llevaría un poco de sólido y la masa cambiaría.';
      case 'embudo': return 'Cae bien sin embudo.';
      case 'papel': return 'No hay nada mojado.';
    }
  }
  protected get pending(): { tool: FormulaToolId; text: string } | null { return this.sample > 0 && this.sample < LOAD.least ? { tool: 'muestra', text: 'Falta muestra: pon al menos 0,50 g.' } : null; }

  override begin(tool: FormulaToolId): boolean {
    if (tool === 'tapa' && this.active === 'mechero' && this.canGrab(tool)) { this.cover(); return true; }
    if (!super.begin(tool)) return false;
    if (tool === 'tapa') { this.active = null; this.cover(); } else if (tool === 'recipiente' || tool === 'cuaderno') this.conclude(tool);
    return true;
  }
  private cover(): void {
    this.lid = !this.lid;
    this.message = this.lid ? 'La tapa deja una rendija para el aire.' : 'El crisol está destapado.';
  }
  tick(dt: number): void {
    const { heating } = this;
    this.heat = Math.max(0, Math.min(1, this.heat + (heating ? dt / 2 : -dt / 7)));
    if (heating) {
      if (this.reacting) {
        const before = this.extent;
        this.extent = Math.min(1, this.extent + dt / 7);
        if (this.oxide && !this.lid) this.spoiled += this.extent - before;
      } else if (!this.oxide && this.extent >= 1 && this.minutes > 17.5) this.spoiled = Math.min(1, this.spoiled + dt / 4);
      this.minutes = Math.min(MOST_MIN, this.minutes + PACE * dt);
    } else if (this.active === 'muestra') this.sample = Math.min(LOAD.most, this.sample + 0.5 * dt);
    if (this.active && !this.paused && this.enough) this.conclude(this.active);
  }
  get enough(): boolean { return this.active === 'mechero' ? this.minutes >= MOST_MIN : this.active === 'muestra' && this.sample >= LOAD.most; }
  get gauge(): Gauge | null {
    if (this.active === 'mechero') return { text: `Calentando: ${number(this.minutes, 0)}\u00a0min`, value: this.minutes / MOST_MIN, state: 'curso' };
    return this.active === 'muestra' ? { text: `Muestra: ${grams(this.sample)}`, value: this.sample / LOAD.most, state: this.sample >= LOAD.least ? 'listo' : 'curso' } : null;
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (tool === 'mechero' || this.sample >= LOAD.least) return this.conclude(tool);
    this.active = null;
    this.message = this.pending?.text ?? HOLD;
  }
  private conclude(tool: FormulaToolId): void {
    const { pot } = CASES[this.item];
    this.active = null;
    this.paused = false;
    if (tool === 'recipiente') {
      this.spot = this.spot === 'balanza' ? 'tripode' : 'balanza';
      this.lid = false;
      const where = this.spot === 'balanza' ? 'en la balanza' : 'en el trípode';
      this.used.push(`${pot} ${where}`);
      this.message = `${pot} ${where}.${this.spot === 'tripode' ? ' Ya se puede calentar.' : ''}`;
    } else if (tool === 'muestra') {
      this.sample = round2(this.sample);
      this.used.push(`Muestra: ${grams(this.sample)}`);
      this.message = `Hay ${grams(this.sample)} de ${CASES[this.item].sample}.`;
    } else if (tool === 'mechero') {
      if (this.minutes < 0.5) { this.message = 'Casi no se calentó. Vuelve a poner el mechero.'; return; }
      this.used.push(`Calentado ${number(this.minutes, 0)} min en total`);
      this.message = 'Está muy caliente.';
    } else if (this.empty === null) {
      this.empty = this.scale;
      this.used.push(`Anotó vacío: ${grams(this.empty)}`);
      this.message = `Sin nada: ${grams(this.empty)}.`;
    } else if (this.full === null) {
      this.full = this.scale;
      this.used.push(`Anotó con sólido: ${grams(this.full)}`);
      this.message = `Con la muestra: ${grams(this.full)}.`;
    } else {
      this.after = this.scale;
      if (this.extent < 0.98) this.slipped.add('crudo');
      if (this.hot) this.slipped.add('caliente');
      if (this.spoiled > 0.15) this.slipped.add(this.oxide ? 'humo' : 'quemado');
      this.used.push(`Anotó al final: ${grams(this.after)}`);
      this.message = this.notes;
    }
  }
  protected override get notes(): string { return this.lines.filter((l) => l.mass !== null).map((l) => `${l.name}: ${grams(l.mass!)}.`).join(' '); }
  get slips(): MoleSlipId[] { return [...this.slipped]; }
  /** Masa del agua que salió, o del oxígeno que entró. */
  private get moved(): number { return Math.max(0, round2(this.oxide ? this.after! - this.full! : this.full! - this.after!)); }
  /** Masa de lo que no cambia: el CuSO₄ seco o el magnesio. */
  private get kept(): number { return round2(this.oxide ? this.full! - this.empty! : this.after! - this.empty!); }
  private get moles(): { moved: number; kept: number } {
    const four = (n: number) => Math.round(n * 1e4) / 1e4;
    return { moved: four(this.moved / (this.oxide ? OXYGEN : WATER)), kept: four(this.kept / (this.oxide ? MAGNESIUM : COPPER)) };
  }
  /** Moles de agua por cada CuSO₄, o de oxígeno por cada magnesio. */
  get ratio(): number | null { return this.after === null ? null : this.moles.moved / this.moles.kept; }
  get right(): boolean { return this.stored.get('bien') === 'bien'; }
  get chemistry(): Chemistry { const { equation, note } = CASES[this.item]; return { now: this.reacting, equation, note }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    const show = (n: number | null) => (n === null ? 'Sin medir' : grams(n));
    return [
      { name: `${CASES[this.item].pot} sin nada`, value: show(this.empty) },
      { name: 'Con la muestra', value: show(this.full) },
      { name: 'Al final', value: show(this.after), bad: this.slipped.size > 0 },
      { name: 'Tiempo de calentamiento', value: this.minutes ? `${number(this.minutes, 0)} min` : 'Sin calentar', bad: this.slipped.has('crudo') || this.slipped.has('quemado') },
      { name: this.oxide ? 'Moles de O por cada Mg' : 'Moles de agua por cada CuSO₄', value: this.ratio === null ? 'Sin medir' : number(this.ratio, 2), bad: this.slipped.size > 0 },
    ];
  }
  protected questions(): Question[] {
    const { moved, kept, moles, oxide } = this;
    const [what, each] = oxide ? ['oxígeno', OXYGEN] : ['agua', WATER];
    const [base, heavy] = oxide ? ['Mg', MAGNESIUM] : ['CuSO₄', COPPER];
    const ratio = moles.moved / moles.kept;
    return [{
      question: oxide ? '¿Cuánto oxígeno se unió?' : '¿Cuánta agua salió?', data: `Con sólido: ${grams(this.full!)}. Al final: ${grams(this.after!)}.`,
      method: oxide ? `${number(this.after!, 2)} − ${number(this.full!, 2)} = ${grams(moved)}` : `${number(this.full!, 2)} − ${number(this.after!, 2)} = ${grams(moved)}`,
      options: [[grams(moved)], [grams(kept), oxide ? 'Ese es el magnesio que pusiste.' : 'Ese es el sólido seco que quedó.'], [grams(this.after!), `Resta las dos masas: ${this.the} también pesa.`], [grams(this.full!), 'Resta las dos masas.']],
    }, {
      question: `¿Cuántos moles de ${what} son?`, data: `Son ${grams(moved)}. Un mol pesa ${grams(each)}.`, method: `${number(moved, 2)} ÷ ${number(each, 2)} = ${mol(moles.moved)}`,
      options: [[mol(moles.moved)], [mol(moved * each), 'Se divide entre la masa de un mol, no se multiplica.'], [mol(moved), 'Eso son gramos. Divide entre la masa de un mol.'], [mol(moles.kept), `Esos son los moles de ${base}.`]],
    }, {
      question: oxide ? '¿Cuántos O hay por cada Mg?' : '¿Cuántas H₂O hay por cada CuSO₄?', data: `${oxide ? 'O' : 'H₂O'}: ${mol(moles.moved)}. ${base}: ${number(kept, 2)} ÷ ${number(heavy, 2)} = ${mol(moles.kept)}.`, method: `${number(moles.moved, 4)} ÷ ${number(moles.kept, 4)} = ${number(ratio, 2)}`,
      options: [[number(ratio, 2)], [number(moles.kept / Math.max(moles.moved, 1e-4), 2), 'Está al revés: divide entre los moles de ' + base + '.'], [number(moved / kept, 2), 'Divide moles entre moles, no gramos entre gramos.'], [percent(moved / (moved + kept)), 'Se pide una razón entre moles.'], [number(ratio * 2, 2), 'Divide una cantidad entre la otra.']],
    }];
  }
}
