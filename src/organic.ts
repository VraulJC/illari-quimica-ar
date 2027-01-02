import type { Mode } from './materials';
import { Counting } from './mole';
import { type Chemistry, type Gauge, grams, mmol, number, percent, type Question, round2 } from './practice';

export type OrganicSlipId = 'sinacido' | 'corto' | 'tibio' | 'sinlavar' | 'mucha' | 'grumos' | 'lejos';
export const ORGANIC_SLIPS: Record<OrganicSlipId, { short: string; text: string }> = {
  sinacido: { short: 'no usar el catalizador', text: 'Faltó el ácido fosfórico. Sin catalizador la reacción es muy lenta y casi todo quedó sin reaccionar.' },
  corto: { short: 'calentar poco', text: 'Se calentó poco tiempo. Quedó ácido salicílico sin reaccionar.' },
  tibio: { short: 'filtrar sin enfriar', text: 'Se filtró sin enfriar. Mucha aspirina siguió disuelta y se fue por el filtro.' },
  sinlavar: { short: 'lavar poco', text: 'Se lavó con poca agua fría. Quedaron restos de ácido entre los cristales y pesaron de más.' },
  mucha: { short: 'lavar demasiado', text: 'Se lavó con demasiada agua. Parte de la aspirina se disolvió y se perdió.' },
  grumos: { short: 'no mezclar todo el bórax', text: 'En algún vaso quedó bórax sin mezclar. La medida no corresponde a la cantidad que se puso.' },
  lejos: { short: 'no acercarse a la cantidad justa', text: 'Ninguna mezcla llegó a 30 cm. Faltó probar una cantidad intermedia de bórax.' },
};

/** Pasos que se completan uno por uno: cada cosa se usa hasta llenar su barra. */
abstract class Guided<Tool extends string, Product extends string> extends Counting<Tool, Product> {
  private readonly progress: Partial<Record<Tool, number>> = {};
  /** Segundos que toma cada cosa. La bagueta depende del movimiento. */
  protected abstract readonly pace: Partial<Record<Tool, number>>;
  /** Lo que se muestra mientras se usa, lo que queda en el reporte y lo que se observa. */
  protected abstract readonly texts: Partial<Record<Tool, { doing: string; used: string; seen: string }>>;
  of(tool: Tool): number { return this.progress[tool] ?? 0; }
  protected did(tool: Tool): boolean { return this.of(tool) >= 1; }
  canGrab(tool: Tool): boolean { return this.phase === 'practica' && !this.ready && (!this.active || (this.active === 'mechero' && tool === 'mechero')); }
  protected get pending(): { tool: Tool; text: string } | null {
    const half = (Object.keys(this.progress) as Tool[]).find((t) => this.of(t) > 0 && this.of(t) < 1);
    return half ? { tool: half, text: `Falta terminar: ${this.texts[half]!.doing.toLowerCase()}.` } : null;
  }
  get doing(): string { return this.active ? this.texts[this.active]!.doing : ''; }
  get heating(): boolean { return this.active === 'mechero' && !this.paused; }
  tick(dt: number, motion = 0): void {
    const { active } = this;
    if (!active || this.paused) return;
    this.progress[active] = Math.min(1, this.of(active) + (active === 'bagueta' ? motion * 0.22 : dt / this.pace[active]!));
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean { return this.active !== null && this.did(this.active); }
  get gauge(): Gauge | null { return this.active ? { text: this.doing, value: this.of(this.active), state: 'curso' } : null; }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude(tool);
    this.active = null;
    this.message = tool === 'bagueta' ? 'Mueve la bagueta dentro del vaso, sin soltarla.' : this.pending?.text ?? 'Mantenlo en su sitio hasta completar la barra.';
  }
  protected conclude(tool: Tool): void {
    this.active = null;
    this.paused = false;
    this.used.push(this.texts[tool]!.used);
    this.message = this.texts[tool]!.seen;
  }
}

// ---------- Plástico de papa ----------

export type StarchToolId = 'almidon' | 'vinagre' | 'glicerina' | 'bagueta' | 'mechero' | 'sal' | 'seca' | 'blanda';
export type StarchProduct = 'quiebra' | 'dobla';
const STARCH: Record<StarchToolId, string> = { almidon: 'Almidón de\u00a0papa', vinagre: 'Vinagre', glicerina: 'Glicerina', bagueta: 'Bagueta', mechero: 'Mechero', sal: 'Sal', seca: 'Lámina sin glicerina', blanda: 'Lámina con glicerina' };
export const STARCH_RACK: StarchToolId[] = ['almidon', 'vinagre', 'glicerina', 'bagueta', 'mechero', 'sal'];
export const STARCH_SLOTS: { id: StarchProduct; name: string }[] = [{ id: 'dobla', name: 'Se\u00a0dobla' }, { id: 'quiebra', name: 'Se\u00a0quiebra' }];
export const starchPlate = (id: StarchToolId) => STARCH[id];
export const starchName = (id: StarchToolId) => STARCH[id].replaceAll('\u00a0', ' ');
const MIX: StarchToolId[] = ['almidon', 'vinagre', 'glicerina'];

/** El almidón cocido forma una lámina, flexible si lleva glicerina. */
export class StarchRun extends Guided<StarchToolId, StarchProduct> {
  readonly item = 'papa' as const;
  dry = 0;
  protected readonly pace = { almidon: 1.6, vinagre: 1.4, glicerina: 1.4, mechero: 5, seca: 1, blanda: 1.2 };
  protected readonly texts = {
    almidon: { doing: 'Agregando almidón', used: 'Almidón: 5 g', seen: 'El almidón se ve blanco: no se disuelve en agua fría.' },
    vinagre: { doing: 'Agregando vinagre', used: 'Vinagre: 5 mL', seen: 'El vinagre ayuda a que las cadenas se desenreden.' },
    glicerina: { doing: 'Agregando glicerina', used: 'Glicerina: 3 mL', seen: 'La glicerina es espesa como la miel.' },
    bagueta: { doing: 'Mezclando', used: 'Mezcla con la bagueta', seen: 'La mezcla quedó pareja.' },
    mechero: { doing: 'Calentando', used: 'Mezcla calentada', seen: 'Espesó como una gelatina. Se extiende y se deja secar.' },
    seca: { doing: 'Doblando', used: 'Dobló la lámina sin glicerina', seen: 'Sin glicerina, la lámina se quebró.' },
    blanda: { doing: 'Doblando', used: 'Dobló la lámina con glicerina', seen: 'Con glicerina, la lámina se dobla y no se rompe.' },
  };
  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [{ id: 'quiebra', name: 'Lámina sin glicerina', hint: 'Recuerda qué pasó al doblarla.' }, { id: 'dobla', name: 'Lámina con glicerina', hint: 'Recuerda qué pasó al doblarla.' }], random);
  }
  get goals(): string[] { return ['Agrega un ingrediente al agua', 'Agrega otro', 'Agrega el que falta', 'Mezcla', 'Calienta hasta que espese', 'Dobla una lámina', 'Dobla la otra', 'Guarda cada lámina']; }
  protected next(): StarchToolId { return MIX.find((t) => !this.did(t)) ?? (!this.did('bagueta') ? 'bagueta' : !this.did('mechero') ? 'mechero' : !this.did('seca') ? 'seca' : 'blanda'); }
  get drying(): boolean { return this.did('mechero') && this.dry < 1; }
  get ready(): boolean { return !this.active && this.did('seca') && this.did('blanda'); }
  get products(): StarchProduct[] { return this.ready ? ['quiebra', 'dobla'] : []; }
  override canGrab(tool: StarchToolId): boolean { return super.canGrab(tool) && ((tool !== 'seca' && tool !== 'blanda') || this.dry >= 1); }
  protected problem(tool: StarchToolId): string | null {
    const missing = MIX.filter((t) => !this.did(t)).map((t) => starchName(t).toLowerCase());
    if (tool === 'sal') return 'La sal no forma cadenas largas: no sirve para hacer plástico.';
    if (this.did('mechero') && tool !== 'seca' && tool !== 'blanda') return 'La mezcla ya se usó. Ahora toca las láminas.';
    switch (tool) {
      case 'bagueta': return missing.length ? `Todavía falta: ${missing.join(', ')}.` : this.did(tool) ? 'Ya está mezclado.' : null;
      case 'mechero': return this.did('bagueta') ? null : 'Sin mezclar, el almidón se quemaría en el fondo.';
      case 'seca': case 'blanda': return this.did(tool) ? 'Ya la doblaste. Prueba con la otra.' : null;
      default: return this.did(tool) ? 'De eso ya hay suficiente.' : null;
    }
  }
  override tick(dt: number, motion = 0): void {
    if (this.drying && this.phase === 'practica') {
      this.dry = Math.min(1, this.dry + dt / 3);
      if (this.dry >= 1) { this.refused = false; this.message = 'Pasó un día. Una lámina lleva glicerina y la otra no.'; }
    }
    super.tick(dt, motion);
  }
  override get gauge(): Gauge | null { return this.drying ? { text: `Secando: ${number(this.dry * 24, 0)}\u00a0h`, value: this.dry, state: 'curso' } : super.gauge; }
  get chemistry(): Chemistry { return { now: this.heating, note: 'El almidón es un polímero: cadenas muy largas hechas de glucosa repetida. Con calor las cadenas se sueltan y al secar se enredan en una lámina. La glicerina se mete entre ellas y las deja resbalar.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Para qué sirve la glicerina?', data: 'Sin ella, la lámina se quebró.', method: 'Se mete entre las cadenas, las deja moverse y la lámina se dobla',
      options: [['Para que sea flexible'], ['Para darle color', 'El color casi no cambió.'], ['Para que seque antes', 'Al contrario: la glicerina retiene agua.']],
    }, {
      question: '¿Qué es un polímero?', data: 'El almidón está hecho de glucosa repetida miles de veces.', method: 'Una cadena muy larga de piezas pequeñas que se repiten',
      options: [['Una cadena de piezas repetidas'], ['Un líquido espeso', 'La glicerina es espesa y no es un polímero.'], ['Una mezcla de metales', 'Eso es una aleación.']],
    }];
  }
}

// ---------- Slime ----------

export type SlimeToolId = 'cola' | 'borax' | 'bagueta' | 'lupa' | 'sal' | 'papel';
export type SlimeProduct = 'fluye' | 'estira' | 'rompe';
const SLIME: Record<SlimeToolId, string> = { cola: 'Cola con\u00a0colorante', borax: 'Bórax en\u00a0agua', bagueta: 'Bagueta', lupa: 'Superlupa', sal: 'Sal', papel: 'Papel absorbente' };
export const SLIME_RACK: SlimeToolId[] = ['cola', 'borax', 'bagueta', 'lupa', 'sal', 'papel'];
export const SLIME_SLOTS: { id: SlimeProduct; name: string }[] = [{ id: 'fluye', name: 'Fluye' }, { id: 'estira', name: 'Se\u00a0estira' }, { id: 'rompe', name: 'Se\u00a0rompe' }];
export const slimePlate = (id: SlimeToolId) => SLIME[id];
export const slimeName = (id: SlimeToolId) => SLIME[id].replaceAll('\u00a0', ' ');

/** El bórax une las cadenas de la cola. */
export class SlimeRun extends Guided<SlimeToolId, SlimeProduct> {
  readonly item = 'slime' as const;
  protected readonly pace = { cola: 1.8, borax: 1.4, lupa: 3 };
  protected readonly texts = {
    cola: { doing: 'Echando cola', used: 'Cola blanca con colorante: 20 mL', seen: 'La cola fluye: sus cadenas resbalan entre sí.' },
    borax: { doing: 'Agregando bórax', used: 'Bórax en agua: 4 mL', seen: 'Donde cayó el bórax se formaron hilos.' },
    bagueta: { doing: 'Mezclando', used: 'Mezcla con la bagueta', seen: 'Dejó de fluir: ahora es una masa.' },
    lupa: { doing: 'Mirando las cadenas', used: 'Cadenas vistas con la superlupa', seen: 'El bórax, en rojo, une unas cadenas con otras.' },
  };
  constructor(mode: Mode = 'basico', random: () => number = Math.random) { super(mode, [{ id: 'estira', name: 'Slime', hint: 'Sus cadenas están unidas, pero no todas: no fluye ni es rígido.' }], random); }
  get goals(): string[] { return ['Echa cola en el vaso', 'Agrega bórax', 'Mezcla con la bagueta', 'Mírala con la superlupa', 'Guarda el slime según cómo es']; }
  protected next(): SlimeToolId { return (['cola', 'borax', 'bagueta', 'lupa'] as const)[this.step] ?? 'lupa'; }
  get ready(): boolean { return !this.active && this.did('lupa'); }
  get products(): SlimeProduct[] { return this.ready ? ['estira'] : []; }
  protected problem(tool: SlimeToolId): string | null {
    switch (tool) {
      case 'cola': return this.did(tool) ? 'Ya hay suficiente cola.' : null;
      case 'borax': return !this.did('cola') ? 'Primero la cola: el bórax necesita cadenas que unir.' : this.did(tool) ? 'Con más bórax quedaría duro.' : null;
      case 'bagueta': return !this.did('borax') ? 'Falta el bórax: sola, la cola sigue líquida.' : this.did(tool) ? 'Ya está mezclado.' : null;
      case 'lupa': return this.did('bagueta') ? null : 'Primero termina la mezcla.';
      case 'sal': return 'La sal no une las cadenas de esta manera.';
      case 'papel': return 'No hay nada que secar.';
    }
  }
  get chemistry(): Chemistry { return { now: this.active === 'borax' || this.active === 'bagueta', note: 'La cola tiene un polímero, el PVA. El bórax forma uniones entre sus cadenas, débiles y que se rehacen: por eso el slime se estira y se vuelve a juntar. No te lo lleves a la boca y lávate las manos.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Qué hizo el bórax?', data: 'Antes la cola fluía. Después no.', method: 'Unió unas cadenas con otras, y ya no resbalan libres',
      options: [['Unió las cadenas'], ['Evaporó el agua', 'El agua sigue ahí, atrapada entre las cadenas.'], ['Congeló la cola', 'La temperatura no cambió.']],
    }, {
      question: '¿Por qué el slime no es rígido?', data: 'En el caucho de una llanta las uniones son fuertes y fijas.', method: 'Sus uniones son débiles: se sueltan y se vuelven a formar',
      options: [['Sus uniones se sueltan'], ['No tiene cadenas', 'Las viste con la superlupa.'], ['Tiene mucho aire', 'No es una espuma.']],
    }];
  }
}

// ---------- Jabón ----------

export type SoapToolId = 'aceite' | 'naoh' | 'mechero' | 'bagueta' | 'sal' | 'papel' | 'vaso' | 'tubos';
export type SoapProduct = 'junta' | 'separa';
const SOAP: Record<SoapToolId, string> = { aceite: 'Aceite', naoh: 'NaOH en\u00a0agua', mechero: 'Mechero', bagueta: 'Bagueta', sal: 'Sal', papel: 'Papel absorbente', vaso: 'Vaso con jabón', tubos: 'Tubos' };
export const SOAP_RACK: SoapToolId[] = ['aceite', 'naoh', 'mechero', 'bagueta', 'sal', 'papel'];
export const SOAP_SLOTS: { id: SoapProduct; name: string }[] = [{ id: 'junta', name: 'Sigue\u00a0mezclado' }, { id: 'separa', name: 'Se\u00a0separa' }];
export const soapPlate = (id: SoapToolId) => SOAP[id];
export const soapName = (id: SoapToolId) => SOAP[id].replaceAll('\u00a0', ' ');

/** Aceite con NaOH da jabón, y el jabón mezcla agua con aceite. */
export class SoapRun extends Guided<SoapToolId, SoapProduct> {
  readonly item = 'jabon' as const;
  /** Reposo de los tubos después de agitarlos. */
  rest = 0;
  protected readonly pace = { aceite: 1.6, naoh: 1.6, mechero: 4, vaso: 1.8, tubos: 2 };
  protected readonly texts = {
    aceite: { doing: 'Echando aceite', used: 'Aceite: 20 mL', seen: 'El aceite está listo.' },
    naoh: { doing: 'Agregando NaOH', used: 'NaOH en agua: 10 mL', seen: 'En frío la reacción es muy lenta.' },
    mechero: { doing: 'Calentando suave', used: 'Calentado suavemente', seen: 'El calor acelera la reacción.' },
    bagueta: { doing: 'Mezclando', used: 'Mezcla con la bagueta', seen: 'Se puso espeso y cremoso: se formó jabón.' },
    vaso: { doing: 'Echando jabón', used: 'Jabón en un tubo', seen: 'Los dos tubos tienen agua y aceite, pero solo uno tiene jabón.' },
    tubos: { doing: 'Agitando', used: 'Tubos agitados', seen: 'Mira cuál se separa.' },
  };
  constructor(mode: Mode = 'basico', random: () => number = Math.random) { super(mode, [{ id: 'separa', name: 'Tubo sin jabón', hint: 'Mira si quedaron dos capas.' }, { id: 'junta', name: 'Tubo con jabón', hint: 'Mira si quedaron dos capas.' }], random); }
  get goals(): string[] { return ['Echa aceite en el vaso', 'Agrega NaOH', 'Calienta suavemente', 'Mezcla hasta que espese', 'Echa jabón en un tubo', 'Agita los dos tubos', 'Guarda cada tubo']; }
  protected next(): SoapToolId { return (['aceite', 'naoh', 'mechero', 'bagueta', 'vaso', 'tubos'] as const)[this.step] ?? 'tubos'; }
  get resting(): boolean { return this.did('tubos') && this.rest < 1; }
  get ready(): boolean { return !this.active && this.rest >= 1; }
  get products(): SoapProduct[] { return this.ready ? ['separa', 'junta'] : []; }
  override canGrab(tool: SoapToolId): boolean { return super.canGrab(tool) && !this.resting; }
  protected problem(tool: SoapToolId): string | null {
    switch (tool) {
      case 'aceite': return this.did(tool) ? 'Ya hay suficiente aceite.' : null;
      case 'naoh': return !this.did('aceite') ? 'Primero el aceite.' : this.did(tool) ? 'Con más NaOH, el jabón quemaría la piel.' : null;
      case 'mechero': return !this.did('naoh') ? 'Falta el NaOH: calentar aceite solo no da jabón.' : this.did(tool) ? 'Ya está caliente.' : null;
      case 'bagueta': return !this.did('mechero') ? 'En frío tardaría muchísimo. Primero caliéntalo un poco.' : this.did(tool) ? 'Ya espesó.' : null;
      case 'vaso': return !this.did('bagueta') ? 'Todavía no es jabón.' : this.did(tool) ? 'Ese tubo ya tiene jabón. Deja el otro sin jabón, para comparar.' : null;
      case 'tubos': return this.did('vaso') ? null : 'Primero echa jabón en uno de los dos.';
      case 'sal': return 'La sal no convierte el aceite en jabón.';
      case 'papel': return 'Absorbería el aceite.';
    }
  }
  override tick(dt: number, motion = 0): void {
    if (this.resting && this.phase === 'practica') {
      this.rest = Math.min(1, this.rest + dt / 3);
      if (this.rest >= 1) this.message = 'Sin jabón, el aceite volvió arriba. Con jabón siguió mezclado.';
    }
    super.tick(dt, motion);
  }
  override get gauge(): Gauge | null { return this.resting ? { text: 'En reposo', value: this.rest, state: 'curso' } : super.gauge; }
  get chemistry(): Chemistry { return { now: this.active === 'mechero' || this.active === 'bagueta', equation: 'Grasa + 3 NaOH → 3 jabón + glicerina', note: 'Se llama saponificación. Un extremo del jabón se une al agua y el otro al aceite. El NaOH quema: se usa con guantes y lentes, y el jabón nuevo se deja semanas antes de tocarlo.' }; }
  protected questions(): Question[] {
    return [{
      question: '¿Por qué el jabón quita la grasa?', data: 'Con jabón, el aceite y el agua siguieron mezclados.', method: 'Un extremo se une al agua y el otro a la grasa, y el agua se la lleva',
      options: [['Se une al agua y a la grasa'], ['Disuelve la piel', 'El jabón limpia sin disolver la piel.'], ['Quema la grasa', 'No hay fuego: la grasa se va con el agua.']],
    }, {
      question: '¿De qué se hizo el jabón?', data: 'Empezaste con aceite y NaOH.', method: 'Los dos reaccionaron: dieron jabón y glicerina',
      options: [['De aceite y NaOH'], ['Solo de aceite', 'El aceite solo no se volvió jabón.'], ['De agua y sal', 'No usaste sal.']],
    }];
  }
}

// ---------- Aspirina ----------

export type AspirinToolId = 'salicilico' | 'anhidrido' | 'acido' | 'hielo' | 'piceta' | 'fecl' | 'placa' | 'vaso';
export type AspirinProduct = 'pura' | 'impura';
const ASPIRIN: Record<AspirinToolId, string> = { salicilico: 'Ácido salicílico', anhidrido: 'Anhídrido acético', acido: 'Ácido fosfórico', hielo: 'Hielo', piceta: 'Agua fría', fecl: 'FeCl₃', placa: 'Placa', vaso: 'Vaso' };
export const ASPIRIN_RACK: AspirinToolId[] = ['salicilico', 'anhidrido', 'acido', 'hielo', 'piceta', 'fecl'];
export const ASPIRIN_SLOTS: { id: AspirinProduct; name: string }[] = [{ id: 'pura', name: 'Pura' }, { id: 'impura', name: 'Impura' }];
export const aspirinName = (id: AspirinToolId) => ASPIRIN[id];
const SALICYLIC = 138.12;
const ACETYL = 180.16;
export const POWDER = { least: 0.5, most: 2 };
export const MOST_WASH = 15;
const PACE = 1.5;
export const MOST_MIN = 30;
/** Parte de impureza que el FeCl₃ alcanza a mostrar. */
const SHOWS = 0.05;

/** Preparar, cristalizar, filtrar, lavar y comprobar. */
export class AspirinRun extends Counting<AspirinToolId, AspirinProduct> {
  readonly item = 'aspirina' as const;
  powder = 0;
  anhydride = 0;
  acid = 0;
  on = false;
  heat = 0;
  minutes = 0;
  extent = 0;
  ice = 0;
  filter = 0;
  wash = 0;
  test = 0;
  mass: number | null = null;
  constructor(mode: Mode = 'avanzado', random: () => number = Math.random) { super(mode, [{ id: 'pura', name: 'Aspirina', hint: '' }, { id: 'impura', name: 'Aspirina', hint: '' }], random); }
  get goals(): string[] { return ['Mezcla los reactivos', 'Calienta', 'Enfría', 'Filtra', 'Lava', 'Comprueba', 'Guarda la aspirina']; }
  protected next(): AspirinToolId { return 'salicilico'; }
  get ready(): boolean { return !this.active && this.mass !== null; }
  get products(): AspirinProduct[] { return this.ready ? [this.pure ? 'pura' : 'impura'] : []; }
  canGrab(_tool: AspirinToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  /** Masas en el filtro: aspirina, ácido salicílico que quedó y restos de líquido. */
  private get parts(): { good: number; left: number; wet: number } {
    const moles = this.powder / SALICYLIC;
    const lost = 1 - 0.006 * this.wash - 0.03 * Math.max(0, this.wash - 10);
    return { good: moles * this.extent * ACETYL * (this.ice >= 1 ? 0.95 : 0.45) * lost, left: this.powder * (1 - this.extent) * 0.6 * Math.exp(-this.wash / 30), wet: 0.3 * Math.exp(-this.wash / 1.8) };
  }
  /** Parte de los cristales que no es aspirina. */
  get impurity(): number { const { good, left } = this.parts; return left / Math.max(good + left, 1e-6); }
  get pure(): boolean { return this.impurity <= SHOWS; }
  protected problem(tool: AspirinToolId): string | null {
    const late = this.filter > 0 ? 'La mezcla ya se filtró.' : this.ice > 0 ? 'Ya la enfriaste.' : null;
    switch (tool) {
      case 'salicilico': return late ?? (this.minutes > 0 ? 'La reacción ya empezó.' : this.powder >= POWDER.most ? 'Ya hay suficiente.' : null);
      case 'anhidrido': return late ?? (this.anhydride >= 1 ? 'Ya hay suficiente, y sobra.' : null);
      case 'acido': return late ?? (this.acid >= 1 ? 'Bastan unas gotas.' : null);
      case 'placa': return late ?? (this.on ? null : this.powder < POWDER.least || this.anhydride < 1 ? 'Todavía faltan los dos reactivos.' : this.minutes >= MOST_MIN ? 'Ya se calentó de sobra.' : null);
      case 'hielo': return late ?? (this.minutes < 1 ? 'Todavía no reaccionó nada.' : this.on ? 'Primero apaga la placa.' : null);
      case 'vaso': return this.minutes < 1 ? 'Todavía no reaccionó nada.' : this.on ? 'Primero apaga la placa.' : null;
      case 'piceta': return this.filter < 1 ? 'Eso es para lavar los cristales ya filtrados.' : this.wash >= MOST_WASH ? 'Ya usaste demasiada agua.' : null;
      case 'fecl': return this.filter < 1 ? 'Es la prueba final: primero necesitas los cristales.' : null;
    }
  }
  protected get pending(): { tool: AspirinToolId; text: string } | null {
    if (this.powder > 0 && this.powder < POWDER.least) return { tool: 'salicilico', text: 'Falta ácido salicílico: pon al menos 0,50 g.' };
    if (this.anhydride > 0 && this.anhydride < 1) return { tool: 'anhidrido', text: 'Falta anhídrido acético.' };
    if (this.acid > 0 && this.acid < 1) return { tool: 'acido', text: 'Faltan gotas de ácido fosfórico.' };
    if (this.ice > 0 && this.ice < 1) return { tool: 'hielo', text: 'Déjalo más tiempo en hielo.' };
    return this.filter > 0 && this.filter < 1 ? { tool: 'vaso', text: 'Falta filtrar el resto.' } : null;
  }
  override begin(tool: AspirinToolId): boolean {
    if (!super.begin(tool)) return false;
    if (tool !== 'placa') return true;
    this.active = null;
    this.on = !this.on;
    if (!this.on) this.used.push(`Calentado ${number(this.minutes, 0)} min en total`);
    this.message = this.on ? '' : `Se calentó ${number(this.minutes, 0)} minutos.`;
    return true;
  }
  tick(dt: number): void {
    this.heat = Math.max(0, Math.min(1, this.heat + (this.on ? dt / 1.5 : -dt / (this.active === 'hielo' ? 1.5 : 6))));
    if (this.on && this.phase === 'practica') {
      const time = Math.min(PACE * dt, MOST_MIN - this.minutes);
      this.minutes += time;
      this.extent += (1 - this.extent) * (1 - Math.exp(-time * this.heat * (this.acid >= 1 ? 0.24 : 0.02)));
      if (this.minutes >= MOST_MIN) this.begin('placa');
    }
    switch (this.active) {
      case 'salicilico': this.powder = Math.min(POWDER.most, this.powder + 0.5 * dt); break;
      case 'anhidrido': this.anhydride = Math.min(1, this.anhydride + dt / 1.6); break;
      case 'acido': this.acid = Math.min(1, this.acid + dt); break;
      case 'hielo': this.ice = Math.min(1, this.ice + dt / 3); break;
      case 'vaso': this.filter = Math.min(1, this.filter + dt / 3); break;
      case 'piceta': this.wash = Math.min(MOST_WASH, this.wash + 2.6 * dt); break;
      case 'fecl': this.test = Math.min(1, this.test + dt / 1.5); break;
    }
    if (this.active && this.enough) this.conclude(this.active);
  }
  get enough(): boolean {
    switch (this.active) {
      case 'salicilico': return this.powder >= POWDER.most;
      case 'piceta': return this.wash >= MOST_WASH;
      case null: case 'placa': return false;
      default: return { anhidrido: this.anhydride, acido: this.acid, hielo: this.ice, vaso: this.filter, fecl: this.test }[this.active] >= 1;
    }
  }
  get gauge(): Gauge | null {
    const bar = (text: string, value: number, state: Gauge['state'] = 'curso'): Gauge => ({ text, value, state });
    switch (this.active) {
      case 'salicilico': return bar(`Ácido salicílico: ${grams(this.powder)}`, this.powder / POWDER.most, this.powder >= POWDER.least ? 'listo' : 'curso');
      case 'anhidrido': return bar(`Anhídrido: ${number(this.anhydride * 5, 1)}\u00a0mL`, this.anhydride);
      case 'acido': return bar(`Gotas: ${number(this.acid * 5, 0)}`, this.acid);
      case 'hielo': return bar('Enfriando', this.ice);
      case 'vaso': return bar('Filtrando', this.filter);
      case 'piceta': return bar(`Agua fría: ${number(this.wash, 1)}\u00a0mL`, this.wash / MOST_WASH);
      case 'fecl': return bar('Agregando FeCl₃', this.test);
      default: return this.on ? bar(`Calentando: ${number(this.minutes, 0)}\u00a0min`, this.minutes / MOST_MIN) : null;
    }
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || tool === 'piceta' || (tool === 'salicilico' && this.powder >= POWDER.least)) return this.conclude(tool);
    this.active = null;
    if (tool === 'fecl') this.test = 0;
    this.message = this.pending?.text ?? 'Mantenlo en su sitio hasta completar la barra.';
  }
  private conclude(tool: AspirinToolId): void {
    this.active = null;
    switch (tool) {
      case 'salicilico':
        this.powder = round2(this.powder);
        this.used.push(`Ácido salicílico: ${grams(this.powder)}`);
        this.message = `Hay ${grams(this.powder)} de ácido salicílico.`;
        break;
      case 'anhidrido': this.used.push('Anhídrido acético: 5,0 mL'); this.message = 'Hay 5,0 mL de anhídrido: es el reactivo en exceso.'; break;
      case 'acido': this.used.push('Ácido fosfórico: 5 gotas'); this.message = 'El ácido fosfórico acelera la reacción.'; break;
      case 'hielo': this.used.push('Enfriado en hielo'); this.message = 'Con el frío aparecieron cristales blancos.'; break;
      case 'vaso': this.used.push('Cristales filtrados'); this.message = 'Los cristales quedaron en el papel.'; break;
      case 'piceta': this.used.push(`Agua fría: ${number(this.wash, 1)} mL en total`); this.message = `Lavaste con ${number(this.wash, 1)}\u00a0mL de agua fría.`; break;
      case 'fecl': {
        const { good, left, wet } = this.parts;
        this.mass = round2(good + left + wet);
        this.used.push(`FeCl₃: ${this.pure ? 'amarillo' : 'violeta'}`);
        this.message = this.notes;
      }
    }
  }
  protected override get notes(): string { return `La gota quedó ${this.pure ? 'amarilla' : 'violeta'}. Secos, los cristales pesan ${grams(this.mass!)}.`; }
  get slips(): OrganicSlipId[] {
    if (this.mass === null) return [];
    const slips: OrganicSlipId[] = [];
    if (this.acid < 1) slips.push('sinacido'); else if (!this.pure) slips.push('corto');
    if (this.ice < 1) slips.push('tibio');
    if (this.wash < 4) slips.push('sinlavar');
    if (this.wash > 10) slips.push('mucha');
    return slips;
  }
  get theory(): number { return round2((this.powder / SALICYLIC) * ACETYL); }
  get yield(): number | null { return this.mass === null ? null : this.mass / this.theory; }
  get right(): boolean { return [...this.stored].every(([p, s]) => p === s); }
  get chemistry(): Chemistry { return { now: this.on && this.extent < 0.97, equation: 'C₇H₆O₃ + C₄H₆O₃ → C₉H₈O₄ + C₂H₄O₂', note: 'Ácido salicílico más anhídrido acético dan aspirina y ácido acético. El FeCl₃ se pone violeta con el ácido salicílico, no con la aspirina. El anhídrido irrita: se usa en campana. Lo que se prepara en un laboratorio escolar no se toma.' }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    const { slips } = this;
    return [
      { name: 'Ácido salicílico', value: this.powder ? grams(this.powder) : 'Sin agregar' },
      { name: 'Tiempo de calentamiento', value: this.minutes ? `${number(this.minutes, 0)} min` : 'Sin calentar', bad: slips.includes('corto') },
      { name: 'Agua de lavado', value: `${number(this.wash, 1)} mL`, bad: slips.includes('sinlavar') || slips.includes('mucha') },
      { name: 'Prueba con FeCl₃', value: this.mass === null ? 'Sin hacer' : this.pure ? 'Amarillo: pura' : 'Violeta: impura', bad: this.mass !== null && !this.pure },
      { name: 'Masa obtenida', value: this.mass === null ? 'Sin medir' : grams(this.mass) },
      { name: 'Masa teórica', value: this.powder ? grams(this.theory) : 'Sin calcular' },
    ];
  }
  protected questions(): Question[] {
    const { powder, theory } = this;
    const mass = this.mass!;
    const n = round2((powder / SALICYLIC) * 1000);
    return [{
      question: '¿Cuántos mmol de ácido salicílico usaste?', data: `Son ${grams(powder)}. Un mol pesa 138,12 g.`, method: `${number(powder, 2)} ÷ 138,12 × 1000 = ${mmol(n)}`,
      options: [[mmol(n)], [mmol((powder / ACETYL) * 1000), 'Usaste la masa molar de la aspirina.'], [mmol(powder * SALICYLIC), 'Se divide entre la masa molar, no se multiplica.']],
    }, {
      question: '¿Cuánta aspirina podía salir?', data: `Había ${mmol(n)}, y reacciona 1 a 1. Un mol de aspirina pesa 180,16 g.`, method: `${number(n, 2)} × 180,16 ÷ 1000 = ${grams(theory)}`,
      options: [[grams(theory)], [grams(powder), 'Esa es la masa del ácido. Cada molécula de aspirina pesa más.'], [grams((powder * SALICYLIC) / ACETYL), 'Está al revés: la aspirina pesa más que el ácido.']],
    }, {
      question: '¿Cuál fue el rendimiento?', data: `Obtuviste ${grams(mass)} y podían salir ${grams(theory)}.`, method: `${number(mass, 2)} ÷ ${number(theory, 2)} × 100 = ${percent(mass / theory)}`,
      options: [[percent(mass / theory)], [percent(mass / powder), 'Divide entre la masa teórica de aspirina, no entre la del ácido.'], [percent(theory / mass), 'Está al revés: lo obtenido va arriba.'], [percent(Math.abs(1 - mass / theory)), 'Eso es la diferencia con lo teórico.'], [percent(mass / 100), 'Falta comparar con la masa teórica.']],
    }];
  }
}

// ---------- El slime justo ----------

export type CupId = 'a' | 'b' | 'c';
export type RightToolId = 'borax' | 'bagueta' | 'regla' | 'agua' | 'sal' | 'papel';
export type RightProduct = 'mas' | 'medio' | 'menos';
const RIGHT: Record<RightToolId, string> = { borax: 'Bórax en\u00a0agua', bagueta: 'Bagueta', regla: 'Regla', agua: 'Agua', sal: 'Sal', papel: 'Papel absorbente' };
export const RIGHT_RACK: RightToolId[] = ['borax', 'bagueta', 'regla', 'agua', 'sal', 'papel'];
export const RIGHT_SLOTS: { id: RightProduct; name: string }[] = [{ id: 'mas', name: 'Se\u00a0estira\u00a0más' }, { id: 'medio', name: 'En\u00a0medio' }, { id: 'menos', name: 'Se\u00a0estira\u00a0menos' }];
export const CUP_IDS: CupId[] = ['a', 'b', 'c'];
export const rightPlate = (id: RightToolId) => RIGHT[id];
export const rightName = (id: RightToolId) => RIGHT[id].replaceAll('\u00a0', ' ');
const GLUE_ML = 20;
export const MOST_BORAX = 10;
export const GOAL_CM = 30;
/** Cuánto se estira según el bórax mezclado: con poco gotea y con mucho se rompe. */
const stretch = (ml: number) => 3 + 38 * Math.exp(-(((ml - 4) / 1.7) ** 2));

/** Buscar la cantidad de bórax que da el slime más elástico. */
export class RightRun extends Counting<RightToolId, RightProduct> {
  readonly item = 'justo' as const;
  readonly borax: Record<CupId, number> = { a: 0, b: 0, c: 0 };
  readonly mixed: Record<CupId, number> = { a: 0, b: 0, c: 0 };
  readonly length: Record<CupId, number | null> = { a: null, b: null, c: null };
  near: CupId = 'a';
  at: CupId = 'a';
  pull = 0;
  private lumpy = false;
  constructor(mode: Mode = 'avanzado', private readonly chance: () => number = Math.random) {
    super(mode, (['mas', 'medio', 'menos'] as const).map((id) => ({ id, name: '', hint: '' })), chance);
  }
  override productName(id: RightProduct): string { return `Vaso ${this.cupOf(id).toUpperCase()}`; }
  get goals(): string[] { return ['Agrega bórax', 'Mezcla', 'Mide', 'Ordena los vasos']; }
  protected next(): RightToolId { return 'borax'; }
  get ready(): boolean { return !this.active && CUP_IDS.every((c) => this.length[c] !== null); }
  get products(): RightProduct[] { return this.ready ? CUP_IDS.map((c) => this.rank(c)) : []; }
  canGrab(_tool: RightToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  private get order(): CupId[] { return [...CUP_IDS].sort((x, y) => (this.length[y] ?? 0) - (this.length[x] ?? 0)); }
  rank(cup: CupId): RightProduct { return (['mas', 'medio', 'menos'] as const)[this.order.indexOf(cup)]; }
  private cupOf(id: RightProduct): CupId { return this.order[['mas', 'medio', 'menos'].indexOf(id)]; }
  get best(): CupId { return this.order[0]; }
  /** Aspecto: líquido, elástico o quebradizo. */
  kind(cup: CupId): 'liquido' | 'elastico' | 'duro' { return this.mixed[cup] < 2 ? 'liquido' : this.mixed[cup] > 6 ? 'duro' : 'elastico'; }
  private name(cup: CupId): string { return `vaso ${cup.toUpperCase()}`; }
  protected problem(tool: RightToolId): string | null {
    const c = this.near;
    const measured = this.length[c] !== null ? `El ${this.name(c)} ya está medido. Prueba en otro.` : null;
    switch (tool) {
      case 'borax': return measured ?? (this.borax[c] >= MOST_BORAX ? 'Ya tiene demasiado bórax.' : null);
      case 'bagueta': return measured ?? (this.borax[c] <= 0 ? 'Sin bórax, la cola no cambia.' : this.borax[c] - this.mixed[c] < 0.01 ? 'Ese vaso ya está mezclado.' : null);
      case 'regla': return measured ?? (this.mixed[c] <= 0 ? 'Todavía es cola líquida.' : null);
      case 'agua': return 'El agua solo diluye la cola.';
      case 'sal': return 'La sal no une las cadenas de esta manera.';
      case 'papel': return 'No hay nada que secar.';
    }
  }
  protected get pending(): null { return null; }
  override begin(tool: RightToolId): boolean { const ok = super.begin(tool); if (ok) { this.at = this.near; this.pull = 0; } return ok; }
  tick(dt: number, motion = 0): void {
    const c = this.at;
    if (this.active === 'borax') this.borax[c] = Math.min(MOST_BORAX, this.borax[c] + 1.1 * dt);
    else if (this.active === 'bagueta') this.mixed[c] = Math.min(this.borax[c], this.mixed[c] + motion * 1.3);
    else if (this.active === 'regla') this.pull = Math.min(1, this.pull + dt / 2);
    if (this.active && this.enough) this.conclude(this.active);
  }
  get enough(): boolean {
    const c = this.at;
    return this.active === 'borax' ? this.borax[c] >= MOST_BORAX : this.active === 'bagueta' ? this.mixed[c] >= this.borax[c] : this.active === 'regla' && this.pull >= 1;
  }
  /** Largo que se ve mientras se estira. */
  get shown(): number { return stretch(this.mixed[this.at]) * this.pull; }
  get gauge(): Gauge | null {
    const c = this.at;
    switch (this.active) {
      case 'borax': return { text: `Bórax: ${number(this.borax[c], 1)}\u00a0mL`, value: this.borax[c] / MOST_BORAX, state: 'curso' };
      case 'bagueta': return { text: 'Mezclando', value: this.mixed[c] / this.borax[c], state: 'curso' };
      case 'regla': return { text: `Se estira: ${number(this.shown, 0)}\u00a0cm`, value: this.pull, state: 'curso' };
      default: return null;
    }
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || tool === 'borax') return this.conclude(tool);
    this.active = null;
    this.message = tool === 'bagueta' ? 'Queda bórax sin mezclar.' : 'Mantenla ahí hasta que termine de estirarse.';
  }
  private conclude(tool: RightToolId): void {
    const c = this.at;
    const cup = this.name(c);
    this.active = null;
    if (tool === 'borax') {
      // Lo que se agrega se lee con una cifra decimal.
      this.borax[c] = Math.max(0.1, Math.round(this.borax[c] * 10) / 10);
      this.used.push(`Bórax en el ${cup}: ${number(this.borax[c], 1)} mL en total`);
      this.message = `El ${cup} tiene ${number(this.borax[c], 1)}\u00a0mL de bórax. Falta mezclar.`;
    } else if (tool === 'bagueta') {
      this.used.push(`Mezcló el ${cup}`);
      this.message = `El ${cup} ${{ liquido: 'sigue casi líquido', elastico: 'quedó elástico', duro: 'quedó duro' }[this.kind(c)]}.`;
    } else {
      if (this.borax[c] - this.mixed[c] > 0.3) this.lumpy = true;
      let cm = Math.round((stretch(this.mixed[c]) + (this.chance() - 0.5) * 1.6) * 10) / 10;
      // Sin empates: los vasos se ordenan por esta medida.
      while (CUP_IDS.some((o) => this.length[o] === cm)) cm = Math.round(cm * 10 + 1) / 10;
      this.length[c] = cm;
      this.used.push(`El ${cup} se estiró ${number(cm, 1)} cm`);
      this.message = this.notes;
    }
  }
  protected override get notes(): string { return CUP_IDS.filter((c) => this.length[c] !== null).map((c) => `${c.toUpperCase()}: ${number(this.length[c]!, 1)}\u00a0cm.`).join(' '); }
  get reached(): boolean { return (this.length[this.best] ?? 0) >= GOAL_CM; }
  get slips(): OrganicSlipId[] { return [...(this.lumpy ? ['grumos' as const] : []), ...(CUP_IDS.every((c) => this.length[c] !== null) && !this.reached ? ['lejos' as const] : [])]; }
  get right(): boolean { return [...this.stored].every(([p, s]) => p === s); }
  get chemistry(): Chemistry { return { now: this.active === 'bagueta', note: 'Cada unión del bórax amarra dos cadenas. Con pocas, las cadenas resbalan y el slime gotea. Con demasiadas, no pueden moverse y se rompe. En medio se estira.' }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return CUP_IDS.map((c) => ({ name: `Vaso ${c.toUpperCase()}: bórax en 20 mL de cola`, value: `${number(this.borax[c], 1)} mL. ${this.length[c] === null ? 'Sin medir' : `Se estiró ${number(this.length[c]!, 1)} cm`}`, bad: this.length[c] !== null && this.borax[c] - this.mixed[c] > 0.3 }));
  }
  protected questions(): Question[] {
    const b = this.borax[this.best];
    const ml = (n: number, d = 1) => `${number(n, d)}\u00a0mL`;
    return [{
      question: '¿Cuánto bórax usó por mL de cola?', data: `El mejor fue el ${this.name(this.best)}: ${ml(b)} de bórax en ${GLUE_ML} mL de cola.`, method: `${number(b, 1)} ÷ ${GLUE_ML} = ${ml(b / GLUE_ML, 3)}`,
      options: [[ml(b / GLUE_ML, 3)], [ml(GLUE_ML / b, 3), 'Está al revés: divide el bórax entre la cola.'], [ml(b * GLUE_ML, 3), 'Se divide, no se multiplica.'], [ml(b, 3), 'Ese es todo el bórax: falta dividir entre la cola.']],
    }, {
      question: '¿Y para 150 mL de cola?', data: `La misma receta: ${ml(b)} por cada ${GLUE_ML} mL.`, method: `150 ÷ ${GLUE_ML} × ${number(b, 1)} = ${ml(b * 7.5)}`,
      options: [[ml(b * 7.5)], [ml(b + 130), 'No se suma la diferencia: se guarda la proporción.'], [ml(b), 'Esa cantidad es para 20 mL.']],
    }, {
      question: '¿Por qué con demasiado bórax se rompe?', data: 'El bórax une las cadenas de la cola.', method: 'Hay tantas uniones que las cadenas ya no pueden moverse',
      options: [['Hay demasiadas uniones'], ['Se acaban las cadenas', 'La cola es la misma en los tres vasos.'], ['Se evapora el agua', 'El agua no cambió en ese tiempo.']],
    }];
  }
}
