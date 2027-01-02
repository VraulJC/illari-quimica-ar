import type { Mode } from './materials';
import { type Chemistry, type Gauge, number, percent, type Question, Routine } from './practice';

export type GrahamToolId = 'amoniaco' | 'acido' | 'agua' | 'vinagre' | 'papel' | 'regla' | 'algodon';
export type PaceId = 'rapido' | 'lento';

const NAMES: Record<GrahamToolId, string> = {
  amoniaco: 'Amoníaco', acido: 'Ácido clorhídrico', agua: 'Agua', vinagre: 'Vinagre', papel: 'Papel', regla: 'Regla', algodon: 'Algodones',
};
export const grahamPlate = (id: GrahamToolId) => NAMES[id];
export const grahamToolName = (id: GrahamToolId) => ({ amoniaco: 'NH₃', acido: 'HCl', agua: 'H₂O' } as Partial<Record<GrahamToolId, string>>)[id] ?? NAMES[id];
export const GRAHAM_RACK: GrahamToolId[] = ['amoniaco', 'acido', 'agua', 'vinagre', 'papel', 'regla'];
export const PACES: { id: PaceId; name: string }[] = [{ id: 'rapido', name: 'Más\u00a0rápido' }, { id: 'lento', name: 'Más\u00a0lento' }];

export type GrahamSlipId = 'desigual' | 'humedo';
export const GRAHAM_SLIPS: Record<GrahamSlipId, { short: string; text: string }> = {
  desigual: { short: 'poner distinta cantidad en cada algodón', text: 'Los algodones no tenían la misma cantidad. El gas que salió en mayor cantidad llegó más lejos de lo debido.' },
  humedo: { short: 'no secar el tubo', text: 'El tubo estaba húmedo. El agua atrapó parte del NH₃, que es muy soluble, y avanzó menos.' },
};

/** Largo del tubo, en cm. */
export const TUBE_CM = 30;
const DROPS = { least: 5, most: 20 };
/** A partir de esta diferencia, las cantidades ya no cuentan como iguales. */
const UNEVEN = 1.3;
const IDEAL = Math.sqrt(36.5 / 17);
const DROP_S = 3;
const DRY_S = 1.2;
const MOUNT_S = 0.5;
export const TRAVEL_S = 6;
const READ_S = 1.3;
const round1 = (n: number) => Math.round(n * 10) / 10;
const cm = (n: number) => `${number(n, 1)}\u00a0cm`;
const ratio = (n: number) => number(n, 2);

/** Difusión de NH₃ y HCl en un tubo, hasta que se encuentran. */
export class GrahamRun extends Routine<GrahamToolId, PaceId> {
  /** Gotas en cada algodón. */
  readonly drops = { amoniaco: 0, acido: 0 };
  /** Qué tan seco está el tubo. */
  dry: number;
  mount = 0;
  /** Avance de los gases; al llegar a 1 se encuentran. */
  travel = 0;
  reading = 0;
  /** Extremo desde el que se mide. */
  probe: 'amoniaco' | 'acido' = 'amoniaco';
  /** Centímetros del extremo al anillo. */
  readonly distance: { amoniaco: number | null; acido: number | null } = { amoniaco: null, acido: null };
  private readonly noise: number;

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, [
      { id: 'rapido', name: 'NH₃', hint: 'El NH₃ recorrió más centímetros en el mismo tiempo: es el más rápido.' },
      { id: 'lento', name: 'HCl', hint: 'El HCl recorrió menos centímetros en el mismo tiempo: es el más lento.' },
    ], random);
    this.dry = mode === 'basico' ? 1 : 0;
    this.noise = (random() - 0.5) * 0.016;
  }

  get goals(): string[] {
    return ['Moja uno de los algodones', 'Moja el otro algodón', 'Tapa los dos extremos a la vez', 'Mide hasta dónde llegó cada gas', 'Guarda: ¿cuál gas fue más rápido?'];
  }

  get mounted(): boolean { return this.mount >= 1; }
  /** Lugar del anillo, de 0 a 1 desde el lado del NH₃. */
  get ringAt(): number {
    const { amoniaco, acido } = this.drops;
    const shift = amoniaco && acido ? 0.05 * Math.log2(amoniaco / acido) : 0;
    return IDEAL / (1 + IDEAL) + this.noise + (Math.abs(shift) > 0.05 * Math.log2(UNEVEN) ? shift : 0) - (1 - this.dry) * 0.05;
  }
  get ready(): boolean { return this.distance.amoniaco !== null && this.distance.acido !== null; }
  get products(): PaceId[] { return this.ready ? ['rapido', 'lento'] : []; }

  canGrab(tool: GrahamToolId): boolean {
    if (this.phase !== 'practica' || this.active || this.ready) return false;
    return tool !== 'algodon' || (!this.mounted && (this.mode === 'avanzado' || this.step === 2));
  }

  get reveal(): GrahamToolId | null {
    if (this.phase !== 'practica') return null;
    if (this.refused && this.pending) return this.pending.tool;
    if (this.mode === 'avanzado' || this.wrong.filter((w) => w.step === this.step).length < 2) return null;
    if (this.step < 2) return this.drops.amoniaco ? 'acido' : 'amoniaco';
    return this.step === 2 ? 'algodon' : 'regla';
  }

  protected problem(tool: GrahamToolId): string | null {
    const basic = this.mode === 'basico';
    const both = this.drops.amoniaco > 0 && this.drops.acido > 0;
    switch (tool) {
      case 'amoniaco': case 'acido':
        if (this.mounted) return 'El tubo ya está tapado.';
        if (this.drops[tool] >= DROPS.most) return 'Ese algodón ya está empapado.';
        if (!basic || !this.drops[tool]) return null;
        return both ? 'Los dos algodones están listos. Tapa el tubo con ellos.' : `Ese algodón ya tiene ${grahamToolName(tool)}. Falta el otro.`;
      case 'agua': return 'El agua no da un gas que reaccione, y además atraparía el NH₃.';
      case 'vinagre': return 'El vinagre huele, pero es un ácido débil y el anillo casi no se vería. Usa HCl.';
      case 'papel': return this.mounted ? 'El tubo ya está tapado.' : this.dry >= 1 ? 'El tubo ya está seco.' : null;
      case 'algodon': return both ? null : 'Los dos algodones deben estar mojados antes de tapar el tubo.';
      case 'regla':
        if (!this.mounted) return 'Todavía no hay nada que medir: los gases no han entrado al tubo.';
        if (this.travel < 1) return 'Todavía no se forma el anillo blanco. Espera un poco.';
        return basic || this.distance[this.probe] === null ? null : 'Ese lado ya está medido. Mide desde el otro extremo.';
    }
  }

  protected get pending(): { tool: GrahamToolId; text: string } | null {
    for (const id of ['amoniaco', 'acido'] as const) if (this.drops[id] > 0 && this.drops[id] < DROPS.least) return { tool: id, text: `Son muy pocas gotas de ${grahamToolName(id)}. Pon al menos ${DROPS.least}.` };
    return null;
  }

  tick(dt: number): void {
    if (this.mounted) this.travel = Math.min(1, this.travel + dt / TRAVEL_S);
    const { active } = this;
    if (!active || this.paused) return;
    switch (active) {
      case 'amoniaco': case 'acido': this.drops[active] = Math.min(DROPS.most, this.drops[active] + (DROPS.most * dt) / DROP_S); break;
      case 'papel': this.dry = Math.min(1, this.dry + dt / DRY_S); break;
      case 'algodon': this.mount = Math.min(1, this.mount + dt / MOUNT_S); break;
      default: this.reading = Math.min(1, this.reading + dt / READ_S);
    }
    if (this.enough) this.conclude(active);
  }

  get enough(): boolean {
    switch (this.active) {
      case 'amoniaco': case 'acido': return this.drops[this.active] >= DROPS.most;
      case 'papel': return this.dry >= 1;
      // En básico se espera a que aparezca el anillo.
      case 'algodon': return this.mounted && (this.mode === 'avanzado' || this.travel >= 1);
      case null: return false;
      default: return this.reading >= 1;
    }
  }

  get gauge(): Gauge | null {
    const { active } = this;
    const state = this.enough ? 'listo' : 'curso';
    switch (active) {
      case 'amoniaco': case 'acido': {
        const n = this.drops[active];
        return { text: `${grahamToolName(active)}: ${Math.floor(n)} gotas`, value: n / DROPS.most, state: n >= DROPS.least ? 'listo' : 'curso' };
      }
      case 'papel': return { text: 'Secando el tubo', value: this.dry, state };
      case 'algodon': return { text: this.mounted ? 'Los gases avanzan' : 'Tapando', value: this.mounted ? this.travel : this.mount, state };
      case null: return null;
      default: return { text: 'Midiendo', value: this.reading, state };
    }
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    if (this.enough || ((tool === 'amoniaco' || tool === 'acido') && this.drops[tool] >= DROPS.least)) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    this.reading = 0;
    this.message = this.pending?.text ?? (tool === 'papel' ? 'El tubo todavía tiene gotas.' : 'Mantenlo en su sitio hasta completar la barra.');
  }

  private conclude(tool: GrahamToolId): void {
    this.active = null;
    this.paused = false;
    this.reading = 0;
    switch (tool) {
      case 'amoniaco': case 'acido': {
        this.drops[tool] = Math.floor(this.drops[tool]);
        const text = `${this.drops[tool]} gotas de ${grahamToolName(tool)}`;
        const again = this.used.some((u) => u.endsWith(`de ${grahamToolName(tool)}`));
        this.used.push(again ? `Hasta ${text}` : text);
        this.message = `Un algodón tiene ${text}.`;
        break;
      }
      case 'papel': this.used.push('Papel: tubo seco'); this.message = 'El tubo quedó seco.'; break;
      case 'algodon':
        this.used.push('Algodones en los dos extremos');
        this.message = this.travel >= 1 ? 'Apareció un anillo blanco donde se encontraron los gases.' : 'Los dos gases avanzan por el tubo, aunque no se ven.';
        break;
      default: this.measure();
    }
  }

  private measure(): void {
    const left = round1(TUBE_CM * this.ringAt);
    const values = { amoniaco: left, acido: round1(TUBE_CM - left) };
    if (this.mode === 'basico') {
      Object.assign(this.distance, values);
      this.used.push('Regla');
      this.message = `El NH₃ recorrió ${cm(values.amoniaco)} y el HCl, ${cm(values.acido)}.`;
      return;
    }
    const { probe } = this;
    this.distance[probe] = values[probe];
    this.used.push(`Regla: lado del ${grahamToolName(probe)}`);
    this.message = `El ${grahamToolName(probe)} recorrió ${cm(values[probe])}.`;
  }

  get chemistry(): Chemistry {
    const equation = 'NH₃ + HCl → NH₄Cl';
    if (!this.mounted) return { now: false, note: 'Los gases todavía no se encuentran.' };
    if (this.travel < 1) return { now: false, note: 'Cada gas avanza entre las partículas de aire. Eso es difusión, no una reacción.' };
    return this.ready ? { now: false, equation, note: 'El anillo blanco es NH₄Cl sólido.' } : { now: true, equation, note: 'Dos gases invisibles forman un sólido blanco.' };
  }

  // ---------- Cálculos ----------

  get result(): number | null { return this.ready ? this.distance.amoniaco! / this.distance.acido! : null; }
  get expected(): number { return Math.round(IDEAL * 100) / 100; }
  show(n: number): string { return ratio(n); }
  get measures(): { name: string; value: string; bad?: boolean }[] {
    const read = (n: number | null) => (n === null ? 'Sin medir' : cm(n));
    return [
      { name: 'Largo del tubo', value: cm(TUBE_CM) },
      { name: 'NH₃ en el algodón', value: `${this.drops.amoniaco} gotas`, bad: this.slips.includes('desigual') },
      { name: 'HCl en el algodón', value: `${this.drops.acido} gotas`, bad: this.slips.includes('desigual') },
      { name: 'Distancia que recorrió el NH₃', value: read(this.distance.amoniaco), bad: this.slips.includes('humedo') },
      { name: 'Distancia que recorrió el HCl', value: read(this.distance.acido) },
      { name: 'Cociente según la ley de Graham', value: ratio(this.expected) },
    ];
  }

  protected questions(): Question[] {
    if (this.mode === 'basico') {
      return [
        {
          question: '¿Por qué el NH₃ llegó más lejos?', data: 'Masa molar: NH₃, 17 g/mol; HCl, 36,5 g/mol.',
          method: 'A la misma temperatura, las moléculas más livianas se mueven más rápido',
          options: [
            ['Es más liviano'],
            ['Salió antes', 'Los dos algodones se pusieron al mismo tiempo.'],
            ['Es más pesado', 'El NH₃ tiene menos masa: 17 g/mol contra 36,5 g/mol.'],
          ],
        },
        {
          question: '¿Dónde estaría el anillo si los dos gases pesaran lo mismo?', data: 'Los dos salen a la vez, uno de cada extremo.',
          method: 'Con la misma masa irían igual de rápido y se encontrarían en la mitad',
          options: [
            ['En la mitad'],
            ['Junto al HCl', 'Eso pasaría si el otro gas fuera mucho más rápido.'],
            ['No habría anillo', 'Los gases se encontrarían igual, y el anillo se forma donde se encuentran.'],
          ],
        },
      ];
    }
    const [x, y] = [this.distance.amoniaco!, this.distance.acido!];
    const measured = Math.round((x / y) * 100) / 100;
    const { expected } = this;
    const off = Math.abs(measured - expected) / expected;
    return [
      {
        question: '¿Cuántas veces más rápido fue el NH₃?', data: `En el mismo tiempo, el NH₃ recorrió ${cm(x)} y el HCl, ${cm(y)}.`,
        method: `${cm(x)} ÷ ${cm(y)} = ${ratio(measured)}`,
        options: [
          [ratio(measured)],
          [ratio(y / x), 'Está al revés: la distancia del NH₃ va arriba.'],
          [ratio(x / TUBE_CM), 'Se compara con la distancia del HCl, no con el largo del tubo.'],
        ],
      },
      {
        question: '¿Qué cociente predice la ley de Graham?', data: 'v(NH₃) ÷ v(HCl) = √(M(HCl) ÷ M(NH₃)). Masas molares: HCl, 36,5; NH₃, 17.',
        method: `Raíz cuadrada de 36,5 ÷ 17 = ${ratio(expected)}`,
        options: [
          [ratio(expected)],
          [ratio(36.5 / 17), 'Falta la raíz cuadrada.'],
          [ratio(Math.sqrt(17 / 36.5)), 'Las masas van cruzadas: la del HCl va arriba.'],
        ],
      },
      {
        question: '¿Cuál es el porcentaje de error?', data: `Medido: ${ratio(measured)}. Según la ley: ${ratio(expected)}.`,
        method: `|${ratio(measured)} − ${ratio(expected)}| ÷ ${ratio(expected)} × 100 = ${percent(off)}`,
        options: [
          [percent(off)],
          [percent(measured / expected), 'Eso es el medido entre el teórico. El error usa la diferencia.'],
          [percent(measured + expected), 'Se resta el valor teórico, no se suma.'],
        ],
      },
    ];
  }

  get slips(): GrahamSlipId[] {
    if (!this.mounted || this.mode === 'basico') return [];
    const slips: GrahamSlipId[] = [];
    const { amoniaco, acido } = this.drops;
    if (Math.max(amoniaco, acido) / Math.min(amoniaco, acido) > UNEVEN) slips.push('desigual');
    if (this.dry < 1) slips.push('humedo');
    return slips;
  }
}
