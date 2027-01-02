import type { Mode } from './materials';
import { type Chemistry, type Gauge, grams, number, type Question, Routine } from './practice';

export type HydrolysisId = 'sales' | 'hidrolisis';
export type HydrolysisToolId = 'phmetro' | 'agua' | 'papel' | 'universal' | 'bagueta' | 'probeta' | 'acetato' | 'sal' | 'tapon' | 'vaso' | 'fiola';
export type NatureId = 'acida' | 'neutra' | 'basica';

const NAMES: Record<HydrolysisToolId, string> = {
  phmetro: 'pHmetro', agua: 'Agua', papel: 'Papel absorbente', universal: 'Indicador universal', bagueta: 'Bagueta', probeta: 'Probeta',
  acetato: 'Acetato de\u00a0sodio', sal: 'Sal común', tapon: 'Tapón', vaso: 'Vaso', fiola: 'Fiola',
};
export const hydrolysisPlate = (id: HydrolysisToolId) => NAMES[id];
export const hydrolysisToolName = (id: HydrolysisToolId) => ({ agua: 'H₂O', acetato: 'NaCH₃COO', sal: 'NaCl' } as Partial<Record<HydrolysisToolId, string>>)[id] ?? NAMES[id];
export const hydrolysisRack = (item: HydrolysisId): HydrolysisToolId[] => (item === 'sales'
  ? ['agua', 'papel', 'universal', 'bagueta', 'probeta'] : ['acetato', 'agua', 'sal', 'bagueta', 'tapon', 'phmetro']);
const NATURES: { id: NatureId; name: string }[] = [{ id: 'acida', name: 'Ácida' }, { id: 'neutra', name: 'Neutra' }, { id: 'basica', name: 'Básica' }];
export const natures = (item: HydrolysisId) => NATURES.filter(({ id }) => item === 'sales' || id !== 'neutra');

/** Las tres soluciones, 0,1 M, con su pH. */
export const SALTS: { formula: string; name: string; pH: number; kind: NatureId }[] = [
  { formula: 'NaCH₃COO', name: 'Acetato de sodio', pH: 8.87, kind: 'basica' },
  { formula: 'CuSO₄', name: 'Sulfato de cobre', pH: 4.2, kind: 'acida' },
  { formula: 'NaCl', name: 'Cloruro de sodio', pH: 7, kind: 'neutra' },
];

export type HydrolysisSlipId = 'enjuague' | 'secar' | 'lectura' | 'marca' | 'disolver';
export const HYDROLYSIS_SLIPS: Record<HydrolysisSlipId, { short: string; text: string }> = {
  enjuague: { short: 'no enjuagar el pHmetro', text: 'El pHmetro pasó de una solución a otra sin enjuagarse. Llevó restos de la anterior y la lectura se desvió.' },
  secar: { short: 'no secar el pHmetro', text: 'El pHmetro entró mojado. El agua diluye un poco la solución alrededor de la punta.' },
  lectura: { short: 'retirar el pHmetro antes de tiempo', text: 'El pHmetro se retiró antes de que el número dejara de cambiar. Esa lectura no es el pH de la solución.' },
  marca: { short: 'no llegar justo a la marca de la fiola', text: 'El nivel no quedó en la marca de la fiola, y la concentración no es la calculada.' },
  disolver: { short: 'pasar el acetato sin disolverlo del todo', text: 'Una parte del acetato quedó sin disolver en el vaso y no llegó a la fiola.' },
};

/** Constante de hidrólisis del acetato a 25 °C, y masa molar del acetato de sodio. */
const KH = 5.6e-10;
const MOLAR = 82.03;
/** Gramos que pide la guía de la práctica. */
export const MASS = 1.4;
export const FLASK = 100;
const BRIM = 106;
const SLOW_FROM = 90;
const WEIGH = { least: 0.5, most: 3, rate: 0.5 };
const CUP = { least: 20, most: 50, rate: 18 };
const STIR_TRAVEL = 4.5;
const STIR_SPEED = 2.6;
/** Segundos hasta que la lectura deja de cambiar. */
export const SETTLE = 2.2;

const round2 = (n: number) => Math.round(n * 100) / 100;
const ml = (n: number, digits = 1) => `${number(n, digits)}\u00a0mL`;
const acidity = (n: number) => `pH ${number(n, 2)}`;
const M = (n: number) => `${number(n, 3)}\u00a0M`;
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** Notación científica. */
export function scientific(n: number, digits = 2): string {
  let power = Math.floor(Math.log10(n));
  if (Number((n / 10 ** power).toFixed(digits)) >= 10) power++;
  return `${number(n / 10 ** power, digits)}\u00a0×\u00a010${power < 0 ? '⁻' : ''}${[...String(Math.abs(power))].map((d) => SUPER[Number(d)]).join('')}`;
}

/** pH de soluciones de sales, y constante de hidrólisis del acetato. */
export class HydrolysisRun extends Routine<HydrolysisToolId, NatureId> {
  /** Vaso que se mide, y pH anotado en cada uno. */
  probe = 0;
  readonly read: (number | null)[];
  /** Lectura del pHmetro en este momento; null si está fuera. */
  shown: number | null = null;
  private dip = 0;
  private from = 7;
  /** Solución que quedó en la punta, y si está mojada con agua. */
  private residue: number | null = null;
  wet = false;
  private rinse = 0;
  // Preparación de la solución de acetato.
  mass = 0;
  cupWater = 0;
  stir = 0;
  poured = 0;
  /** Gramos que llegaron a la fiola. */
  solute = 0;
  volume = 0;
  mix = 0;
  served = 0;
  private readonly noise: number[];
  private readonly slipped = new Set<HydrolysisSlipId>();

  constructor(readonly item: HydrolysisId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, NATURES.map(({ id, name }) => ({ id, name, hint: 'Compara su pH con 7: menor es ácida; mayor, básica; 7 es neutra.' })), random);
    this.read = item === 'sales' ? [null, null, null] : [null];
    this.noise = this.read.map(() => (random() - 0.5) * 0.04);
    if (item === 'hidrolisis' && mode === 'basico') {
      this.mass = MASS;
      this.cupWater = CUP.most;
      this.stir = 1;
    }
  }

  private get basic(): boolean { return this.mode === 'basico'; }
  private get salts(): boolean { return this.item === 'sales'; }

  get goals(): string[] {
    return this.salts
      ? ['Mide el pH de un vaso', 'Enjuaga el pHmetro con agua', 'Seca el pHmetro', 'Mide el pH de otro vaso', 'Enjuaga el pHmetro con agua', 'Seca el pHmetro', 'Mide el pH del último vaso', 'Guarda según su pH']
      : ['Pasa el acetato a la fiola', 'Completa con agua hasta la marca', 'Tapa y mezcla', 'Sirve un poco en el vaso', 'Mide el pH', 'Guarda según su pH'];
  }
  private get plan(): HydrolysisToolId[] { return this.salts ? ['phmetro', 'agua', 'papel', 'phmetro', 'agua', 'papel', 'phmetro'] : ['vaso', 'agua', 'tapon', 'fiola', 'phmetro']; }

  get ready(): boolean { return this.read.every((n) => n !== null); }
  /** Qué es la solución de cada vaso. */
  kind(i: number): NatureId { return this.salts ? SALTS[i].kind : 'basica'; }
  get products(): NatureId[] { return this.ready ? this.read.map((_, i) => this.kind(i)) : []; }
  override productName(id: NatureId): string { return this.salts ? SALTS.find((s) => s.kind === id)!.formula : 'NaCH₃COO'; }

  /** Concentración real del acetato en la fiola. */
  get molar(): number { return this.volume ? (this.solute / MOLAR / this.volume) * 1000 : 0; }
  truth(i: number): number { return (this.salts ? SALTS[i].pH : 14 + Math.log10(Math.sqrt(KH * this.molar))) + this.noise[i]; }

  /** El agua cae en el vaso y no en la fiola. */
  cupSide = true;
  get intoCup(): boolean { return !this.salts && this.poured < 1 && (this.basic || this.cupSide); }

  canGrab(tool: HydrolysisToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    if (tool === 'vaso') return !this.salts && this.poured < 1;
    return tool !== 'fiola' || (!this.salts && this.poured >= 1 && this.served < 1);
  }

  get reveal(): HydrolysisToolId | null {
    if (this.phase !== 'practica') return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.plan[this.step] ?? null;
  }

  protected problem(tool: HydrolysisToolId): string | null {
    if (tool === 'universal') return 'Solo da un color aproximado, y el CuSO₄ ya es azul. El pHmetro da el número.';
    if (tool === 'probeta') return 'Los vasos ya están servidos.';
    if (tool === 'sal') return 'El NaCl no cambia el pH del agua. Aquí se estudia el acetato.';
    return this.salts ? this.saltProblem(tool) : this.flaskProblem(tool);
  }

  private saltProblem(tool: HydrolysisToolId): string | null {
    switch (tool) {
      case 'bagueta': return 'Las soluciones ya están parejas.';
      case 'agua': return this.residue === null ? 'El pHmetro ya está limpio.' : null;
      case 'papel': return this.residue !== null ? 'Primero enjuágalo con agua: el papel solo no quita los restos.' : this.wet ? null : 'El pHmetro ya está seco.';
      default:
        if (this.basic && this.residue !== null) return 'Primero enjuaga el pHmetro: tiene restos del otro vaso.';
        if (this.basic && this.wet) return 'Primero sécalo con el papel.';
        return this.basic && this.read[this.probe] !== null ? 'Ese vaso ya está medido. Prueba con otro.' : null;
    }
  }

  private flaskProblem(tool: HydrolysisToolId): string | null {
    const marked = this.volume >= SLOW_FROM;
    switch (tool) {
      case 'acetato': return this.cupWater > 0 || this.poured ? 'El acetato ya está pesado.' : this.mass >= WEIGH.most ? 'Ya es demasiado acetato.' : null;
      case 'agua':
        if (this.mix >= 1) return 'La solución ya está lista.';
        if (this.intoCup) return !this.mass ? 'Primero se pesa el acetato, con el vaso seco.' : this.cupWater >= CUP.most ? 'El vaso ya tiene bastante agua.' : null;
        return this.poured < 1 ? 'Primero pasa el acetato disuelto a la fiola.' : this.volume >= (this.basic ? FLASK : BRIM) ? 'La fiola ya llegó a la marca.' : null;
      case 'bagueta': return this.cupWater && this.mass && this.poured < 1 ? (this.stir >= 1 ? 'El acetato ya está disuelto.' : null) : 'No hay nada que agitar en el vaso.';
      case 'vaso': return this.cupWater ? null : this.mass ? 'El sólido se queda en el vaso. Disuélvelo primero en un poco de agua.' : 'El vaso está vacío.';
      case 'tapon': return this.mix >= 1 ? 'La solución ya está pareja.' : !this.solute ? 'En la fiola todavía no hay acetato.' : marked ? null : 'Falta agua: la solución todavía no llega a la marca.';
      case 'fiola': return !marked ? 'Falta agua: la solución todavía no llega a la marca.' : this.mix < 1 ? 'Primero tapa la fiola y mezcla.' : null;
      default: return this.served < 1 ? 'El pHmetro no entra en la fiola. Sirve un poco de la solución terminada en el vaso.' : null;
    }
  }

  protected get pending(): { tool: HydrolysisToolId; text: string } | null {
    if (this.salts) return null;
    if (this.mass > 0 && this.mass < WEIGH.least) return { tool: 'acetato', text: 'Es muy poco acetato. Pesa cerca de 1,4 g.' };
    if (this.cupWater > 0 && this.cupWater < CUP.least) return { tool: 'agua', text: 'Es muy poca agua para disolver el acetato.' };
    if (this.poured > 0 && this.poured < 1) return { tool: 'vaso', text: 'Todavía queda solución en el vaso.' };
    if (this.served > 0 && this.served < 1) return { tool: 'fiola', text: 'Falta servir un poco más.' };
    return this.basic && this.step === 1 && this.volume > CUP.most ? { tool: 'agua', text: `Falta agua: la fiola tiene ${ml(this.volume, 0)}.` } : null;
  }

  override begin(tool: HydrolysisToolId): boolean {
    const started = super.begin(tool);
    if (!started) return false;
    if (tool === 'phmetro') {
      this.dip = 0;
      this.from = this.residue ?? 7;
    }
    this.rinse = 0;
    return true;
  }

  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (!active || this.paused) return;
    switch (active) {
      case 'phmetro': {
        this.dip = Math.min(SETTLE, this.dip + dt);
        // Los restos desvían la lectura; el agua, mucho menos.
        const real = this.truth(this.probe);
        const goal = this.residue !== null ? real + (this.residue - real) * 0.25 : this.wet ? real + (7 - real) * 0.06 : real;
        const left = this.dip >= SETTLE ? 0 : Math.exp(-this.dip * 2.4);
        this.shown = goal + (this.from - goal) * left;
        break;
      }
      case 'papel': this.rinse = Math.min(1, this.rinse + dt / 1); break;
      case 'acetato': this.mass = Math.min(WEIGH.most, this.mass + WEIGH.rate * dt); break;
      case 'agua':
        if (this.salts) this.rinse = Math.min(1, this.rinse + dt / 1.1);
        else if (this.intoCup) this.cupWater = Math.min(CUP.most, this.cupWater + CUP.rate * dt);
        else this.volume = Math.min(this.basic ? FLASK : BRIM, this.volume + (this.volume < SLOW_FROM ? 26 : 3) * dt);
        break;
      case 'bagueta': this.stir = Math.min(1, this.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL); break;
      case 'vaso': {
        const part = Math.min(1 - this.poured, dt / 1.4);
        this.poured = this.poured + part > 1 - 1e-9 ? 1 : this.poured + part;
        this.volume += this.cupWater * part;
        this.solute += this.mass * this.stir * part;
        break;
      }
      case 'tapon': this.mix = Math.min(1, this.mix + dt / 2.4); break;
      case 'fiola': this.served = Math.min(1, this.served + dt / 1.2); break;
      default:
    }
    if (this.enough && active !== 'phmetro') this.conclude(active);
  }

  get enough(): boolean {
    switch (this.active) {
      case 'phmetro': return this.dip >= SETTLE;
      case 'papel': return this.rinse >= 1;
      case 'acetato': return this.mass >= WEIGH.most;
      case 'agua': return this.salts ? this.rinse >= 1 : this.intoCup ? this.cupWater >= CUP.most : this.volume >= (this.basic ? FLASK : BRIM);
      case 'bagueta': return this.stir >= 1;
      case 'vaso': return this.poured >= 1;
      case 'tapon': return this.mix >= 1;
      case 'fiola': return this.served >= 1;
      default: return false;
    }
  }

  get gauge(): Gauge | null {
    const state = this.enough ? 'listo' : 'curso';
    switch (this.active) {
      // En avanzado no se avisa cuándo está estable: hay que mirar el número.
      case 'phmetro': return this.basic ? { text: this.enough ? 'Lectura estable' : 'Esperando la lectura', value: this.dip / SETTLE, state } : { text: acidity(this.shown ?? 7), value: (this.shown ?? 7) / 14, state: 'curso' };
      case 'papel': return { text: 'Secando', value: this.rinse, state };
      case 'acetato': return { text: `Balanza: ${grams(this.mass)}`, value: this.mass / WEIGH.most, mark: MASS / WEIGH.most, state: this.mass >= WEIGH.least ? 'listo' : 'curso' };
      case 'agua': {
        if (this.salts) return { text: 'Enjuagando', value: this.rinse, state };
        if (this.intoCup) return { text: `Vaso: ${ml(this.cupWater, 0)}`, value: this.cupWater / CUP.most, state: this.cupWater >= CUP.least ? 'listo' : 'curso' };
        const off = this.volume - FLASK;
        return { text: `Fiola: ${ml(this.volume)}`, value: this.volume / BRIM, mark: FLASK / BRIM, state: off > 1 ? 'exceso' : off >= -1 ? 'listo' : 'curso' };
      }
      case 'bagueta': return { text: `Disuelto: ${Math.floor(this.stir * 100)} %`, value: this.stir, state };
      case 'vaso': return { text: 'Pasando a la fiola', value: this.poured, state };
      case 'tapon': return { text: 'Mezclando', value: this.mix, state };
      case 'fiola': return { text: 'Sirviendo', value: this.served, state };
      default: return null;
    }
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    const free = !this.basic && ({
      phmetro: this.dip > 0.3, acetato: this.mass >= WEIGH.least, agua: !this.salts && (!this.intoCup || this.cupWater >= CUP.least),
    } as Partial<Record<HydrolysisToolId, boolean>>)[tool];
    if (this.enough || free) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    this.shown = null;
    this.message = this.pending?.text ?? ({
      phmetro: 'El número todavía cambiaba. Mantén ahí el pHmetro.', bagueta: 'Todavía queda acetato sin disolver.',
    } as Partial<Record<HydrolysisToolId, string>>)[tool] ?? 'Mantenlo en su sitio hasta completar la barra.';
  }

  private conclude(tool: HydrolysisToolId): void {
    const cup = this.intoCup;
    const settled = this.enough;
    this.active = null;
    this.paused = false;
    switch (tool) {
      case 'phmetro': {
        const value = round2(this.shown!);
        const name = this.salts ? SALTS[this.probe].formula : 'NaCH₃COO';
        this.read[this.probe] = value;
        if (this.residue !== null) this.slipped.add('enjuague');
        else if (this.wet) this.slipped.add('secar');
        if (!settled) this.slipped.add('lectura');
        this.residue = this.truth(this.probe);
        this.wet = false;
        this.shown = null;
        this.used.push(`${name}: ${acidity(value)}`);
        this.message = `${name}: ${acidity(value)}.`;
        break;
      }
      case 'papel': this.wet = false; this.used.push('pHmetro seco'); this.message = 'El pHmetro está limpio y seco.'; break;
      case 'acetato':
        this.mass = round2(this.mass);
        this.used.push(`Balanza: ${grams(this.mass)} de NaCH₃COO`);
        this.message = `La balanza marca ${grams(this.mass)}.`;
        break;
      case 'agua':
        if (this.salts) {
          this.residue = null;
          this.wet = true;
          this.used.push('pHmetro enjuagado');
          this.message = 'El pHmetro está limpio, pero mojado.';
        } else if (cup) {
          this.cupWater = Math.round(this.cupWater);
          this.used.push(`Agua en el vaso: ${ml(this.cupWater, 0)}`);
          this.message = `El vaso tiene ${ml(this.cupWater, 0)} de agua.`;
        } else {
          this.volume = Math.round(this.volume * 10) / 10;
          this.used.push(`Agua en la fiola: hasta ${ml(this.volume)}`);
          this.message = `La fiola tiene ${ml(this.volume)}.`;
        }
        break;
      case 'bagueta': this.used.push('Bagueta'); this.message = 'El acetato se disolvió.'; break;
      case 'vaso':
        if (this.stir < 1) this.slipped.add('disolver');
        this.used.push('Vaso vaciado y enjuagado en la fiola');
        this.message = this.stir < 1 ? 'En el vaso quedó acetato sin disolver.' : 'Todo el acetato pasó a la fiola.';
        break;
      case 'tapon': this.used.push('Tapa y mezcla'); this.message = 'La solución quedó pareja.'; break;
      default: this.used.push('Solución servida en el vaso'); this.message = 'El vaso tiene solución para medir.';
    }
  }

  get chemistry(): Chemistry {
    const acetate = 'CH₃COO⁻ + H₂O → CH₃COOH + OH⁻';
    if (!this.salts) {
      return this.cupWater > 0 && this.stir >= 1
        ? { now: true, equation: acetate, note: 'Unos pocos iones acetato toman H⁺ del agua y dejan OH⁻. Por eso la solución es básica.' }
        : { now: false, note: 'masa ÷ 82,03 g/mol ÷ 0,1 L da la molaridad del acetato de sodio.' };
    }
    if (this.active === 'phmetro' && this.probe === 1) return { now: true, equation: 'Cu²⁺ + H₂O → CuOH⁺ + H⁺', note: 'El ion Cu²⁺ atrae al agua y le hace soltar H⁺. Por eso la solución es ácida.' };
    if (this.active === 'phmetro' && this.probe === 0) return { now: true, equation: acetate, note: 'El acetato toma H⁺ del agua y deja OH⁻.' };
    return { now: false, note: 'Algunos iones reaccionan con el agua: eso es la hidrólisis. Los que vienen de ácidos y bases fuertes, como Na⁺ y Cl⁻, no lo hacen.' };
  }

  // ---------- Resultados ----------

  /** Concentración que se calcula con la masa pesada y la fiola de 100 mL. */
  private get nominal(): number { return Number((this.mass / MOLAR / (FLASK / 1000)).toFixed(3)); }
  private get hydroxide(): number { return 10 ** (this.read[0]! - 14); }
  /** Constante de hidrólisis, o diferencia media con el pH real. */
  get result(): number | null {
    if (!this.ready) return null;
    return this.salts ? this.read.reduce((sum: number, n, i) => sum + Math.abs(n! - SALTS[i].pH), 0) / 3 : this.hydroxide ** 2 / this.nominal;
  }
  get expected(): number { return this.salts ? 0 : KH; }
  show(n: number): string { return this.salts ? number(n, 2) : scientific(n, 1); }

  get slips(): HydrolysisSlipId[] {
    if (!this.ready || this.basic) return [];
    return [...this.slipped, ...(!this.salts && Math.abs(this.volume - FLASK) > 1 ? ['marca' as const] : [])];
  }

  get measures(): { name: string; value: string; bad?: boolean }[] {
    if (this.salts) return SALTS.map((s, i) => ({ name: `${s.formula} 0,1 M (pH real: ${number(s.pH, 2)})`, value: this.read[i] === null ? 'Sin medir' : acidity(this.read[i]), bad: this.read[i] !== null && Math.abs(this.read[i] - s.pH) > 0.1 }));
    return [
      { name: 'Acetato de sodio pesado', value: grams(this.mass) },
      { name: 'Volumen de la fiola', value: ml(this.volume), bad: this.slips.includes('marca') },
      { name: 'pH medido', value: this.read[0] === null ? 'Sin medir' : number(this.read[0], 2), bad: this.slips.includes('lectura') },
      { name: 'Kh conocida a 25 °C', value: this.show(KH) },
    ];
  }

  protected questions(): Question[] { return this.basic ? CONCEPTS[this.item] : this.salts ? this.saltSums() : this.sums(); }

  private saltSums(): Question[] {
    const pH = this.read[1]!;
    const h = 10 ** -pH;
    const m = (n: number) => `${scientific(n, 1)}\u00a0M`;
    return [{
      question: '¿Cuánto vale [H⁺] en el CuSO₄?', data: `Mediste ${acidity(pH)}. [H⁺] = 10 elevado a −pH.`,
      method: `10 elevado a −${number(pH, 2)} = ${m(h)}`,
      options: [
        [m(h)],
        [m(1e-14 / h), 'Esa es la de OH⁻. Aquí se pide la de H⁺.'],
        [m(h * 100), 'Revisa el exponente: debe estar cerca de −pH.'],
      ],
    }, {
      question: '¿Qué ion vuelve básico al acetato?', data: 'NaCH₃COO → Na⁺ + CH₃COO⁻',
      method: 'CH₃COO⁻ viene de un ácido débil: toma H⁺ del agua y deja OH⁻',
      options: [['CH₃COO⁻'], ['Na⁺', 'Na⁺ viene de una base fuerte y no reacciona con el agua.'], ['Los dos', 'Solo uno reacciona con el agua: el que viene de un ácido débil.']],
    }, {
      question: 'El NH₄Cl disuelto, ¿cómo será?', data: 'NH₄⁺ viene de una base débil y Cl⁻, de un ácido fuerte.',
      method: 'NH₄⁺ cede H⁺ al agua y Cl⁻ no reacciona: la solución es ácida',
      options: [['Ácida'], ['Básica', 'Para eso haría falta un ion que tome H⁺ del agua.'], ['Neutra', 'Uno de sus iones sí reacciona con el agua.']],
    }];
  }

  private sums(): Question[] {
    const { nominal: c, hydroxide: oh } = this;
    const pH = this.read[0]!;
    const shown = Number(oh.toPrecision(3));
    const kh = shown ** 2 / c;
    const m = (n: number) => `${scientific(n)}\u00a0M`;
    return [{
      question: '¿Qué molaridad tiene el acetato?', data: `Pesaste ${grams(this.mass)} para 100 mL. NaCH₃COO: 82,03 g/mol.`,
      method: `${grams(this.mass)} ÷ 82,03 g/mol ÷ 0,1 L = ${M(c)}`,
      options: [
        [M(c)],
        [M(c / 10), 'Revisa el volumen: 100 mL son 0,1 L, no 1 L.'],
        [M(this.mass * 10), 'Eso son gramos por litro. Falta dividir entre la masa molar.'],
      ],
    }, {
      question: '¿Cuánto vale [OH⁻]?', data: `Mediste ${acidity(pH)}. pH + pOH = 14.`,
      method: `pOH = 14 − ${number(pH, 2)} = ${number(14 - pH, 2)}, y [OH⁻] = 10 elevado a −${number(14 - pH, 2)} = ${m(oh)}`,
      options: [
        [m(oh)],
        [m(1e-14 / oh), 'Esa es la de H⁺. Para OH⁻ se usa el pOH.'],
        [m(oh * 100), 'Revisa el exponente: debe estar cerca de −pOH.'],
      ],
    }, {
      question: '¿Cuánto vale Kh?', data: `[CH₃COOH] = [OH⁻] = ${m(oh)}, y [CH₃COO⁻] = ${M(c)}.`,
      method: `Kh = [OH⁻] × [CH₃COOH] ÷ [CH₃COO⁻] = ${m(oh)} × ${m(oh)} ÷ ${M(c)} = ${this.show(kh)}`,
      options: [
        [this.show(kh)],
        [this.show(shown / c), 'Falta multiplicar por [CH₃COOH], que vale igual que [OH⁻].'],
        [this.show(shown ** 2), 'Falta dividir entre la concentración del acetato.'],
      ],
    }];
  }
}

const CONCEPTS: Record<HydrolysisId, Question[]> = {
  sales: [
    {
      question: '¿Todas las sales son neutras?', data: 'Mediste tres sales disueltas en agua.',
      method: 'Solo el NaCl dio cerca de 7. Algunos iones reaccionan con el agua y cambian el pH',
      options: [['No'], ['Sí', 'Mira los números: dos de ellas se alejan de 7.'], ['Solo las azules', 'La azul, CuSO₄, fue la ácida.']],
    },
    {
      question: '¿Por qué se enjuaga el pHmetro?', data: 'Entra en una solución y luego en otra.',
      method: 'Los restos de una solución cambiarían la lectura de la siguiente',
      options: [['Quita los restos'], ['Lo enfría', 'La temperatura no es el problema.'], ['Lo enciende', 'El agua no lo enciende.']],
    },
  ],
  hidrolisis: [
    {
      question: '¿Por qué el acetato da pH mayor que 7?', data: 'CH₃COO⁻ + H₂O → CH₃COOH + OH⁻',
      method: 'La reacción con el agua deja OH⁻, y eso vuelve básica la solución',
      options: [['Forma OH⁻'], ['Forma H⁺', 'Con H⁺ el pH sería menor que 7.'], ['Tiene sodio', 'Na⁺ no reacciona con el agua: el NaCl también lo tiene y es neutro.']],
    },
    {
      question: '¿Reaccionó mucho acetato?', data: 'El pH subió solo de 7 a cerca de 9.',
      method: 'A pH 9 hay unos 0,00001 M de OH⁻, y el acetato era 0,17 M: reaccionó menos de 1 de cada 10 000',
      options: [['Muy poco'], ['La mitad', 'El pH sería mucho más alto.'], ['Todo', 'El pH pasaría de 13.']],
    },
  ],
};
