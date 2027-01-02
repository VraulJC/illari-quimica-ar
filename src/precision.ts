import type { Mode } from './materials';
import { type Chemistry, type Gauge, grams, number, percent, type Question, round2, Routine } from './practice';

export type PrecisionSlipId = 'prisa' | 'raya';
export const PRECISION_SLIPS: Record<PrecisionSlipId, { short: string; text: string }> = {
  prisa: { short: 'anotar antes de que la balanza se detenga', text: 'Se quitó la pesa antes de que el número dejara de moverse. Esa medida no vale como las demás.' },
  raya: { short: 'no llenar justo hasta la raya', text: 'Un recipiente se vació con el agua lejos de la raya de 25 mL. Ese error es de quien mide, no del recipiente.' },
};
const HOLD = 'Mantenlo en su sitio hasta completar la barra.';
const mean = (values: number[]) => round2(values.reduce((a, b) => a + b, 0) / values.length);

abstract class Measure<Tool extends string, Product extends string> extends Routine<Tool, Product> {
  protected work = 0;
  protected abstract next(): Tool;
  protected abstract get notes(): string;
  protected get basic(): boolean { return this.mode === 'basico'; }
  get reveal(): Tool | null {
    if (this.phase !== 'practica' || this.ready) return null;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.next();
  }
  override store(product: Product, slot: Product): boolean {
    const done = super.store(product, slot);
    if (done && !this.basic && this.phase === 'practica') this.message = this.notes;
    return done;
  }
}

// ---------- La misma pesa, varias veces ----------

export type WeighId = 'pesadas' | 'tara' | 'balanzas';
export type WeighToolId = 'pesa' | 'tarar' | 'agua' | 'papel' | 'bagueta' | 'embudo' | 'mechero';
export type VerdictId = 'ambas' | 'precisa' | 'exacta' | 'sistematico' | 'azar';
const WEIGH_TOOLS: Record<WeighToolId, string> = { pesa: 'Pesa de 50\u00a0g', tarar: 'Botón de cero', agua: 'Agua', papel: 'Papel absorbente', bagueta: 'Bagueta', embudo: 'Embudo', mechero: 'Mechero' };
export const WEIGH_RACK: WeighToolId[] = ['pesa', 'agua', 'papel', 'bagueta', 'embudo', 'mechero'];
export const weighName = (id: WeighToolId) => WEIGH_TOOLS[id];
const VERDICTS: Record<VerdictId, { name: string; hint: string }> = {
  ambas: { name: 'Exacta y precisa', hint: 'Mira si los puntos están juntos, y si están sobre la línea de 50 g.' },
  precisa: { name: 'Precisa, no\u00a0exacta', hint: 'Mira si los puntos están juntos, y si están sobre la línea de 50 g.' },
  exacta: { name: 'Exacta, no\u00a0precisa', hint: 'Mira si los puntos están juntos, y si están sobre la línea de 50 g.' },
  sistematico: { name: 'Error sistemático', hint: 'El error era siempre el mismo: 2,00 g de más.' },
  azar: { name: 'Error al\u00a0azar', hint: 'El error era siempre el mismo: 2,00 g de más.' },
};
export const verdictName = (id: VerdictId) => VERDICTS[id].name;
/** Masa verdadera de la pesa. */
export const TRUE_G = 50;
const TIMES = 3;
const ZERO = 2;
export type Spot = 0 | 1 | 2;

/** Una pesa patrón en una o más balanzas. */
export class WeighRun extends Measure<WeighToolId, VerdictId> {
  /** Cómo es cada balanza. */
  readonly kinds: VerdictId[];
  readonly slotIds: VerdictId[];
  private readonly plan: number[][];
  readonly readings: number[][];
  place: Spot = 0;
  at: Spot = 0;
  /** Lo que marca vacía la balanza sin poner a cero. */
  zero: number;
  private hurried = false;

  constructor(readonly item: WeighId, mode: Mode = item === 'balanzas' ? 'avanzado' : 'basico', random: () => number = Math.random) {
    const ids: VerdictId[] = item === 'tara' ? ['sistematico', 'azar'] : ['ambas', 'precisa', 'exacta'];
    const mixed = (item === 'balanzas' ? ['ambas', 'precisa', 'exacta'] : ['ambas', 'precisa']).map((id) => ({ id: id as VerdictId, at: random() })).sort((a, b) => a.at - b.at).map(({ id }) => id);
    const kinds: VerdictId[] = item === 'tara' ? ['sistematico'] : mixed;
    super(mode, ids.map((id) => ({ id, name: item === 'tara' ? 'Balanza' : `Balanza ${'ABC'[Math.max(0, kinds.indexOf(id))]}`, hint: VERDICTS[id].hint })), random);
    this.kinds = kinds;
    this.slotIds = ids;
    this.zero = item === 'tara' ? ZERO : 0;
    const side = random() < 0.5 ? -1 : 1;
    this.plan = kinds.map((kind) => {
      const near = [0, 1, 2].map(() => round2((random() - 0.5) * 0.06));
      if (kind === 'precisa') { const off = side * (1.6 + random() * 0.6); return near.map((n) => round2(TRUE_G + off + n)); }
      if (kind !== 'exacta') return near.map((n) => round2(TRUE_G + n));
      // Muy separadas entre sí, pero con el promedio casi en 50.
      const wide = 1.3 + random() * 0.5;
      const order = [[-1, 1, 0], [1, 0, -1], [0, -1, 1]][Math.floor(random() * 3)];
      return order.map((k, i) => round2(TRUE_G + k * wide + near[i] * 2));
    });
    this.readings = kinds.map(() => []);
  }
  private get tare(): boolean { return this.item === 'tara'; }
  get goals(): string[] {
    return this.tare ? ['Pesa la pesa de 50 g', 'Pon la balanza en cero', 'Pésala otra vez', 'Guarda la balanza según su error']
      : ['Pésala en la balanza A', 'Repite en A', 'Una vez más en A', 'Ahora en la balanza B', 'Repite en B', 'Una vez más en B', 'Guarda cada balanza según sus medidas'];
  }
  protected next(): WeighToolId { return this.tare && this.step === 1 ? 'tarar' : 'pesa'; }
  get ready(): boolean { return !this.active && (this.tare ? this.used.length === 3 : this.readings.every((r) => r.length === TIMES)); }
  get products(): VerdictId[] { return this.ready ? this.kinds : []; }
  get hits(): number { return [...this.stored].filter(([p, s]) => p === s).length; }
  canGrab(_tool: WeighToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  /** Lo que marca cada balanza; con la pesa recién puesta, el número oscila. */
  show(i: number): number {
    if (this.active !== 'pesa' || this.at !== i) return this.zero;
    return round2(this.value + 2.4 * Math.cos(this.work * 22) * Math.max(0, 1 - this.work / 0.8) ** 1.5);
  }
  private get value(): number { return this.tare ? TRUE_G + this.zero : this.plan[this.at][this.readings[this.at].length]; }
  get steady(): boolean { return this.active === 'pesa' && this.work >= 0.8; }

  protected problem(tool: WeighToolId): string | null {
    if (tool === 'pesa') {
      if (this.tare) return this.step === 1 ? 'Volvería a dar lo mismo. Primero toca el botón de cero.' : null;
      if (this.readings[this.place].length >= TIMES) return `Ya la pesaste ${TIMES} veces en la balanza ${'ABC'[this.place]}.`;
      return this.basic && this.place === 1 && this.readings[0].length < TIMES ? 'Primero termina con la balanza A.' : null;
    }
    switch (tool) {
      case 'tarar': return this.step === 1 ? null : this.step ? 'Ya está en cero.' : 'Primero pesa, para ver cuánto se equivoca.';
      case 'agua': return 'Una gota sobre el plato también se pesaría.';
      case 'papel': return 'El plato ya está limpio y seco.';
      case 'mechero': return 'El aire caliente movería la balanza.';
      default: return 'Aquí solo hace falta la pesa.';
    }
  }
  protected get pending(): null { return null; }
  override begin(tool: WeighToolId): boolean {
    if (!super.begin(tool)) return false;
    this.at = this.place;
    this.work = 0;
    if (tool === 'tarar') {
      this.active = null;
      this.zero = 0;
      this.used.push('Balanza en cero');
      this.message = 'Vacía marca 0,00 g. Ya no suma nada.';
    }
    return true;
  }
  tick(dt: number): void {
    if (!this.active || this.paused) return;
    this.work = Math.min(1, this.work + dt / 2);
    if (this.enough) this.note();
  }
  get enough(): boolean { return this.active !== null && this.work >= 1; }
  get gauge(): Gauge | null { return this.active ? { text: this.steady ? `Quieta: ${grams(this.value)}` : 'Esperando a que se detenga', value: this.work, state: this.steady ? 'listo' : 'curso' } : null; }
  end(): void {
    if (!this.active) return;
    if (this.steady) return this.note();
    if (this.basic || this.work < 0.2) {
      this.active = null;
      this.message = 'Espera a que el número se detenga, sin quitar la pesa.';
      return;
    }
    this.hurried = true;
    this.note(this.show(this.at));
  }
  private note(read = this.value): void {
    const early = !this.steady;
    const letter = 'ABC'[this.at];
    this.active = null;
    this.paused = false;
    this.readings[this.at].push(read);
    this.used.push(this.tare ? `Pesada: ${grams(read)}` : `Balanza ${letter}: ${grams(read)}`);
    this.message = this.tare ? (this.step === 1 ? `Marcó ${grams(read)}, pero la pesa es de 50,00 g.` : 'Ahora marca 50,00 g: el error desapareció.')
      : `Balanza ${letter}: ${grams(read)}.${early ? ' El número todavía se movía.' : ''}`;
  }
  protected get notes(): string { return this.readings.map((r, i) => `${'ABC'[i]}: ${r.map((n) => number(n, 2)).join('; ')}.`).join(' '); }
  get slips(): PrecisionSlipId[] { return this.hurried ? ['prisa'] : []; }
  get chemistry(): Chemistry {
    return { now: false, note: this.tare ? 'Un error sistemático es siempre igual: repetir no lo quita, corregir el instrumento sí. Un error al azar cambia cada vez, y el promedio lo reduce.'
      : 'Exacta: las medidas están cerca del valor verdadero. Precisa: las medidas están cerca entre sí. Una balanza puede ser una cosa sin ser la otra.' };
  }
  private of(kind: VerdictId): { letter: string; values: number[] } { const i = this.kinds.indexOf(kind); return { letter: 'ABC'[i], values: this.readings[i] }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return this.readings.map((r, i) => ({ name: `Balanza ${'ABC'[i]}`, value: r.length ? `${r.map((n) => number(n, 2)).join('; ')} g. Promedio: ${grams(mean(r))}` : 'Sin medir' }));
  }
  protected questions(): Question[] {
    if (this.tare) {
      return [{
        question: '¿Cuánto marcaría antes con 5,00 g?', data: 'Sin ponerla en cero sumaba 2,00 g.', method: '5,00 + 2,00 = 7,00 g: el error es siempre igual',
        options: [['7,00 g'], ['5,00 g', 'Eso es lo que marca ya corregida.'], ['5,20 g', 'No es un porcentaje: suma 2,00 g siempre.']],
      }, {
        question: '¿Repetir la medida lo corregía?', data: 'Cada vez habría marcado 52,00 g.', method: 'Un error sistemático se repite igual: hay que corregir la balanza',
        options: [['No'], ['Sí, con tres veces', 'Las tres darían 52,00 g, y el promedio también.'], ['Sí, con más pesas', 'Todas tendrían 2,00 g de más.']],
      }];
    }
    const off = this.of('precisa');
    const average = mean(off.values);
    if (this.basic) {
      return [{
        question: `¿Qué le falta a la balanza ${off.letter}?`, data: `Dio ${off.values.map((n) => number(n, 2)).join('; ')} g. La pesa es de 50,00 g.`, method: 'Sus medidas están juntas, pero lejos de 50,00 g: le falta exactitud',
        options: [['Exactitud'], ['Precisión', 'Sus tres medidas casi coinciden: es precisa.'], ['Nada', 'Sus medidas están lejos de 50,00 g.']],
      }, {
        question: '¿Qué es ser precisa?', data: 'Piensa en medir varias veces lo mismo.', method: 'Dar casi el mismo resultado cada vez',
        options: [['Repetir casi lo mismo'], ['Dar el valor verdadero', 'Eso es ser exacta.'], ['Marcar más decimales', 'Puede tener muchos decimales y variar cada vez.']],
      }];
    }
    const error = round2(Math.abs(average - TRUE_G));
    const wide = this.of('exacta');
    const [low, high] = [Math.min(...wide.values), Math.max(...wide.values)];
    const range = round2(high - low);
    return [{
      question: `¿Cuál es el promedio de ${off.letter}?`, data: `${off.values.map((n) => number(n, 2)).join('; ')} g.`, method: `(${off.values.map((n) => number(n, 2)).join(' + ')}) ÷ 3 = ${grams(average)}`,
      options: [[grams(average)], [grams(TRUE_G), 'Ese es el valor verdadero, no el promedio de lo que midió.'], [grams(average * 1.5), 'Son tres medidas: se divide entre 3, no entre 2.'], [grams(average + 1), 'Suma las tres y divide entre 3.']],
    }, {
      question: `¿Cuál es el error relativo de ${off.letter}?`, data: `Promedio: ${grams(average)}. Valor verdadero: 50,00 g.`, method: `${number(error, 2)} ÷ 50,00 × 100 = ${percent(error / TRUE_G)}`,
      options: [[percent(error / TRUE_G)], [percent(error / 100), 'Falta dividir entre 50,00 y multiplicar por 100.'], [percent(average / TRUE_G), 'Primero resta: solo cuenta la diferencia.'], [percent((error * 2) / TRUE_G), 'Divide la diferencia entre 50,00.']],
    }, {
      question: `¿Cuánto varían las medidas de ${wide.letter}?`, data: `${wide.values.map((n) => number(n, 2)).join('; ')} g.`, method: `${number(high, 2)} − ${number(low, 2)} = ${grams(range)}`,
      options: [[grams(range)], [grams(range / 2), 'Resta la menor de la mayor.'], [grams(Math.abs(mean(wide.values) - TRUE_G)), 'Eso es su error, no cuánto varía.'], [grams(range * 2), 'Resta la menor de la mayor.']],
    }];
  }
}

// ---------- 25 mL en tres recipientes ----------

export type VesselId = 'vaso' | 'probeta' | 'pipeta';
export type VolumeToolId = VesselId | 'agua' | 'pera' | 'papel' | 'bagueta' | 'embudo';
const VOLUME_TOOLS: Record<VolumeToolId, string> = { vaso: 'Vaso', probeta: 'Probeta', pipeta: 'Pipeta', agua: 'Agua', pera: 'Pera de succión', papel: 'Papel absorbente', bagueta: 'Bagueta', embudo: 'Embudo' };
export const VOLUME_RACK: VolumeToolId[] = ['agua', 'pera', 'papel', 'bagueta', 'embudo'];
export const volumeName = (id: VolumeToolId) => VOLUME_TOOLS[id];
export const VESSELS: VesselId[] = ['vaso', 'probeta', 'pipeta'];
/** `tolerance`: lo que puede equivocarse. `slow`: mL por segundo cerca de la raya. `miss`: desde cuánto se considera mal llenado. */
const VESSEL: Record<VesselId, { tolerance: number; bias: [number, number]; rate: number; slow: number; miss: number }> = {
  vaso: { tolerance: 2.5, bias: [1.3, 2.3], rate: 14, slow: 3.5, miss: 2.5 },
  probeta: { tolerance: 0.5, bias: [0.2, 0.4], rate: 11, slow: 1.4, miss: 0.8 },
  pipeta: { tolerance: 0.03, bias: [0.01, 0.03], rate: 9, slow: 0.8, miss: 0.4 },
};
const ROOM = { vaso: 'Más\u00a0error', probeta: 'En\u00a0medio', pipeta: 'Menos\u00a0error' };
export const volumeSlots = (mode: Mode) => VESSELS.map((id) => ({ id, name: mode === 'basico' ? ROOM[id] : `±\u00a0${String(VESSEL[id].tolerance).replace('.', ',')}\u00a0mL` }));
export const MARK_ML = 25;
export const BRIM_ML = 30;
const LEAST_ML = 15;

export class VolumeRun extends Measure<VolumeToolId, VesselId> {
  readonly item = 'volumen' as const;
  readonly level: Record<VesselId, number> = { vaso: 0, probeta: 0, pipeta: 0 };
  readonly mass: Record<VesselId, number | null> = { vaso: null, probeta: null, pipeta: null };
  private readonly bias: Record<VesselId, number>;
  private readonly missed = new Set<VesselId>();
  near: VesselId = 'vaso';
  /** Recipiente que se llena. */
  at: VesselId = 'vaso';
  /** Agua que cayó en el vaso de la balanza en la última medida, en gramos. */
  poured = 0;

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, VESSELS.map((id) => ({ id, name: VOLUME_TOOLS[id], hint: 'Compara cuánto se alejó cada uno de 25,00 g.' })), random);
    const pick = (id: VesselId) => { const [low, high] = VESSEL[id].bias; return round2((random() < 0.5 ? -1 : 1) * (low + random() * (high - low))); };
    this.bias = { vaso: pick('vaso'), probeta: pick('probeta'), pipeta: pick('pipeta') };
  }
  get goals(): string[] { return ['Llena el vaso hasta 25 mL', 'Vacíalo en la balanza', 'Llena la probeta hasta 25 mL', 'Vacíala en la balanza', 'Llena la pipeta con la pera', 'Vacíala en la balanza', 'Guarda cada uno según su error']; }
  protected next(): VolumeToolId { return (['agua', 'vaso', 'agua', 'probeta', 'pera', 'pipeta'] as const)[this.step] ?? 'agua'; }
  get ready(): boolean { return !this.active && VESSELS.every((v) => this.mass[v] !== null); }
  get products(): VesselId[] { return this.ready ? VESSELS : []; }
  get hits(): number { return [...this.stored].filter(([p, s]) => p === s).length; }
  canGrab(_tool: VolumeToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  private isVessel(tool: VolumeToolId): tool is VesselId { return tool === 'vaso' || tool === 'probeta' || tool === 'pipeta'; }

  protected problem(tool: VolumeToolId): string | null {
    if (this.isVessel(tool)) return this.level[tool] < (this.basic ? MARK_ML : LEAST_ML) ? `Primero llena ${tool === 'vaso' ? 'el vaso' : `la ${tool}`} hasta la raya de 25 mL.` : null;
    const v = this.near;
    const next = VESSELS.find((x) => this.mass[x] === null)!;
    switch (tool) {
      case 'agua': case 'pera':
        if (v === 'pipeta' && tool === 'agua') return 'La pipeta es muy angosta. Se llena desde abajo, con la pera.';
        if (v !== 'pipeta' && tool === 'pera') return 'La pera va en la pipeta.';
        if (this.level[v] >= (this.basic ? MARK_ML : BRIM_ML)) return 'Ya está lleno.';
        return this.basic && v !== next ? `Ahora toca ${next === 'vaso' ? 'el vaso' : `la ${next}`}.` : null;
      case 'papel': return 'Todo está seco por fuera.';
      case 'bagueta': return 'No hay nada que mezclar.';
      case 'embudo': return 'El agua cae bien sin embudo.';
      default: return null;
    }
  }
  protected get pending(): null { return null; }
  override begin(tool: VolumeToolId): boolean {
    if (!super.begin(tool)) return false;
    this.at = this.isVessel(tool) ? tool : this.near;
    this.work = 0;
    // La balanza se vacía y queda en cero antes de cada medida.
    this.poured = 0;
    return true;
  }
  tick(dt: number): void {
    const { active, at } = this;
    if (!active || this.paused) return;
    if (this.isVessel(active)) {
      this.work = Math.min(1, this.work + dt / 1.6);
      this.poured = this.outcome(active) * this.work;
    } else {
      const { rate, slow } = VESSEL[at];
      // Cerca de la raya se termina gota a gota.
      this.level[at] = Math.min(this.basic ? MARK_ML : BRIM_ML, this.level[at] + (this.level[at] > MARK_ML - 1.5 ? slow : rate) * dt);
    }
    if (this.enough) this.conclude();
  }
  /** Cuánto se vació. */
  get progress(): number { return this.work; }
  private outcome(v: VesselId): number { return round2(this.level[v] + this.bias[v]); }
  get enough(): boolean { return this.active !== null && (this.isVessel(this.active) ? this.work >= 1 : this.level[this.at] >= (this.basic ? MARK_ML : BRIM_ML)); }
  get gauge(): Gauge | null {
    const { active, at } = this;
    if (!active) return null;
    if (this.isVessel(active)) return { text: `Balanza: ${grams(this.poured)}`, value: this.work, state: 'curso' };
    const level = this.level[at];
    const gap = level - MARK_ML;
    return { text: gap > VESSEL[at].miss ? 'Te pasaste de la raya' : gap > -VESSEL[at].miss ? 'En la raya' : 'Llenando', value: level / BRIM_ML, mark: MARK_ML / BRIM_ML, state: gap > VESSEL[at].miss ? 'exceso' : gap > -VESSEL[at].miss ? 'listo' : 'curso' };
  }
  end(): void {
    const { active, at } = this;
    if (!active) return;
    if (this.enough || (!this.isVessel(active) && !this.basic && this.level[at] >= LEAST_ML)) return this.conclude();
    this.active = null;
    this.poured = 0;
    this.message = this.isVessel(active) ? 'Mantenlo sobre la balanza hasta vaciarlo.' : this.basic ? 'Falta agua: llega hasta la raya de 25 mL.' : HOLD;
  }
  private conclude(): void {
    const { at } = this;
    const tool = this.active!;
    this.active = null;
    this.paused = false;
    if (!this.isVessel(tool)) {
      this.used.push(`${volumeName(at)}: se llenó de agua`);
      this.message = `${volumeName(at)}: el agua llegó ${Math.abs(this.level[at] - MARK_ML) <= VESSEL[at].miss ? 'a la raya' : this.level[at] > MARK_ML ? 'más arriba de la raya' : 'más abajo de la raya'}.`;
      return;
    }
    const mass = this.outcome(tool);
    this.mass[tool] = this.poured = mass;
    if (Math.abs(this.level[tool] - MARK_ML) > VESSEL[tool].miss) this.missed.add(tool); else this.missed.delete(tool);
    this.level[tool] = 0;
    this.used.push(`${volumeName(tool)}: ${grams(mass)} de agua`);
    this.message = this.ready ? this.notes : `${volumeName(tool)}: ${grams(mass)}. Debía dar 25,00 g.`;
  }
  error(v: VesselId): number { return round2(Math.abs((this.mass[v] ?? MARK_ML) - MARK_ML)); }
  protected get notes(): string { return `${VESSELS.map((v) => `${volumeName(v)}: ${grams(this.mass[v]!)}.`).join(' ')} Debía dar 25,00 g.`; }
  get slips(): PrecisionSlipId[] { return this.missed.size ? ['raya'] : []; }
  get chemistry(): Chemistry { return { now: false, note: 'Cada mL de agua pesa casi 1 g. Por eso la balanza dice cuánta agua salió de verdad. Cuanto más angosto es el recipiente en la raya, menos agua cabe en un pequeño error.' }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return VESSELS.map((v) => ({ name: `${volumeName(v)}: agua que salió (debía dar 25,00 g)`, value: this.mass[v] === null ? 'Sin medir' : `${grams(this.mass[v]!)}. Error: ${grams(this.error(v))}`, bad: this.missed.has(v) }));
  }
  protected questions(): Question[] {
    if (this.basic) {
      return [{
        question: '¿Por qué se pesó el agua?', data: 'Cada mL de agua pesa 1 g.', method: 'La balanza dice cuánta agua salió de verdad: 25 mL deben dar 25 g',
        options: [['Para saber el volumen real'], ['Para secarla', 'La balanza no seca nada.'], ['Para enfriarla', 'La temperatura no cambió.']],
      }, {
        question: '¿Cuál usarías para medir exacto?', data: VESSELS.map((v) => `${volumeName(v)}: ${grams(this.mass[v]!)}`).join('. ') + '.', method: 'La pipeta fue la que más se acercó a 25,00 g',
        options: [['La pipeta'], ['La probeta', 'Se acerca, pero la pipeta se acercó más.'], ['El vaso', 'Fue el que más se alejó: solo da una idea.']],
      }];
    }
    const [a, b] = [this.error('vaso'), this.error('probeta')];
    return [{
      question: '¿Cuál fue el error del vaso?', data: `Salieron ${grams(this.mass.vaso!)} de agua. Debían ser 25,00 g.`, method: `${number(Math.max(this.mass.vaso!, MARK_ML), 2)} − ${number(Math.min(this.mass.vaso!, MARK_ML), 2)} = ${grams(a)}`,
      options: [[grams(a)], [grams(this.mass.vaso!), 'Eso es lo que salió. El error es la diferencia con 25,00 g.'], [grams(this.mass.vaso! + MARK_ML), 'Se resta, no se suma.']],
    }, {
      question: '¿Y el error relativo de la probeta?', data: `Salieron ${grams(this.mass.probeta!)}. El error fue de ${grams(b)}.`, method: `${number(b, 2)} ÷ 25,00 × 100 = ${percent(b / MARK_ML)}`,
      options: [[percent(b / MARK_ML)], [percent(b / 100), 'Falta dividir entre 25,00 y multiplicar por 100.'], [percent(this.mass.probeta! / MARK_ML), 'Usa solo la diferencia, no toda la masa.'], [percent(b / MARK_ML + 0.01), 'Divide el error entre 25,00.']],
    }, {
      question: '¿Por qué la pipeta se equivoca menos?', data: 'Mira lo ancho que es cada uno en la raya.', method: 'En un tubo angosto, un error pequeño de altura es muy poca agua',
      options: [['Es angosta en la raya'], ['Es más larga', 'La probeta también es larga. Importa lo ancho.'], ['Usa menos agua', 'Los tres miden 25 mL.']],
    }];
  }
}
