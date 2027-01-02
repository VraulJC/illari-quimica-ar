import type { Mode } from './materials';
import { type Chemistry, type Gauge, number, type Question, Routine } from './practice';

export type TitrationId = 'hcl' | 'vinagre';
export type TitrationToolId = 'pipeta' | 'soda' | 'indicador' | 'agua' | 'universal' | 'probeta' | 'llave';
export type PinkId = 'palido' | 'intenso';

const NAMES: Record<TitrationToolId, string> = {
  pipeta: 'Pipeta', soda: 'Hidróxido de\u00a0sodio', indicador: 'Fenolftaleína', agua: 'Agua', universal: 'Indicador universal', probeta: 'Probeta', llave: 'Llave',
};
export const titrationPlate = (id: TitrationToolId) => NAMES[id];
export const titrationToolName = (id: TitrationToolId) => ({ soda: 'NaOH', agua: 'H₂O', llave: 'Llave de la bureta' } as Partial<Record<TitrationToolId, string>>)[id] ?? NAMES[id];
export const TITRATION_RACK: TitrationToolId[] = ['pipeta', 'soda', 'indicador', 'agua', 'universal', 'probeta'];
export const PINKS: { id: PinkId; name: string }[] = [{ id: 'palido', name: 'Rosa\u00a0pálido' }, { id: 'intenso', name: 'Rosa\u00a0intenso' }];

export type TitrationSlipId = 'enjuague' | 'exceso' | 'indicador' | 'marca';
export const TITRATION_SLIPS: Record<TitrationSlipId, { short: string; text: string }> = {
  enjuague: { short: 'no enjuagar la bureta con NaOH', text: 'La bureta no se enjuagó con NaOH. El agua que tenía diluyó el NaOH, se gastó más y el ácido parece más concentrado.' },
  exceso: { short: 'pasarse del primer rosa', text: 'Cayó NaOH de más después del primer rosa. El volumen gastado es mayor que el necesario.' },
  indicador: { short: 'poner el indicador tarde', text: 'La fenolftaleína se puso después de empezar. Sin ella no se ve cuándo termina la neutralización.' },
  marca: { short: 'no llegar justo a la marca de la fiola', text: 'El nivel no quedó en la marca de la fiola, y el vinagre no quedó diluido en 50 mL exactos.' },
};

export const BURETTE = 25;
/** Fiola del vinagre: su volumen y lo máximo que admite. */
export const FLASK_50 = 50;
const BRIM = 53;
const SLOW_FROM = 45;
/** g/mol del ácido acético. */
const ACETIC = 60.05;
const RINSE = 5;
/** Un chorro menor que esto enjuaga; uno mayor llena. */
const RINSE_MOST = 8;
const FILL_RATE = 9;
const DROPS = 3;
const DROP_S = 0.45;
const WATER_MOST = 30;
/** mL por segundo con la llave apenas abierta, y lo que aumenta al abrirla toda. */
const DRIP = 0.3;
const OPEN = 4;
/** mL de más que todavía dejan un rosa pálido. */
const PALE = 0.3;
/** El agua de una bureta sin enjuagar deja el NaOH a esta fracción. */
const WET = 0.95;

const round1 = (n: number) => Math.round(n * 10) / 10;
const reading = (n: number) => Math.round(n * 20) / 20;
const ml = (n: number, digits = 1) => `${number(n, digits)}\u00a0mL`;
const millimoles = (n: number) => `${number(n, 3)}\u00a0mmol`;
const M = (n: number) => `${number(n, 3)}\u00a0M`;

/** Valorar un ácido con NaOH y fenolftaleína. */
export class TitrationRun extends Routine<TitrationToolId, PinkId> {
  /** Molaridad del ácido que se mide: el HCl, o el ácido acético del vinagre. */
  readonly acid: number;
  readonly base: number;
  aliquot = 0;
  /** La pipeta ya está llena: falta vaciarla. */
  loaded = false;
  /** mL de vinagre en la fiola, y volumen de la fiola. */
  vinegar = 0;
  volume = 0;
  /** mL de muestra, de agua y gotas de indicador en el matraz. */
  sample = 0;
  water = 0;
  drops = 0;
  /** NaOH que hay en la bureta y el que ya cayó. */
  level = 0;
  used_ml = 0;
  /** Cuánto se abre la llave, de 0 a 1. */
  opening = 0;
  done = false;
  private rinsed = false;
  private strength = 1;
  private late = false;

  constructor(readonly item: TitrationId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, PINKS.map(({ id }) => ({ id, name: 'Matraz', hint: 'Mira el matraz: el color apenas se nota. Ese es el punto final correcto.' })), random);
    const basic = mode === 'basico';
    this.base = item === 'hcl' ? 0.05 : 0.1;
    this.acid = item === 'hcl' ? (basic ? 0.1 : Math.round((0.085 + random() * 0.025) * 1000) / 1000) : ((basic ? 5 : 4 + random() * 2) * 10) / ACETIC;
    if (!basic) return;
    if (item === 'hcl') {
      this.level = BURETTE;
      this.rinsed = true;
    } else {
      this.vinegar = 5;
      this.volume = FLASK_50;
      this.sample = 10;
    }
  }

  private get basic(): boolean { return this.mode === 'basico'; }
  /** El vinagre se diluye antes de valorarlo. */
  get dilutes(): boolean { return this.item === 'vinagre' && !this.basic; }
  /** La fiola ya llegó a su marca y se puede tomar de ella. */
  get diluted(): boolean { return this.vinegar > 0 && this.volume >= SLOW_FROM; }
  /** La pipeta trabaja con el vinagre y la fiola, no con el matraz. */
  get toFlask(): boolean { return this.dilutes && !this.vinegar; }
  /** El agua cae en la fiola y no en el matraz. */
  get intoFlask(): boolean { return this.dilutes && !this.sample && !this.loaded; }
  get sampleName(): string { return this.item === 'hcl' ? 'HCl' : 'vinagre diluido'; }

  get goals(): string[] {
    return this.item === 'hcl'
      ? ['Toma 10 mL de HCl', 'Pásalo al matraz', 'Agrega fenolftaleína', 'Abre la llave hasta ver rosa', 'Guarda: ¿cómo quedó el color?']
      : ['Enjuaga la bureta con NaOH', 'Llena la bureta con NaOH', 'Agrega fenolftaleína', 'Abre la llave hasta ver rosa', 'Guarda: ¿cómo quedó el color?'];
  }
  private get plan(): TitrationToolId[] { return this.item === 'hcl' ? ['pipeta', 'pipeta', 'indicador', 'llave'] : ['soda', 'soda', 'indicador', 'llave']; }

  /** mL de NaOH que neutralizan todo el ácido del matraz. */
  get equivalence(): number {
    const molar = this.item === 'hcl' ? this.acid : this.volume ? (this.acid * this.vinegar) / this.volume : 0;
    return (this.sample * molar) / (this.base * this.strength);
  }
  get over(): number { return this.sample ? this.used_ml - this.equivalence : 0; }
  /** Intensidad del rosa, de 0 a 1. */
  get pink(): number { return this.drops > 0 && this.sample && this.over >= 0 ? Math.min(1, 0.16 + this.over / 1.6) : 0; }
  /** Falta poco: cada gota deja un rosa que se va al agitar. */
  get near(): boolean { return this.drops > 0 && this.over < 0 && this.used_ml > this.equivalence * 0.85; }

  get ready(): boolean { return this.done; }
  get products(): PinkId[] { return this.done ? [this.over > PALE ? 'intenso' : 'palido'] : []; }

  canGrab(_tool: TitrationToolId): boolean { return this.phase === 'practica' && !this.active && !this.done; }

  get reveal(): TitrationToolId | null {
    if (this.phase !== 'practica') return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.plan[this.step] ?? null;
  }

  protected problem(tool: TitrationToolId): string | null {
    if (tool === 'universal') return 'El indicador universal cambia de a poco. La fenolftaleína cambia de golpe al final.';
    if (tool === 'probeta') return 'La probeta es menos exacta. Para la muestra se usa la pipeta, y el NaOH se mide con la bureta.';
    if (this.basic && tool !== this.plan[this.step]) {
      switch (tool) {
        case 'pipeta': return 'El matraz ya tiene su muestra de ácido.';
        case 'soda': return 'La bureta ya tiene NaOH.';
        case 'agua': return 'Aquí no hace falta agua. Tampoco cambiaría el resultado: los moles de ácido son los mismos.';
        case 'indicador': return this.sample ? this.drops ? 'Con tres gotas basta.' : 'Primero prepara la bureta.' : 'Primero va el ácido en el matraz.';
        default: return !this.sample ? 'El matraz está vacío: no hay ácido que neutralizar.' : this.level ? 'Falta el indicador: sin él no verías el final.' : 'La bureta está vacía.';
      }
    }
    switch (tool) {
      case 'pipeta':
        if (this.loaded) return null;
        if (this.sample) return 'El matraz ya tiene su muestra.';
        return this.dilutes && this.vinegar && !this.diluted ? 'Falta agua: completa la fiola hasta la marca.' : null;
      case 'agua':
        if (this.intoFlask) return !this.vinegar ? 'Primero va el vinagre en la fiola.' : this.volume >= BRIM ? 'La fiola está llena.' : null;
        return !this.sample ? 'Primero va el ácido en el matraz.' : this.water >= WATER_MOST ? 'El matraz ya tiene bastante agua.' : null;
      case 'soda': return this.level > 1 ? 'La bureta ya tiene NaOH.' : null;
      case 'indicador': return !this.sample ? 'Primero va el ácido en el matraz.' : this.drops ? 'Con tres gotas basta.' : null;
      default: return !this.sample ? 'El matraz está vacío: no hay ácido que neutralizar.' : this.level <= 0 ? 'La bureta está vacía.' : null;
    }
  }

  protected get pending(): { tool: TitrationToolId; text: string } | null {
    if (this.loaded) return { tool: 'pipeta', text: `La pipeta está llena. Vacíala en ${this.toFlask ? 'la fiola' : 'el matraz'}.` };
    if (this.aliquot > 0) return { tool: 'pipeta', text: 'La pipeta todavía no llega a 10 mL.' };
    if (this.drops > 0 && this.drops < DROPS) return { tool: 'indicador', text: 'Faltan gotas de fenolftaleína.' };
    return this.basic && this.level > 0 && this.step < 2 && this.item === 'vinagre' ? { tool: 'soda', text: 'Falta NaOH en la bureta.' } : null;
  }

  /** Lo menos y lo más que se toma con la pipeta. */
  private get draw(): { least: number; most: number; rate: number } {
    if (this.toFlask) return { least: 1, most: 5, rate: 1.4 };
    return this.basic ? { least: 10, most: 10, rate: 6 } : { least: 5, most: 10, rate: 3.5 };
  }
  private get fillGoal(): number { return this.basic && !this.rinsed ? RINSE : BURETTE; }

  tick(dt: number): void {
    const { active } = this;
    if (!active || this.paused) return;
    switch (active) {
      case 'pipeta':
        if (!this.loaded) this.aliquot = Math.min(this.draw.most, this.aliquot + this.draw.rate * dt);
        else {
          const drop = Math.min(this.aliquot, 9 * dt);
          this.aliquot -= drop;
          if (this.emptying === 'fiola') this.vinegar += drop, this.volume += drop;
          else this.sample += drop;
        }
        break;
      case 'agua':
        if (this.intoFlask) this.volume = Math.min(BRIM, this.volume + (this.volume < SLOW_FROM ? 18 : 1.6) * dt);
        else this.water = Math.min(WATER_MOST, this.water + 12 * dt);
        break;
      case 'soda': this.level = Math.min(this.fillGoal, this.level + FILL_RATE * dt); break;
      case 'indicador': this.drops = Math.min(DROPS, this.drops + dt / DROP_S); break;
      case 'llave': {
        // En básico la llave se cierra un poco sola cuando falta poco.
        const slow = this.basic && this.over > -1.2;
        const flow = Math.min(this.level, (DRIP + (slow ? 0 : OPEN * this.opening ** 2)) * dt);
        this.level -= flow;
        this.used_ml += flow;
        break;
      }
      default:
    }
    if (this.enough) this.conclude(active);
  }
  /** A dónde va lo que hay en la pipeta; se decide al empezar a vaciarla. */
  private emptying: 'fiola' | 'matraz' = 'matraz';

  override begin(tool: TitrationToolId): boolean {
    if (tool === 'pipeta' && !this.vinegar) this.emptying = this.dilutes ? 'fiola' : 'matraz';
    else if (tool === 'pipeta' && this.diluted) this.emptying = 'matraz';
    this.opening = 0;
    return super.begin(tool);
  }

  get enough(): boolean {
    switch (this.active) {
      case 'pipeta': return this.loaded ? this.aliquot <= 1e-9 : this.aliquot >= this.draw.most;
      case 'agua': return this.intoFlask ? this.volume >= BRIM : this.water >= WATER_MOST;
      case 'soda': return this.level >= this.fillGoal;
      case 'indicador': return this.drops >= DROPS;
      case 'llave': return this.level <= 1e-9 || (this.basic && this.over > PALE * 0.7);
      default: return false;
    }
  }

  get gauge(): Gauge | null {
    const state = this.enough ? 'listo' : 'curso';
    switch (this.active) {
      case 'pipeta': return { text: `Pipeta: ${ml(this.aliquot)}`, value: this.aliquot / this.draw.most, state };
      case 'agua': {
        if (!this.intoFlask) return { text: `Agua: ${ml(this.water, 0)}`, value: this.water / WATER_MOST, state: 'listo' };
        const off = this.volume - FLASK_50;
        return { text: `Fiola: ${ml(this.volume)}`, value: this.volume / BRIM, mark: FLASK_50 / BRIM, state: off > 0.5 ? 'exceso' : off >= -0.5 ? 'listo' : 'curso' };
      }
      case 'soda': return { text: `Bureta: ${ml(this.level)}`, value: this.level / this.fillGoal, state };
      case 'indicador': return { text: `Gotas: ${Math.floor(this.drops)} de ${DROPS}`, value: this.drops / DROPS, state };
      case 'llave': return { text: `NaOH gastado: ${ml(this.used_ml, 2)}`, value: Math.min(1, this.used_ml / BURETTE), state: this.pink ? (this.over > PALE ? 'exceso' : 'listo') : 'curso' };
      default: return null;
    }
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    const free = tool === 'llave' || (!this.basic && ({
      pipeta: !this.loaded && this.aliquot >= this.draw.least, agua: true, soda: true,
    } as Partial<Record<TitrationToolId, boolean>>)[tool]);
    if (this.enough || free) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    if (!this.basic && tool === 'pipeta' && !this.loaded) {
      this.aliquot = 0;
      this.message = `Es muy poco. Toma al menos ${ml(this.draw.least, 0)}.`;
      return;
    }
    this.message = this.pending?.text ?? 'Mantenlo en su sitio hasta completar la barra.';
  }

  private conclude(tool: TitrationToolId): void {
    const intoFlask = this.intoFlask;
    this.active = null;
    this.paused = false;
    switch (tool) {
      case 'pipeta':
        if (!this.loaded) {
          const what = this.toFlask ? 'vinagre' : this.sampleName;
          this.aliquot = round1(this.aliquot);
          this.loaded = true;
          this.used.push(`Pipeta: ${ml(this.aliquot)} de ${what}`);
          this.message = `La pipeta tiene ${ml(this.aliquot)} de ${what}. Llévala ${this.toFlask ? 'a la fiola' : 'al matraz'}.`;
        } else {
          this.loaded = false;
          this.aliquot = 0;
          this.vinegar = round1(this.vinegar);
          this.sample = round1(this.sample);
          const fiola = this.emptying === 'fiola';
          if (fiola) this.volume = this.vinegar;
          this.used.push(`Pipeta vaciada en ${fiola ? 'la fiola' : 'el matraz'}`);
          this.message = fiola ? `La fiola tiene ${ml(this.vinegar)} de vinagre.` : `El matraz tiene ${ml(this.sample)} de ${this.sampleName}.`;
        }
        break;
      case 'agua':
        if (intoFlask) {
          this.volume = round1(this.volume);
          this.used.push(`Agua en la fiola: hasta ${ml(this.volume)}`);
          this.message = `La fiola tiene ${ml(this.volume)}.`;
        } else {
          this.used.push(`Agua en el matraz: ${ml(this.water, 0)}`);
          this.message = 'El agua ayuda a ver el color, y no cambia los moles de ácido.';
        }
        break;
      case 'soda':
        if (!this.rinsed && !this.used_ml && this.level < RINSE_MOST) {
          this.level = 0;
          this.rinsed = true;
          this.used.push('Bureta enjuagada con NaOH');
          this.message = 'La bureta quedó enjuagada, y ese NaOH se descarta. Ahora llénala.';
        } else {
          if (!this.rinsed) this.strength = WET;
          this.rinsed = true;
          this.level = round1(this.level);
          this.used.push(`NaOH en la bureta: ${ml(this.level)}`);
          this.message = `La bureta tiene ${ml(this.level)} de NaOH ${M(this.base).replace(/0+\u00a0/, '\u00a0')}.`;
        }
        break;
      case 'indicador':
        this.late = this.used_ml > 0;
        this.used.push('Fenolftaleína: 3 gotas');
        this.message = 'Con ácido, la fenolftaleína no tiene color.';
        if (this.pink) this.stop();
        break;
      default:
        if (this.pink) this.stop();
        else if (this.level <= 1e-9) { this.level = 0; this.message = 'La bureta se vació. Ponle más NaOH.'; }
        else this.message = `Van ${ml(this.used_ml, 2)} y el matraz sigue sin color. ${this.drops ? 'Abre la llave otra vez.' : ''}`.trim();
    }
  }
  /** El rosa se quedó: se lee la bureta. */
  private stop(): void {
    // La lectura se redondea sin quitar el rosa que ya se ve.
    this.used_ml = Math.max(reading(this.used_ml), this.equivalence);
    this.done = true;
    this.used.push(`NaOH gastado: ${ml(this.spent, 2)}`);
    this.message = `Se gastaron ${ml(this.spent, 2)} de NaOH.`;
  }
  /** mL gastados, como se leen en la bureta. */
  get spent(): number { return reading(this.used_ml); }

  get chemistry(): Chemistry {
    const equation = this.item === 'hcl' ? 'HCl + NaOH → NaCl + H₂O' : 'CH₃COOH + NaOH → CH₃COONa + H₂O';
    if (this.done) return { now: false, equation, note: 'Ya no queda ácido. Una gota más de NaOH vuelve básica la mezcla, y la fenolftaleína se pone rosa.' };
    if (this.used_ml > 0) return { now: true, equation, note: 'Cada mol de NaOH neutraliza un mol de ácido. Mientras quede ácido, no hay color.' };
    return { now: false, note: 'Todavía no hay reacción: el ácido está en el matraz y el NaOH, en la bureta.' };
  }

  // ---------- Resultados ----------

  /** Molaridad del HCl, o % m/V de ácido acético, con los datos que se anotaron. */
  get result(): number | null {
    if (!this.done) return null;
    const molar = (this.base * this.spent) / this.sample;
    return this.item === 'hcl' ? molar : (molar * FLASK_50 * ACETIC) / this.vinegar / 10;
  }
  get expected(): number { return this.item === 'hcl' ? this.acid : (this.acid * ACETIC) / 10; }
  show(n: number): string { return this.item === 'hcl' ? M(n) : `${number(n, 2)}\u00a0%`; }

  get slips(): TitrationSlipId[] {
    if (!this.done || this.basic) return [];
    const slips: TitrationSlipId[] = [];
    if (this.strength < 1) slips.push('enjuague');
    if (this.over > PALE) slips.push('exceso');
    if (this.late) slips.push('indicador');
    if (this.dilutes && Math.abs(this.volume - FLASK_50) > 0.5) slips.push('marca');
    return slips;
  }

  get measures(): { name: string; value: string; bad?: boolean }[] {
    const has = (id: TitrationSlipId) => this.slips.includes(id);
    return [
      ...(this.dilutes ? [{ name: 'Vinagre en la fiola', value: ml(this.vinegar) }, { name: 'Volumen de la fiola', value: ml(this.volume), bad: has('marca') }] : []),
      { name: `Muestra de ${this.sampleName}`, value: ml(this.sample) },
      { name: 'Concentración del NaOH', value: M(this.base) },
      { name: 'NaOH gastado', value: ml(this.spent, 2), bad: has('exceso') || has('enjuague') },
      { name: this.item === 'hcl' ? 'Concentración real del HCl' : 'Ácido acético real', value: this.show(this.expected) },
    ];
  }

  protected questions(): Question[] { return this.basic ? CONCEPTS[this.item] : this.sums(); }

  private sums(): Question[] {
    const { base, spent, sample, vinegar } = this;
    const moles = base * spent;
    const strong = String(base).replace('.', ',');
    const first: Question = {
      question: '¿Cuánto NaOH se gastó?', data: `Cayeron ${ml(spent, 2)} de NaOH ${strong} M. M × mL = mmol.`,
      method: `${strong} M × ${ml(spent, 2)} = ${millimoles(moles)}`,
      options: [
        [millimoles(moles)],
        [millimoles(spent / base / 1000), 'La molaridad se multiplica por el volumen, no divide.'],
        [millimoles(base * sample), 'Se usa el volumen que salió de la bureta, no el de la muestra.'],
        [millimoles(moles * 10), 'Revisa la coma: ese es diez veces más.'],
      ],
    };
    if (this.item === 'hcl') {
      const value = moles / sample;
      return [first, {
        question: '¿Cuál es la concentración del HCl?', data: `HCl y NaOH reaccionan 1 a 1: había ${millimoles(moles)} de HCl en ${ml(sample)}.`,
        method: `${millimoles(moles)} ÷ ${ml(sample)} = ${M(value)}`,
        options: [
          [M(value)],
          [M(moles / spent), 'Esa es la del NaOH. Se divide entre el volumen del ácido.'],
          [M(moles / (sample + spent)), 'Se divide solo entre la muestra, sin sumar el NaOH.'],
          [M(value * 2), 'Reaccionan 1 a 1: no hay que duplicar.'],
        ],
      }, WATER_QUESTION];
    }
    const total = (moles * FLASK_50) / sample;
    const mass = (total * ACETIC) / 1000;
    const percent = (mass / vinegar) * 100;
    const p = (n: number) => this.show(n);
    return [first, {
      question: '¿Cuánto ácido había en la fiola?', data: `En ${ml(sample)} había ${millimoles(moles)} de ácido acético. La fiola tiene 50 mL.`,
      method: `${millimoles(moles)} × 50 mL ÷ ${ml(sample)} = ${millimoles(total)}`,
      options: [
        [millimoles(total)],
        [millimoles(moles), 'Eso es solo lo de la muestra. La fiola tiene más volumen.'],
        [millimoles((moles * sample) / FLASK_50), 'Está al revés: en la fiola hay más ácido que en la muestra.'],
      ],
    }, {
      question: '¿Cuál es el % m/V del vinagre?', data: `${millimoles(total)} × 60,05 g/mol ÷ 1000 = ${number(mass, 3)} g, que venían de ${ml(vinegar)} de vinagre.`,
      method: `${number(mass, 3)} g ÷ ${ml(vinegar)} × 100 = ${p(percent)}, es decir, ${number(mass / vinegar, 4)} g por mL`,
      options: [
        [p(percent)],
        [p((mass / FLASK_50) * 100), 'Ese es el del vinagre diluido. Se divide entre el vinagre que tomaste.'],
        [p(percent / 100), 'Esos son gramos por mL. Falta multiplicar por 100.'],
      ],
    }];
  }
}

const WATER_QUESTION: Question = {
  question: 'Si agregas agua al matraz, ¿qué pasa?', data: 'El NaOH reacciona con los moles de ácido.',
  method: 'El agua cambia el volumen del matraz, pero no los moles de ácido: se gasta el mismo NaOH',
  options: [['Nada cambia'], ['Gastas más', 'Los moles de ácido son los mismos, y el NaOH también.'], ['Gastas menos', 'El agua no neutraliza el ácido.']],
};
const CONCEPTS: Record<TitrationId, Question[]> = {
  hcl: [
    {
      question: '¿Qué indica el primer rosa?', data: 'La fenolftaleína no tiene color en ácido y es rosa en base.',
      method: 'Ya no queda ácido: los moles de NaOH que cayeron igualan a los de HCl',
      options: [['Se acabó el ácido'], ['Se acabó la base', 'El NaOH sigue en la bureta, y una gota ya sobra.'], ['Se formó un sólido', 'El NaCl queda disuelto.']],
    },
    {
      question: '¿Cuál es más concentrado?', data: '10 mL de HCl gastaron 20 mL de NaOH.',
      method: 'Si hizo falta el doble de volumen de NaOH, el HCl tiene el doble de concentración: 0,1 M y 0,05 M',
      options: [['El HCl'], ['El NaOH', 'Hizo falta más volumen de NaOH, así que es el más diluido.'], ['Son iguales', 'Si fueran iguales, se gastarían 10 mL.']],
    },
  ],
  vinagre: [
    {
      question: '¿Por qué se enjuaga con NaOH?', data: 'Una bureta recién lavada tiene gotas de agua.',
      method: 'El agua diluiría el NaOH. Al enjuagar con NaOH, lo que queda es NaOH de la misma concentración',
      options: [['Para no diluirlo'], ['Para calentarla', 'La temperatura no cambia.'], ['Para darle color', 'El NaOH no tiene color.']],
    },
    {
      question: 'Otro vinagre gasta más NaOH. ¿Cómo es?', data: 'Cada mol de ácido gasta un mol de NaOH.',
      method: 'Más NaOH gastado significa más moles de ácido en la misma muestra',
      options: [['Más ácido'], ['Menos ácido', 'Con menos ácido, el NaOH alcanzaría antes.'], ['Igual', 'Si fuera igual, gastaría lo mismo.']],
    },
  ],
};
