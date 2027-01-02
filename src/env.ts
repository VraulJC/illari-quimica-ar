import { type Mode, shuffle } from './materials';
import { Counting } from './mole';
import { type Chemistry, type Gauge, grams, number, percent, type Question, round2 } from './practice';

export type EnvSlipId = 'burbujas' | 'poca' | 'exceso' | 'grumos';
export const ENV_SLIPS: Record<EnvSlipId, { short: string; text: string }> = {
  burbujas: { short: 'no soltar las burbujas', text: 'Alguna pieza flotaba solo por las burbujas de aire pegadas. Faltó moverla con la bagueta antes de anotar.' },
  poca: { short: 'usar poca cal', text: 'Se usó poca cal. Parte del cobre siguió disuelto y atravesó el filtro.' },
  exceso: { short: 'usar demasiada cal', text: 'Se usó demasiada cal. El cobre salió, pero el agua quedó muy básica y dañaría la vida del río.' },
  grumos: { short: 'no mezclar toda la cal', text: 'Parte de la cal quedó sin mezclar. Se fue al filtro sin reaccionar.' },
};
const HOLD = 'Mantenlo en su sitio hasta completar la barra.';
type Hints<T extends string> = { id: T; name: string; hint: string }[];

// ---------- Agua turbia ----------

export type TurbidToolId = 'alumbre' | 'bagueta' | 'vaso' | 'sal' | 'papel' | 'luna';
export type TurbidProduct = 'beber' | 'agua' | 'barro';
const TURBID: Record<TurbidToolId, string> = { alumbre: 'Alumbre', bagueta: 'Bagueta', vaso: 'Vaso con agua turbia', sal: 'Sal', papel: 'Papel absorbente', luna: 'Luna de reloj' };
export const TURBID_RACK: TurbidToolId[] = ['bagueta', 'alumbre', 'sal', 'papel', 'luna'];
export const TURBID_SLOTS: { id: TurbidProduct; name: string }[] = [{ id: 'beber', name: 'Para\u00a0beber' }, { id: 'agua', name: 'Para\u00a0regar' }, { id: 'barro', name: 'A\u00a0la\u00a0basura' }];
export const turbidName = (id: TurbidToolId) => TURBID[id];

/** El alumbre junta el barro, que se asienta y se filtra. */
export class TurbidRun extends Counting<TurbidToolId, TurbidProduct> {
  readonly item = 'turbia' as const;
  alum = 0;
  stir = 0;
  settle = 0;
  filter = 0;
  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [
      { id: 'agua', name: 'Agua filtrada', hint: 'Se ve limpia, pero puede tener microbios. Falta desinfectarla para beberla.' },
      { id: 'barro', name: 'Barro', hint: 'Es barro con alumbre: ya no sirve.' },
    ], random);
  }
  get goals(): string[] { return ['Agrega alumbre al agua turbia', 'Mezcla con la bagueta', 'Déjala reposar', 'Filtra el agua', 'Guarda el agua y el barro']; }
  protected next(): TurbidToolId { return this.alum < 1 ? 'alumbre' : this.stir < 1 ? 'bagueta' : 'vaso'; }
  get ready(): boolean { return !this.active && this.filter >= 1; }
  get products(): TurbidProduct[] { return this.ready ? ['agua', 'barro'] : []; }
  canGrab(_tool: TurbidToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  get resting(): boolean { return this.stir >= 1 && this.settle < 1; }
  protected problem(tool: TurbidToolId): string | null {
    switch (tool) {
      case 'alumbre': return this.alum >= 1 ? 'Ya tiene suficiente alumbre.' : null;
      case 'bagueta': return this.alum < 1 ? 'El barro es tan fino que no se junta solo. Primero agrega el alumbre.' : this.stir >= 1 ? 'Si la mueves, el barro vuelve a subir.' : null;
      case 'vaso': return this.alum < 1 ? 'El barro es tan fino que atraviesa el papel. Primero hay que juntarlo.' : this.stir < 1 ? 'Falta mezclar el alumbre.' : this.resting ? 'Espera: el barro todavía está bajando.' : null;
      case 'sal': return 'La sal se disuelve y el barro sigue ahí.';
      case 'papel': return 'El filtro ya está en el embudo.';
      case 'luna': return 'La usarás para el barro, al final.';
    }
  }
  protected get pending(): { tool: TurbidToolId; text: string } | null {
    if (this.alum > 0 && this.alum < 1) return { tool: 'alumbre', text: 'Falta alumbre.' };
    return this.stir > 0 && this.stir < 1 ? { tool: 'bagueta', text: 'Falta mezclar.' } : this.filter > 0 && this.filter < 1 ? { tool: 'vaso', text: 'Falta filtrar el resto.' } : null;
  }
  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (this.resting && this.phase === 'practica') {
      this.settle = Math.min(1, this.settle + dt / 4);
      if (this.settle >= 1) { this.used.push('Reposo'); this.refused = false; this.message = 'El barro quedó en el fondo.'; }
    }
    if (!active) return;
    if (active === 'alumbre') this.alum = Math.min(1, this.alum + dt / 1.8);
    else if (active === 'bagueta') this.stir = Math.min(1, this.stir + motion * 0.22);
    else this.filter = Math.min(1, this.filter + dt / 3);
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean { return this.active !== null && (this.active === 'alumbre' ? this.alum : this.active === 'bagueta' ? this.stir : this.filter) >= 1; }
  get gauge(): Gauge | null {
    if (this.resting) return { text: 'El barro baja', value: this.settle, state: 'curso' };
    const { active } = this;
    if (!active) return null;
    return active === 'alumbre' ? { text: `Alumbre: ${number(this.alum * 0.5, 2)}\u00a0g`, value: this.alum, state: 'curso' } : { text: active === 'bagueta' ? 'Mezclando' : 'Filtrando', value: active === 'bagueta' ? this.stir : this.filter, state: 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude(tool);
    this.active = null;
    this.message = tool === 'bagueta' ? 'Mueve la bagueta dentro del vaso, sin soltarla.' : this.pending?.text ?? HOLD;
  }
  private conclude(tool: TurbidToolId): void {
    this.active = null;
    this.used.push(tool === 'alumbre' ? 'Alumbre: 0,50 g' : tool === 'bagueta' ? 'Mezcla con la bagueta' : 'Agua filtrada');
    this.message = tool === 'alumbre' ? 'El alumbre se disuelve.' : tool === 'bagueta' ? 'El barro se junta en copos.' : 'Los copos quedaron en el papel.';
  }
  get chemistry(): Chemistry { return { now: this.alum > 0 && this.settle < 1, equation: 'Al³⁺ + 3 H₂O → Al(OH)₃ + 3 H⁺', note: 'El alumbre forma un gel que atrapa el barro fino y lo junta en copos pesados. Las plantas de agua potable hacen lo mismo, y después la desinfectan con cloro.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Para qué sirvió el alumbre?', data: 'El barro fino atraviesa el papel de filtro.', method: 'Juntó el barro en copos grandes, que se hunden y quedan en el papel',
      options: [['Para juntar el barro'], ['Para matar microbios', 'El alumbre no desinfecta.'], ['Para disolver el barro', 'El barro no se disolvió: se juntó y se hundió.']],
    }, {
      question: '¿Qué falta para poder beberla?', data: 'El agua ya se ve transparente.', method: 'Desinfectarla, por ejemplo con cloro: los microbios no se ven',
      options: [['Desinfectarla'], ['Filtrarla otra vez', 'Los microbios son tan pequeños que pasan por el papel.'], ['Nada, ya está limpia', 'Transparente no es lo mismo que segura.']],
    }];
  }
}

// ---------- Lluvia ácida ----------

export type RainToolId = 'indicador' | 'azufre' | 'fosforo' | 'marmol' | 'sal' | 'bagueta';
export type RainProduct = 'acida' | 'neutra' | 'basica';
const RAIN: Record<RainToolId, string> = { indicador: 'Indicador universal', azufre: 'Azufre', fosforo: 'Fósforo', marmol: 'Mármol', sal: 'Sal', bagueta: 'Bagueta' };
export const RAIN_RACK: RainToolId[] = ['azufre', 'indicador', 'fosforo', 'marmol', 'sal', 'bagueta'];
export const RAIN_SLOTS: { id: RainProduct; name: string }[] = [{ id: 'acida', name: 'Ácida' }, { id: 'neutra', name: 'Neutra' }, { id: 'basica', name: 'Básica' }];
export const rainName = (id: RainToolId) => RAIN[id];

/** El gas del azufre quemado vuelve ácida el agua, que ataca el mármol. */
export class RainRun extends Counting<RainToolId, RainProduct> {
  readonly item = 'lluvia' as const;
  ink = 0;
  sulfur = 0;
  light = 0;
  burn = 0;
  eaten = 0;
  constructor(mode: Mode = 'basico', random: () => number = Math.random) { super(mode, [{ id: 'acida', name: 'Agua del vaso', hint: 'Mira el color: rojo es ácida, verde es neutra y azul es básica.' }], random); }
  get goals(): string[] { return ['Agrega el indicador al agua', 'Pon azufre en la cucharilla', 'Enciende el azufre', 'Mete el mármol en el agua', 'Guarda el agua según su acidez']; }
  protected next(): RainToolId { return (['indicador', 'azufre', 'fosforo', 'marmol'] as const)[this.step] ?? 'marmol'; }
  get ready(): boolean { return !this.active && this.eaten >= 1; }
  get products(): RainProduct[] { return this.ready ? ['acida'] : []; }
  canGrab(_tool: RainToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  get burning(): boolean { return this.light >= 1 && this.burn < 1; }
  get pH(): number { return 7 - 4 * Math.min(1, this.burn * 1.15) + 0.4 * this.eaten; }
  protected problem(tool: RainToolId): string | null {
    switch (tool) {
      case 'indicador': return this.ink >= 1 ? 'Ya tiene indicador.' : null;
      case 'azufre': return this.ink < 1 ? 'Primero el indicador, para ver el color del agua al empezar.' : this.sulfur >= 1 ? 'Ya hay suficiente azufre.' : null;
      case 'fosforo': return this.sulfur < 1 ? 'Todavía no hay nada que quemar.' : this.light >= 1 ? 'El azufre ya se encendió.' : null;
      case 'marmol': return this.light < 1 ? 'El agua todavía está neutra: al mármol no le pasaría nada.' : this.burning ? 'Espera a que se queme todo el azufre.' : null;
      case 'sal': return 'La sal no cambia la acidez.';
      case 'bagueta': return 'El gas se disuelve solo.';
    }
  }
  protected get pending(): { tool: RainToolId; text: string } | null {
    if (this.ink > 0 && this.ink < 1) return { tool: 'indicador', text: 'Falta indicador.' };
    return this.sulfur > 0 && this.sulfur < 1 ? { tool: 'azufre', text: 'Falta azufre.' } : this.eaten > 0 && this.eaten < 1 ? { tool: 'marmol', text: 'Deja el mármol un poco más en el agua.' } : null;
  }
  override begin(tool: RainToolId): boolean { const ok = super.begin(tool); if (ok && tool === 'fosforo') this.light = 0; return ok; }
  tick(dt: number): void {
    if (this.burning && !this.active && this.phase === 'practica') {
      this.burn = Math.min(1, this.burn + dt / 5);
      if (this.burn >= 1) { this.refused = false; this.message = 'El agua cambió de verde a rojo.'; }
    }
    const { active } = this;
    if (active === 'indicador') this.ink = Math.min(1, this.ink + dt / 1.5);
    else if (active === 'azufre') this.sulfur = Math.min(1, this.sulfur + dt / 1.5);
    else if (active === 'fosforo') this.light = Math.min(1, this.light + dt / 0.9);
    else if (active === 'marmol') this.eaten = Math.min(1, this.eaten + dt / 3.5);
    if (active && this.enough) this.conclude(active);
  }
  private get progress(): number { return { indicador: this.ink, azufre: this.sulfur, fosforo: this.light, marmol: this.eaten, sal: 0, bagueta: 0 }[this.active ?? 'sal']; }
  get enough(): boolean { return this.active !== null && this.progress >= 1; }
  get gauge(): Gauge | null {
    if (!this.active) return this.burning ? { text: `pH ${number(this.pH, 1)}`, value: this.burn, state: 'curso' } : null;
    return { text: this.active === 'marmol' ? 'El mármol se gasta' : this.active === 'fosforo' ? 'Encendiendo' : RAIN[this.active], value: this.progress, state: 'curso' };
  }
  end(): void {
    if (!this.active) return;
    if (this.enough) return this.conclude(this.active);
    if (this.active === 'fosforo') this.light = 0;
    this.active = null;
    this.message = this.pending?.text ?? HOLD;
  }
  private conclude(tool: RainToolId): void {
    this.active = null;
    this.used.push({ indicador: 'Indicador: agua verde, pH 7', azufre: 'Azufre en la cucharilla', fosforo: 'Azufre quemado', marmol: 'Mármol en el agua ácida', sal: '', bagueta: '' }[tool]);
    this.message = { indicador: 'El agua está verde: es neutra.', azufre: 'El azufre está listo.', fosforo: 'Arde con llama azul y suelta un gas. Espera.', marmol: 'El ácido gastó el mármol y salieron burbujas.', sal: '', bagueta: '' }[tool];
  }
  get chemistry(): Chemistry {
    const note = 'El SO₂ es tóxico: en la realidad esto se hace en campana. En el aire, el SO₂ del carbón y el petróleo también forma ácido sulfúrico, H₂SO₄.';
    if (this.active === 'marmol' || this.eaten > 0) return { now: this.active === 'marmol', equation: 'CaCO₃ + H₂SO₃ → CaSO₃ + H₂O + CO₂', note };
    return { now: this.burning, equation: 'S + O₂ → SO₂. Luego SO₂ + H₂O → H₂SO₃', note };
  }
  protected questions(): Question[] {
    return [{
      question: '¿Qué volvió ácida el agua?', data: 'Antes de quemar el azufre, el agua estaba verde.', method: 'El gas SO₂, al disolverse, forma un ácido',
      options: [['El gas del azufre'], ['El indicador', 'El indicador solo muestra el cambio: antes estaba verde.'], ['El calor de la llama', 'Calentar agua no la vuelve ácida.']],
    }, {
      question: '¿Cómo se evita la lluvia ácida?', data: 'Sale de quemar carbón y petróleo con azufre.', method: 'Quitando el azufre del combustible o atrapando el gas antes de que salga',
      options: [['Quemando menos azufre'], ['Con chimeneas más altas', 'El gas llega más lejos, pero cae igual.'], ['Echando sal al agua', 'La sal no quita la acidez.']],
    }];
  }
}

// ---------- Atrapar un color ----------

export type BedId = 'arena' | 'carbon';
export type ColorToolId = BedId | 'tenida' | 'sal' | 'papel' | 'bagueta';
export type ColorProduct = 'color' | 'limpia';
const COLOR: Record<ColorToolId, string> = { arena: 'Arena', carbon: 'Carbón activado', tenida: 'Agua con\u00a0tinte', sal: 'Sal', papel: 'Papel absorbente', bagueta: 'Bagueta' };
export const COLOR_RACK: ColorToolId[] = ['arena', 'tenida', 'carbon', 'bagueta', 'sal', 'papel'];
export const COLOR_SLOTS: { id: ColorProduct; name: string }[] = [{ id: 'color', name: 'Con\u00a0color' }, { id: 'limpia', name: 'Sin\u00a0color' }];
export const BEDS: BedId[] = ['arena', 'carbon'];
export const colorPlate = (id: ColorToolId) => COLOR[id];
export const colorName = (id: ColorToolId) => COLOR[id].replaceAll('\u00a0', ' ');
const THE_BED: Record<BedId, string> = { arena: 'la arena', carbon: 'el carbón' };

/** La misma agua con tinte pasa por arena y por carbón activado. */
export class ColorRun extends Counting<ColorToolId, ColorProduct> {
  readonly item = 'color' as const;
  readonly bed: Record<BedId, number> = { arena: 0, carbon: 0 };
  readonly passed: Record<BedId, number> = { arena: 0, carbon: 0 };
  /** Columna más cercana a la mano, y la que se está usando. */
  near: BedId = 'arena';
  at: BedId = 'arena';
  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [{ id: 'color', name: 'Agua de la arena', hint: 'Mira el color del agua que salió.' }, { id: 'limpia', name: 'Agua del carbón', hint: 'Mira el color del agua que salió.' }], random);
  }
  get goals(): string[] { return ['Llena un tubo', 'Llena el otro tubo', 'Echa agua con tinte en uno', 'Echa la misma agua en el otro', 'Guarda cada agua según su color']; }
  protected next(): ColorToolId { return BEDS.find((b) => this.bed[b] < 1) ?? 'tenida'; }
  get ready(): boolean { return !this.active && BEDS.every((b) => this.passed[b] >= 1); }
  get products(): ColorProduct[] { return this.ready ? ['color', 'limpia'] : []; }
  canGrab(_tool: ColorToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  protected problem(tool: ColorToolId): string | null {
    switch (tool) {
      case 'arena': case 'carbon': return this.bed[tool] >= 1 ? 'Ese tubo ya está lleno.' : null;
      case 'tenida': return this.bed[this.near] < 1 ? 'Ese tubo está vacío: el agua pasaría igual.' : this.passed[this.near] >= 1 ? `El agua ya pasó por ${THE_BED[this.near]}. Prueba en el otro tubo.` : null;
      case 'sal': return 'La sal se disolvería en el agua.';
      case 'papel': return 'Abajo ya hay un tapón que sostiene el relleno.';
      case 'bagueta': return 'El relleno se acomoda solo.';
    }
  }
  protected get pending(): null { return null; }
  override begin(tool: ColorToolId): boolean { const ok = super.begin(tool); if (ok) this.at = tool === 'tenida' ? this.near : tool as BedId; return ok; }
  tick(dt: number): void {
    if (!this.active) return;
    const what = this.active === 'tenida' ? this.passed : this.bed;
    what[this.at] = Math.min(1, what[this.at] + dt / (this.active === 'tenida' ? 3 : 1.8));
    if (this.enough) this.conclude();
  }
  private get progress(): number { return (this.active === 'tenida' ? this.passed : this.bed)[this.at]; }
  get enough(): boolean { return this.active !== null && this.progress >= 1; }
  get gauge(): Gauge | null { return this.active ? { text: this.active === 'tenida' ? `Pasa por ${THE_BED[this.at]}` : 'Llenando', value: this.progress, state: 'curso' } : null; }
  end(): void {
    if (!this.active) return;
    if (this.enough) return this.conclude();
    this.active = null;
    this.message = HOLD;
  }
  private conclude(): void {
    const water = this.active === 'tenida';
    this.active = null;
    this.used.push(water ? `Agua con tinte por ${THE_BED[this.at]}` : `Tubo lleno con ${this.at === 'arena' ? 'arena' : 'carbón'}`);
    this.message = !water ? 'El tubo está listo.' : this.at === 'arena' ? 'El agua salió con el mismo color.' : 'El agua salió sin color.';
  }
  get chemistry(): Chemistry { return { now: false, note: 'No es una reacción. El tinte se pega a la superficie del carbón: eso se llama adsorción. Un solo gramo de carbón activado tiene cientos de metros cuadrados por dentro.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Adónde se fue el color?', data: 'El agua que pasó por el carbón salió transparente.', method: 'El tinte quedó pegado a la superficie del carbón',
      options: [['Se pegó al carbón'], ['Se evaporó', 'Nada se calentó, y el tinte no es un gas.'], ['Desapareció', 'La materia no desaparece: cambió de sitio.']],
    }, {
      question: '¿Por qué la arena no lo quitó?', data: 'La arena sí puede retener barro.', method: 'El tinte está disuelto y pasa entre los granos',
      options: [['El tinte está disuelto'], ['La arena estaba sucia', 'El agua salió con el mismo color, no más sucia.'], ['Faltó tiempo', 'Con más tiempo pasaría lo mismo: casi no se pega a la arena.']],
    }];
  }
}

// ---------- Plásticos ----------

export type PlasticId = 'pp' | 'pead' | 'ps' | 'pet';
export type LiquidId = 'alcohol' | 'agua' | 'salada';
export type PieceId = 'pa' | 'pb' | 'pc' | 'pd';
export type PlasticToolId = PieceId | 'bagueta' | 'papel' | 'cuaderno';
export const PLASTICS: Record<PlasticId, { name: string; density: number }> = { pp: { name: 'PP', density: 0.9 }, pead: { name: 'PEAD', density: 0.95 }, ps: { name: 'PS', density: 1.05 }, pet: { name: 'PET', density: 1.38 } };
export const LIQUIDS: Record<LiquidId, { name: string; density: number }> = { alcohol: { name: 'Alcohol', density: 0.93 }, agua: { name: 'Agua', density: 1 }, salada: { name: 'Salada', density: 1.15 } };
export const PLASTIC_IDS = Object.keys(PLASTICS) as PlasticId[];
export const LIQUID_IDS = Object.keys(LIQUIDS) as LiquidId[];
export const PIECES: PieceId[] = ['pa', 'pb', 'pc', 'pd'];
export const letter = (p: PieceId) => p[1].toUpperCase();
export const PLASTIC_RACK: PlasticToolId[] = ['pa', 'pb', 'bagueta', 'pc', 'pd', 'papel'];
export const plasticName = (id: PlasticToolId) => (id === 'bagueta' ? 'Bagueta' : id === 'papel' ? 'Papel absorbente' : id === 'cuaderno' ? 'Cuaderno' : `Pieza\u00a0${letter(id)}`);
export const plasticSlots = () => PLASTIC_IDS.map((id) => ({ id, name: `${PLASTICS[id].name} ${number(PLASTICS[id].density, 2)}` }));
const isPiece = (id: string): id is PieceId => (PIECES as string[]).includes(id);

/** Reconocer cuatro plásticos según dónde floten. */
export class PlasticRun extends Counting<PlasticToolId, PlasticId> {
  readonly item = 'plasticos' as const;
  readonly place: Partial<Record<PieceId, LiquidId>> = {};
  /** Piezas sin burbujas pegadas. */
  readonly free = new Set<PieceId>();
  /** Lo que se vio: si flotó en cada líquido. */
  readonly seen: Record<PieceId, Partial<Record<LiquidId, boolean>>> = { pa: {}, pb: {}, pc: {}, pd: {} };
  stir = 0;
  near: LiquidId = 'agua';
  at: LiquidId = 'agua';
  done = false;
  private slip = false;
  constructor(mode: Mode = 'avanzado', random: () => number = Math.random, private readonly order = shuffle([...PLASTIC_IDS], random)) {
    super(mode, PIECES.map((p, i) => ({ id: order[i], name: `Pieza ${letter(p)}`, hint: '' })), random);
  }
  plastic(piece: PieceId): PlasticId { return this.order[PIECES.indexOf(piece)]; }
  sinks(piece: PieceId, liquid: LiquidId): boolean { return PLASTICS[this.plastic(piece)].density > LIQUIDS[liquid].density; }
  floats(piece: PieceId): boolean { const at = this.place[piece]; return at !== undefined && (!this.free.has(piece) || !this.sinks(piece, at)); }
  get goals(): string[] { return ['Mete una pieza', 'Muévela', 'Anota', 'Guarda cada pieza']; }
  protected next(): PlasticToolId { return 'pa'; }
  get ready(): boolean { return !this.active && this.done; }
  get products(): PlasticId[] { return this.ready ? this.order : []; }
  canGrab(_tool: PlasticToolId): boolean { return this.phase === 'practica' && !this.active && !this.done; }
  protected problem(tool: PlasticToolId): string | null {
    if (isPiece(tool)) return this.place[tool] === this.near ? 'Esa pieza ya está en ese líquido.' : null;
    if (tool === 'papel') return 'Las piezas se escurren solas al sacarlas.';
    if (tool === 'cuaderno') return PIECES.every((p) => this.place[p]) ? null : 'Prueba primero todas las piezas.';
    const here = PIECES.filter((p) => this.place[p] === this.near);
    return !here.length ? 'En ese vaso no hay piezas.' : here.every((p) => this.free.has(p)) ? 'Ahí ya no quedan burbujas pegadas.' : null;
  }
  protected get pending(): null { return null; }
  override begin(tool: PlasticToolId): boolean {
    if (!super.begin(tool)) return false;
    this.at = this.near;
    if (isPiece(tool)) {
      this.active = null;
      this.place[tool] = this.at;
      this.free.delete(tool);
      this.seen[tool][this.at] = true;
      this.used.push(`Pieza ${letter(tool)} en ${this.where}`);
      this.message = `Pieza ${letter(tool)} en ${this.where}. Tiene burbujas de aire pegadas.`;
    } else if (tool === 'cuaderno') {
      this.active = null;
      this.done = true;
      this.slip = PIECES.some((p) => LIQUID_IDS.some((l) => this.seen[p][l] === true && this.sinks(p, l)));
      this.used.push('Anotaciones terminadas');
      this.message = 'Compara tus anotaciones con las densidades.';
    } else this.stir = 0;
    return true;
  }
  private get where(): string { return { alcohol: 'el alcohol', agua: 'el agua', salada: 'el agua salada' }[this.at]; }
  tick(_dt: number, motion = 0): void {
    if (this.active !== 'bagueta') return;
    this.stir = Math.min(1, this.stir + motion * 0.45);
    if (this.enough) this.conclude();
  }
  get enough(): boolean { return this.active === 'bagueta' && this.stir >= 1; }
  get gauge(): Gauge | null { return this.active === 'bagueta' ? { text: 'Soltando burbujas', value: this.stir, state: 'curso' } : null; }
  end(): void {
    if (!this.active) return;
    if (this.enough) return this.conclude();
    this.active = null;
    this.message = 'Mueve la bagueta dentro del vaso, sin soltarla.';
  }
  private conclude(): void {
    this.active = null;
    const here = PIECES.filter((p) => this.place[p] === this.at);
    for (const p of here) { this.free.add(p); this.seen[p][this.at] = this.floats(p); }
    const names = (up: boolean) => here.filter((p) => this.floats(p) === up).map(letter).join(', ');
    this.used.push(`Movió las piezas en ${this.where}`);
    this.message = `En ${this.where}: ${[names(true) && `flota ${names(true)}`, names(false) && `se hunde ${names(false)}`].filter(Boolean).join('; ')}.`;
  }
  get slips(): EnvSlipId[] { return this.slip ? ['burbujas'] : []; }
  get hits(): number { return [...this.stored].filter(([p, s]) => p === s).length; }
  get chemistry(): Chemistry { return { now: false, note: 'No es una reacción. Un sólido flota si es menos denso que el líquido. Las plantas de reciclaje separan así los plásticos, porque mezclados no sirven. PP: tapas. PEAD: frascos de champú. PS: cubiertos. PET: botellas.' }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return PIECES.map((p) => {
      const tried = LIQUID_IDS.filter((l) => this.seen[p][l] !== undefined);
      return {
        name: `Pieza ${letter(p)}, ${PLASTICS[this.plastic(p)].name}`,
        value: tried.length ? tried.map((l) => `${LIQUIDS[l].name}: ${this.seen[p][l] ? 'flota' : 'se hunde'}`).join('. ') : 'Sin probar',
        bad: tried.some((l) => this.seen[p][l] === true && this.sinks(p, l)),
      };
    });
  }
  protected questions(): Question[] {
    return [{
      question: '¿Cuál es su densidad?', data: `Una pieza de PS pesa ${grams(2.1)} y ocupa 2,00\u00a0mL.`, method: '2,10 ÷ 2,00 = 1,05 g/mL',
      options: [['1,05\u00a0g/mL'], ['0,95\u00a0g/mL', 'Está al revés: divide la masa entre el volumen.'], ['4,20\u00a0g/mL', 'Se divide, no se multiplica.']],
    }, {
      question: '¿Qué líquido separa PP de PEAD?', data: 'PP: 0,90 g/mL. PEAD: 0,95 g/mL.', method: 'El alcohol, de 0,93 g/mL: su densidad está entre las dos, así que uno flota y el otro se hunde',
      options: [['El alcohol'], ['El agua', 'En agua flotan los dos.'], ['El agua salada', 'En agua salada flotan los dos.']],
    }, {
      question: '¿Qué porcentaje es PET?', data: 'De 250\u00a0kg de plásticos, 90\u00a0kg son PET.', method: '90 ÷ 250 × 100 = 36,0 %',
      options: [[percent(0.36)], [percent(90 / 160), 'Divide entre el total, no entre el resto.'], [percent(0.64), 'Eso es lo que no es PET.']],
    }];
  }
}

// ---------- Agua con cobre ----------

export type CopperToolId = 'cal' | 'bagueta' | 'vaso' | 'tira' | 'agua' | 'papel' | 'luna';
export type CopperProduct = 'verter' | 'repetir' | 'barro';
const COPPER: Record<CopperToolId, string> = { cal: 'Cal', bagueta: 'Bagueta', vaso: 'Vaso con agua de mina', tira: 'Tira de\u00a0cobre', agua: 'Agua', papel: 'Papel absorbente', luna: 'Luna de reloj' };
export const COPPER_RACK: CopperToolId[] = ['cal', 'bagueta', 'tira', 'agua', 'papel', 'luna'];
export const COPPER_SLOTS: { id: CopperProduct; name: string }[] = [{ id: 'verter', name: 'Al\u00a0río' }, { id: 'repetir', name: 'Tratar\u00a0otra\u00a0vez' }, { id: 'barro', name: 'Residuo peligroso' }];
export const copperPlate = (id: CopperToolId) => COPPER[id];
export const copperName = (id: CopperToolId) => COPPER[id].replaceAll('\u00a0', ' ');
/** Cobre al empezar, en mg/L, y volumen tratado, en L. */
const START = 600;
const LITRES = 0.05;
export const LIMIT = 0.5;
export const SAFE = { least: 6, most: 9 };
/** Cal que gasta todo el cobre, en mg. */
const NEEDED = (START * LITRES / 63.55) * 74.09;
/** pH según la cal mezclada; 1 es la que gasta todo el cobre. */
const CURVE = [[0, 4], [0.8, 5.4], [0.95, 6.2], [1, 7], [1.15, 8.3], [1.28, 9], [1.5, 10.5], [2, 11.6]];
const acidity = (r: number) => {
  const i = Math.max(1, CURVE.findIndex(([x]) => x >= r));
  const [[a, from], [b, to]] = [CURVE[i - 1], CURVE[i]];
  return from + ((to - from) * (r - a)) / (b - a);
};

/** La cal convierte el cobre disuelto en un sólido que se filtra. */
export class CopperRun extends Counting<CopperToolId, CopperProduct> {
  readonly item = 'cobre' as const;
  lime = 0;
  mixed = 0;
  filter = 0;
  dip = 0;
  /** Cobre en el agua filtrada, en mg/L. */
  final: number | null = null;
  private readonly slipped = new Set<EnvSlipId>();
  constructor(mode: Mode = 'avanzado', random: () => number = Math.random) {
    super(mode, ([{ id: 'verter', name: 'Agua tratada', hint: '' }, { id: 'repetir', name: 'Agua tratada', hint: '' }, { id: 'barro', name: 'Sólido azul', hint: '' }] satisfies Hints<CopperProduct>), random);
  }
  get goals(): string[] { return ['Agrega cal', 'Mezcla', 'Filtra', 'Mide el cobre', 'Guarda el agua y el sólido']; }
  protected next(): CopperToolId { return 'cal'; }
  get pH(): number { return Math.round(acidity(this.mixed) * 10) / 10; }
  /** Cobre que sigue disuelto, en mg/L. */
  get copper(): number { return Math.round(Math.max(this.pH < 8 ? 0.3 : 0.1, START * (1 - this.mixed)) * 10) / 10; }
  get clean(): boolean { return this.final !== null && this.final <= LIMIT && this.pH >= SAFE.least && this.pH <= SAFE.most; }
  get ready(): boolean { return !this.active && this.final !== null; }
  get products(): CopperProduct[] { return this.ready ? [this.clean ? 'verter' : 'repetir', 'barro'] : []; }
  canGrab(_tool: CopperToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  private get unmixed(): number { return this.lime - this.mixed; }
  protected problem(tool: CopperToolId): string | null {
    const filtered = this.filter >= 1;
    switch (tool) {
      case 'cal': return filtered ? 'El agua ya se filtró.' : this.lime >= 2 ? 'Ya hay demasiada cal.' : null;
      case 'bagueta': return filtered ? 'El agua ya se filtró.' : this.lime <= 0 ? 'Todavía no hay nada que mezclar.' : this.unmixed < 0.01 ? 'Ya está mezclada. Mira el pH.' : null;
      case 'vaso': return this.mixed > 0 ? null : this.lime > 0 ? 'La cal todavía no se mezcló.' : 'El cobre está disuelto: atravesaría el papel.';
      case 'tira': return filtered ? null : 'La tira mide el cobre del agua ya filtrada.';
      case 'agua': return 'Diluir no quita el cobre: solo lo reparte en más agua.';
      case 'papel': return 'El filtro ya está en el embudo.';
      case 'luna': return 'La usarás para el sólido, al final.';
    }
  }
  protected get pending(): { tool: CopperToolId; text: string } | null { return this.filter > 0 && this.filter < 1 ? { tool: 'vaso', text: 'Falta filtrar el resto.' } : null; }
  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (!active) return;
    if (active === 'cal') this.lime = Math.min(2, this.lime + 0.24 * dt);
    else if (active === 'bagueta') this.mixed = Math.min(this.lime, this.mixed + motion * 0.28);
    else if (active === 'vaso') this.filter = Math.min(1, this.filter + dt / 3);
    else this.dip = Math.min(1, this.dip + dt / 1.5);
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean {
    switch (this.active) {
      case 'cal': return this.lime >= 2;
      case 'bagueta': return this.unmixed <= 0;
      case 'vaso': return this.filter >= 1;
      case 'tira': return this.dip >= 1;
      default: return false;
    }
  }
  private get limed(): string { return `${number(this.lime * NEEDED, 0)}\u00a0mg`; }
  get gauge(): Gauge | null {
    switch (this.active) {
      case 'cal': return { text: `Cal: ${this.limed}`, value: this.lime / 2, state: 'curso' };
      case 'bagueta': return { text: `Mezclando. pH ${number(this.pH, 1)}`, value: this.mixed / this.lime, state: 'curso' };
      case 'vaso': return { text: 'Filtrando', value: this.filter, state: 'curso' };
      case 'tira': return { text: 'Midiendo el cobre', value: this.dip, state: 'curso' };
      default: return null;
    }
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || tool === 'cal') return this.conclude(tool);
    this.active = null;
    if (tool === 'tira') this.dip = 0;
    this.message = tool === 'bagueta' ? 'Queda cal sin mezclar.' : this.pending?.text ?? HOLD;
  }
  private conclude(tool: CopperToolId): void {
    this.active = null;
    if (tool === 'cal') {
      this.used.push(`Cal: ${this.limed} en total`);
      this.message = `Hay ${this.limed} de cal. Falta mezclarla.`;
    } else if (tool === 'bagueta') {
      this.used.push(`Mezcló: pH ${number(this.pH, 1)}`);
      this.message = `El pH es ${number(this.pH, 1)}. ${this.mixed < 0.3 ? 'Aparece un poco de sólido azul.' : this.copper > 30 ? 'Hay sólido azul y el agua sigue celeste.' : 'Hay mucho sólido azul.'}`;
    } else if (tool === 'vaso') {
      if (this.unmixed > 0.05) this.slipped.add('grumos');
      this.used.push('Agua filtrada');
      this.message = 'El sólido azul quedó en el papel. Falta medir el agua.';
    } else {
      this.final = this.copper;
      if (this.final > LIMIT) this.slipped.add('poca');
      if (this.pH > SAFE.most) this.slipped.add('exceso');
      this.used.push(`Cobre al final: ${number(this.final, 1)} mg/L`);
      this.message = this.notes;
    }
  }
  protected override get notes(): string { return `Cobre: ${number(this.final ?? 0, 1)}\u00a0mg/L. pH: ${number(this.pH, 1)}.`; }
  get slips(): EnvSlipId[] { return [...this.slipped]; }
  get right(): boolean { return [...this.stored].every(([p, s]) => p === s); }
  get chemistry(): Chemistry { return { now: this.active === 'bagueta', equation: 'Cu²⁺ + Ca(OH)₂ → Cu(OH)₂ + Ca²⁺', note: `El Cu(OH)₂ es sólido y se puede filtrar. Para verter el agua, aquí se pide como máximo ${number(LIMIT, 1)} mg/L de cobre y un pH entre ${SAFE.least} y ${SAFE.most}.` }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return [
      { name: 'Cobre al empezar', value: `${START} mg/L` },
      { name: 'Cal agregada', value: this.limed },
      { name: 'pH del agua', value: number(this.pH, 1), bad: this.final !== null && (this.pH > SAFE.most || this.pH < SAFE.least) },
      { name: `Cobre al final (máximo ${number(LIMIT, 1)})`, value: this.final === null ? 'Sin medir' : `${number(this.final, 1)} mg/L`, bad: this.final !== null && this.final > LIMIT },
    ];
  }
  get removed(): number { return Math.round((START - (this.final ?? START)) * 10) / 10; }
  protected questions(): Question[] {
    const final = this.final!;
    const { removed } = this;
    const mg = (n: number) => `${number(n, 1)}\u00a0mg`;
    return [{
      question: '¿Cuánto cobre retiraste?', data: `Antes: ${START} mg/L. Después: ${number(final, 1)} mg/L. Volumen: ${number(LITRES, 3)} L.`, method: `(${START} − ${number(final, 1)}) × ${number(LITRES, 3)} = ${mg(removed * LITRES)}`,
      options: [[mg(removed * LITRES)], [mg(removed), 'Eso sería en 1 L. Multiplica por el volumen.'], [mg(removed / LITRES), 'Se multiplica por el volumen, no se divide.']],
    }, {
      question: '¿Qué porcentaje retiraste?', data: `De ${START} mg/L se retiraron ${number(removed, 1)} mg/L.`, method: `${number(removed, 1)} ÷ ${START} × 100 = ${number((removed / START) * 100, 2)} %`,
      options: [[`${number((removed / START) * 100, 2)}\u00a0%`], [`${number((final / START) * 100, 2)}\u00a0%`, 'Eso es lo que quedó en el agua.'], [`${number(removed / START, 2)}\u00a0%`, 'Falta multiplicar por 100.']],
    }, {
      question: '¿Cuánta cal gasta todo el cobre?', data: 'Hay 0,472 mmol de Cu²⁺ y reacciona 1 a 1. Un mmol de Ca(OH)₂ pesa 74,09 mg.', method: `0,472 × 74,09 = ${mg(round2(0.472 * 74.09))}`,
      options: [[mg(0.472 * 74.09)], [mg(30), 'Esa es la masa del cobre. La cal pesa más por cada mmol.'], [mg(74.09 / 0.472), 'Se multiplica, no se divide.']],
    }];
  }
}
