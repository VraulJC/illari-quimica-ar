import type { Mode } from './materials';
import { type Chemistry, type Gauge, grams, number, percent, type Question, Routine } from './practice';

export type SolutionId = 'dilucion' | 'naoh';
export type SolutionToolId = 'agua' | 'soda' | 'sal' | 'pipeta' | 'probeta' | 'bagueta' | 'vaso' | 'tapon';
export type PlaceId = 'diluida' | 'concentrada' | 'plastico' | 'vidrio';

const NAMES: Record<SolutionToolId, string> = {
  agua: 'Agua', soda: 'Hidróxido de\u00a0sodio', sal: 'Sal común', pipeta: 'Pipeta', probeta: 'Probeta', bagueta: 'Bagueta', vaso: 'Vaso', tapon: 'Tapón',
};
export const solutionPlate = (id: SolutionToolId) => NAMES[id];
export const solutionToolName = (id: SolutionToolId) => ({ agua: 'H₂O', soda: 'NaOH', sal: 'NaCl' } as Partial<Record<SolutionToolId, string>>)[id] ?? NAMES[id];
export const solutionRack = (item: SolutionId): SolutionToolId[] => (item === 'dilucion'
  ? ['agua', 'soda', 'sal', 'pipeta', 'probeta', 'tapon'] : ['soda', 'agua', 'sal', 'bagueta', 'probeta', 'tapon']);
export const PLACES: Record<SolutionId, { id: PlaceId; name: string }[]> = {
  dilucion: [{ id: 'diluida', name: 'Diluida' }, { id: 'concentrada', name: 'Concentrada' }],
  naoh: [{ id: 'plastico', name: 'Plástico' }, { id: 'vidrio', name: 'Vidrio' }],
};

export type SolutionSlipId = 'aforo' | 'alicuota' | 'masa' | 'orden' | 'disolver';
export const SOLUTION_SLIPS: Record<SolutionSlipId, { short: string; text: string }> = {
  aforo: { short: 'no llegar justo a la marca de la fiola', text: 'El nivel no quedó en la marca de la fiola. Si falta agua, la solución sale más concentrada; si sobra, más diluida.' },
  alicuota: { short: 'tomar otro volumen de HCl 2 M', text: 'El volumen de HCl 2 M no fue el necesario para la concentración pedida.' },
  masa: { short: 'pesar otra masa de NaOH', text: 'La masa de NaOH no fue la necesaria para la concentración pedida.' },
  orden: { short: 'poner el ácido antes que el agua', text: 'El ácido se puso antes que el agua. No cambia la concentración, pero es peligroso: el ácido concentrado puede calentarse y salpicar.' },
  disolver: { short: 'pasar el NaOH sin disolverlo del todo', text: 'Una parte del NaOH quedó sin disolver en el vaso y no llegó a la fiola.' },
};

/** Volumen de la fiola, en mL, y lo máximo que admite. */
export const FLASK = 100;
export const BRIM = 106;
export const STOCK = 2;
const MOLAR = 40;
/** Agua con la que se empieza, para dejar lugar al ácido. */
const FIRST_WATER = 45;
const SLOW_FROM = 90;
const FAST = 30;
const SLOW = 3;
const PIPETTE = { least: 1, most: 60, rate: 11, empty: 40 };
const SODA = { least: 0.1, most: 1.5, rate: 0.28 };
const CUP = { least: 15, water: 30, most: 50, rate: 20 };
const POUR_S = 1.4;
const STIR_TRAVEL = 4.5;
const STIR_SPEED = 2.6;
const MIX_S = 2.4;
const round1 = (n: number) => Math.round(n * 10) / 10;
const ml = (n: number, digits = 1) => `${number(n, digits)}\u00a0mL`;

/** Preparar 100 mL de una solución: por dilución de HCl 2 M o disolviendo NaOH. */
export class SolutionRun extends Routine<SolutionToolId, PlaceId> {
  /** Molaridad que se pide. */
  readonly target: number;
  /** mL de líquido en la fiola. */
  volume = 0;
  /** mL de HCl 2 M en la fiola y en la pipeta. */
  acid = 0;
  aliquot = 0;
  /** La pipeta ya está llena: falta vaciarla. */
  loaded = false;
  private acidFirst = false;
  /** NaOH pesado y agua en el vaso. */
  soda = 0;
  cupWater = 0;
  stir = 0;
  poured = 0;
  /** Gramos de NaOH que llegaron a la fiola. */
  solute = 0;
  /** Dónde cae el agua cuando hay vaso. */
  probe: 'vaso' | 'fiola' = 'vaso';
  mix = 0;

  constructor(readonly item: SolutionId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [
      { id: 'diluida', name: 'HCl de la fiola', hint: 'El de la fiola tiene el mismo ácido repartido en más agua.' },
      { id: 'concentrada', name: 'HCl del vaso', hint: 'El del vaso sigue siendo 2 M: no se le agregó agua.' },
      { id: 'plastico', name: 'NaOH de la fiola', hint: 'El NaOH ataca el vidrio con el tiempo y puede pegar su tapa.' },
      { id: 'vidrio', name: 'Frasco de vidrio', hint: '' },
    ], random);
    const options = item === 'dilucion' ? [0.5, 0.6, 0.8, 1] : [0.15, 0.2, 0.25];
    this.target = mode === 'basico' ? (item === 'dilucion' ? 1 : 0.1) : options[Math.min(options.length - 1, Math.floor(random() * options.length))];
  }

  private get dilution(): boolean { return this.item === 'dilucion'; }
  private get basic(): boolean { return this.mode === 'basico'; }
  get formula(): string { return this.dilution ? 'HCl' : 'NaOH'; }
  molar(n: number): string { return `${number(n, this.dilution ? 2 : 3)}\u00a0M`; }
  /** La molaridad pedida, sin ceros de más. */
  get goal(): string { return `${String(this.target).replace('.', ',')}\u00a0M`; }
  /** mL de HCl 2 M, o gramos de NaOH, que hacen falta. */
  get needed(): number { return this.dilution ? (this.target * FLASK) / STOCK : Math.round(this.target * FLASK * MOLAR / 10) / 100; }

  get goals(): string[] {
    return this.dilution
      ? ['Pon agua hasta la mitad de la fiola', 'Toma 50 mL de HCl 2 M', 'Pasa el ácido a la fiola', 'Completa con agua hasta la marca', 'Tapa y mezcla', 'Guarda: ¿cuál es más diluida?']
      : ['Pesa 0,40 g de NaOH', 'Agrega agua al vaso', 'Agita hasta disolver', 'Pasa la solución a la fiola', 'Completa con agua hasta la marca', 'Tapa y mezcla', 'Guarda: ¿en qué frasco va?'];
  }
  private get plan(): SolutionToolId[] { return this.dilution ? ['agua', 'pipeta', 'pipeta', 'agua', 'tapon'] : ['soda', 'agua', 'bagueta', 'vaso', 'agua', 'tapon']; }

  get ready(): boolean { return this.mix >= 1; }
  get products(): PlaceId[] { return !this.ready ? [] : this.dilution ? ['diluida', 'concentrada'] : ['plastico']; }
  /** El agua cae en el vaso y no en la fiola. */
  get intoCup(): boolean { return !this.dilution && this.poured < 1 && (this.basic || this.probe === 'vaso'); }

  canGrab(tool: SolutionToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    return tool !== 'vaso' || (!this.dilution && this.poured < 1 && (!this.basic || this.step === 3));
  }

  get reveal(): SolutionToolId | null {
    if (this.phase !== 'practica') return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.plan[this.step] ?? null;
  }

  protected problem(tool: SolutionToolId): string | null {
    if (tool === 'sal') return `La sal común no sirve: la solución que se pide es de ${this.formula}.`;
    if (tool === 'probeta') return this.dilution ? 'La probeta es menos exacta. Para pasar un volumen preciso se usa la pipeta.' : 'La probeta es menos exacta. El volumen final lo da la marca de la fiola.';
    if (tool === 'soda' && this.dilution) return 'El NaOH neutralizaría el ácido. Aquí solo se agrega agua.';
    const solute = this.dilution ? this.acid > 0 : this.solute > 0;
    if (this.basic && tool !== this.plan[this.step]) {
      if (this.step === this.plan.length - 1) return 'La solución ya llegó a la marca. Tápala y mézclala.';
      if (tool === 'tapon') return 'Todavía no: falta completar la solución.';
      if (this.dilution) return tool === 'pipeta' ? (solute ? 'El ácido ya está en la fiola. Falta agua.' : 'Primero va el agua: si cae sobre el ácido, puede salpicar.') : 'Ya hay agua suficiente por ahora. Falta el ácido.';
      if (tool === 'soda') return 'El NaOH ya está pesado.';
      if (tool === 'bagueta') return this.step < 2 ? 'Todavía no hay nada que agitar: falta NaOH o agua.' : 'El NaOH ya está disuelto.';
      return this.step === 0 ? 'Primero se pesa el NaOH, con el vaso seco.' : 'Ya hay agua suficiente por ahora.';
    }
    switch (tool) {
      case 'agua':
        if (this.intoCup) return !this.soda ? 'Primero se pesa el NaOH, con el vaso seco.' : this.cupWater >= CUP.most ? 'El vaso ya tiene bastante agua.' : null;
        if (!this.dilution && this.poured < 1) return 'Primero pasa el NaOH disuelto a la fiola.';
        if (this.dilution && !this.acid && this.volume >= FLASK / 2) return 'Deja lugar para el ácido.';
        return this.volume >= BRIM ? 'La fiola está llena.' : null;
      case 'pipeta': return !this.loaded && this.volume >= FLASK - 1 ? 'La fiola está llena: ya no cabe más ácido.' : null;
      case 'soda': return this.cupWater > 0 ? 'El vaso ya tiene agua: ya no se puede pesar bien.' : this.soda >= SODA.most ? 'Ya es demasiado NaOH.' : null;
      case 'bagueta': return this.cupWater && this.soda ? (this.stir >= 1 ? 'El NaOH ya está disuelto.' : null) : 'Todavía no hay nada que agitar: falta NaOH o agua.';
      case 'vaso': return this.cupWater ? null : this.soda ? 'El sólido se queda en el vaso. Disuélvelo primero en un poco de agua.' : 'El vaso está vacío.';
      case 'tapon': return !solute ? `En la fiola todavía no hay ${this.formula}.` : this.volume < SLOW_FROM ? 'Falta agua: la solución todavía no llega a la marca.' : null;
    }
  }

  protected get pending(): { tool: SolutionToolId; text: string } | null {
    if (this.loaded) return { tool: 'pipeta', text: 'La pipeta está llena. Vacíala en la fiola.' };
    if (this.aliquot > 0) return { tool: 'pipeta', text: `La pipeta todavía no llega a ${ml(this.needed, 0)}.` };
    if (this.poured > 0 && this.poured < 1) return { tool: 'vaso', text: 'Todavía queda solución en el vaso.' };
    if (this.soda > 0 && this.soda < (this.basic ? this.needed : SODA.least)) return { tool: 'soda', text: this.basic ? `Faltan ${grams(this.needed - this.soda)} de NaOH.` : 'Es muy poco NaOH para pesarlo bien.' };
    if (this.cupWater > 0 && this.cupWater < (this.basic ? CUP.water : CUP.least)) return { tool: 'agua', text: 'Es muy poca agua para disolver el NaOH.' };
    if (!this.basic) return null;
    if (this.stir > 0 && this.stir < 1) return { tool: 'bagueta', text: 'Todavía queda NaOH sin disolver.' };
    const mark = this.waterMark;
    return this.plan[this.step] === 'agua' && !this.intoCup && this.volume > this.before && this.volume < mark ? { tool: 'agua', text: `Falta agua: la fiola tiene ${ml(this.volume, 0)}.` } : null;
  }
  /** Volumen de la fiola al empezar el paso. */
  private before = 0;
  /** Hasta dónde llega el agua ahora. */
  private get waterMark(): number {
    if (this.dilution && !this.acid) return this.basic ? FIRST_WATER : FLASK / 2;
    return this.basic ? FLASK : BRIM;
  }

  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (!active || this.paused) return;
    switch (active) {
      case 'agua':
        if (this.intoCup) this.cupWater = Math.min(this.basic ? CUP.water : CUP.most, this.cupWater + CUP.rate * dt);
        else this.volume = Math.min(this.waterMark, this.volume + (this.volume < SLOW_FROM ? FAST : SLOW) * dt);
        break;
      case 'pipeta':
        if (!this.loaded) this.aliquot = Math.min(this.basic ? this.needed : PIPETTE.most, this.aliquot + PIPETTE.rate * (this.basic ? 2 : 1) * dt);
        else {
          const drop = Math.min(this.aliquot, PIPETTE.empty * dt);
          const fits = Math.min(drop, BRIM - this.volume);
          if (!this.volume) this.acidFirst = true;
          this.aliquot -= drop;
          this.acid += fits;
          this.volume += fits;
        }
        break;
      case 'soda': this.soda = Math.min(this.basic ? this.needed : SODA.most, this.soda + SODA.rate * dt); break;
      case 'bagueta': this.stir = Math.min(1, this.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL); break;
      case 'vaso': {
        const part = Math.min(1 - this.poured, dt / POUR_S);
        this.poured += part;
        if (this.poured > 1 - 1e-9) this.poured = 1;
        this.volume += this.cupWater * part;
        this.solute += this.soda * this.stir * part;
        break;
      }
      case 'tapon': this.mix = Math.min(1, this.mix + dt / MIX_S); break;
      default:
    }
    if (this.enough) this.conclude(active);
  }

  get enough(): boolean {
    switch (this.active) {
      case 'agua': return this.intoCup ? this.cupWater >= (this.basic ? CUP.water : CUP.most) : this.volume >= this.waterMark;
      case 'pipeta': return this.loaded ? this.aliquot <= 0 : this.aliquot >= (this.basic ? this.needed : PIPETTE.most);
      case 'soda': return this.soda >= (this.basic ? this.needed : SODA.most);
      case 'bagueta': return this.stir >= 1;
      case 'vaso': return this.poured >= 1;
      case 'tapon': return this.mix >= 1;
      default: return false;
    }
  }

  get gauge(): Gauge | null {
    const state = this.enough ? 'listo' : 'curso';
    switch (this.active) {
      case 'agua': {
        if (this.intoCup) return { text: `Vaso: ${ml(this.cupWater, 0)}`, value: this.cupWater / (this.basic ? CUP.water : CUP.most), state: this.cupWater >= CUP.least ? 'listo' : 'curso' };
        if (this.waterMark < FLASK) return { text: `Fiola: ${ml(this.volume, 0)}`, value: this.volume / this.waterMark, state };
        const off = this.volume - FLASK;
        return { text: `Fiola: ${ml(this.volume)}`, value: this.volume / BRIM, mark: FLASK / BRIM, state: off > 1 ? 'exceso' : off >= -1 ? 'listo' : 'curso' };
      }
      case 'pipeta': return { text: `Pipeta: ${ml(this.aliquot)}`, value: this.aliquot / (this.basic ? this.needed : PIPETTE.most), state };
      case 'soda': return { text: `Balanza: ${grams(this.soda)}`, value: this.soda / (this.basic ? this.needed : SODA.most), state };
      case 'bagueta': return { text: `Disuelto: ${Math.floor(this.stir * 100)} %`, value: this.stir, state };
      case 'vaso': return { text: 'Pasando a la fiola', value: this.poured, state };
      case 'tapon': return { text: 'Mezclando', value: this.mix, state };
      default: return null;
    }
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    // En avanzado cada quien decide cuánto; en básico se llega a la cantidad pedida.
    const free = !this.basic && ({
      agua: this.intoCup ? this.cupWater >= CUP.least : true, pipeta: !this.loaded && this.aliquot >= PIPETTE.least, soda: this.soda >= SODA.least,
    } as Partial<Record<SolutionToolId, boolean>>)[tool];
    if (this.enough || free) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    if (!this.basic && tool === 'pipeta' && !this.loaded) this.aliquot = 0;
    this.message = this.pending?.text ?? (tool === 'bagueta' ? 'Todavía queda NaOH sin disolver.' : 'Mantenlo en su sitio hasta completar la barra.');
  }

  private conclude(tool: SolutionToolId): void {
    const cup = this.intoCup;
    this.active = null;
    this.paused = false;
    switch (tool) {
      case 'agua':
        if (cup) {
          this.cupWater = Math.round(this.cupWater);
          this.used.push(`Agua en el vaso: ${ml(this.cupWater, 0)}`);
          this.message = `El vaso tiene ${ml(this.cupWater, 0)} de agua.`;
        } else {
          this.volume = round1(this.volume);
          this.used.push(`Agua en la fiola: hasta ${ml(this.volume, this.volume % 1 ? 1 : 0)}`);
          this.message = `La fiola tiene ${ml(this.volume, this.volume % 1 ? 1 : 0)}.`;
        }
        break;
      case 'pipeta':
        if (!this.loaded) {
          this.aliquot = round1(this.aliquot);
          this.loaded = true;
          this.used.push(`Pipeta: ${ml(this.aliquot)} de HCl 2 M`);
          this.message = `La pipeta tiene ${ml(this.aliquot)} de HCl 2 M. Llévala a la fiola.`;
        } else {
          this.loaded = false;
          this.aliquot = 0;
          this.acid = round1(this.acid);
          this.volume = round1(this.volume);
          this.used.push('Pipeta vaciada en la fiola');
          this.message = `La fiola tiene ${ml(this.acid)} de HCl 2 M${this.volume > this.acid ? ' con agua' : ''}.`;
        }
        break;
      case 'soda':
        this.soda = Math.round(this.soda * 100) / 100;
        this.used.push(`Balanza: ${grams(this.soda)} de NaOH`);
        this.message = `La balanza marca ${grams(this.soda)}.`;
        break;
      case 'bagueta': this.used.push('Bagueta'); this.message = 'El NaOH se disolvió. El vaso se siente tibio.'; break;
      case 'vaso':
        this.volume = round1(this.volume);
        this.solute = Math.round(this.solute * 1000) / 1000;
        this.used.push('Vaso vaciado en la fiola');
        this.message = this.stir < 1 ? 'En el vaso quedó NaOH sin disolver.' : 'Todo el NaOH pasó a la fiola.';
        break;
      default: this.used.push('Tapa y mezcla'); this.message = 'La solución quedó pareja.';
    }
    this.before = this.volume;
  }

  get chemistry(): Chemistry {
    if (this.dilution) return { now: false, note: 'Diluir no es una reacción: los mismos moles de HCl se reparten en más agua. Por eso C₁ × V₁ = C₂ × V₂.' };
    const dissolving = this.cupWater > 0 && this.stir < 1;
    return dissolving
      ? { now: true, equation: 'NaOH(s) → Na⁺ + OH⁻', note: 'El NaOH se separa en iones y libera calor.' }
      : { now: false, note: 'masa = M × V × 40 g/mol. M es la molaridad y V, el volumen en litros: 100 mL son 0,1 L.' };
  }

  // ---------- Resultados ----------

  /** Molaridad que quedó. */
  get result(): number | null { return this.ready ? (this.dilution ? (this.acid * STOCK) / this.volume : this.solute / MOLAR / (this.volume / 1000)) : null; }
  get expected(): number { return this.target; }
  show(n: number): string { return this.molar(n); }

  get measures(): { name: string; value: string; bad?: boolean }[] {
    const has = (id: SolutionSlipId) => this.slips.includes(id);
    return [
      { name: 'Solución pedida', value: `100 mL de ${this.formula} ${this.goal}` },
      ...(this.dilution ? [
        { name: 'HCl 2 M necesario', value: ml(this.needed) },
        { name: 'HCl 2 M usado', value: ml(this.acid), bad: has('alicuota') },
      ] : [
        { name: 'NaOH necesario', value: grams(this.needed) },
        { name: 'NaOH pesado', value: grams(this.soda), bad: has('masa') },
        { name: 'NaOH que llegó a la fiola', value: `${number(this.solute, 3)} g`, bad: has('disolver') },
      ]),
      { name: 'Volumen final', value: ml(this.volume), bad: has('aforo') },
    ];
  }

  get slips(): SolutionSlipId[] {
    if (!this.ready || this.basic) return [];
    const slips: SolutionSlipId[] = [];
    const off = (used: number) => Math.abs(used / this.needed - 1);
    if (this.dilution && off(this.acid) > 0.06) slips.push('alicuota');
    if (!this.dilution && off(this.soda) > 0.06) slips.push('masa');
    if (!this.dilution && this.stir < 1) slips.push('disolver');
    if (Math.abs(this.volume - FLASK) > 1) slips.push('aforo');
    if (this.acidFirst) slips.push('orden');
    return slips;
  }

  protected questions(): Question[] {
    return this.basic ? (this.dilution ? DILUTION_CONCEPTS : SODA_CONCEPTS) : this.sums();
  }

  private sums(): Question[] {
    const { target, needed, volume } = this;
    const value = this.result!;
    const shown = Number(value.toFixed(this.dilution ? 2 : 3));
    const off = Math.abs(shown - target) / target;
    const m = (n: number) => this.molar(n);
    const first: Question = this.dilution ? {
      question: `¿Cuánto HCl 2 M hacía falta para 100 mL de HCl ${this.goal}?`, data: 'C₁ × V₁ = C₂ × V₂',
      method: `${this.goal} × 100 mL ÷ 2 M = ${ml(needed)}`,
      options: [
        [ml(needed)],
        [ml(target * FLASK), 'Falta dividir entre la concentración inicial, 2 M.'],
        [ml((STOCK * FLASK) / target), 'Está al revés: la concentración pedida va arriba.'],
        [ml(FLASK - needed), 'Ese es el volumen que se completa con agua.'],
      ],
    } : {
      question: `¿Cuánto NaOH hacía falta para 100 mL de NaOH ${this.goal}?`, data: 'masa = M × V × masa molar. NaOH: 40 g/mol.',
      method: `${this.goal} × 0,1 L × 40 g/mol = ${grams(needed)}`,
      options: [
        [grams(needed)],
        [grams(target * MOLAR), 'Eso es para 1 L. Aquí se preparan 0,1 L.'],
        [grams((target * 0.1) / MOLAR * 100), 'Los moles se multiplican por la masa molar, no se dividen.'],
      ],
    };
    const second: Question = this.dilution ? {
      question: '¿Qué molaridad quedó en tu fiola?', data: `Pusiste ${ml(this.acid)} de HCl 2 M y el volumen final fue ${ml(volume)}.`,
      method: `2 M × ${ml(this.acid)} ÷ ${ml(volume)} = ${m(value)}`,
      options: [
        [m(value)],
        [m(this.acid / volume), 'Falta multiplicar por la concentración inicial, 2 M.'],
        [m((STOCK * this.acid) / Math.max(1, volume - this.acid)), 'Se divide entre el volumen total, no solo entre el agua.'],
        [m(STOCK), 'La concentración baja al agregar agua.'],
      ],
    } : {
      question: '¿Qué molaridad quedó en tu fiola?', data: `Llegaron ${number(this.solute, 3)} g de NaOH a la fiola y el volumen final fue ${ml(volume)}. NaOH: 40 g/mol.`,
      method: `${number(this.solute, 3)} g ÷ 40 g/mol ÷ ${number(volume / 1000, 4)} L = ${m(value)}`,
      options: [
        [m(value)],
        [m(value / 10), 'Revisa el volumen: 100 mL son 0,1 L, no 1 L.'],
        [m((this.solute / volume) * 1000), 'Eso son gramos por litro. Falta dividir entre la masa molar.'],
      ],
    };
    return [first, second, {
      question: '¿Cuál es el porcentaje de error?', data: `Obtuviste ${m(value)} y se pedía ${this.goal}.`,
      method: `|${m(value)} − ${this.goal}| ÷ ${this.goal} × 100 = ${percent(off)}`,
      options: [
        [percent(off)],
        [percent(shown / target), 'Eso es lo obtenido entre lo pedido. El error usa la diferencia.'],
        [percent(off + 1 + shown / target), 'Se resta el valor pedido, no se suma.'],
      ],
    }];
  }
}

const DILUTION_CONCEPTS: Question[] = [
  {
    question: 'Al agregar agua, ¿qué cambió?', data: 'Había 50 mL de HCl 2 M y quedaron 100 mL de HCl 1 M.',
    method: '2 M × 0,05 L = 1 M × 0,1 L = 0,1 mol: los moles son los mismos y la concentración baja',
    options: [
      ['La concentración'],
      ['Los moles de HCl', 'El ácido no se fue ni se gastó: hay 0,1 mol antes y después.'],
      ['Las dos cosas', 'Solo cambió el volumen, y con él la concentración. Los moles siguen siendo 0,1.'],
    ],
  },
  {
    question: '¿Cuánto HCl 2 M usarías para 100 mL de HCl 0,5 M?', data: 'C₁ × V₁ = C₂ × V₂',
    method: '0,5 M × 100 mL ÷ 2 M = 25 mL',
    options: [
      ['25 mL'],
      ['50 mL', 'Con 50 mL sale 1 M, como ahora. Se pide la mitad.'],
      ['100 mL', 'Eso sería HCl 2 M sin diluir.'],
    ],
  },
];
const SODA_CONCEPTS: Question[] = [
  {
    question: '¿Por qué se completa hasta la marca?', data: 'La molaridad usa el volumen de toda la solución.',
    method: 'El volumen que cuenta es el de la solución completa, y es el que señala la marca',
    options: [
      ['Da el volumen total'],
      ['Ahorra agua', 'No es por ahorrar: lo que importa es el volumen final.'],
      ['Evita que se enfríe', 'La marca mide volumen, no temperatura.'],
    ],
  },
  {
    question: '¿Cuánto NaOH pesarías para 100 mL de NaOH 0,2 M?', data: 'Para 0,1 M pesaste 0,40 g.',
    method: '0,2 M × 0,1 L × 40 g/mol = 0,80 g',
    options: [
      ['0,80 g'],
      ['0,40 g', 'Con esa masa sale 0,1 M. Se pide el doble de concentración.'],
      ['0,20 g', 'Con menos soluto, la solución sale más diluida.'],
    ],
  },
];
