import type { Mode } from './materials';
import { type Chemistry, type Gauge, mmol, number, type Question, Routine } from './practice';

export type MolarSupplyId = 'acido' | 'agua' | 'magnesio' | 'cobre';
export type MolarToolId = MolarSupplyId | 'bureta' | 'barometro' | 'regla';
export type MolarProductId = 'gas' | 'solucion';

const NAMES: Record<MolarToolId, string> = {
  acido: 'Ácido clorhídrico', agua: 'Agua', magnesio: 'Magnesio', cobre: 'Cobre', bureta: 'Bureta', barometro: 'Barómetro', regla: 'Regla',
};
export const molarPlate = (id: MolarToolId) => NAMES[id];
export const molarToolName = (id: MolarToolId) => ({ acido: 'HCl', agua: 'H₂O', magnesio: 'Mg', cobre: 'Cu' } as Partial<Record<MolarToolId, string>>)[id] ?? NAMES[id];
export const MOLAR_RACK: MolarToolId[] = ['acido', 'agua', 'barometro', 'magnesio', 'cobre', 'regla'];
export const MOLAR_PRODUCTS: { id: MolarProductId; name: string; hint: string }[] = [
  { id: 'gas', name: 'H₂', hint: 'El H₂ es un gas: quedó arriba, dentro de la bureta.' },
  { id: 'solucion', name: 'MgCl₂', hint: 'El MgCl₂ quedó disuelto en el agua del vaso.' },
];

export type MolarSlipId = 'aire' | 'incompleto';
export const MOLAR_SLIPS: Record<MolarSlipId, { short: string; text: string }> = {
  aire: { short: 'dejar aire en la bureta', text: 'La bureta no se llenó por completo. El aire que quedó se contó como si fuera hidrógeno.' },
  incompleto: { short: 'medir antes de que terminara la reacción', text: 'Se midió el gas cuando todavía quedaba magnesio. Faltaba hidrógeno por salir.' },
};

/** Capacidad de la bureta, con su volumen muerto, y su largo en cm. */
export const CAPACITY = 50;
const LENGTH = 45;
const ACID = { least: 8, most: 15, molar: 6 };
const RIBBON = { least: 1.5, most: 4.5, step: 0.1 };
/** Lo mínimo para poder taparla en avanzado. */
const NEARLY = 35;
/** Gramos por centímetro de cinta. */
const DENSITY = 0.01;
const MG = 24.3;
const R = 62.364;
const KELVIN = 273.15;
const NORMAL_V = 22.4;
const POUR_S = 3.2;
const FILL_S = 3;
const FLIP_S = 0.9;
const READ_S = 1.3;
export const REACT_S = 5;
const round1 = (n: number) => Math.round(n * 10) / 10;
const ml = (n: number, digits = 1) => `${number(n, digits)}\u00a0mL`;
const cm = (n: number) => `${number(n, 1)}\u00a0cm`;
const pressure = (n: number) => `${number(n, 1)}\u00a0mmHg`;
const molar = (n: number) => `${number(n, 1)}\u00a0L/mol`;
/** Presión del vapor de agua, en mmHg. */
const vapor = (celsius: number) => round1(10 ** (8.07131 - 1730.63 / (233.426 + celsius)));

/** Volumen molar del H₂, recogido en una bureta invertida. */
export class MolarRun extends Routine<MolarToolId, MolarProductId> {
  acid = 0;
  water = 0;
  ribbon = 0;
  /** La cinta está sujeta al corcho, y el corcho cierra la bureta. */
  corked = false;
  flip = 0;
  /** Parte del magnesio que ya reaccionó. */
  gas = 0;
  reading = 0;
  volume: number | null = null;
  column: number | null = null;
  airP: number | null = null;
  readonly roomP: number;
  readonly roomT: number;
  private gasAtReading = 0;
  private readonly recovery: number;

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, MOLAR_PRODUCTS, random);
    this.roomP = round1(745 + random() * 18);
    this.roomT = round1(20 + random() * 5);
    this.recovery = 0.965 + 0.03 * random();
  }

  get goals(): string[] {
    return ['Pon el ácido en la bureta', 'Llénala con agua hasta arriba', 'Tápala con el corcho y la cinta de magnesio', 'Invierte la bureta en el vaso con agua', 'Mide el gas', 'Guarda: ¿dónde quedó cada producto?'];
  }

  get filled(): number { return this.acid + this.water; }
  get full(): boolean { return this.filled >= CAPACITY - 0.01; }
  get inverted(): boolean { return this.flip >= 1; }
  get massG(): number { return this.ribbon * DENSITY; }
  /** mmol de Mg, que son también los de H₂. */
  get moles(): number { return (this.massG / MG) * 1000; }
  /** Presión que ejerce la columna de agua, en mmHg. */
  private columnP(h: number): number { return (h * 10) / 13.6; }
  /** mL que ocupan las burbujas ahora, con el aire que hubiera. */
  get gasMl(): number {
    const air = CAPACITY - this.filled;
    const n = this.moles * this.gas * this.recovery;
    let v = 0;
    // El volumen depende de la columna, y la columna, del volumen.
    for (let i = 0; i < 12; i++) v = (n * R * (this.roomT + KELVIN)) / (this.roomP - vapor(this.roomT) - this.columnP(this.heightAt(v + air)));
    return Math.min(CAPACITY, v + air);
  }
  private heightAt(v: number): number { return Math.max(0, LENGTH * (1 - v / CAPACITY)); }
  get reacting(): boolean { return this.inverted && this.gas < 1; }
  get ready(): boolean { return this.volume !== null && (this.mode === 'basico' || this.airP !== null); }
  get products(): MolarProductId[] { return this.ready ? ['gas', 'solucion'] : []; }

  canGrab(tool: MolarToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    return tool !== 'bureta' || (this.corked && !this.inverted);
  }

  get reveal(): MolarToolId | null {
    if (this.phase !== 'practica') return null;
    if (this.refused && this.pending) return this.pending.tool;
    if (this.mode === 'avanzado' || this.wrong.filter((w) => w.step === this.step).length < 2) return null;
    return (['acido', 'agua', 'magnesio', 'bureta', 'regla'] as const)[this.step] ?? null;
  }

  protected problem(tool: MolarToolId): string | null {
    const basic = this.mode === 'basico';
    if (tool === 'cobre') return 'El cobre no reacciona con el HCl: no saldría ningún gas.';
    if (tool === 'barometro') return basic ? 'Aquí solo se mide cuánto gas sale. La presión no hace falta.' : this.airP === null ? null : 'Ya tienes la presión y la temperatura.';
    if (tool === 'regla') {
      if (!this.inverted) return 'Todavía no hay gas que medir.';
      return this.gas < 0.1 ? 'Apenas salieron burbujas. Espera un poco.' : null;
    }
    if (this.inverted) return 'La bureta ya está invertida y tapada.';
    if (tool === 'bureta') return null;
    if (this.corked) return basic ? 'Ya está tapada. Toma la bureta y llévala al vaso.' : 'La bureta ya está tapada.';
    if (tool === 'acido') return this.water > 0 ? 'El ácido va primero, en el fondo: es más denso que el agua.' : this.acid >= ACID.most ? 'Ya hay suficiente ácido.' : basic && this.acid ? 'Ya tiene ácido. Ahora llénala con agua.' : null;
    if (!this.acid) return tool === 'agua' ? 'Primero el ácido, en el fondo: es más denso que el agua.' : 'Primero llena la bureta: el corcho la cierra.';
    if (tool === 'agua') return this.full ? 'La bureta ya está llena.' : null;
    return this.filled < (basic ? CAPACITY - 0.01 : NEARLY) ? 'Falta agua: el corcho cierra la bureta y quedaría mucho aire.' : null;
  }

  protected get pending(): { tool: MolarToolId; text: string } | null {
    if (this.acid > 0 && this.acid < ACID.least) return { tool: 'acido', text: `Hay muy poco HCl. Agrega al menos ${ml(ACID.least, 0)}.` };
    if (this.water > 0 && !this.full && (this.mode === 'basico' || this.filled < NEARLY)) return { tool: 'agua', text: 'Falta agua. Llena la bureta hasta arriba.' };
    if (this.ribbon > 0 && !this.corked) return { tool: 'magnesio', text: `La cinta es muy corta. Corta al menos ${cm(RIBBON.least)}.` };
    return null;
  }

  tick(dt: number): void {
    if (this.inverted) this.gas = Math.min(1, this.gas + dt / REACT_S);
    const { active } = this;
    if (!active || this.paused) return;
    switch (active) {
      case 'acido': this.acid = Math.min(ACID.most, this.acid + (ACID.most * dt) / POUR_S); break;
      case 'agua': this.water = Math.min(CAPACITY - this.acid, this.water + (CAPACITY * dt) / FILL_S); break;
      case 'magnesio': this.ribbon = Math.min(RIBBON.most, this.ribbon + (RIBBON.most * dt) / POUR_S); break;
      case 'bureta': this.flip = Math.min(1, this.flip + dt / FLIP_S); break;
      default: this.reading = Math.min(1, this.reading + dt / READ_S);
    }
    if (this.enough) this.conclude(active);
  }

  get enough(): boolean {
    switch (this.active) {
      case 'acido': return this.acid >= ACID.most;
      case 'agua': return this.full;
      case 'magnesio': return this.ribbon >= RIBBON.most;
      // En básico se espera a que termine la reacción.
      case 'bureta': return this.inverted && (this.mode === 'avanzado' || this.gas >= 1);
      case null: return false;
      default: return this.reading >= 1;
    }
  }

  private get usable(): boolean {
    return this.active === 'acido' ? this.acid >= ACID.least : this.active === 'magnesio' ? this.ribbon >= RIBBON.least
      : this.active === 'agua' && this.mode === 'avanzado' && this.filled >= NEARLY;
  }

  get gauge(): Gauge | null {
    const state = this.enough || this.usable ? 'listo' : 'curso';
    switch (this.active) {
      case 'acido': return { text: `HCl: ${ml(this.acid, 0)}`, value: this.acid / ACID.most, state };
      case 'agua': return { text: `Bureta: ${ml(this.filled, 0)}`, value: this.filled / CAPACITY, state: this.full ? 'listo' : 'curso' };
      case 'magnesio': return { text: `Cinta de Mg: ${cm(this.ribbon)}`, value: this.ribbon / RIBBON.most, state };
      case 'bureta': return { text: this.inverted ? `Gas: ${ml(this.gasMl)}` : 'Invirtiendo', value: this.inverted ? this.gas : this.flip, state };
      case 'regla': return { text: 'Midiendo el gas', value: this.reading, state };
      case 'barometro': return { text: 'Midiendo el aire', value: this.reading, state };
      default: return null;
    }
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || this.usable) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    this.reading = 0;
    this.message = this.pending?.text ?? 'Mantenlo en su sitio hasta completar la barra.';
  }

  private conclude(tool: MolarToolId): void {
    this.active = null;
    this.paused = false;
    this.reading = 0;
    switch (tool) {
      case 'acido':
        this.acid = Math.round(this.acid);
        this.used.push(this.used.some((u) => u.includes('HCl')) ? `HCl hasta ${ml(this.acid, 0)}` : `${ml(this.acid, 0)} de HCl`);
        this.message = `La bureta tiene ${ml(this.acid, 0)} de HCl.`;
        break;
      case 'agua':
        this.water = Math.round(this.filled) - this.acid;
        this.used.push(`Agua hasta ${ml(this.filled, 0)}`);
        this.message = this.full ? 'La bureta está llena: no queda aire.' : `La bureta tiene ${ml(this.filled, 0)}.`;
        break;
      case 'magnesio':
        this.ribbon = round1(this.ribbon);
        this.corked = true;
        this.used.push(`Corcho con ${cm(this.ribbon)} de Mg`);
        this.message = `La cinta de ${cm(this.ribbon)} está en el corcho. El ácido aún no la toca.`;
        break;
      case 'bureta':
        this.used.push('Bureta invertida en el vaso');
        this.message = this.gas >= 1 ? 'El ácido bajó hasta el magnesio y salió gas.' : 'El ácido baja hasta el magnesio.';
        break;
      case 'barometro':
        this.airP = this.roomP;
        this.used.push('Barómetro');
        this.message = `Aire: ${pressure(this.roomP)} y ${number(this.roomT, 1)}\u00a0°C.`;
        break;
      case 'regla':
        this.volume = round1(this.gasMl);
        this.column = round1(this.heightAt(this.volume));
        this.gasAtReading = this.gas;
        this.used.push('Medida del gas');
        this.message = this.mode === 'basico' ? `Se formaron ${ml(this.volume)} de gas.`
          : `El gas ocupa ${ml(this.volume)} y la columna de agua mide ${cm(this.column)}.`;
    }
  }

  get chemistry(): Chemistry {
    const equation = 'Mg + 2 HCl → MgCl₂ + H₂';
    if (!this.inverted) return { now: false, note: this.corked ? 'El ácido está en el fondo y no toca el magnesio.' : this.acid ? 'El HCl y el agua solo se mezclan.' : 'La bureta está vacía.' };
    return this.gas < 1 ? { now: true, equation, note: 'El H₂ sube en burbujas y empuja el agua hacia abajo.' } : { now: false, equation, note: 'Ya se acabó el magnesio.' };
  }

  // ---------- Cálculos ----------

  /** Presión del H₂ seco. */
  get dryP(): number { return round1(this.roomP - this.columnP(this.column ?? 0) - vapor(this.roomT)); }
  /** mL en condiciones normales. */
  get normalMl(): number { return ((this.volume ?? 0) * this.dryP * 273) / (760 * (273 + this.roomT)); }
  get result(): number | null { return this.ready && this.mode === 'avanzado' ? this.normalMl / this.moles : null; }
  get expected(): number { return NORMAL_V; }
  show(n: number): string { return molar(n); }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return [
      { name: 'Cinta de magnesio', value: `${cm(this.ribbon)} = ${number(this.massG, 3)} g` },
      { name: 'HCl 6 M', value: ml(this.acid, 0) },
      { name: 'Presión atmosférica', value: this.airP === null ? 'Sin medir' : pressure(this.airP) },
      { name: 'Temperatura', value: this.airP === null ? 'Sin medir' : `${number(this.roomT, 1)} °C` },
      { name: 'Volumen del gas', value: this.volume === null ? 'Sin medir' : ml(this.volume), bad: this.slips.length > 0 },
      { name: 'Altura de la columna de agua', value: this.column === null ? 'Sin medir' : cm(this.column) },
      { name: 'Volumen en condiciones normales', value: ml(this.normalMl) },
      { name: 'Valor conocido', value: molar(NORMAL_V) },
    ];
  }

  protected questions(): Question[] {
    if (this.mode === 'basico') {
      return [
        {
          question: '¿Cuánto gas saldría con el doble de magnesio?', data: 'Mg + 2 HCl → MgCl₂ + H₂. El HCl sobra.',
          method: 'Cada Mg da un H₂: con el doble de Mg sale el doble de gas',
          options: [
            ['El doble'],
            ['Lo mismo', 'El HCl sobra: lo que limita es el magnesio. Con más Mg sale más gas.'],
            ['La mitad', 'Más magnesio da más gas, no menos.'],
          ],
        },
        {
          question: '¿Por qué el gas quedó arriba?', data: 'La bureta estaba llena de agua e invertida.',
          method: 'El H₂ es mucho menos denso que el agua: sube y ocupa su lugar',
          options: [
            ['Es menos denso'],
            ['Se disolvió', 'El H₂ casi no se disuelve en agua; por eso se ve en burbujas.'],
            ['El corcho lo empujó', 'El corcho solo sostiene el magnesio. El gas sube por su cuenta.'],
          ],
        },
      ];
    }
    const [v, h, dry] = [this.volume!, this.column!, this.dryP];
    const column = round1(this.columnP(h));
    const steam = vapor(this.roomT);
    const kelvin = round1(273 + this.roomT);
    const normal = this.normalMl;
    const n = this.moles;
    return [
      {
        question: '¿Cuál es la presión del H₂ seco?', data: `Aire: ${pressure(this.roomP)}. Columna de ${cm(h)} de agua: ${pressure(column)}. Vapor de agua: ${pressure(steam)}.`,
        method: `${pressure(this.roomP)} − ${pressure(column)} − ${pressure(steam)} = ${pressure(dry)}`,
        options: [
          [pressure(dry)],
          [pressure(round1(this.roomP - column)), 'Falta restar el vapor de agua: el gas se recogió húmedo.'],
          [pressure(round1(this.roomP + column + steam)), 'La columna y el vapor se restan: el aire sostiene todo junto.'],
          [pressure(round1(this.roomP - steam)), 'Falta restar la presión de la columna de agua.'],
        ],
      },
      {
        question: '¿Qué volumen ocuparía a 0 °C y 760 mmHg?', data: `Ahora: ${ml(v)} a ${pressure(dry)} y ${number(kelvin, 1)} K. Recuerda: 0 °C = 273 K.`,
        method: `${ml(v)} × ${number(dry, 1)}/760 × 273/${number(kelvin, 1)} = ${ml(normal)}`,
        options: [
          [ml(normal)],
          [ml((v * 760 * kelvin) / (dry * 273)), 'Las dos fracciones están al revés: más presión y menos temperatura reducen el volumen.'],
          [ml((v * dry * kelvin) / (760 * 273)), 'La fracción de las temperaturas está al revés: al enfriar, el gas ocupa menos.'],
        ],
      },
      {
        question: '¿Cuál es el volumen molar del H₂?', data: `${ml(normal)} de H₂. Mg: ${number(this.massG, 3)} g ÷ 24,3 g/mol = ${mmol(n)}. Cada Mg da un H₂.`,
        method: `${ml(normal)} ÷ ${mmol(n)} = ${molar(normal / n)}`,
        options: [
          [molar(normal / n)],
          [molar(v / n), 'Ese volumen es a la temperatura y presión del laboratorio. Usa el de condiciones normales.'],
          [molar(normal * n), 'El volumen se divide entre los moles, no se multiplica.'],
          [molar(normal / n / 2), 'Cada Mg da un H₂, no dos.'],
        ],
      },
    ];
  }

  get slips(): MolarSlipId[] {
    if (this.volume === null || this.mode === 'basico') return [];
    const slips: MolarSlipId[] = [];
    if (!this.full) slips.push('aire');
    if (this.gasAtReading < 1) slips.push('incompleto');
    return slips;
  }
}
