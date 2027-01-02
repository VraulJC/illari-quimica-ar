import type { Mode } from './materials';
import type { Line } from './mass';
import { type Chemistry, type Gauge, grams, number, percent, type Question, round2, Routine } from './practice';

/** Tipos de reacción: son los lugares del estante de productos. */
export type TypeId = 'combinacion' | 'descomposicion' | 'redox' | 'doble' | 'neutral';
const TYPES: Record<TypeId, { name: string; hint: string }> = {
  combinacion: { name: 'Combinación', hint: 'Cuenta qué había al empezar y qué quedó.' },
  descomposicion: { name: 'Descomposición', hint: 'Cuenta qué había al empezar y qué quedó.' },
  redox: { name: 'Óxido-reducción', hint: 'Piensa qué le pasó al metal.' },
  doble: { name: 'Doble desplazamiento', hint: 'Piensa quién cambió de pareja.' },
  neutral: { name: 'Neutralización', hint: 'Piensa qué se juntó: ¿había un ácido y una base?' },
};
export const typeName = (id: TypeId) => TYPES[id].name;
export const typeSlots = (ids: TypeId[]) => ids.map((id) => ({ id, name: TYPES[id].name }));

export type TypeSlipId = 'ciega' | 'crudo' | 'caliente';
export const TYPE_SLIPS: Record<TypeSlipId, { short: string; text: string }> = {
  ciega: { short: 'neutralizar sin indicador', text: 'Se agregó el ácido sin poner antes la fenolftaleína. La reacción ocurrió, pero no se pudo ver.' },
  crudo: { short: 'calentar poco', text: 'Se retiró el mechero cuando todavía salía vapor. Quedó bicarbonato sin descomponer y se perdió menos masa.' },
  caliente: { short: 'pesar en caliente', text: 'Se pesó la cápsula caliente. El aire tibio que sube empuja el plato y la balanza marca de menos.' },
};
const HOLD = 'Mantenlo en su sitio hasta completar la barra.';

abstract class Reaction<Tool extends string> extends Routine<Tool, TypeId> {
  protected work = 0;
  abstract readonly slotIds: TypeId[];
  protected abstract next(): Tool;
  protected abstract get notes(): string;
  protected get basic(): boolean { return this.mode === 'basico'; }
  get reveal(): Tool | null {
    if (this.phase !== 'practica' || this.ready) return null;
    if (this.refused && this.pending) return this.pending.tool;
    return !this.basic || this.wrong.filter((w) => w.step === this.step).length < 2 ? null : this.next();
  }
  override store(product: TypeId, slot: TypeId): boolean {
    const done = super.store(product, slot);
    if (done && !this.basic && this.phase === 'practica') this.message = this.notes;
    return done;
  }
}

// ---------- Básico: una reacción en un tubo ----------

export type TubeId = 'combinacion' | 'descomposicion' | 'redox';
export type TubeToolId = 'aluminio' | 'azufre' | 'bicarbonato' | 'naoh' | 'mechero' | 'astilla' | 'agua' | 'bagueta';
const TUBE_TOOLS: Record<TubeToolId, string> = { aluminio: 'Papel aluminio', azufre: 'Azufre', bicarbonato: 'Bicarbonato de sodio', naoh: 'NaOH', mechero: 'Mechero', astilla: 'Astilla encendida', agua: 'Agua', bagueta: 'Bagueta' };
export const tubeToolName = (id: TubeToolId) => TUBE_TOOLS[id];
interface TubeSetup { rack: TubeToolId[]; steps: TubeToolId[]; goals: string[]; slots: TypeId[]; equation: string; note: string; done: string; questions: Question[] }
export const TUBES: Record<TubeId, TubeSetup> = {
  combinacion: {
    rack: ['aluminio', 'azufre', 'mechero', 'agua', 'bagueta', 'astilla'], steps: ['aluminio', 'azufre', 'mechero'],
    goals: ['Pon aluminio en el tubo', 'Agrega azufre', 'Calienta el tubo'], slots: ['combinacion', 'descomposicion', 'doble'],
    equation: '2 Al + 3 S → Al₂S₃', note: 'Dos elementos se unen y forman un solo compuesto: sulfuro de aluminio. Se hace en campana, porque con la humedad suelta un gas tóxico.',
    done: 'Brilló y quedó un solo sólido gris: sulfuro de aluminio.',
    questions: [{
      question: '¿Qué muestra que es una combinación?', data: '2 Al + 3 S → Al₂S₃', method: 'Había dos sustancias y quedó una sola',
      options: [['De dos salió una'], ['Hubo que calentar', 'Otras reacciones también necesitan calor.'], ['Cambió el color', 'El color cambia en muchos tipos de reacción.']],
    }, {
      question: '¿Cuántos átomos de S hay a la derecha?', data: '2 Al + 3 S → Al₂S₃', method: 'El subíndice 3 indica tres átomos de S, los mismos que a la izquierda',
      options: [['3'], ['2', 'Ese es el número de átomos de Al.'], ['5', 'Esos son los átomos de Al y S juntos.']],
    }],
  },
  descomposicion: {
    rack: ['bicarbonato', 'mechero', 'astilla', 'agua', 'azufre', 'bagueta'], steps: ['bicarbonato', 'mechero', 'astilla'],
    goals: ['Pon bicarbonato en el tubo', 'Calienta el tubo', 'Acerca la astilla encendida'], slots: ['combinacion', 'descomposicion', 'redox'],
    equation: '2 NaHCO₃ → Na₂CO₃ + H₂O + CO₂', note: 'El calor rompe un compuesto en tres. El agua se ve como gotas en el vidrio, y el CO₂ apaga la llama.',
    done: 'La llama se apagó: el tubo está lleno de CO₂.',
    questions: [{
      question: '¿De dónde salieron las gotas?', data: 'El bicarbonato estaba seco.', method: 'El agua se formó al romperse el bicarbonato: 2 NaHCO₃ → Na₂CO₃ + H₂O + CO₂',
      options: [['Del bicarbonato'], ['Del mechero', 'La llama está fuera del tubo.'], ['Del vidrio', 'El vidrio no suelta agua.']],
    }, {
      question: '¿Qué muestra que es una descomposición?', data: '2 NaHCO₃ → Na₂CO₃ + H₂O + CO₂', method: 'Había una sola sustancia y quedaron tres',
      options: [['De una salieron tres'], ['Se apagó la llama', 'Eso solo muestra que hay CO₂.'], ['El sólido es blanco', 'Ya era blanco al empezar.']],
    }],
  },
  redox: {
    rack: ['naoh', 'aluminio', 'astilla', 'agua', 'bagueta', 'mechero'], steps: ['naoh', 'aluminio', 'astilla'],
    goals: ['Pon NaOH en el tubo', 'Echa el aluminio', 'Acerca la astilla encendida'], slots: ['combinacion', 'redox', 'neutral'],
    equation: '2 Al + 2 NaOH + 6 H₂O → 2 NaAl(OH)₄ + 3 H₂', note: 'El aluminio entrega electrones y se disuelve. El hidrógeno del agua los recibe y sale como gas.',
    done: '¡Pop! El gas ardió de golpe: es hidrógeno.',
    questions: [{
      question: '¿Qué le pasó al aluminio?', data: 'Al → Al³⁺ + 3 e⁻', method: 'Perdió electrones: se oxidó. El H del agua los ganó: se redujo',
      options: [['Perdió electrones'], ['Ganó electrones', 'Los electrones están a la derecha: los entregó.'], ['Se derritió', 'Funde a 660 °C. Aquí se transformó en un ion.']],
    }, {
      question: '¿Qué gas era?', data: 'Con la astilla hizo «pop».', method: 'El hidrógeno arde de golpe. El CO₂ apaga la llama y el O₂ la aviva',
      options: [['Hidrógeno'], ['Oxígeno', 'El oxígeno aviva la llama, sin «pop».'], ['CO₂', 'El CO₂ la habría apagado.']],
    }],
  },
};

/** Una reacción en un tubo grande. */
export class TubeRun extends Reaction<TubeToolId> {
  readonly slotIds: TypeId[];
  /** Lo que hay en el tubo, de 0 a 1. */
  readonly inside: Partial<Record<TubeToolId, number>> = {};
  heat = 0;
  extent = 0;
  /** Avance de la prueba con la astilla. */
  test = 0;

  constructor(readonly item: TubeId, mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, TUBES[item].slots.map((id) => ({ id, name: 'Tubo', hint: TYPES[item].hint })), random);
    this.slotIds = TUBES[item].slots;
  }
  get setup(): TubeSetup { return TUBES[this.item]; }
  get goals(): string[] { return [...this.setup.goals, 'Guárdalo según el tipo de reacción']; }
  protected next(): TubeToolId { return this.setup.steps[this.step] ?? this.setup.steps[0]; }
  protected get notes(): string { return ''; }
  has(tool: TubeToolId): boolean { return (this.inside[tool] ?? 0) >= 1; }
  /** Está ocurriendo la reacción. */
  get reacting(): boolean { return this.extent < 1 && (this.item === 'redox' ? this.has('aluminio') : this.active === 'mechero' && !this.paused && this.heat >= 1); }
  get stage(): boolean { return this.item === 'redox' ? this.extent > 0.35 : this.reacting; }
  get ready(): boolean { return !this.active && this.used.length === this.setup.steps.length; }
  get products(): TypeId[] { return this.ready ? [this.item] : []; }
  canGrab(tool: TubeToolId): boolean { return this.phase === 'practica' && !this.ready && (!this.active || (this.active === tool && tool === 'mechero')); }

  protected problem(tool: TubeToolId): string | null {
    if (tool === this.next()) return tool === 'astilla' && this.item === 'redox' && this.extent < 0.35 ? 'Espera a que se junte más gas.' : null;
    if ((this.inside[tool] ?? 0) >= 1) return 'Ya pusiste suficiente.';
    switch (tool) {
      case 'mechero': return this.item === 'redox' ? 'Esta reacción se calienta sola: no necesita mechero.' : this.step ? 'Ya se calentó.' : 'El tubo todavía está vacío.';
      case 'astilla': return this.item === 'combinacion' ? 'Aquí no se junta un gas que probar.' : 'Todavía no hay gas que probar.';
      case 'agua': return this.item === 'redox' ? 'El NaOH ya viene disuelto en agua.' : 'El tubo tiene que estar seco para calentarlo.';
      case 'bagueta': return 'No hace falta agitar: podrías romper el tubo.';
      case 'azufre': return this.item === 'combinacion' ? 'Primero va el aluminio, al fondo del tubo.' : 'Aquí solo se usa bicarbonato: queremos ver si se rompe.';
      default: return 'Primero pon el NaOH.';
    }
  }
  protected get pending(): { tool: TubeToolId; text: string } | null {
    const tool = (Object.keys(this.inside) as TubeToolId[]).find((t) => this.inside[t]! < 1);
    if (tool) return { tool, text: `Falta un poco: ${tubeToolName(tool)}.` };
    return this.extent > 0 && this.extent < 1 && this.item !== 'redox' ? { tool: 'mechero', text: 'Falta calentar un poco más.' } : null;
  }
  override begin(tool: TubeToolId): boolean {
    if (tool === 'astilla' && this.item === 'redox' && this.step === 2 && !this.active && this.extent < 0.35) {
      // Apurarse no es un error: solo falta esperar.
      this.refused = true;
      this.message = this.problem(tool)!;
      return false;
    }
    if (!super.begin(tool)) return false;
    if (tool === 'astilla') this.test = 0;
    return true;
  }
  tick(dt: number): void {
    const { active } = this;
    const heating = active === 'mechero' && !this.paused;
    this.heat = Math.max(0, Math.min(1, this.heat + (heating ? dt / 2.5 : -dt / 5)));
    if (this.reacting) this.extent = Math.min(1, this.extent + dt / (this.item === 'redox' ? 7 : 3.5));
    if (!active || this.paused) return;
    if (active === 'astilla') this.test = Math.min(1, this.test + dt / 1.8);
    else if (active !== 'mechero') this.inside[active] = Math.min(1, (this.inside[active] ?? 0) + dt / (active === 'naoh' ? 1.5 : 0.9));
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean {
    const { active } = this;
    return active === 'mechero' ? this.extent >= 1 : active === 'astilla' ? this.test >= 1 : active !== null && this.has(active);
  }
  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    if (active === 'mechero') return { text: this.heat < 1 ? 'Calentando' : 'Reaccionando', value: (this.heat + this.extent) / 2, state: 'curso' };
    return { text: active === 'astilla' ? 'Probando el gas' : tubeToolName(active), value: active === 'astilla' ? this.test : this.inside[active] ?? 0, state: 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude(tool);
    this.active = null;
    this.message = tool === 'mechero' ? 'Falta calentar un poco más. Vuelve a poner el mechero.' : this.pending?.text ?? HOLD;
  }
  private conclude(tool: TubeToolId): void {
    this.active = null;
    this.paused = false;
    this.used.push(tubeToolName(tool));
    this.message = this.used.length === this.setup.steps.length ? this.setup.done
      : tool === 'mechero' ? 'Hay gotas en el vidrio, y sale un gas que no se ve.'
        : tool === 'aluminio' ? (this.item === 'redox' ? 'El aluminio suelta burbujas y se va gastando.' : 'El aluminio quedó en el fondo.')
          : tool === 'azufre' ? 'Ya hay dos elementos: un metal gris y un polvo amarillo.' : tool === 'naoh' ? 'El tubo tiene NaOH, una base fuerte.' : 'Hay una sola sustancia: un polvo blanco y seco.';
  }
  get slips(): TypeSlipId[] { return []; }
  get chemistry(): Chemistry { return { now: this.reacting, equation: this.setup.equation, note: this.setup.note }; }
  protected questions(): Question[] { return this.setup.questions; }
}

// ---------- Avanzado: tres tubos ----------

export type TrioToolId = 'fenol' | 'hcl' | 'naoh' | 'aluminio' | 'agua' | 'bagueta';
const TRIO_TOOLS: Record<TrioToolId, string> = { fenol: 'Fenolftaleína', hcl: 'HCl', naoh: 'NaOH', aluminio: 'Papel aluminio', agua: 'Agua', bagueta: 'Bagueta' };
export const TRIO_RACK: TrioToolId[] = ['fenol', 'hcl', 'naoh', 'aluminio', 'agua', 'bagueta'];
export const trioName = (id: TrioToolId) => TRIO_TOOLS[id];
export type Place = 0 | 1 | 2;
/** Lo que trae cada tubo, y el tipo de reacción que da. */
export const TRIO: { label: string; type: TypeId }[] = [{ label: 'NaOH 0,1 M', type: 'neutral' }, { label: 'CaCl₂ 0,5 M', type: 'doble' }, { label: 'NaOH 2 M', type: 'redox' }];

/** Tres tubos con un líquido transparente: hay que hacerlos reaccionar y decir de qué tipo es cada uno. */
export class TrioRun extends Reaction<TrioToolId> {
  readonly item = 'trio' as const;
  readonly slotIds: TypeId[] = ['redox', 'neutral', 'doble'];
  place: Place = 0;
  /** Tubo donde se está actuando. */
  at: Place = 0;
  readonly added: Partial<Record<TrioToolId, number>>[] = [{}, {}, {}];
  readonly seen: (string | null)[] = [null, null, null];
  /** Cuánto se gastó el aluminio. */
  extent = 0;
  private blind = false;

  constructor(mode: Mode = 'avanzado', random: () => number = Math.random) {
    super(mode, TRIO.map(({ type }, i) => ({ id: type, name: `Tubo ${i + 1}`, hint: TYPES[type].hint })), random);
  }
  get goals(): string[] { return ['Neutraliza el tubo 1', 'Haz reaccionar el tubo 2', 'Haz reaccionar el tubo 3', 'Guárdalos según su tipo']; }
  protected next(): TrioToolId { return 'fenol'; }
  get ready(): boolean { return !this.active && this.seen.every((s) => s !== null); }
  get products(): TypeId[] { return this.ready ? TRIO.map((t) => t.type) : []; }
  get hits(): number { return [...this.stored].filter(([p, s]) => p === s).length; }
  canGrab(_tool: TrioToolId): boolean { return this.phase === 'practica' && !this.active && !this.ready; }
  amount(place: Place, tool: TrioToolId): number { return this.added[place][tool] ?? 0; }
  get pink(): number { return this.amount(0, 'fenol') >= 1 ? Math.min(1, (1 - this.amount(0, 'hcl')) * 6) : 0; }
  get bubbling(): boolean { return this.amount(2, 'aluminio') >= 1 && this.extent < 1; }

  protected problem(tool: TrioToolId): string | null {
    const { place } = this;
    if (this.amount(place, tool) >= 1) return 'Ese tubo ya tiene suficiente.';
    if (tool === 'agua') return 'El agua solo lo diluye: no cambia nada más.';
    if (tool === 'bagueta') return 'Se mezclan solos al caer.';
    if (place === 0) return tool === 'naoh' ? 'El tubo 1 ya tiene NaOH.' : tool === 'aluminio' ? 'Este NaOH está muy diluido: el aluminio casi no cambia.' : null;
    if (place === 1) {
      if (tool === 'naoh') return null;
      return tool === 'hcl' ? 'No cambia nada: no se forma ninguna sustancia nueva.' : tool === 'fenol' ? 'Sigue transparente: el CaCl₂ no es una base.' : 'No cambia nada: el aluminio sigue igual.';
    }
    if (tool === 'aluminio') return null;
    return tool === 'naoh' ? 'El tubo 3 ya tiene NaOH.' : tool === 'hcl' ? 'Es NaOH concentrado: con HCl salpica. La neutralización va en el tubo 1.' : 'Se pone rosado, pero no es una reacción nueva. Prueba con otra cosa.';
  }
  protected get pending(): { tool: TrioToolId; text: string } | null {
    for (const i of [0, 1, 2] as Place[]) for (const t of Object.keys(this.added[i]) as TrioToolId[]) if (this.added[i][t]! < 1) return { tool: t, text: `Falta un poco de ${trioName(t)} en el tubo ${i + 1}.` };
    return null;
  }
  override begin(tool: TrioToolId): boolean {
    const { pending } = this;
    // Lo que falta completar solo vale en su tubo.
    if (pending && !this.active && this.canGrab(tool) && (this.added[this.place][pending.tool] ?? 1) >= 1) {
      this.refused = true;
      this.message = pending.text;
      return false;
    }
    if (!super.begin(tool)) return false;
    this.at = this.place;
    return true;
  }
  tick(dt: number): void {
    if (this.bubbling) {
      this.extent = Math.min(1, this.extent + dt / 6);
      if (this.extent >= 1) this.note(2, 'El aluminio desapareció y soltó burbujas.');
    }
    const { active } = this;
    if (!active || this.paused) return;
    this.added[this.at][active] = Math.min(1, this.amount(this.at, active) + dt / (active === 'hcl' || active === 'naoh' ? 1.8 : 0.8));
    if (this.enough) this.conclude(active);
  }
  get enough(): boolean { return this.active !== null && this.amount(this.at, this.active) >= 1; }
  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const value = this.amount(this.at, active);
    return { text: active === 'hcl' || active === 'naoh' ? `${trioName(active)}: ${number(value, 1)}\u00a0mL` : trioName(active), value, state: 'curso' };
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough) return this.conclude(tool);
    this.active = null;
    this.message = this.pending?.text ?? HOLD;
  }
  private note(place: Place, text: string): void {
    this.seen[place] = text;
    this.message = `Tubo ${place + 1}: ${text}`;
  }
  private conclude(tool: TrioToolId): void {
    const { at } = this;
    this.active = null;
    this.paused = false;
    this.used.push(`${trioName(tool)} en el tubo ${at + 1}`);
    if (tool === 'fenol') this.message = this.seen[0] ? 'Tubo 1: sigue transparente. Ya no queda base.' : 'Tubo 1: se puso rosado. Hay una base.';
    else if (tool === 'hcl') {
      this.blind = !this.amount(0, 'fenol');
      this.note(0, this.blind ? 'No se vio ningún cambio.' : 'El rosado desapareció.');
    } else if (tool === 'naoh') this.note(1, 'Apareció un sólido blanco.');
    else this.message = 'Tubo 3: el aluminio suelta burbujas. Espera a que termine.';
  }
  protected get notes(): string { return this.seen.map((s, i) => `Tubo ${i + 1}: ${s}`).join(' '); }
  get slips(): TypeSlipId[] { return this.blind ? ['ciega'] : []; }
  get chemistry(): Chemistry {
    if (this.bubbling) return { now: true, equation: TUBES.redox.equation, note: TUBES.redox.note };
    const last = this.used.at(-1);
    if (last?.startsWith('HCl')) return { now: false, equation: 'NaOH + HCl → NaCl + H₂O', note: 'El ácido y la base forman sal y agua. El rosado se va porque ya no queda base.' };
    if (last?.startsWith('NaOH')) return { now: false, equation: 'CaCl₂ + 2 NaOH → Ca(OH)₂ + 2 NaCl', note: 'El calcio y el sodio cambian de pareja. El Ca(OH)₂ se disuelve poco y se ve como un sólido blanco.' };
    return { now: false, note: 'Neutralización: un ácido y una base. Doble desplazamiento: dos sustancias cambian de pareja. Óxido-reducción: una entrega electrones a otra.' };
  }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    return TRIO.map(({ label }, i) => ({ name: `Tubo ${i + 1} (${label})`, value: this.seen[i]?.replace(/\.$/, '') ?? 'Sin probar', bad: i === 0 && this.blind }));
  }
  protected questions(): Question[] {
    return [{
      question: '¿Qué número falta?', data: 'CaCl₂ + __ NaOH → Ca(OH)₂ + 2 NaCl',
      method: 'A la derecha hay 2 Na y 2 OH: hacen falta 2 NaOH',
      options: [['2'], ['1', 'Con 1 solo habría un Na, y a la derecha hay 2.'], ['3', 'Sobraría un Na y un OH.']],
    }, {
      question: '¿Qué se formó al neutralizar?', data: 'NaOH + HCl → ?',
      method: 'NaOH + HCl → NaCl + H₂O',
      options: [['Sal y agua'], ['Hidrógeno', 'El H⁺ se une al OH⁻ y forma agua.'], ['Cloro', 'El cloruro queda en la sal.']],
    }, {
      question: '¿Cuántos electrones entregan 2 Al?', data: 'Al → Al³⁺ + 3 e⁻',
      method: '2 × 3 = 6, los que toman 6 H para formar 3 H₂',
      options: [['6'], ['3', 'Esos son los de un solo átomo.'], ['2', 'Cada átomo entrega 3, no 1.']],
    }];
  }
}

// ---------- Avanzado: cuánto bicarbonato se descompone ----------

export type BakeToolId = 'bicarbonato' | 'mechero' | 'agua' | 'bagueta' | 'embudo' | 'papel' | 'capsula' | 'cuaderno';
const BAKE_TOOLS: Record<BakeToolId, string> = { bicarbonato: 'Bicarbonato de sodio', mechero: 'Mechero', agua: 'Agua', bagueta: 'Bagueta', embudo: 'Embudo', papel: 'Papel absorbente', capsula: 'Cápsula', cuaderno: 'Cuaderno' };
export const BAKE_RACK: BakeToolId[] = ['bicarbonato', 'mechero', 'agua', 'bagueta', 'embudo', 'papel'];
export const bakeName = (id: BakeToolId) => BAKE_TOOLS[id];
export const SODA = { least: 0.5, most: 2 };
/** Parte de la masa que se va: (H₂O + CO₂) ÷ 2 NaHCO₃. */
export const GONE = 62 / 168;
/** Minutos que se muestran por segundo de la práctica, y los que bastan. */
const PACE = 1.5;
const MOST_MIN = 20;
/** Lo que el aire caliente quita a la lectura, en gramos. */
const LIFT = 0.06;

export class BakeRun extends Reaction<BakeToolId> {
  readonly item = 'masa' as const;
  readonly slotIds: TypeId[] = ['combinacion', 'descomposicion', 'redox'];
  readonly dish: number;
  soda = 0;
  spot: 'balanza' | 'tripode' = 'balanza';
  heat = 0;
  extent = 0;
  minutes = 0;
  empty: number | null = null;
  full: number | null = null;
  after: number | null = null;
  private readonly slipped = new Set<TypeSlipId>();

  constructor(mode: Mode = 'avanzado', random: () => number = Math.random) {
    super(mode, (['combinacion', 'descomposicion', 'redox'] as const).map((id) => ({ id, name: 'Cápsula', hint: TYPES.descomposicion.hint })), random);
    this.dish = round2(32 + random() * 6);
  }
  get goals(): string[] { return ['Anota la cápsula vacía', 'Agrega bicarbonato', 'Anota la masa', 'Calienta', 'Anota la masa final', 'Guárdala según el tipo de reacción']; }
  protected next(): BakeToolId { return 'cuaderno'; }
  get lost(): number { return this.soda * GONE * this.extent; }
  get scale(): number { return this.spot === 'tripode' || this.stored.size ? 0 : round2(this.dish + this.soda - this.lost - LIFT * this.heat); }
  get lines(): Line[] { return [{ name: 'Vacía', mass: this.empty }, { name: 'Con sólido', mass: this.full }, { name: 'Al final', mass: this.after }]; }
  /** Sale vapor. */
  get steaming(): boolean { return this.active === 'mechero' && !this.paused && this.heat > 0.7 && this.extent < 1; }
  get hot(): boolean { return this.heat > 0.08; }
  get stage(): string { return `${this.steaming} ${this.hot} ${this.extent >= 1}`; }
  get ready(): boolean { return !this.active && this.after !== null; }
  get products(): TypeId[] { return this.ready ? ['descomposicion'] : []; }
  canGrab(tool: BakeToolId): boolean { return this.phase === 'practica' && !this.ready && (!this.active || (this.active === tool && tool === 'mechero')); }

  protected problem(tool: BakeToolId): string | null {
    const away = this.spot === 'tripode';
    switch (tool) {
      case 'bicarbonato': return this.empty === null ? 'Primero anota cuánto pesa la cápsula vacía.' : away ? 'Se agrega sobre la balanza, para saber cuánto pones.' : this.full !== null ? 'Ya anotaste la masa: no agregues más.' : this.soda >= SODA.most ? 'Ya hay suficiente bicarbonato.' : null;
      case 'mechero': return !away ? 'La cápsula está en la balanza. Llévala primero al trípode.' : null;
      case 'capsula': return this.full === null ? 'Antes de moverla, anota cuánto pesa con el bicarbonato.' : null;
      case 'cuaderno':
        if (away) return 'La balanza está vacía. Devuelve la cápsula.';
        if (this.empty === null) return null;
        if (this.full === null) return this.soda < SODA.least ? 'Primero agrega el bicarbonato.' : null;
        return this.minutes <= 0 ? 'Todavía no la calientas: la masa es la misma.' : null;
      case 'agua': return 'El agua también se pesaría. El bicarbonato va seco.';
      case 'bagueta': return 'Se llevaría un poco de sólido y la masa cambiaría.';
      case 'embudo': return 'Cae bien sin embudo.';
      case 'papel': return 'No hay nada mojado.';
    }
  }
  protected get pending(): { tool: BakeToolId; text: string } | null { return this.soda > 0 && this.soda < SODA.least ? { tool: 'bicarbonato', text: 'Falta bicarbonato: pon al menos 0,50 g.' } : null; }

  override begin(tool: BakeToolId): boolean {
    if (!super.begin(tool)) return false;
    if (tool === 'capsula' || tool === 'cuaderno') this.conclude(tool);
    return true;
  }
  tick(dt: number): void {
    const heating = this.active === 'mechero' && !this.paused;
    this.heat = Math.max(0, Math.min(1, this.heat + (heating ? dt / 2 : -dt / 7)));
    if (heating) {
      if (this.steaming) this.extent = Math.min(1, this.extent + dt / 7);
      this.minutes = Math.min(MOST_MIN, this.minutes + PACE * dt);
    } else if (this.active === 'bicarbonato') this.soda = Math.min(SODA.most, this.soda + 0.5 * dt);
    if (this.active && !this.paused && this.enough) this.conclude(this.active);
  }
  get enough(): boolean { return this.active === 'mechero' ? this.minutes >= MOST_MIN : this.active === 'bicarbonato' && this.soda >= SODA.most; }
  get gauge(): Gauge | null {
    if (this.active === 'mechero') return { text: `Calentando: ${number(this.minutes, 0)}\u00a0min`, value: this.minutes / MOST_MIN, state: this.extent >= 1 ? 'listo' : 'curso' };
    return this.active === 'bicarbonato' ? { text: `Bicarbonato: ${grams(this.soda)}`, value: this.soda / SODA.most, state: this.soda >= SODA.least ? 'listo' : 'curso' } : null;
  }
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (tool === 'mechero' || this.soda >= SODA.least) return this.conclude(tool);
    this.active = null;
    this.message = this.pending?.text ?? HOLD;
  }
  private conclude(tool: BakeToolId): void {
    this.active = null;
    this.paused = false;
    if (tool === 'capsula') {
      this.spot = this.spot === 'balanza' ? 'tripode' : 'balanza';
      this.used.push(this.spot === 'balanza' ? 'Cápsula en la balanza' : 'Cápsula en el trípode');
      this.message = this.spot === 'balanza' ? 'La cápsula está en la balanza.' : 'La cápsula está en el trípode, lista para calentar.';
    } else if (tool === 'bicarbonato') {
      this.soda = round2(this.soda);
      this.used.push(`Bicarbonato: ${grams(this.soda)}`);
      this.message = `Hay ${grams(this.soda)} de bicarbonato.`;
    } else if (tool === 'mechero') {
      if (this.minutes < 0.5) { this.message = 'Casi no se calentó. Vuelve a poner el mechero.'; return; }
      this.used.push(`Calentado ${number(this.minutes, 0)} min en total`);
      this.message = 'La cápsula está caliente.';
    } else if (this.empty === null) {
      this.empty = this.scale;
      this.used.push(`Anotó vacía: ${grams(this.empty)}`);
      this.message = `Cápsula vacía: ${grams(this.empty)}.`;
    } else if (this.full === null) {
      this.full = this.scale;
      this.used.push(`Anotó con sólido: ${grams(this.full)}`);
      this.message = `Con bicarbonato: ${grams(this.full)}.`;
    } else {
      this.after = this.scale;
      if (this.extent < 0.98) this.slipped.add('crudo');
      if (this.hot) this.slipped.add('caliente');
      this.used.push(`Anotó al final: ${grams(this.after)}`);
      this.message = this.notes;
    }
  }
  protected get notes(): string { return this.lines.filter((l) => l.mass !== null).map((l) => `${l.name}: ${grams(l.mass!)}.`).join(' '); }
  get slips(): TypeSlipId[] { return [...this.slipped]; }
  private get start(): number { return round2(this.full! - this.empty!); }
  private get drop(): number { return round2(this.full! - this.after!); }
  private get most(): number { return round2(this.start * GONE); }
  /** Parte del bicarbonato que se descompuso, según las masas anotadas. */
  get result(): number | null { return this.after === null ? null : this.drop / this.most; }
  get chemistry(): Chemistry { return { now: this.steaming, equation: TUBES.descomposicion.equation, note: 'El agua sale como vapor y el CO₂ como gas. Por eso la cápsula pesa menos: esa masa no se destruyó, se fue al aire.' }; }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    const show = (n: number | null) => (n === null ? 'Sin medir' : grams(n));
    return [
      { name: 'Cápsula vacía', value: show(this.empty) },
      { name: 'Cápsula con bicarbonato', value: show(this.full) },
      { name: 'Cápsula al final', value: show(this.after), bad: this.slipped.has('caliente') },
      { name: 'Tiempo de calentamiento', value: this.minutes ? `${number(this.minutes, 0)} min` : 'Sin calentar', bad: this.slipped.has('crudo') },
      { name: 'Masa que se fue', value: this.after === null ? 'Sin medir' : `${grams(this.drop)} de ${grams(this.most)} posibles`, bad: this.slipped.size > 0 },
    ];
  }
  protected questions(): Question[] {
    const { start, drop, most } = this;
    return [{
      question: '¿Cuánta masa se fue al aire?', data: `Antes: ${grams(this.full!)}. Al final: ${grams(this.after!)}.`,
      method: `${number(this.full!, 2)} − ${number(this.after!, 2)} = ${grams(drop)}`,
      options: [[grams(drop)], [grams(start), 'Eso es todo el bicarbonato que pusiste.'], [grams(start - drop), 'Eso es lo que quedó en la cápsula.'], [grams(drop * 2), 'Resta las dos masas.']],
    }, {
      question: '¿Cuánta puede irse como máximo?', data: `Cada 168 g de NaHCO₃ sueltan 62 g de H₂O y CO₂. Pusiste ${grams(start)}.`,
      method: `${number(start, 2)} × 62 ÷ 168 = ${grams(most)}`,
      options: [[grams(most)], [grams(start - most), 'Eso es el Na₂CO₃ que queda.'], [grams((start * 168) / 62), 'Está al revés: no puede irse más de lo que pusiste.']],
    }, {
      question: '¿Qué parte se descompuso?', data: `Se fueron ${grams(drop)} de ${grams(most)} posibles.`,
      method: `${number(drop, 2)} ÷ ${number(most, 2)} × 100 = ${percent(drop / most)}`,
      options: [[percent(drop / most)], [percent(drop / start), 'Compara con lo máximo que puede irse, no con todo el sólido.'], [percent(1 - drop / start), 'Eso es lo que quedó en la cápsula.'], [percent(most / start), 'Compara lo que se fue con lo máximo posible.']],
    }];
  }
}
