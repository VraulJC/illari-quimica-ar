import type { Mode } from './materials';
import { type Chemistry, type Gauge, grams, number, type Question, round2, Routine } from './practice';

const ml = (n: number) => `${number(n, 1)}\u00a0mL`;
const cm = (n: number) => `${number(n, 1)}\u00a0cm`;
export const perMl = (n: number) => `${number(n, 2)}\u00a0g/mL`;
const FORMULA = 'densidad = masa ÷ volumen';
const HOLD = 'Mantenlo en su sitio hasta completar la barra.';
/** Segundos que tarda la balanza o la regla en dar su número. */
const SETTLE = 1.1;
/** Lo que marca de más una balanza sin poner en cero, y el agua que queda por fuera. */
const OFFSET = 0.8;
const DROPS = 0.5;

export type DensitySlipId = 'cero' | 'mojado' | 'lleno';
export const DENSITY_SLIPS: Record<DensitySlipId, { short: string; text: string }> = {
  cero: { short: 'no poner la balanza en cero', text: `La balanza marcaba ${grams(OFFSET)} vacía. Ese error se sumó a la masa.` },
  mojado: { short: 'pesar algo mojado', text: 'Se pesó con agua o líquido por fuera. Esas gotas también pesan.' },
  lleno: { short: 'pesar un picnómetro sin llenar', text: 'El picnómetro no estaba lleno. Su volumen solo se conoce cuando está lleno hasta arriba.' },
};

/** Lo común: una balanza que en avanzado empieza desajustada. */
abstract class Weighing<Tool extends string, Product extends string> extends Routine<Tool, Product> {
  offset: number;
  protected work = 0;
  /** Lo que marca la balanza ahora. */
  scale = 0;
  protected readonly slipped = new Set<DensitySlipId>();

  constructor(mode: Mode, outcomes: { id: Product; name: string; hint: string }[], random: () => number) {
    super(mode, outcomes, random);
    this.scale = this.offset = mode === 'basico' ? 0 : OFFSET;
  }

  protected get basic(): boolean { return this.mode === 'basico'; }
  get slips(): DensitySlipId[] { return [...this.slipped]; }
  /** Lo anotado, para tenerlo a la vista al guardar. */
  protected abstract get notes(): string;

  /** En avanzado las medidas siguen a la vista mientras se guarda. */
  override store(product: Product, slot: Product): boolean {
    const done = super.store(product, slot);
    if (done && !this.basic && this.phase === 'practica') this.message = this.notes;
    return done;
  }
  protected zero(): void {
    this.offset = this.scale = 0;
    this.used.push('Balanza en cero');
    this.message = 'La balanza marca 0,00 g.';
  }
  protected weigh(mass: number, wet: boolean): number {
    if (this.offset) this.slipped.add('cero');
    if (wet) this.slipped.add('mojado');
    this.scale = round2(mass + this.offset + (wet ? DROPS : 0));
    return this.scale;
  }
}

// ---------- Sólidos ----------

export type SolidId = 'piedra' | 'esferas' | 'solidos';
export type StuffId = 'vidrio' | 'acero' | 'granito' | 'pirita' | 'galena';
export type PieceId = 'p0' | 'p1' | 'p2';
export type SolidToolId = PieceId | 'agua' | 'papel' | 'bagueta' | 'embudo' | 'balanza';
export const STUFF: Record<StuffId, { name: string; density: number }> = {
  vidrio: { name: 'Vidrio', density: 2.5 }, acero: { name: 'Acero', density: 7.8 },
  granito: { name: 'Granito', density: 2.7 }, pirita: { name: 'Pirita', density: 5 }, galena: { name: 'Galena', density: 7.5 },
};
const ON_SHELF: Record<SolidId, StuffId[]> = { piedra: ['granito', 'pirita'], esferas: ['vidrio', 'acero'], solidos: ['vidrio', 'pirita', 'galena'] };
/** Placas del estante de productos: el material y su densidad en g/mL. */
export const solidSlots = (item: SolidId) => ON_SHELF[item].map((id) => ({ id, name: `${STUFF[id].name}\u00a0${number(STUFF[id].density, 1)}` }));
export const PIECES: Record<SolidId, { name: string; round: boolean; mark: string }[]> = {
  piedra: [{ name: 'Piedra', round: false, mark: '' }],
  esferas: [{ name: 'Esfera A', round: true, mark: 'A' }, { name: 'Esfera B', round: true, mark: 'B' }],
  solidos: [{ name: 'Esfera', round: true, mark: '' }, { name: 'Piedra A', round: false, mark: 'A' }, { name: 'Piedra B', round: false, mark: 'B' }],
};
const OTHERS = { agua: 'Agua', papel: 'Papel absorbente', bagueta: 'Bagueta', embudo: 'Embudo', balanza: 'Balanza' };
export const isPiece = (id: string): id is PieceId => /^p\d$/.test(id);
const indexOf = (id: PieceId) => Number(id[1]);
export const solidPlate = (item: SolidId, id: SolidToolId) => (isPiece(id) ? PIECES[item][indexOf(id)].name : OTHERS[id]);
export const solidToolName = (item: SolidId) => (id: SolidToolId) => (id === 'agua' ? 'H₂O' : isPiece(id) && !PIECES[item][indexOf(id)] ? id : solidPlate(item, id));
export const solidRack = (item: SolidId): SolidToolId[] => {
  const pieces = PIECES[item].map((_, i) => `p${i}` as PieceId);
  return [...pieces, ...(['agua', 'papel', 'bagueta', 'embudo'] as const).slice(0, 6 - pieces.length)];
};

export type StationId = 'balanza' | 'regla' | 'probeta';
export const WATER = { least: 20, most: 60, rate: 20 };
/** mL que marca la probeta llena. */
export const CYLINDER = 100;
const half = (n: number) => Math.round(n * 2) / 2;
const ball = (d: number) => (Math.PI / 6) * d ** 3;

export interface Piece { stuff: StuffId; volume: number; diameter: number; mass: number | null; ruler: number | null; rise: number | null; at: StationId | null; wet: boolean }

/** Densidad de sólidos: masa en la balanza, y volumen con la regla o por el agua que desplaza. */
export class SolidRun extends Weighing<SolidToolId, StuffId> {
  readonly pieces: Piece[];
  water = 0;
  /** Puesto más cercano a la mano. */
  station: StationId = 'balanza';

  constructor(readonly item: SolidId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, ON_SHELF[item].map((id) => ({ id, name: STUFF[id].name, hint: 'Divide su masa entre su volumen y busca ese número en las placas.' })), random);
    const swap = random() < 0.5;
    const order: StuffId[] = item === 'solidos' ? ['vidrio', ...(swap ? ['galena', 'pirita'] as const : ['pirita', 'galena'] as const)]
      : item === 'esferas' ? (swap ? ['acero', 'vidrio'] : ['vidrio', 'acero']) : [swap ? 'pirita' : 'granito'];
    const size = (20 + Math.floor(random() * 4)) / 10;
    this.pieces = order.map((stuff, i) => {
      const { round } = PIECES[item][i];
      return { stuff, diameter: round ? size : 0, volume: round ? ball(size) : mode === 'basico' ? 8 + Math.floor(random() * 6) : 8 + random() * 5, mass: null, ruler: null, rise: null, at: null, wet: false };
    });
  }

  get goals(): string[] {
    return this.item === 'esferas'
      ? ['Pesa una esfera', 'Pesa la otra esfera', 'Mide el diámetro de una', 'Mide el diámetro de la otra', 'Guarda cada una en su material']
      : ['Pesa la piedra', 'Pon agua en la probeta', 'Mete la piedra en el agua', 'Guárdala en su material'];
  }
  private next(): SolidToolId {
    if (this.item === 'piedra') return this.step === 1 ? 'agua' : 'p0';
    return `p${Math.max(0, this.pieces.findIndex((p) => (this.step < 2 ? p.mass : p.ruler) === null))}` as PieceId;
  }

  volumeOf(i: number): number | null {
    const { ruler, rise } = this.pieces[i];
    return ruler !== null ? ball(ruler) : rise;
  }
  densityOf(i: number): number | null {
    const volume = this.volumeOf(i);
    return volume && this.pieces[i].mass !== null ? this.pieces[i].mass! / volume : null;
  }
  get ready(): boolean { return !this.active && this.pieces.every((_, i) => this.densityOf(i) !== null); }
  get products(): StuffId[] { return this.ready ? this.pieces.map((p) => p.stuff) : []; }
  override productName(id: StuffId): string { const i = this.pieces.findIndex((p) => p.stuff === id); return i < 0 ? STUFF[id].name : PIECES[this.item][i].name; }

  /** Nivel de la probeta, con lo que tiene dentro. */
  get level(): number { return this.water + this.pieces.reduce((sum, p) => sum + (p.at === 'probeta' ? p.volume : 0), 0); }

  canGrab(tool: SolidToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    return tool !== 'balanza' || this.offset > 0;
  }
  get reveal(): SolidToolId | null {
    if (this.phase !== 'practica' || this.ready) return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.next();
  }

  protected problem(tool: SolidToolId): string | null {
    const inside = this.pieces.some((p) => p.at === 'probeta');
    if (isPiece(tool)) return this.pieceProblem(this.pieces[indexOf(tool)], PIECES[this.item][indexOf(tool)].round);
    switch (tool) {
      case 'agua':
        if (this.item === 'esferas') return 'Aquí el volumen sale del diámetro: no hace falta agua.';
        if (this.basic && this.pieces[0].mass === null) return 'Primero pesa la piedra, mientras está seca.';
        return inside ? 'Con algo dentro ya no se agrega agua: cambiaría la medida.' : this.water >= (this.basic ? 50 : WATER.most) ? 'La probeta ya tiene suficiente agua.' : null;
      case 'papel': return this.pieces.some((p) => p.wet) ? null : 'No hay nada mojado.';
      case 'bagueta': return 'No hay nada que disolver ni agitar.';
      case 'embudo': return 'Lo que se mide aquí entra solo en la probeta.';
      default: return null;
    }
  }
  private pieceProblem(piece: Piece, round: boolean): string | null {
    const { basic } = this;
    if (this.station === 'balanza') {
      if (this.pieces.some((p) => p !== piece && p.at === 'balanza') && !basic) return 'La balanza está ocupada. Retira primero lo que tiene.';
      return basic && piece.mass !== null ? 'Ya la pesaste. Ahora falta su volumen.' : null;
    }
    if (this.station === 'regla') {
      if (!round) return 'La piedra no tiene una forma regular: la regla no da su volumen. Usa el agua.';
      return basic && this.pieces.some((p) => p.mass === null) ? 'Primero pesa las dos esferas.' : piece.ruler !== null ? 'Ya mediste su diámetro.' : null;
    }
    if (piece.at === 'probeta') return 'Ya está dentro del agua.';
    if (basic && piece.mass === null) return 'Primero pésala, mientras está seca.';
    return this.water < WATER.least ? 'Falta agua: tiene que cubrirla por completo.' : null;
  }

  protected get pending(): { tool: SolidToolId; text: string } | null {
    return this.water > 0 && this.water < WATER.least ? { tool: 'agua', text: 'Es muy poca agua: no cubriría lo que metas.' } : null;
  }

  override begin(tool: SolidToolId): boolean {
    if (!super.begin(tool)) return false;
    this.work = 0;
    if (tool === 'balanza') { this.active = null; this.zero(); }
    if (!isPiece(tool)) return true;
    const piece = this.pieces[indexOf(tool)];
    // En básico, lo que estaba en ese puesto vuelve al estante.
    for (const p of this.pieces) if (p !== piece && p.at === this.station && this.station !== 'probeta') p.at = null;
    if (this.station === 'probeta') {
      const before = half(this.level);
      piece.at = 'probeta';
      piece.rise = half(this.level) - before;
      piece.wet = true;
    } else piece.at = this.station;
    return true;
  }

  tick(dt: number): void {
    const { active } = this;
    if (!this.pieces.some((p) => p.at === 'balanza')) this.scale = this.offset;
    if (!active || this.paused) return;
    if (active === 'agua') this.water = Math.min(this.basic ? 50 : WATER.most, this.water + WATER.rate * dt);
    else this.work = Math.min(1, this.work + dt / SETTLE);
    if (isPiece(active) && this.pieces[indexOf(active)].at === 'balanza') this.scale = this.truth(indexOf(active)) * (1 - Math.exp(-this.work * 7));
    if (this.enough) this.conclude(active);
  }
  private truth(i: number): number { const p = this.pieces[i]; return p.volume * STUFF[p.stuff].density + this.offset + (p.wet ? DROPS : 0); }

  get enough(): boolean { return this.active === 'agua' ? this.water >= (this.basic ? 50 : WATER.most) : this.active !== null && this.work >= 1; }
  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const state = this.enough ? 'listo' : 'curso';
    if (active === 'agua') return { text: `Probeta: ${ml(this.water)}`, value: this.water / (this.basic ? 50 : WATER.most), state: this.water >= WATER.least ? 'listo' : 'curso' };
    return { text: active === 'papel' ? 'Secando' : 'Midiendo', value: this.work, state };
  }

  end(): void {
    const tool = this.active;
    // La balanza, la regla y la probeta terminan de medir solas.
    if (!tool || isPiece(tool)) return;
    if (this.enough || (tool === 'agua' && !this.basic && this.water >= WATER.least)) return this.conclude(tool);
    this.active = null;
    this.message = this.pending?.text ?? HOLD;
  }

  private conclude(tool: SolidToolId): void {
    this.active = null;
    this.paused = false;
    if (tool === 'agua') {
      this.water = half(this.water);
      this.used.push(`Agua en la probeta: ${ml(this.water)}`);
      this.message = `La probeta marca ${ml(this.water)}.`;
    } else if (tool === 'papel') {
      for (const p of this.pieces) if (p.wet) { p.wet = false; p.at = null; }
      this.used.push('Papel absorbente');
      this.message = 'Está seco y de vuelta en el estante.';
    } else if (isPiece(tool)) {
      const i = indexOf(tool);
      const piece = this.pieces[i];
      const { name } = PIECES[this.item][i];
      if (piece.at === 'balanza') {
        piece.mass = this.weigh(piece.volume * STUFF[piece.stuff].density, piece.wet);
        this.message = `${name}: ${grams(piece.mass)}.`;
      } else if (piece.at === 'regla') {
        piece.ruler = piece.diameter;
        this.message = `${name}: ${cm(piece.ruler)} de diámetro${this.basic ? `, que son ${ml(ball(piece.ruler))}` : ''}.`;
      } else this.message = `El agua subió de ${ml(half(this.level) - piece.rise!)} a ${ml(half(this.level))}.`;
      this.used.push(this.message.slice(0, -1).replace('El agua subió', `${name}: el agua subió`));
      if (this.ready) this.message = this.notes;
    }
  }
  protected get notes(): string {
    return this.pieces.map((p, i) => `${PIECES[this.item][i].name}: ${grams(p.mass!)} y ${p.ruler !== null && !this.basic ? cm(p.ruler) : ml(this.volumeOf(i)!)}.`).join(' ');
  }

  get chemistry(): Chemistry { return { now: false, note: `Aquí no hay reacción. Se compara cuánta masa cabe en cada mililitro: ${FORMULA}.` }; }

  // ---------- Resultados ----------

  /** Pieza de la que se informa: la primera piedra, o la primera esfera. */
  private get main(): number { return this.item === 'solidos' ? 1 : 0; }
  get result(): number | null { return this.densityOf(this.main); }
  get expected(): number { return STUFF[this.pieces[this.main].stuff].density; }
  get subject(): string { return PIECES[this.item][this.main].name.replace('Piedra', 'piedra'); }
  show(n: number): string { return perMl(n); }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return this.pieces.flatMap((p, i) => {
      const { name } = PIECES[this.item][i];
      const real = p.volume * STUFF[p.stuff].density;
      const density = this.densityOf(i);
      return [
        { name: `${name}: masa`, value: p.mass === null ? 'Sin medir' : grams(p.mass), bad: p.mass !== null && Math.abs(p.mass - real) > 0.1 },
        p.ruler !== null ? { name: `${name}: diámetro`, value: cm(p.ruler) } : { name: `${name}: agua desplazada`, value: p.rise === null ? 'Sin medir' : ml(p.rise) },
        { name: `${name}: densidad (real: ${number(STUFF[p.stuff].density, 1)} g/mL)`, value: density === null ? 'Sin datos' : perMl(density) },
      ];
    });
  }

  protected questions(): Question[] {
    if (this.item !== 'solidos') return SOLID_CONCEPTS[this.item];
    const [sphere, stone] = this.pieces;
    const [mass, volume] = [stone.mass!, this.volumeOf(1)!];
    const [d, r] = [sphere.ruler ?? 0, (sphere.ruler ?? 0) / 2];
    const level = this.water + volume;
    return [
      sphere.ruler !== null ? {
        question: '¿Qué volumen tiene la esfera?', data: `Mide ${cm(d)} de diámetro. V = 4/3 × 3,14 × r³, y 1 cm³ es 1 mL.`,
        method: `r = ${number(r, 2)} cm, y 4/3 × 3,14 × ${number(r, 2)}³ = ${ml(ball(d))}`,
        options: [[ml(ball(d))], [ml(ball(d) * 8), 'Usaste el diámetro. La fórmula pide el radio, que es la mitad.'], [ml(Math.PI * r * r), 'Esa es el área de un círculo. Falta elevar al cubo.']],
      } : {
        question: '¿Qué densidad tiene la esfera?', data: `Pesó ${grams(sphere.mass!)} y desplazó ${ml(sphere.rise!)} de agua.`,
        method: `${grams(sphere.mass!)} ÷ ${ml(sphere.rise!)} = ${perMl(sphere.mass! / sphere.rise!)}`,
        options: [[perMl(sphere.mass! / sphere.rise!)], [perMl(sphere.rise! / sphere.mass!), 'Está al revés: es masa entre volumen.'], [perMl(sphere.mass! * sphere.rise!), 'Se divide, no se multiplica.']],
      }, {
        question: '¿Qué densidad tiene la piedra A?', data: `Pesó ${grams(mass)} y el agua subió ${ml(volume)}.`,
        method: `${grams(mass)} ÷ ${ml(volume)} = ${perMl(mass / volume)}`,
        options: [[perMl(mass / volume)], [perMl(volume / mass), 'Está al revés: es masa entre volumen.'], [perMl(mass / level), 'El volumen de la piedra es lo que subió el agua, no todo el nivel.']],
      }, {
        question: 'Si partes la piedra en dos, ¿y su densidad?', data: FORMULA,
        method: 'La masa y el volumen se reducen igual, y su división no cambia',
        options: [['Queda igual'], ['Baja a la mitad', 'La masa baja a la mitad, pero el volumen también.'], ['Sube al doble', 'El volumen baja a la mitad, pero la masa también.']],
      }];
  }
}

const SOLID_CONCEPTS: Record<'piedra' | 'esferas', Question[]> = {
  piedra: [
    {
      question: '¿Por qué subió el agua?', data: 'La piedra quedó cubierta por el agua.',
      method: 'La piedra ocupa un lugar y empuja el agua: lo que sube es su volumen',
      options: [['La piedra ocupa lugar'], ['La piedra pesa', 'Una más pesada del mismo tamaño la subiría igual.'], ['Se disolvió', 'La piedra sigue entera.']],
    },
    {
      question: '¿Qué cosa flotaría en agua?', data: 'El agua tiene 1 gramo en cada mililitro.',
      method: 'Flota lo que tiene menos de 1 g en cada mL, como la madera',
      options: [['Una de 0,6 g/mL'], ['Una de 2,7 g/mL', 'Es más densa que el agua: se hunde.'], ['Una muy pequeña', 'El tamaño no decide: una aguja de acero se hunde.']],
    },
  ],
  esferas: [
    {
      question: 'Miden igual. ¿Por qué pesan distinto?', data: 'Las dos tienen el mismo diámetro.',
      method: 'El acero tiene más masa que el vidrio en el mismo espacio: es más denso',
      options: [['Otra densidad'], ['Otro tamaño', 'Mediste el mismo diámetro.'], ['Otro color', 'El color no cambia la masa.']],
    },
    {
      question: 'Y una bola de vidrio más grande, ¿qué densidad tiene?', data: 'El vidrio tiene 2,5 g en cada mL.',
      method: 'La densidad depende del material, no del tamaño',
      options: [['La misma'], ['Mayor', 'Pesa más, pero también ocupa más.'], ['Menor', 'Ocupa más, pero también pesa más.']],
    },
  ],
};

// ---------- Líquidos ----------

export type LiquidToolId = 'agua' | 'muestra' | 'papel' | 'probeta' | 'bagueta' | 'embudo' | 'a' | 'b' | 'balanza';
export type WeightId = 'mas' | 'menos';
export type SampleId = 'aceite' | 'alcohol' | 'glicerina';
export const SAMPLES: Record<SampleId, { name: string; density: number }> = {
  aceite: { name: 'Aceite', density: 0.92 }, alcohol: { name: 'Alcohol', density: 0.79 }, glicerina: { name: 'Glicerina', density: 1.26 },
};
const WATER_DENSITY = 1;
/** mL que caben en un picnómetro lleno. */
export const PYCNOMETER = 25;
const LIQUID: Record<LiquidToolId, string> = { agua: 'Agua', muestra: 'Muestra', papel: 'Papel absorbente', probeta: 'Probeta', bagueta: 'Bagueta', embudo: 'Embudo', a: 'Picnómetro A', b: 'Picnómetro B', balanza: 'Balanza' };
export const LIQUID_RACK: LiquidToolId[] = ['agua', 'muestra', 'papel', 'probeta', 'bagueta', 'embudo'];
export const liquidPlate = (id: LiquidToolId, mode: Mode) => (id === 'muestra' && mode === 'basico' ? 'Aceite' : LIQUID[id]);
export const LIQUID_SLOTS: { id: WeightId; name: string }[] = [{ id: 'menos', name: 'Menos\u00a0denso' }, { id: 'mas', name: 'Más\u00a0denso' }];

export interface Flask { empty: number; tare: number | null; liquid: 'agua' | 'muestra' | null; volume: number; wet: boolean; full: number | null }

/** Densidad de líquidos con picnómetro. */
export class LiquidRun extends Weighing<LiquidToolId, WeightId> {
  readonly item = 'liquidos' as const;
  readonly flasks: Record<'a' | 'b', Flask>;
  readonly sample: SampleId;
  /** Picnómetro más cercano a la mano. */
  near: 'a' | 'b' = 'a';

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, LIQUID_SLOTS.map(({ id }) => ({ id, name: id, hint: 'Los dos tienen 25 mL. Compara cuánto pesa el líquido de cada uno.' })), random);
    this.sample = mode === 'basico' ? 'aceite' : (['aceite', 'alcohol', 'glicerina'] as const)[Math.min(2, Math.floor(random() * 3))];
    const flask = (from: number): Flask => {
      const empty = round2(from + random());
      return { empty, tare: mode === 'basico' ? empty : null, liquid: null, volume: 0, wet: false, full: null };
    };
    this.flasks = { a: flask(18), b: flask(19.5) };
  }

  get goals(): string[] { return ['Llena un picnómetro', 'Pésalo', 'Llena el otro con el otro líquido', 'Pésalo', 'Guarda según su densidad']; }
  private get both(): Flask[] { return [this.flasks.a, this.flasks.b]; }
  private next(): LiquidToolId {
    const heavy = (['a', 'b'] as const).find((id) => this.flasks[id].liquid && this.flasks[id].full === null);
    return heavy ?? (this.both.some((f) => f.liquid === 'agua') ? 'muestra' : 'agua');
  }

  get ready(): boolean { return !this.active && this.both.every((f) => f.full !== null); }
  private densityOf(f: Flask): number { return f.liquid === 'agua' ? WATER_DENSITY : SAMPLES[this.sample].density; }
  kind(id: 'a' | 'b'): WeightId {
    const [mine, other] = id === 'a' ? [this.flasks.a, this.flasks.b] : [this.flasks.b, this.flasks.a];
    return this.densityOf(mine) > this.densityOf(other) ? 'mas' : 'menos';
  }
  get products(): WeightId[] { return this.ready ? [this.kind('a'), this.kind('b')] : []; }
  override productName(id: WeightId): string {
    const key = this.kind('a') === id ? 'a' : 'b';
    return `${LIQUID[key]}, con ${this.flasks[key].liquid === 'agua' ? 'agua' : liquidPlate('muestra', this.mode).toLowerCase()}`;
  }

  canGrab(tool: LiquidToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    return tool !== 'balanza' || this.offset > 0;
  }
  get reveal(): LiquidToolId | null {
    if (this.phase !== 'practica' || this.ready) return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.next();
  }

  protected problem(tool: LiquidToolId): string | null {
    switch (tool) {
      case 'agua': case 'muestra': {
        const flask = this.flasks[this.near];
        if (flask.tare === null) return 'Primero pésalo vacío: después hay que restar esa masa.';
        if (this.both.some((f) => f !== flask && f.liquid === tool)) return 'Ese líquido ya está en el otro picnómetro.';
        if (flask.liquid && flask.liquid !== tool) return 'Ese picnómetro ya tiene otro líquido.';
        if (this.basic && this.both.some((f) => f.liquid && f.full === null && f !== flask)) return 'Primero pesa el que ya está lleno.';
        return flask.volume >= PYCNOMETER ? 'Ese picnómetro ya está lleno.' : null;
      }
      case 'a': case 'b': {
        const flask = this.flasks[tool];
        if (flask.liquid) return this.basic && flask.full !== null ? 'Ya lo pesaste lleno.' : null;
        return flask.tare !== null ? `Vacío pesa ${grams(flask.tare)}. Ahora llénalo.` : null;
      }
      case 'papel': return this.both.some((f) => f.wet) ? null : 'Los picnómetros están secos por fuera.';
      case 'probeta': return 'La probeta mide con menos cuidado. El picnómetro lleno tiene siempre 25,0 mL.';
      case 'bagueta': return 'No hay nada que agitar.';
      case 'embudo': return 'El líquido cae directo del frasco.';
      default: return null;
    }
  }
  protected get pending(): { tool: LiquidToolId; text: string } | null {
    const flask = this.basic && this.both.find((f) => f.liquid && f.volume < PYCNOMETER);
    return flask ? { tool: flask.liquid!, text: 'Falta líquido: el picnómetro se usa lleno.' } : null;
  }

  override begin(tool: LiquidToolId): boolean {
    if (!super.begin(tool)) return false;
    this.work = 0;
    if (tool === 'balanza') { this.active = null; this.zero(); }
    if (tool === 'agua' || tool === 'muestra') {
      Object.assign(this.flasks[this.near], { liquid: tool, full: null });
      // En básico se entrega ya seco por fuera.
      this.flasks[this.near].wet = !this.basic;
    }
    return true;
  }

  private truth(f: Flask): number { return f.empty + (f.liquid ? f.volume * this.densityOf(f) : 0); }
  tick(dt: number): void {
    const { active } = this;
    if (!active) this.scale = this.offset;
    if (!active || this.paused) return;
    if (active === 'agua' || active === 'muestra') this.flasks[this.near].volume = Math.min(PYCNOMETER, this.flasks[this.near].volume + 11 * dt);
    else this.work = Math.min(1, this.work + dt / (active === 'papel' ? 1 : SETTLE + 0.4));
    if (active === 'a' || active === 'b') this.scale = (this.truth(this.flasks[active]) + this.offset + (this.flasks[active].wet ? DROPS : 0)) * (1 - Math.exp(-this.work * 9));
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean {
    const { active } = this;
    return active === 'agua' || active === 'muestra' ? this.flasks[this.near].volume >= PYCNOMETER : active !== null && this.work >= 1;
  }
  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const state = this.enough ? 'listo' : 'curso';
    if (active === 'agua' || active === 'muestra') return { text: `Picnómetro: ${ml(this.flasks[this.near].volume)}`, value: this.flasks[this.near].volume / PYCNOMETER, state };
    return { text: active === 'papel' ? 'Secando' : 'Midiendo', value: this.work, state };
  }

  end(): void {
    const tool = this.active;
    if (!tool || tool === 'a' || tool === 'b') return;
    const pour = tool === 'agua' || tool === 'muestra';
    if (this.enough || (pour && !this.basic && this.flasks[this.near].volume >= 2)) return this.conclude(tool);
    this.active = null;
    this.message = this.pending?.text ?? HOLD;
  }

  private conclude(tool: LiquidToolId): void {
    this.active = null;
    this.paused = false;
    if (tool === 'papel') {
      for (const f of this.both) f.wet = false;
      this.used.push('Papel absorbente');
      this.message = 'Los picnómetros están secos por fuera.';
    } else if (tool === 'a' || tool === 'b') {
      const flask = this.flasks[tool];
      const read = this.weigh(this.truth(flask), flask.wet);
      if (flask.liquid) {
        flask.full = read;
        if (flask.volume < PYCNOMETER) this.slipped.add('lleno');
      } else flask.tare = read;
      const what = `${LIQUID[tool]}${flask.liquid ? ` con ${flask.liquid === 'agua' ? 'agua' : liquidPlate('muestra', this.mode).toLowerCase()}` : ', vacío'}`;
      this.used.push(`${what}: ${grams(read)}`);
      this.message = this.ready ? this.notes : `${what}: ${grams(read)}.`;
    } else {
      const flask = this.flasks[this.near];
      flask.volume = Math.round(flask.volume * 10) / 10;
      const name = tool === 'agua' ? 'Agua' : liquidPlate('muestra', this.mode);
      this.used.push(`${name} en el picnómetro ${this.near.toUpperCase()}: ${ml(flask.volume)}`);
      this.message = flask.volume < PYCNOMETER ? 'Todavía no llega arriba.' : this.basic ? 'Quedó lleno, con su tapa puesta.' : 'Quedó lleno, y algo de líquido se derramó por fuera.';
    }
  }
  protected get notes(): string {
    return this.both.map((f) => `${f.liquid === 'agua' ? 'Agua' : liquidPlate('muestra', this.mode)}: ${number(f.full!, 2)} − ${number(f.tare!, 2)} = ${grams(f.full! - f.tare!)}.`).join(' ');
  }

  get chemistry(): Chemistry { return { now: false, note: `Aquí no hay reacción. Un picnómetro lleno tiene siempre el mismo volumen, 25,0 mL. ${FORMULA}.` }; }

  // ---------- Resultados ----------

  private net(liquid: 'agua' | 'muestra'): number | null {
    const f = this.both.find((x) => x.liquid === liquid);
    return f && f.full !== null && f.tare !== null ? round2(f.full - f.tare) : null;
  }
  get result(): number | null { const m = this.net('muestra'); return m === null ? null : m / PYCNOMETER; }
  get expected(): number { return SAMPLES[this.sample].density; }
  show(n: number): string { return perMl(n); }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    const value = (n: number | null) => (n === null ? 'Sin medir' : grams(n));
    const row = (liquid: 'agua' | 'muestra', name: string) => {
      const f = this.both.find((x) => x.liquid === liquid);
      const net = this.net(liquid);
      const real = (liquid === 'agua' ? WATER_DENSITY : SAMPLES[this.sample].density) * PYCNOMETER;
      return [
        { name: `Picnómetro vacío, para ${name}`, value: value(f?.tare ?? null) },
        { name: `Picnómetro con ${name}`, value: value(f?.full ?? null) },
        { name: `Densidad: ${name}`, value: net === null ? 'Sin datos' : perMl(net / PYCNOMETER), bad: net !== null && Math.abs(net - real) > 0.1 },
      ];
    };
    return [...row('agua', 'agua'), ...row('muestra', liquidPlate('muestra', this.mode).toLowerCase())];
  }

  protected questions(): Question[] {
    if (this.basic) {
      return [{
        question: 'Si los juntas, ¿cuál queda arriba?', data: 'El aceite y el agua no se mezclan.',
        method: 'El aceite es menos denso: flota sobre el agua',
        options: [['El aceite'], ['El agua', 'El agua pesó más en los mismos 25 mL: queda abajo.'], ['Ninguno', 'Se separan en dos capas.']],
      }, {
        question: '¿Por qué se usa siempre lleno?', data: 'Cada picnómetro tiene 25,0 mL.',
        method: 'Lleno tiene un volumen exacto y conocido: solo falta la masa',
        options: [['Su volumen es exacto'], ['Pesa menos', 'Lleno pesa más.'], ['Se seca solo', 'Hay que secarlo por fuera.']],
      }];
    }
    const f = this.both.find((x) => x.liquid === 'muestra')!;
    const mass = round2(f.full! - f.tare!);
    const density = mass / PYCNOMETER;
    const closest = (Object.keys(SAMPLES) as SampleId[]).sort((a, b) => Math.abs(SAMPLES[a].density - density) - Math.abs(SAMPLES[b].density - density));
    return [{
      question: '¿Cuánta muestra había?', data: `Vacío: ${grams(f.tare!)}. Con la muestra: ${grams(f.full!)}.`,
      method: `${number(f.full!, 2)} − ${number(f.tare!, 2)} = ${grams(mass)}`,
      options: [[grams(mass)], [grams(f.full!), 'Eso incluye el vidrio del picnómetro.'], [grams(f.full! + f.tare!), 'La masa del vidrio se resta, no se suma.']],
    }, {
      question: '¿Cuál es su densidad?', data: `Masa: ${grams(mass)}. Volumen: 25,0 mL.`,
      method: `${grams(mass)} ÷ 25,0 mL = ${perMl(density)}`,
      options: [[perMl(density)], [perMl(f.full! / PYCNOMETER), 'Usaste también la masa del vidrio.'], [perMl(density * 10), 'Revisa la coma: 25 mL pesan cerca de 25 g.'], [perMl(1 / density), 'Está al revés.']],
    }, {
      question: '¿Qué líquido es?', data: `Obtuviste ${perMl(density)}. Alcohol: 0,79. Aceite: 0,92. Glicerina: 1,26 g/mL.`,
      method: `El valor más cercano es el de ${SAMPLES[closest[0]].name.toLowerCase()}: ${perMl(SAMPLES[closest[0]].density)}`,
      options: closest.map((id, i) => (i ? [SAMPLES[id].name, `Su densidad es ${perMl(SAMPLES[id].density)}. Hay otra más cerca.`] : [SAMPLES[id].name]) as [string, string?]),
    }];
  }
}
