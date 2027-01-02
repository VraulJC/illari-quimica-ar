import type { Mode } from './materials';
import { type Chemistry, type Gauge, number, type Question, Routine } from './practice';

export type MetalId = 'na' | 'k' | 'ca' | 'sr' | 'li' | 'cu';
export type FlameProduct = MetalId | 'nak' | 'amarilla' | 'azul';
export type FlameId = 'aire' | 'comunes' | 'otras' | 'incognitas' | 'mezcla';
export type FlameToolId = 'fosforo' | 'aire' | 'c0' | 'c1' | 'asa' | 'vidrio' | 'agua' | 'papel' | 'bagueta' | 'embudo';

interface Metal { metal: string; salt: string; seen: string; short: string; color: number }
export const METALS: Record<MetalId, Metal> = {
  na: { metal: 'Sodio', salt: 'NaCl', seen: 'amarillo intenso', short: 'Amarillo', color: 0xffb400 },
  k: { metal: 'Potasio', salt: 'KCl', seen: 'violeta pálido', short: 'Violeta', color: 0xb07cff },
  ca: { metal: 'Calcio', salt: 'CaCl₂', seen: 'naranja rojizo', short: 'Naranja', color: 0xff5a1c },
  sr: { metal: 'Estroncio', salt: 'SrCl₂', seen: 'rojo intenso', short: 'Rojo', color: 0xff1a1a },
  li: { metal: 'Litio', salt: 'LiCl', seen: 'rojo carmín', short: 'Rojo', color: 0xff1450 },
  cu: { metal: 'Cobre', salt: 'CuCl₂', seen: 'verde azulado', short: 'Verde', color: 0x19e08a },
};
/** Violeta del potasio a través del vidrio azul. */
const THROUGH = 0xc25cf0;

export type FlameSlipId = 'sucia' | 'amarilla' | 'vidrio';
export const FLAME_SLIPS: Record<FlameSlipId, { short: string; text: string }> = {
  sucia: { short: 'usar el asa sin limpiar', text: 'El asa todavía tenía otra sal. Su color se mezcló con el de la muestra, y el sodio tapa a los demás.' },
  amarilla: { short: 'usar la llama amarilla', text: 'Se probó con la entrada de aire cerrada. La llama ya era amarilla y no dejó ver el color de la sal.' },
  vidrio: { short: 'no mirar con el vidrio azul', text: 'Una muestra dio amarillo y no se miró con el vidrio azul. El sodio puede tapar el violeta del potasio.' },
};

/** Lugares de la mesa: las muestras, el vaso con HCl y el mechero. */
export type PlaceId = 0 | 1 | 2 | 'hcl' | 'llama';
const NAMES: Record<FlameToolId, string> = { fosforo: 'Fósforo', aire: 'Entrada de aire', c0: 'Cápsula 1', c1: 'Cápsula 2', asa: 'Asa metálica', vidrio: 'Vidrio azul', agua: 'Agua', papel: 'Papel absorbente', bagueta: 'Bagueta', embudo: 'Embudo' };
export const flameName = (id: FlameToolId) => NAMES[id];
export const flameRack = (item: FlameId): FlameToolId[] => (item === 'aire' ? ['fosforo', 'c0', 'c1', 'papel', 'bagueta', 'agua']
  : item === 'mezcla' ? ['fosforo', 'asa', 'vidrio', 'agua', 'papel', 'bagueta'] : item === 'incognitas' ? ['fosforo', 'asa', 'agua', 'papel', 'bagueta', 'embudo'] : ['asa', 'agua', 'papel', 'bagueta']);

const SHELF: Record<FlameId, FlameProduct[]> = { aire: ['amarilla', 'azul'], comunes: ['na', 'cu', 'sr'], otras: ['k', 'sr', 'na'], incognitas: [], mezcla: ['na', 'k', 'nak'] };
const FULL: Partial<Record<FlameProduct, string>> = { nak: 'Sodio\u00a0y\u00a0potasio', amarilla: 'Llama\u00a0amarilla', azul: 'Llama\u00a0azul' };

const LOOK = 2.4;
const SAW = 0.9;
/** Lo que se vio de una muestra la última vez. */
export interface Seen { text: string; slip: FlameSlipId | null; yellow: boolean; glass: boolean }

const blend = (colors: number[]) => colors.reduce((sum, c, i) => {
  const mix = (shift: number) => Math.round((((sum >> shift) & 255) * i + ((c >> shift) & 255)) / (i + 1)) << shift;
  return mix(16) | mix(8) | mix(0);
}, 0);

/** Ensayo a la llama: el color que da cada metal al calentarlo. */
export class FlameRun extends Routine<FlameToolId, FlameProduct> {
  readonly metals: MetalId[][];
  readonly slotIds: FlameProduct[];
  lit: boolean;
  /** Entrada de aire abierta: la llama es azul. */
  air: boolean;
  /** Vidrio azul delante de la llama. */
  glass = false;
  /** Muestra que lleva el asa. */
  load: 0 | 1 | 2 | null = null;
  /** Metales que quedaron en el asa. */
  residue: MetalId[] = [];
  readonly seen: (Seen | null)[];
  /** Hollín de cada cápsula; null si no se ha calentado. */
  readonly soot: [number | null, number | null] = [null, null];
  /** Lugar más cercano a la mano. */
  place: PlaceId = 0;
  private spot: PlaceId = 0;
  private work = 0;

  constructor(readonly item: FlameId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [], random);
    const shuffled = <T>(list: T[]) => list.map((v) => [random(), v] as const).sort(([a], [b]) => a - b).map(([, v]) => v);
    if (item === 'incognitas') {
      // Los tres rojizos se confunden entre sí: sale solo uno.
      const reddish = (['sr', 'li', 'ca'] as const)[Math.min(2, Math.floor(random() * 3))];
      const others = shuffled<MetalId>(['k', 'cu', reddish]).slice(0, 2);
      this.metals = shuffled<MetalId>(['na', ...others]).map((m) => [m]);
      this.slotIds = shuffled(this.metals.map(([m]) => m));
    } else {
      this.metals = item === 'aire' ? [] : item === 'mezcla' ? shuffled<MetalId[]>([['na'], ['k'], ['na', 'k']]) : SHELF[item].slice(0, 2).map((m) => [m as MetalId]);
      this.slotIds = SHELF[item];
    }
    this.seen = this.metals.map(() => null);
    this.lit = mode === 'basico' && item !== 'aire';
    this.air = this.lit;
  }

  private get basic(): boolean { return this.mode === 'basico'; }
  /** Placas del estante de productos. */
  get slots(): { id: FlameProduct; name: string }[] {
    return this.slotIds.map((id) => ({ id, name: FULL[id] ?? (this.basic ? METALS[id as MetalId].short : this.item === 'mezcla' ? `Solo\u00a0${METALS[id as MetalId].metal.toLowerCase()}` : METALS[id as MetalId].metal) }));
  }
  slotName(id: FlameProduct): string { return this.slots.find((s) => s.id === id)!.name; }
  sampleName(i: number): string { return this.basic ? METALS[this.metals[i][0]].salt : `Muestra ${'ABC'[i]}`; }
  kind(i: number): FlameProduct { return this.metals[i].length > 1 ? 'nak' : this.metals[i][0]; }

  get goals(): string[] {
    return this.item === 'aire'
      ? ['Enciende el mechero', 'Calienta una cápsula en la llama amarilla', 'Abre la entrada de aire', 'Calienta la otra cápsula en la llama azul', 'Guarda cada una según su llama']
      : ['Toma sal con el asa', 'Lleva el asa a la llama', 'Limpia el asa en HCl', 'Toma la otra sal', 'Lleva el asa a la llama', 'Guarda cada sal según su color'];
  }

  get ready(): boolean { return !this.active && (this.item === 'aire' ? this.soot.every((s) => s !== null) : this.seen.every((s) => s !== null)); }
  get products(): FlameProduct[] { return !this.ready ? [] : this.item === 'aire' ? ['amarilla', 'azul'] : this.metals.map((_, i) => this.kind(i)); }
  /** Cápsula que pasó por esa llama. */
  bowlOf(product: FlameProduct): 0 | 1 { return ((this.soot[0] ?? 0) > 0.5) === (product === 'amarilla') ? 0 : 1; }
  override productName(id: FlameProduct): string { return this.item === 'aire' ? NAMES[this.bowlOf(id) ? 'c1' : 'c0'] : this.sampleName(this.metals.findIndex((_, i) => this.kind(i) === id)); }

  override store(product: FlameProduct, slot: FlameProduct): boolean {
    const done = this.storeWith(product, slot, this.item === 'aire' ? 'La llama amarilla deja hollín negro. La azul, no.' : 'Recuerda el color que viste en la llama.');
    if (done && !this.basic && this.phase === 'practica') this.message = this.notes;
    return done;
  }

  canGrab(tool: FlameToolId): boolean {
    if (this.phase !== 'practica' || this.active) return false;
    // En avanzado se puede repetir una prueba antes de pasar a los cálculos.
    if (this.ready && (this.basic || this.allStored)) return false;
    if (tool === 'aire') return this.lit && (this.item === 'aire' || !this.basic);
    return !(tool === 'c0' || tool === 'c1') || this.soot[tool === 'c0' ? 0 : 1] === null;
  }
  get reveal(): FlameToolId | null {
    if (this.phase !== 'practica' || this.ready || !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2) return null;
    return this.item !== 'aire' ? 'asa' : this.step === 0 ? 'fosforo' : this.step === 2 ? 'aire' : this.soot[0] === null ? 'c0' : 'c1';
  }

  protected problem(tool: FlameToolId): string | null {
    switch (tool) {
      case 'fosforo': return this.lit ? 'El mechero ya está encendido.' : null;
      case 'aire': return this.basic && this.air ? 'La llama ya es azul.' : this.basic && this.step < 2 ? 'Primero mira qué hace la llama amarilla.' : null;
      case 'c0': case 'c1':
        if (!this.lit) return 'Primero enciende el mechero.';
        return this.soot.some((s) => s !== null) && !this.air ? 'Ya viste la llama amarilla. Ahora abre la entrada de aire.' : null;
      case 'asa': return this.loopProblem();
      case 'vidrio': return null;
      case 'agua': return this.item === 'aire' ? 'El agua no hace falta: no se calienta nada adentro.' : 'El agua no quita bien las sales del asa. Usa el HCl.';
      case 'papel': return 'El papel se quema. No lo acerques al mechero.';
      case 'bagueta': return this.item === 'aire' ? 'No hay nada que agitar.' : 'El vidrio da su propio color amarillo, porque tiene sodio. Usa el asa.';
      case 'embudo': return 'No hay nada que pasar por el embudo.';
    }
  }
  private loopProblem(): string | null {
    const { place } = this;
    if (place === 'llama') {
      if (!this.lit) return 'Primero enciende el mechero.';
      return this.load === null && this.basic ? 'El asa no lleva sal. Toma un poco primero.' : null;
    }
    if (place === 'hcl') return this.load !== null && this.basic ? 'Todavía lleva sal: llévala a la llama.' : this.load === null && !this.residue.length ? 'El asa ya está limpia.' : null;
    if (place >= this.metals.length) return null;
    if (this.stored.has(this.kind(place))) return 'Esa muestra ya está guardada.';
    if (this.load !== null) return this.load === place ? 'El asa ya lleva esa sal.' : 'El asa ya lleva otra sal.';
    if (!this.basic) return null;
    if (this.seen[place]) return 'Esa sal ya la probaste.';
    return this.residue.length ? 'El asa tiene restos de la otra sal. Primero límpiala en HCl.' : null;
  }
  protected get pending(): null { return null; }

  override begin(tool: FlameToolId): boolean {
    if (!super.begin(tool)) return false;
    this.work = 0;
    this.spot = this.place;
    if (tool === 'aire' || tool === 'vidrio') this.conclude(tool);
    return true;
  }

  /** Lo que se está viendo: metales en la llama. */
  get burning(): MetalId[] { return this.active === 'asa' && this.spot === 'llama' ? [...new Set([...(this.load === null ? [] : this.metals[this.load]), ...this.residue])] : []; }
  /** Color que toma la llama, o null si no cambia. */
  get tint(): number | null { return this.judge(this.burning).color; }
  private judge(metals: MetalId[]): { text: string; color: number | null } {
    if (!metals.length) return { text: 'sin color nuevo', color: null };
    if (!this.air) return { text: 'amarillo, pero la llama ya era así', color: METALS.na.color };
    if (this.glass) return metals.includes('k') ? { text: 'violeta, a través del vidrio', color: THROUGH } : { text: 'casi nada: el vidrio azul tapa el amarillo', color: null };
    if (metals.includes('na')) return { text: METALS.na.seen, color: METALS.na.color };
    return metals.length > 1 ? { text: 'una mezcla de colores', color: blend(metals.map((m) => METALS[m].color)) } : { text: METALS[metals[0]].seen, color: METALS[metals[0]].color };
  }

  private get span(): number { return this.active === 'fosforo' ? 0.9 : this.active !== 'asa' ? 2.2 : this.spot === 'llama' ? LOOK : this.spot === 'hcl' ? 1.1 : 0.5; }
  tick(dt: number): void {
    const { active } = this;
    if (!active || this.paused) return;
    this.work = Math.min(1, this.work + dt / this.span);
    if (this.enough) this.conclude(active);
  }
  /** Avance de lo que se hace, de 0 a 1. */
  get progress(): number { return this.active ? this.work : 0; }
  get at(): PlaceId { return this.spot; }
  get enough(): boolean { return this.active !== null && this.work >= 1; }
  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const text = active === 'fosforo' ? 'Encendiendo' : active !== 'asa' ? 'Calentando' : this.spot === 'llama' ? 'Mirando el color' : this.spot === 'hcl' ? 'Limpiando' : 'Tomando sal';
    return { text, value: this.work, state: this.enough ? 'listo' : 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || (tool === 'asa' && this.spot === 'llama' && !this.basic && this.work * LOOK > SAW)) return this.conclude(tool);
    this.active = null;
    this.message = tool === 'fosforo' ? 'No alcanzó a encender.' : 'Mantenlo en su sitio hasta completar la barra.';
  }

  private conclude(tool: FlameToolId): void {
    const burned = this.burning;
    this.active = null;
    this.paused = false;
    if (tool === 'fosforo') {
      this.lit = true;
      this.used.push('Mechero encendido');
      this.message = 'La llama es amarilla y se mueve: le falta aire.';
    } else if (tool === 'aire') {
      this.air = !this.air;
      this.used.push(this.air ? 'Entrada de aire abierta' : 'Entrada de aire cerrada');
      this.message = this.air ? 'La llama se volvió azul y firme.' : 'La llama se volvió amarilla.';
    } else if (tool === 'vidrio') {
      this.glass = !this.glass;
      this.used.push(this.glass ? 'Vidrio azul delante de la llama' : 'Vidrio azul retirado');
      this.message = this.glass ? 'Ahora miras la llama a través del vidrio azul.' : 'El vidrio volvió al estante.';
    } else if (tool === 'c0' || tool === 'c1') {
      this.soot[tool === 'c0' ? 0 : 1] = this.air ? 0 : 1;
      this.used.push(`${NAMES[tool]} en la llama ${this.air ? 'azul' : 'amarilla'}`);
      this.message = this.air ? `${NAMES[tool]}: quedó limpia.` : `${NAMES[tool]}: quedó negra de hollín.`;
    } else if (this.spot === 'hcl') {
      this.residue = [];
      this.load = null;
      this.used.push('Asa limpia con HCl');
      this.message = 'El asa quedó limpia.';
    } else if (this.spot === 'llama') this.observe(burned);
    else {
      this.load = this.spot;
      this.used.push(`Asa con ${this.sampleName(this.spot)}`);
      this.message = `El asa lleva ${this.sampleName(this.spot)}.`;
    }
  }

  private observe(burned: MetalId[]): void {
    const { load } = this;
    const { text } = this.judge(burned);
    if (load === null) {
      this.used.push(`Asa sola en la llama: ${text}`);
      this.message = burned.length ? `Se ve ${text}: el asa tiene restos de sal.` : 'La llama no cambia: el asa está limpia.';
      return;
    }
    const own = this.metals[load];
    const slip = !this.air ? 'amarilla' : this.residue.some((m) => !own.includes(m)) ? 'sucia' : null;
    const before = this.seen[load];
    // Mirar con el vidrio completa lo que ya se vio sin él.
    this.seen[load] = { text: before && !before.slip && before.glass !== this.glass ? `${before.text}; ${text}` : text, slip, yellow: text === METALS.na.seen || Boolean(before?.yellow && !before.slip), glass: this.glass || Boolean(before?.glass && !before.slip) };
    this.residue = burned;
    this.load = null;
    this.used.push(`${this.sampleName(load)} en la llama: ${text}`);
    this.message = this.ready ? this.notes : `${this.sampleName(load)}: ${text}.`;
  }
  private get notes(): string { return this.item === 'aire' ? '' : this.seen.map((s, i) => (s ? `${this.sampleName(i)}: ${s.text}.` : '')).join(' ').trim(); }

  /** Solo cuenta la última prueba de cada muestra: repetirla bien corrige el error. */
  get slips(): FlameSlipId[] {
    const all = this.seen.flatMap((s) => (s?.slip ? [s.slip] : []));
    if (this.item === 'mezcla' && this.phase !== 'practica' && this.seen.some((s) => s?.yellow && !s.glass)) all.push('vidrio');
    return [...new Set(all)];
  }

  get chemistry(): Chemistry {
    if (this.item === 'aire') return { now: this.lit, equation: this.air ? 'CH₄ + 2 O₂ → CO₂ + 2 H₂O' : 'CH₄ + O₂ → C + 2 H₂O', note: 'Con poco aire, parte del gas se queda como carbón: brilla amarillo y deja hollín. Con aire suficiente se quema todo y la llama es azul y más caliente.' };
    const colors = (Object.values(METALS)).map((m) => `${m.metal}: ${m.seen}`).join('. ');
    return { now: this.burning.length > 0, note: `No se forma otra sustancia: el calor da energía a los electrones del metal, y al volver a su lugar la sueltan como luz. ${colors}.` };
  }

  // ---------- Resultados ----------

  /** Muestras guardadas en su lugar. */
  get hits(): number { return [...this.stored].filter(([p, s]) => p === s).length; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return this.metals.map((m, i) => ({
      name: `${this.sampleName(i)} (era ${m.map((x) => METALS[x].metal.toLowerCase()).join(' y ')})`,
      value: this.seen[i]?.text ?? 'Sin probar', bad: Boolean(this.seen[i]?.slip),
    }));
  }

  protected questions(): Question[] {
    if (this.item !== 'incognitas' && this.item !== 'mezcla') return CONCEPTS[this.item];
    const mixture = this.item === 'mezcla';
    const [name, wave] = mixture ? ['potasio', 766] : ['sodio', 589];
    const energy = (n: number) => `${number(n, 0)} kJ/mol`;
    return [{
      question: `¿Qué energía tiene la luz del ${name}?`, data: `Su longitud de onda es ${wave} nm. Energía = 119 600 ÷ longitud de onda, en kJ/mol.`,
      method: `119 600 ÷ ${wave} = ${energy(119600 / wave)}`,
      options: [[energy(119600 / wave)], [energy(1196000 / wave), 'Revisa los ceros de la división.'], [energy(wave), 'Ese es el número de la longitud de onda. Falta dividir.']],
    }, mixture ? {
      question: 'Con sodio y potasio juntos, ¿por qué se ve amarillo?', data: 'El sodio y el potasio están en la misma muestra.',
      method: 'El amarillo del sodio es mucho más intenso y tapa el violeta pálido',
      options: [['El sodio brilla más'], ['El potasio no da color', 'Solo, da violeta pálido.'], ['Forman otra sal', 'No reaccionan entre sí.']],
    } : {
      question: '¿Qué luz tiene más energía?', data: 'Sodio: 589 nm, amarillo. Potasio: 766 nm, violeta rojizo.',
      method: 'A menor longitud de onda, mayor energía: 589 es menor que 766',
      options: [['La del sodio'], ['La del potasio', 'Su longitud de onda es mayor, y eso significa menos energía.'], ['Las dos igual', 'La energía depende de la longitud de onda.']],
    }, mixture ? {
      question: '¿Qué hace el vidrio azul?', data: 'El vidrio tiene cobalto.',
      method: 'Absorbe la luz amarilla y deja pasar la violeta',
      options: [['Tapa el amarillo'], ['Enfría la llama', 'Solo está delante: no la toca.'], ['Quita el sodio', 'El sodio sigue ahí. Solo no se ve su luz.']],
    } : {
      question: '¿De dónde sale el color?', data: 'Cada metal da siempre el mismo.',
      method: 'Los electrones ganan energía con el calor y la sueltan como luz',
      options: [['De sus electrones'], ['Del asa', 'El asa limpia no cambia la llama.'], ['Del cloro', 'Todas las sales tienen cloro, y cada una dio un color distinto.']],
    }];
  }
}

const CONCEPTS: Record<'aire' | 'comunes' | 'otras', Question[]> = {
  aire: [{
    question: '¿Qué es lo negro de la cápsula?', data: 'Apareció con la llama amarilla.',
    method: 'Con poco aire el gas no se quema del todo y deja carbón',
    options: [['Carbón'], ['Porcelana quemada', 'Se limpia con un paño: la porcelana está intacta.'], ['Humo del fósforo', 'El fósforo ya no estaba.']],
  }, {
    question: '¿Cuál sirve para ver el color de una sal?', data: 'La llama no debe tener color propio fuerte.',
    method: 'La azul casi no tiene color y calienta más',
    options: [['La azul'], ['La amarilla', 'Su propio amarillo taparía el color de la sal.'], ['Cualquiera', 'La amarilla taparía el color.']],
  }],
  comunes: [{
    question: 'NaCl y CuCl₂ tienen cloro. ¿Qué da el color?', data: 'Una dio amarillo y la otra verde.',
    method: 'Lo que cambia entre las dos es el metal: sodio o cobre',
    options: [['El metal'], ['El cloro', 'Las dos lo tienen, y el color fue distinto.'], ['El asa', 'Limpia, no cambia la llama.']],
  }, {
    question: '¿Para qué se limpia el asa?', data: 'Entre una sal y otra se usó HCl.',
    method: 'Si queda sal anterior, los colores se mezclan',
    options: [['Para no mezclar colores'], ['Para enfriarla', 'Eso no cambiaría el color.'], ['Para que brille', 'Importa que no lleve restos.']],
  }],
  otras: [{
    question: 'Un fuego artificial rojo, ¿qué puede tener?', data: 'Mira los colores que obtuviste.',
    method: 'El estroncio da rojo intenso',
    options: [['Estroncio'], ['Potasio', 'El potasio da violeta pálido.'], ['Sodio', 'El sodio da amarillo.']],
  }, {
    question: 'Si pruebas KNO₃ en vez de KCl, ¿qué color da?', data: 'Los dos tienen potasio.',
    method: 'El color lo da el metal, y es el mismo',
    options: [['Violeta'], ['Rojo', 'Ese es el del estroncio.'], ['Ninguno', 'Tiene potasio, que da color.']],
  }],
};
