import {
  balance, type Chemistry, excessQuestion, type Gauge, limitingQuestion, number, percent, type Question, type Reactant, Routine,
} from './practice';

export type SubstanceId = 'clorato' | 'manganeso' | 'bicarbonato' | 'zinc' | 'peroxido' | 'vinagre' | 'acido';
export type GasToolId = SubstanceId | 'bagueta' | 'piceta' | 'balanza' | 'tapon' | 'manguera' | 'mechero' | 'astilla';

export interface Substance {
  formula: string;
  name: string;
  unit: 'g' | 'mL';
  color: number;
  /** Cuánto se puede agregar, y de cuánto en cuánto se mide. */
  least: number;
  most: number;
  step: number;
  /** mmol por cada gramo o mililitro. */
  mmol: number;
}
export const SUBSTANCES: Record<SubstanceId, Substance> = {
  clorato: { formula: 'KClO₃', name: 'Clorato de potasio', unit: 'g', color: 0xf4f5f7, least: 0.5, most: 2, step: 0.05, mmol: 1000 / 122.5 },
  manganeso: { formula: 'MnO₂', name: 'Dióxido de manganeso', unit: 'g', color: 0x2a2524, least: 0.05, most: 0.3, step: 0.05, mmol: 1000 / 87 },
  bicarbonato: { formula: 'NaHCO₃', name: 'Bicarbonato de sodio', unit: 'g', color: 0xf4f5f7, least: 0.168, most: 1.68, step: 0.084, mmol: 1 / 0.084 },
  zinc: { formula: 'Zn', name: 'Zinc', unit: 'g', color: 0x9aa1aa, least: 0.13, most: 1.3, step: 0.065, mmol: 1 / 0.065 },
  peroxido: { formula: 'H₂O₂', name: 'Agua oxigenada', unit: 'mL', color: 0xdfe6ea, least: 3, most: 20, step: 1, mmol: 1 },
  vinagre: { formula: 'CH₃COOH', name: 'Vinagre blanco', unit: 'mL', color: 0xe9e6d2, least: 3, most: 20, step: 1, mmol: 0.8 },
  acido: { formula: 'HCl', name: 'Ácido clorhídrico', unit: 'mL', color: 0xdfe6d8, least: 3, most: 20, step: 1, mmol: 1 },
};
const TOOL_NAMES: Record<Exclude<GasToolId, SubstanceId>, string> = {
  bagueta: 'Bagueta', piceta: 'Agua destilada', balanza: 'Balanza', tapon: 'Tapón', manguera: 'Manguera', mechero: 'Mechero', astilla: 'Astilla',
};
export const isSubstance = (id: GasToolId): id is SubstanceId => id in SUBSTANCES;
export const gasPlate = (id: GasToolId) => (isSubstance(id) ? SUBSTANCES[id].name : TOOL_NAMES[id]);
export const gasToolName = (id: GasToolId) => (isSubstance(id) ? SUBSTANCES[id].formula : TOOL_NAMES[id]);
const quantity = (id: SubstanceId, amount: number) => `${number(amount, SUBSTANCES[id].unit === 'mL' ? 0 : 2)} ${SUBSTANCES[id].unit}`;

/** Lo que hay en el estante en cada nivel. El tapón, la manguera y la astilla esperan sobre la mesa. */
export const GAS_RACKS: Record<'basico' | 'avanzado', GasToolId[]> = {
  basico: ['bicarbonato', 'peroxido', 'zinc', 'acido', 'manganeso', 'vinagre'],
  avanzado: ['clorato', 'manganeso', 'bagueta', 'piceta', 'balanza', 'mechero'],
};

export type GasId = 'oxigeno' | 'dioxido' | 'hidrogeno';
export interface GasReaction {
  id: GasId;
  name: string;
  gas: string;
  substances: [SubstanceId, SubstanceId];
  /** Sin coeficientes, el primero es un catalizador. */
  coefficients?: [number, number];
  hint: string;
  /** Mezclas que no son la pedida y merecen su explicación. */
  other: Partial<Record<SubstanceId, string>>;
  /** Qué le pasa a la astilla encendida. */
  test: string;
  equation: string;
  /** Lo que ocurre al acercar la astilla, si algo arde. */
  burning?: string;
  /** Preguntas propias; con dos reactivos se agregan las del limitante. */
  concepts: Question[];
  idea: string;
}
export const GASES: GasReaction[] = [
  {
    id: 'oxigeno', name: 'Oxígeno', gas: 'O₂', substances: ['manganeso', 'peroxido'],
    hint: 'El O₂ sale del agua oxigenada, H₂O₂. El MnO₂ hace que se descomponga rápido.',
    other: { acido: 'MnO₂ con HCl da cloro, un gas tóxico. Esa mezcla no se hace aquí.' },
    test: 'La llama creció: el gas aviva el fuego. Es oxígeno.',
    equation: '2 H₂O₂ → 2 H₂O + O₂, con MnO₂', burning: 'C + O₂ → CO₂',
    concepts: [
      {
        question: '¿Qué hizo el MnO₂?', data: 'Al final, el sólido negro seguía en el tubo.',
        method: 'El MnO₂ es un catalizador: acelera la reacción y no se consume',
        options: [
          ['Aceleró la reacción'],
          ['Se volvió oxígeno', 'El oxígeno salió del H₂O₂. El sólido negro sigue en el tubo.'],
          ['Se gastó', 'Al final hay la misma cantidad de sólido negro.'],
        ],
      },
      {
        question: '¿Cómo obtendrías más O₂?', data: '2 H₂O₂ → 2 H₂O + O₂, con MnO₂',
        method: 'El O₂ sale del H₂O₂. El MnO₂ solo cambia la rapidez',
        options: [
          ['Con más H₂O₂'],
          ['Con más MnO₂', 'El catalizador hace que salga más rápido, no que salga más gas.'],
          ['Esperando más', 'Cuando se acaba el H₂O₂, ya no sale más gas.'],
        ],
      },
    ],
    idea: 'El MnO₂ es un catalizador: acelera la reacción sin gastarse.',
  },
  {
    id: 'dioxido', name: 'Dióxido de carbono', gas: 'CO₂', substances: ['bicarbonato', 'vinagre'], coefficients: [1, 1],
    hint: 'El CO₂ sale del bicarbonato, NaHCO₃, cuando se junta con el vinagre.',
    other: { acido: 'Con HCl también sale CO₂, pero esta vez usa el ácido de cocina: el vinagre.' },
    test: 'La llama se apagó: el gas no deja arder. Es dióxido de carbono.',
    equation: 'NaHCO₃ + CH₃COOH → CH₃COONa + H₂O + CO₂',
    concepts: [
      {
        question: '¿Por qué el tubo pesa menos al final?', data: 'NaHCO₃ + CH₃COOH → CH₃COONa + H₂O + CO₂',
        method: 'El CO₂ salió del tubo. Con el gas incluido, la masa total es la misma',
        options: [
          ['Salió el CO₂'],
          ['Se destruyó materia', 'La materia no se destruye: el gas que salió también tiene masa.'],
          ['Se gastó el sólido', 'El sólido se transformó en otras sustancias. Solo el gas salió del tubo.'],
        ],
      },
    ],
    idea: 'Los gases también pesan. La masa que falta en el tubo es la del CO₂ que salió.',
  },
  {
    id: 'hidrogeno', name: 'Hidrógeno', gas: 'H₂', substances: ['zinc', 'acido'], coefficients: [1, 2],
    hint: 'El H₂ sale del ácido clorhídrico, HCl, cuando toca un metal como el zinc.',
    other: { vinagre: 'Con vinagre el zinc reacciona muy lento. Usa un ácido más fuerte.' },
    test: 'Sonó un pequeño estallido: el gas arde de golpe. Es hidrógeno.',
    equation: 'Zn + 2 HCl → ZnCl₂ + H₂', burning: '2 H₂ + O₂ → 2 H₂O',
    concepts: [],
    idea: 'Para saber qué limita no basta con comparar cantidades: hay que mirar los coeficientes.',
  },
];

export type GasProductId = 'gas' | 'residuo';
export const GAS_PRODUCTS: { id: GasProductId; name: string; hint: string }[] = [
  { id: 'gas', name: 'Gas', hint: 'El gas está en el tubo que se llenó de burbujas.' },
  { id: 'residuo', name: 'Residuo', hint: 'El residuo es lo que quedó en el tubo donde ocurrió la reacción.' },
];

export type GasSlipId = 'catalizador' | 'mezclar' | 'incompleto' | 'succion' | 'caliente';
export const GAS_SLIPS: Record<GasSlipId, { short: string; text: string }> = {
  catalizador: { short: 'no usar MnO₂', text: 'Faltó el MnO₂. Sin catalizador, el KClO₃ se descompuso lento y solo en parte.' },
  mezclar: { short: 'no mezclar los sólidos', text: 'No se mezclaron bien los sólidos. Parte del KClO₃ quedó lejos del catalizador y no se descompuso.' },
  incompleto: { short: 'calentar muy poco', text: 'Se dejó de calentar cuando todavía salían burbujas. Quedó KClO₃ sin descomponer.' },
  succion: { short: 'retirar el mechero con la manguera en el agua', text: 'Se retiró el mechero con la manguera dentro del agua. Al enfriarse el tubo, el agua subió por la manguera y mojó el residuo.' },
  caliente: { short: 'pesar el tubo caliente', text: 'Se pesó el tubo caliente. El aire tibio que sube alrededor hace que la balanza marque de menos.' },
};

const CHLORATE_G_MOL = 122.5;
const DECOMPOSITION = '2 KClO₃ → 2 KCl + 3 O₂';
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const mg = (n: number) => `${number(n, 3)}\u00a0g`;
export const COLLECT_S = 3;
export const GAS_S = 5;
export const COOL_S = 6;
/** Segundos en agregar todo lo que se puede de una sustancia. */
const POUR_S = 3.5;
const WEIGH_S = 1.2;
const PLUG_S = 0.6;
const TEST_S = 2.4;
const STIR_TRAVEL = 4;
const STIR_SPEED = 4;
/** Sin catalizador: cuánto más lento va y hasta dónde llega. */
const PLAIN = { speed: 0.3, limit: 0.6 };
/** Parte que se descompone si los sólidos no se mezclan. */
const UNMIXED = 0.88;
const HOT = 0.2;

export class GasRun extends Routine<GasToolId, GasProductId> {
  /** El gas corto de básico; null en avanzado, que descompone KClO₃. */
  readonly reaction: GasReaction | null;
  /** Gramos o mililitros de cada sustancia en el tubo. */
  readonly added = new Map<SubstanceId, number>();
  stir = 0;
  /** El tubo tiene su tapón con manguera. */
  plug = 0;
  /** Gas que ya salió, de 0 a 1, y el que burbujeó en el tubo colector. */
  gas = 0;
  collected = 0;
  /** La punta de la manguera está bajo el agua. */
  hoseIn = true;
  /** Qué tan caliente está el tubo, de 0 a 1. */
  warm = 0;
  sucked = false;
  test = 0;
  weighing = 0;
  /** Lo que marcó la balanza con el tubo vacío, con la mezcla y con el residuo. */
  emptyG: number | null = null;
  beforeG: number | null = null;
  afterG: number | null = null;
  hotWeighed = false;
  private readonly tubeG: number;
  private readonly recovery: number;

  constructor(gas: GasId | null = null, random: () => number = Math.random) {
    super(gas ? 'basico' : 'avanzado', GAS_PRODUCTS, random);
    this.reaction = GASES.find((g) => g.id === gas) ?? null;
    this.tubeG = round3(24 + random() * 2);
    this.recovery = 0.94 + 0.04 * random();
  }

  get goals(): string[] {
    const gas = this.reaction?.gas ?? 'O₂';
    return [`Produce ${gas}: elige un sólido y un líquido`, 'Agrega lo que falta', 'Tapa el tubo y recoge el gas', 'Prueba el gas con fuego', 'Guarda cada producto en su lugar'];
  }

  amount(id: SubstanceId): number { return this.added.get(id) ?? 0; }
  has(id: SubstanceId): boolean { return this.amount(id) >= SUBSTANCES[id].least; }
  /** Los dos reactivos de básico; null si uno es solo catalizador. */
  get reactants(): [Reactant, Reactant] | null {
    if (!this.reaction?.coefficients) return null;
    const { substances, coefficients } = this.reaction;
    const [a, b] = substances.map((id, i) => ({ formula: SUBSTANCES[id].formula, mmol: this.amount(id) * SUBSTANCES[id].mmol, coefficient: coefficients[i] }));
    return [a, b];
  }
  /** Parte del sólido que queda, mientras avanza la reacción. */
  remaining(id: SubstanceId): number {
    if (id === 'clorato') return 1 - 0.3 * this.gas;
    const reactants = this.reactants;
    const mine = reactants?.find((r) => r.formula === SUBSTANCES[id].formula);
    return reactants && mine ? 1 - (this.gas * balance(...reactants).extent * mine.coefficient) / mine.mmol : 1;
  }
  /** Cuánto del tubo colector llena el gas: más reactivo, más gas. */
  get fullness(): number {
    const full = !this.reaction ? this.amount('clorato') / 1.5 : this.reactants ? balance(...this.reactants).extent / 10 : this.amount('peroxido') / 16;
    return 0.3 + 0.7 * Math.min(1, full);
  }
  get plugged(): boolean { return this.plug >= 1; }
  /** Los dos reactivos de básico ya se tocan. */
  get reacting(): boolean { return this.reaction !== null && this.reaction.substances.every((id) => this.amount(id) > 0); }
  /** Hasta dónde puede llegar la descomposición. */
  get limit(): number { return this.reaction || this.has('manganeso') ? 1 : PLAIN.limit; }
  private get exhausted(): boolean { return this.gas >= this.limit; }
  /** Sale gas en este momento. */
  get flowing(): boolean {
    return this.active === 'mechero' && !this.paused && !this.exhausted || this.active === 'tapon' && this.reaction !== null;
  }
  get ready(): boolean { return this.reaction ? this.test >= 1 && this.active !== 'astilla' : this.afterG !== null; }
  get products(): GasProductId[] { return this.ready ? ['gas', 'residuo'] : []; }

  canGrab(tool: GasToolId): boolean {
    if (this.phase !== 'practica') return false;
    // La manguera se puede sacar mientras el mechero sigue encendido: ese es el orden correcto.
    if (tool === 'manguera') return !this.reaction && this.plugged && this.hoseIn && !this.ready && (!this.active || this.active === 'mechero');
    if (this.active) return this.active === tool && tool === 'mechero';
    if (this.ready) return false;
    if (tool === 'tapon') return !this.plugged && (!this.reaction || this.step === 2);
    return tool !== 'astilla' || (this.reaction !== null && this.step === 3);
  }

  /** En básico, tras dos errores en un paso se ilumina lo que toca usar. */
  get reveal(): GasToolId | null {
    if (this.phase !== 'practica') return null;
    // No es una pista: señala lo que quedó a medias.
    if (this.refused && this.pending) return this.pending.tool;
    if (!this.reaction || this.step > 1) return null;
    return this.wrong.filter((w) => w.step === this.step).length >= 2 ? this.reaction.substances.find((id) => !this.has(id))! : null;
  }

  override begin(tool: GasToolId): boolean {
    if (tool !== 'manguera') return super.begin(tool);
    if (!this.canGrab(tool)) return false;
    // Ocurre de una vez, y no interrumpe al mechero.
    this.hoseIn = false;
    this.refused = false;
    this.used.push('Manguera fuera del agua');
    this.message = 'La manguera está fuera del agua.';
    return false;
  }

  protected problem(tool: GasToolId): string | null { return this.reaction ? this.mistake(tool, this.reaction) : this.impossible(tool); }

  private mistake(tool: GasToolId, { substances, hint, other }: GasReaction): string | null {
    if (this.step === 2) return tool === 'tapon' ? null : 'El gas se está escapando. Toma el tapón de la mesa y ponlo en el tubo.';
    if (this.step === 3) return tool === 'astilla' ? null : 'Ya recogiste el gas. Acércale la astilla encendida.';
    if (!isSubstance(tool) || !substances.includes(tool)) return (isSubstance(tool) && other[tool]) || hint;
    return this.has(tool) ? `Ya agregaste ${SUBSTANCES[tool].formula}. Falta el otro.` : null;
  }

  private impossible(tool: GasToolId): string | null {
    const solid = this.has('clorato');
    switch (tool) {
      case 'clorato': case 'manganeso':
        return this.plugged ? 'El tubo ya está tapado.' : this.amount(tool) >= SUBSTANCES[tool].most ? `Ya agregaste todo el ${SUBSTANCES[tool].formula} que había.` : null;
      case 'bagueta':
        return this.plugged ? 'El tubo ya está tapado.' : !solid || !this.has('manganeso') ? 'Todavía no hay dos sólidos que mezclar.' : this.stir >= 1 ? 'Los sólidos ya están mezclados.' : null;
      case 'piceta': return 'El tubo debe estar seco: el agua también pesaría.';
      case 'tapon': return solid ? null : 'Todavía no hay nada que calentar en el tubo.';
      case 'balanza':
        return this.gas > 0 || this.added.size === 0 || solid ? null : 'Falta el KClO₃: es la masa que interesa.';
      case 'mechero':
        return !solid ? 'Todavía no hay nada que calentar en el tubo.'
          : this.beforeG === null ? 'Falta una medida que después ya no se podrá tomar.'
          : !this.plugged ? 'El tubo está abierto: el gas se iría sin pasar por el agua.'
          : this.sucked ? 'Entró agua en el tubo. Calentarlo así podría romperlo.'
          : this.exhausted ? 'Ya no sale más gas.' : null;
      default: return 'Eso no se usa ahora.';
    }
  }

  protected get pending(): { tool: GasToolId; text: string } | null {
    for (const id of this.added.keys()) if (!this.has(id)) return { tool: id, text: `Hay muy poco ${SUBSTANCES[id].formula}. Agrega al menos ${quantity(id, SUBSTANCES[id].least)}.` };
    return null;
  }

  tick(dt: number, motion = 0): void {
    const { active } = this;
    const heating = active === 'mechero' && !this.paused;
    this.warm = heating ? Math.min(1, this.warm + dt) : Math.max(0, this.warm - dt / COOL_S);
    if (!active || this.paused) return;
    if (isSubstance(active)) {
      const { most } = SUBSTANCES[active];
      this.added.set(active, Math.min(most, this.amount(active) + (most * dt) / POUR_S));
    }
    switch (active) {
      case 'bagueta': this.stir = Math.min(1, this.stir + Math.min(motion, STIR_SPEED * dt) / STIR_TRAVEL); break;
      case 'balanza': this.weighing = Math.min(1, this.weighing + dt / WEIGH_S); break;
      case 'astilla': this.test = Math.min(1, this.test + dt / TEST_S); break;
      case 'tapon':
        this.plug = Math.min(1, this.plug + dt / PLUG_S);
        if (this.reaction) this.gas = this.collected = Math.min(1, this.gas + dt / COLLECT_S);
        break;
      case 'mechero': {
        const before = this.gas;
        this.gas = Math.min(this.limit, before + (dt / GAS_S) * (this.limit < 1 ? PLAIN.speed : 1));
        if (this.hoseIn) this.collected += this.gas - before;
      }
    }
    if (this.enough && active !== 'mechero') this.conclude(active);
  }

  /** La acción en curso ya hizo su efecto. */
  get enough(): boolean {
    const { active } = this;
    if (!active) return false;
    if (isSubstance(active)) return this.amount(active) >= SUBSTANCES[active].most;
    switch (active) {
      case 'bagueta': return this.stir >= 1;
      case 'balanza': return this.weighing >= 1;
      case 'astilla': return this.test >= 1;
      case 'tapon': return this.plugged && (!this.reaction || this.gas >= 1);
      case 'mechero': return this.exhausted;
      default: return false;
    }
  }

  get gauge(): Gauge | null {
    const { active } = this;
    if (!active) return null;
    const state = this.enough ? 'listo' : 'curso';
    if (isSubstance(active)) {
      const { formula, most } = SUBSTANCES[active];
      const now = this.amount(active);
      return { text: `${formula}: ${quantity(active, now)}`, value: now / most, state: this.has(active) ? 'listo' : 'curso' };
    }
    const bar = (what: string, value: number): Gauge => ({ text: `${what}: ${Math.floor(value * 100)} %`, value, state });
    switch (active) {
      case 'bagueta': return bar('Mezcla', this.stir);
      case 'balanza': return bar('Pesando', this.weighing);
      case 'astilla': return bar('Prueba con fuego', this.test);
      case 'tapon': return this.reaction ? bar('Gas recogido', this.gas) : bar('Tapón', this.plug);
      // Sin catalizador la barra se queda a medias: ya no sale más gas.
      case 'mechero': return { ...bar('Gas desprendido', this.gas), state: this.gas >= 1 ? 'listo' : 'curso' };
      default: return null;
    }
  }

  /** Se retiró lo que estaba en uso. */
  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || tool === 'mechero' || (isSubstance(tool) && this.has(tool))) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    this.weighing = 0;
    if (tool === 'astilla') this.test = 0;
    this.message = this.pending?.text ?? (tool === 'bagueta' ? 'Los sólidos siguen a medio mezclar.' : 'Mantenlo en su sitio hasta completar la barra.');
  }

  /** Masa de O₂ que salió de verdad. */
  private get lostG(): number { return this.theoreticalG * this.gas * this.recovery * (UNMIXED + (1 - UNMIXED) * this.stir); }

  private conclude(tool: GasToolId): void {
    const { reaction } = this;
    this.active = null;
    this.paused = false;
    if (isSubstance(tool)) {
      const { formula, unit, step } = SUBSTANCES[tool];
      const amount = round3(Math.round(this.amount(tool) / step) * step);
      this.added.set(tool, amount);
      const again = this.used.some((text) => text.endsWith(`${unit} de ${formula}`));
      this.used.push(again ? `${formula} hasta ${quantity(tool, amount)}` : `${quantity(tool, amount)} de ${formula}`);
      // Lo que se pesó antes ya no sirve: cambió el contenido.
      this.beforeG = null;
      this.message = this.reacting ? 'Empezó a burbujear: se está formando un gas.' : `El tubo tiene ${quantity(tool, amount)} de ${formula}.`;
      return;
    }
    switch (tool) {
      case 'bagueta': this.used.push('Bagueta'); this.message = 'Los dos sólidos quedaron bien mezclados.'; break;
      case 'tapon':
        this.used.push('Tapón con manguera');
        this.message = reaction ? 'El gas empujó el agua del tubo y ocupó su lugar.' : 'El tubo está tapado y la manguera llega al agua.';
        break;
      case 'astilla': this.used.push('Astilla encendida'); this.message = reaction!.test; break;
      case 'balanza': this.weigh(); break;
      case 'mechero':
        if (this.gas <= 0) { this.message = 'El tubo apenas se calentó.'; break; }
        this.used.push('Mechero');
        this.sucked ||= this.hoseIn;
        this.message = this.sucked ? 'Al enfriarse, el agua subió por la manguera y entró en el tubo.' : 'Dejaron de salir burbujas. El tubo quedó caliente.';
    }
  }

  private weigh(): void {
    this.weighing = 0;
    const solids = this.amount('clorato') + this.amount('manganeso');
    const full = round3(this.tubeG + solids);
    let reading = full;
    if (this.gas > 0) {
      this.hotWeighed = this.warm > HOT;
      // El agua que entró compensa parte de la masa perdida.
      reading = round3(full - this.lostG * (this.sucked ? 0.45 : 1) - (this.hotWeighed ? 0.03 : 0));
      this.afterG = reading;
    } else if (solids > 0) this.beforeG = reading;
    else this.emptyG = reading;
    const what = this.gas > 0 ? 'Tubo con el residuo' : solids > 0 ? 'Tubo con los sólidos' : 'Tubo vacío';
    this.used.push(`Balanza: ${what.toLowerCase()}`);
    this.message = `${what}: ${mg(reading)}.`;
  }

  /** El MnO₂ solo aparece en la ecuación si se agregó. */
  get equation(): string { return this.reaction?.equation ?? `${DECOMPOSITION}${this.has('manganeso') ? ', con MnO₂' : ''}`; }

  get chemistry(): Chemistry {
    const { active, reaction, phase } = this;
    if (!reaction) {
      const { equation } = this;
      if (active === 'mechero' && this.flowing) return { now: true, equation, note: `El calor descompone el KClO₃.${this.has('manganeso') ? ' El MnO₂ lo acelera sin gastarse.' : ''}` };
      if (this.gas > 0) return { now: false, equation, note: !this.exhausted ? 'Sin calor, la reacción se detuvo.' : 'Ya no sale más gas. Enfriar y pesar no forman sustancias nuevas.' };
      return { now: false, note: this.added.size ? 'Los sólidos juntos no cambian mientras no se calienten.' : 'El tubo está vacío.' };
    }
    const { equation, burning, gas, substances } = reaction;
    if (!this.reacting) {
      const [only] = this.added.keys();
      return { now: false, note: only ? `En el tubo solo hay ${SUBSTANCES[only].formula}.` : 'El tubo está vacío.' };
    }
    if (active === 'astilla') return burning ? { now: true, equation: burning, note: gas === 'O₂' ? 'La madera, que tiene carbono, arde mejor con más oxígeno.' : 'El hidrógeno arde de golpe y forma agua.' } : { now: false, note: 'El CO₂ no arde ni deja arder: por eso la llama se apaga.' };
    if (this.gas < 1 && phase === 'practica') return { now: true, equation, note: reaction.coefficients ? `Se forma ${gas}, que sale en burbujas.` : `El ${SUBSTANCES[substances[1]].formula} se descompone. El MnO₂ solo acelera.` };
    return { now: false, equation, note: 'Ya se acabó uno de los reactivos.' };
  }

  // ---------- Cálculos ----------

  /** O₂ que puede dar el KClO₃ del tubo: 3 moles por cada 2. */
  get theoreticalG(): number { return round3((this.amount('clorato') / CHLORATE_G_MOL) * 1.5 * 32); }
  get oxygenG(): number | null { return this.afterG === null || this.beforeG === null ? null : round3(this.beforeG - this.afterG); }
  get yielded(): number | null { return this.oxygenG === null ? null : this.oxygenG / this.theoreticalG; }

  protected questions(): Question[] {
    if (this.reaction) {
      const { concepts } = this.reaction;
      if (!this.reactants) return concepts;
      const limit = limitingQuestion(...this.reactants);
      const spare = excessQuestion(...this.reactants);
      return concepts.length ? [...concepts, limit] : spare ? [limit, spare] : [limit];
    }
    const chlorate = this.amount('clorato');
    const grams = quantity('clorato', chlorate);
    const [before, after, m, t] = [this.beforeG!, this.afterG!, this.oxygenG!, this.theoreticalG];
    return [
      {
        question: '¿Cuánto O₂ se desprendió?', data: `Tubo antes: ${mg(before)}. Tubo después: ${mg(after)}.`,
        method: `${mg(before)} − ${mg(after)} = ${mg(m)}`,
        options: [
          [mg(m)],
          [mg(chlorate), 'Esa es la masa de KClO₃ que pusiste, y solo una parte era oxígeno.'],
          [mg(after), 'Esa es la masa del tubo con el residuo. El O₂ es lo que falta.'],
        ],
      },
      {
        question: '¿Cuánto O₂ se podía formar como máximo?', data: `2 KClO₃ → 2 KCl + 3 O₂. Hay ${grams} de KClO₃ (122,5 g/mol). O₂: 32 g/mol.`,
        method: `${grams} ÷ 122,5 g/mol × 3/2 × 32 g/mol = ${mg(t)}`,
        options: [
          [mg(t)],
          [mg(round3((t * 2) / 3)), 'Falta la proporción: 2 KClO₃ dan 3 O₂.'],
          [mg(round3((t * 4) / 9)), 'La proporción está al revés: se multiplica por 3/2, no por 2/3.'],
        ],
      },
      {
        question: '¿Cuál fue el rendimiento?', data: `Obtenido: ${mg(m)}. Máximo posible: ${mg(t)}.`,
        method: `${mg(m)} ÷ ${mg(t)} × 100 = ${percent(m / t)}`,
        options: [
          [percent(m / t)],
          [percent(t / m), 'Es al revés: la masa obtenida se divide entre la máxima.'],
          [percent(Math.abs(t - m) / t), 'Esa es la diferencia con el máximo, no lo que se obtuvo.'],
          [percent(m / (m + t)), 'Se divide entre la masa máxima, no entre la suma.'],
        ],
      },
    ];
  }

  /** Errores que alteraron la masa. Solo se evalúan si se llegó a pesar. */
  get slips(): GasSlipId[] {
    if (this.afterG === null) return [];
    const slips: GasSlipId[] = [];
    if (!this.has('manganeso')) slips.push('catalizador');
    else if (this.stir < 1) slips.push('mezclar');
    if (!this.exhausted) slips.push('incompleto');
    if (this.sucked) slips.push('succion');
    if (this.hotWeighed) slips.push('caliente');
    return slips;
  }
}
