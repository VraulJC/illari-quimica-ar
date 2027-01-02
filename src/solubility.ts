import type { Mode } from './materials';
import { type Chemistry, type Gauge, grams, number, type Question, Routine } from './practice';

export type SolubilityToolId = 'nitrato' | 'agua' | 'sal' | 'mechero' | 'hielo' | 'termometro';
/** Orden en que cristalizan los tubos. */
export type TurnId = 'primero' | 'segundo' | 'tercero';

const NAMES: Record<SolubilityToolId, string> = {
  nitrato: 'Nitrato de\u00a0potasio', agua: 'Agua', sal: 'Sal común', mechero: 'Mechero', hielo: 'Hielo', termometro: 'Termómetro',
};
export const solubilityPlate = (id: SolubilityToolId) => NAMES[id];
export const solubilityToolName = (id: SolubilityToolId) => ({ nitrato: 'KNO₃', agua: 'H₂O', sal: 'NaCl' } as Partial<Record<SolubilityToolId, string>>)[id] ?? NAMES[id];
export const SOLUBILITY_RACK: SolubilityToolId[] = ['nitrato', 'agua', 'sal', 'mechero', 'hielo', 'termometro'];
const TURNS: TurnId[] = ['primero', 'segundo', 'tercero'];
export const turnSlots = (mode: Mode): { id: TurnId; name: string }[] => (mode === 'basico'
  ? [{ id: 'primero', name: 'Antes' }, { id: 'segundo', name: 'Después' }]
  : [{ id: 'primero', name: 'Primero' }, { id: 'segundo', name: 'Segundo' }, { id: 'tercero', name: 'Tercero' }]);

export type SolubilitySlipId = 'tarde' | 'parecidos';
export const SOLUBILITY_SLIPS: Record<SolubilitySlipId, { short: string; text: string }> = {
  tarde: { short: 'medir mucho después de que aparecieron los cristales', text: 'Se midió mucho después de que aparecieron los cristales. El baño ya se había enfriado y la temperatura salió baja.' },
  parecidos: { short: 'usar casi la misma masa en dos tubos', text: 'Dos tubos tenían casi la misma masa de KNO₃, así que dieron casi el mismo punto de la curva.' },
};

/** Solubilidad del KNO₃ en g por 100 mL de agua, cada 10 °C. */
const TABLE = [13.3, 20.9, 31.6, 45.8, 63.9, 85.5, 110, 138, 169, 202, 246];
export function solubility(t: number): number {
  const i = Math.min(9, Math.max(0, Math.floor(t / 10)));
  return TABLE[i] + (TABLE[i + 1] - TABLE[i]) * (t / 10 - i);
}
/** Temperatura a la que esa cantidad satura el agua. */
export function saturation(g100: number): number {
  const i = Math.min(9, Math.max(1, TABLE.findIndex((s) => s >= g100))) - (g100 > TABLE[9] ? 0 : 1);
  return 10 * (i + (g100 - TABLE[i]) / (TABLE[i + 1] - TABLE[i]));
}

const ROOM = 25;
const HOT = 98;
const HEAT_S = 4;
/** Grados por segundo al enfriarse el baño. */
const COOLING = 1.7;
const DOSE = { least: 0.8, most: 2.2, gap: 0.4 };
const DOSE_S = 3.2;
const FILL_S = 0.7;
const READ_S = 0.8;
/** Grados de atraso a partir de los que la medida ya no sirve. */
const LATE = 5;
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const celsius = (n: number) => `${number(n, 1)}\u00a0°C`;
const per100 = (n: number) => `${number(n, 0)}\u00a0g/100\u00a0mL`;

/** Solubilidad del KNO₃: se disuelve en caliente y se mide cuándo cristaliza al enfriarse. */
export class SolubilityRun extends Routine<SolubilityToolId, TurnId> {
  /** Gramos de KNO₃ en cada tubo. */
  readonly masses: number[];
  /** Temperatura medida en cada tubo. */
  readonly read: (number | null)[];
  /** mL repartidos: cada tubo lleva uno. */
  water = 0;
  bath = ROOM;
  /** Tubo sobre el que se trabaja. */
  probe = 0;
  reading = 0;
  /** Lo que marcaba el termómetro al ver los cristales. */
  private seen: number | null = null;
  /** Tubos en los que todo llegó a disolverse. */
  private readonly clear: boolean[];
  private readonly noise: number[];
  private readonly pick: number;

  constructor(mode: Mode = 'basico', random: () => number = Math.random) {
    super(mode, TURNS.map((id) => ({ id, name: id, hint: 'Mira las temperaturas: al enfriarse, cristaliza antes el que marcó la más alta.' })), random);
    const n = mode === 'basico' ? 2 : 3;
    this.masses = Array<number>(n).fill(0);
    this.read = Array<null>(n).fill(null);
    this.clear = Array<boolean>(n).fill(false);
    this.noise = this.masses.map(() => (random() - 0.5) * 1.6);
    this.pick = Math.min(2, Math.floor(random() * 3));
  }

  get goals(): string[] {
    return ['Pon KNO₃ en un tubo', 'Pon otra cantidad en el otro tubo', 'Agrega agua a los tubos', 'Calienta hasta que se disuelva', 'Mide cuando veas cristales', 'Mide el otro tubo', 'Guarda: ¿cuál cristalizó antes?'];
  }

  get count(): number { return this.masses.length; }
  get watered(): boolean { return this.water >= this.count; }
  get heating(): boolean { return this.active === 'mechero' && !this.paused; }
  get ready(): boolean { return this.read.every((t) => t !== null); }
  get products(): TurnId[] { return this.ready ? TURNS.slice(0, this.count) : []; }
  /** Tubos, del que cristaliza antes al último. */
  get order(): number[] { return this.masses.map((_, i) => i).sort((a, b) => this.masses[b] - this.masses[a] || a - b); }
  turnOf(tube: number): TurnId { return TURNS[this.order.indexOf(tube)]; }
  override productName(id: TurnId): string { return `Tubo con ${grams(this.masses[this.order[TURNS.indexOf(id)]] ?? 0)}`; }

  /** Temperatura a la que aparecen cristales en un tubo. */
  private point(tube: number): number { return saturation(this.masses[tube] * 100) + this.noise[tube]; }
  /** Gramos sin disolver en un tubo. */
  solid(tube: number): number {
    return this.water < tube + 1 ? this.masses[tube] : Math.max(0, this.masses[tube] - solubility(this.bath - this.noise[tube]) / 100);
  }
  /** Ya se disolvió todo y volvieron a aparecer cristales. */
  crystals(tube: number): boolean { return this.clear[tube] && this.bath <= this.point(tube) + 1e-6; }

  /** En básico, el primer tubo que se llenó: la segunda masa se aleja de la suya. */
  private lead = -1;
  private limits(tube: number): { least: number; most: number } {
    if (this.mode === 'avanzado' || this.lead < 0 || tube === this.lead) return DOSE;
    const other = this.masses[this.lead];
    return other >= 1.5 ? { least: DOSE.least, most: round2(other - DOSE.gap) } : { least: round2(other + DOSE.gap), most: DOSE.most };
  }
  /** Tubo que quedó a medio llenar, o -1. */
  private get short(): number { return this.masses.findIndex((m, i) => m > 0 && m < this.limits(i).least); }

  canGrab(tool: SolubilityToolId): boolean {
    if (this.phase !== 'practica' || this.ready) return false;
    // El mechero se puede retirar antes de que termine.
    return !this.active || (this.active === 'mechero' && tool === 'mechero');
  }

  get reveal(): SolubilityToolId | null {
    if (this.phase !== 'practica') return null;
    if (this.refused && this.pending) return this.pending.tool;
    if (this.mode === 'avanzado' || this.wrong.filter((w) => w.step === this.step).length < 2) return null;
    return (['nitrato', 'nitrato', 'agua', 'mechero', 'termometro', 'termometro'] as const)[this.step] ?? null;
  }

  protected problem(tool: SolubilityToolId): string | null {
    const basic = this.mode === 'basico';
    const { probe } = this;
    const filled = this.masses.every((m) => m > 0);
    switch (tool) {
      case 'nitrato':
        if (this.water > 0) return 'Los tubos ya tienen agua: la masa no se cambia.';
        if (this.short >= 0) return this.short === probe ? null : `Primero completa el tubo ${this.short + 1}.`;
        if (basic && this.masses[probe] > 0) return filled ? 'Los dos tubos ya tienen KNO₃.' : 'Ese tubo ya tiene KNO₃. Pon otra cantidad en el otro.';
        return this.masses[probe] >= DOSE.most ? 'Ese tubo ya tiene bastante KNO₃.' : null;
      case 'agua': return this.watered ? 'Cada tubo ya tiene 1 mL de agua.' : filled ? null : 'Falta KNO₃ en algún tubo.';
      case 'sal': return 'La solubilidad del NaCl casi no cambia con la temperatura: al enfriar no verías cristales.';
      case 'hielo': return 'Con hielo se enfriaría de golpe y no alcanzarías a medir.';
      case 'mechero':
        if (!this.watered) return 'Falta el agua en los tubos.';
        return (this.bath > 90 && this.clear.every(Boolean)) || (basic && this.step > 3) ? 'El baño ya está caliente. Espera a que se enfríe.' : null;
      case 'termometro': {
        if (!this.clear.some(Boolean)) return 'Primero disuelve todo el KNO₃ con calor.';
        if (!this.clear[probe]) return 'En ese tubo quedó sólido sin disolver. Calienta más.';
        if (this.read[probe] !== null && (basic || this.crystals(probe))) return basic ? 'Ese tubo ya está medido. Falta el otro.' : 'Ese tubo ya está medido. Para repetirlo, calienta otra vez.';
        const next = this.order.find((i) => this.read[i] === null);
        return basic && next !== probe ? 'Ese tubo tiene menos KNO₃ y cristaliza después. Mide primero el otro.' : null;
      }
    }
  }

  protected get pending(): { tool: SolubilityToolId; text: string } | null {
    const short = this.short;
    if (short >= 0) return { tool: 'nitrato', text: `Falta KNO₃: el tubo ${short + 1} necesita al menos ${grams(this.limits(short).least)}.` };
    return this.water > 0 && !this.watered ? { tool: 'agua', text: 'Falta agua en algún tubo.' } : null;
  }

  tick(dt: number): void {
    this.changeBath(dt);
    const { active } = this;
    if (!active || this.paused) return;
    switch (active) {
      case 'nitrato': this.masses[this.probe] = Math.min(this.limits(this.probe).most, this.masses[this.probe] + (DOSE.most * dt) / DOSE_S); break;
      case 'agua': this.water = Math.min(this.count, this.water + dt / FILL_S); break;
      case 'termometro':
        if (this.crystals(this.probe)) {
          this.seen ??= this.bath;
          this.reading = Math.min(1, this.reading + dt / READ_S);
        }
        break;
      default:
    }
    if (this.enough) this.conclude(active);
  }

  private changeBath(dt: number): void {
    if (this.phase !== 'practica') return;
    if (this.heating) this.bath = Math.min(HOT, this.bath + ((HOT - ROOM) * dt) / HEAT_S);
    else {
      // En básico el baño espera a que se mida el tubo que acaba de cristalizar.
      const wait = this.mode === 'basico' ? Math.max(...this.masses.map((m, i) => (m > 0 && this.clear[i] && this.read[i] === null ? this.point(i) : ROOM))) : ROOM;
      if (this.bath > wait) this.bath = Math.max(wait, this.bath - COOLING * dt);
    }
    if (this.watered) this.masses.forEach((_, i) => { if (this.bath >= this.point(i) + 0.4) this.clear[i] = true; });
  }

  get enough(): boolean {
    switch (this.active) {
      case 'nitrato': return this.masses[this.probe] >= this.limits(this.probe).most;
      case 'agua': return this.watered;
      case 'mechero': return this.bath >= HOT;
      case 'termometro': return this.reading >= 1;
      default: return false;
    }
  }

  get gauge(): Gauge | null {
    const { active, probe } = this;
    const state = this.enough ? 'listo' : 'curso';
    switch (active) {
      case 'nitrato': {
        const { least, most } = this.limits(probe);
        return { text: `KNO₃: ${grams(this.masses[probe])}`, value: this.masses[probe] / most, state: this.masses[probe] >= least ? 'listo' : 'curso' };
      }
      case 'agua': return { text: `Agua: ${Math.floor(this.water)} de ${this.count} tubos`, value: this.water / this.count, state };
      case 'mechero': return { text: `Baño: ${number(this.bath, 0)} °C`, value: (this.bath - ROOM) / (HOT - ROOM), state };
      case 'termometro': return this.crystals(probe)
        ? { text: `Cristales a ${celsius(this.seen ?? this.bath)}`, value: this.reading, state }
        : { text: `Enfriando: ${number(this.bath, 0)} °C`, value: (this.bath - ROOM) / (HOT - ROOM), state };
      default: return null;
    }
  }

  end(): void {
    const tool = this.active;
    if (!tool) return;
    const dosed = tool === 'nitrato' && this.masses[this.probe] >= this.limits(this.probe).least;
    const melted = tool === 'mechero' && (this.mode === 'avanzado' || this.clear.every(Boolean));
    if (this.enough || dosed || melted) return this.conclude(tool);
    this.active = null;
    this.paused = false;
    this.reading = 0;
    this.seen = null;
    this.message = this.pending?.text ?? (tool === 'mechero' ? 'Todavía queda sólido. Sigue calentando.' : tool === 'termometro' ? 'Mantén el termómetro en el tubo hasta que aparezcan cristales.' : 'Mantenlo en su sitio hasta completar la barra.');
  }

  private conclude(tool: SolubilityToolId): void {
    const { probe } = this;
    this.active = null;
    this.paused = false;
    switch (tool) {
      case 'nitrato': {
        const mass = this.masses[probe] = round2(this.masses[probe]);
        if (this.lead < 0) this.lead = probe;
        this.used.push(`Tubo ${probe + 1}: ${grams(mass)} de KNO₃`);
        this.message = `El tubo ${probe + 1} tiene ${grams(mass)}.`;
        break;
      }
      case 'agua': this.used.push('1 mL de agua en cada tubo'); this.message = 'El agua fría disuelve solo una parte.'; break;
      case 'mechero': {
        this.used.push(`Baño hasta ${number(this.bath, 0)} °C`);
        this.message = this.clear.every(Boolean) ? 'Todo se disolvió. El baño ya se está enfriando.' : 'El baño se está enfriando, pero en algún tubo quedó sólido.';
        break;
      }
      default: {
        const t = this.read[probe] = round1(this.seen ?? this.bath);
        this.used.push(`Termómetro: tubo ${probe + 1}`);
        this.message = `El tubo ${probe + 1} cristalizó a ${celsius(t)}.`;
      }
    }
    this.reading = 0;
    this.seen = null;
  }

  get chemistry(): Chemistry {
    if (!this.watered) return { now: false, note: 'El KNO₃ todavía no está en agua.' };
    if (this.heating) return { now: true, equation: 'KNO₃(s) → K⁺ + NO₃⁻', note: 'El calor permite disolver más sal. Es un cambio físico: se puede revertir.' };
    return this.masses.some((_, i) => this.crystals(i))
      ? { now: true, equation: 'K⁺ + NO₃⁻ → KNO₃(s)', note: 'Al enfriarse, el agua ya no puede mantener disuelta toda la sal.' }
      : { now: false, equation: 'KNO₃(s) → K⁺ + NO₃⁻', note: 'Solubilidad: gramos que se disuelven, como máximo, en 100 mL de agua a cierta temperatura.' };
  }

  // ---------- Resultados ----------

  /** Puntos medidos: temperatura y g por 100 mL. */
  get points(): { t: number; s: number }[] { return this.read.flatMap((t, i) => (t === null ? [] : [{ t, s: this.masses[i] * 100 }])); }
  /** Diferencia media con la curva conocida, en °C. */
  get result(): number | null { return this.ready ? this.points.reduce((sum, { t, s }) => sum + Math.abs(t - saturation(s)), 0) / this.count : null; }
  show(n: number): string { return celsius(n); }

  get measures(): { name: string; value: string; bad?: boolean }[] {
    return this.masses.flatMap((m, i) => (m ? [
      { name: `Tubo ${i + 1}: KNO₃ en 1 mL de agua`, value: `${grams(m)} = ${per100(m * 100)}`, bad: this.slips.includes('parecidos') },
      { name: `Tubo ${i + 1}: temperatura de cristalización`, value: this.read[i] === null ? 'Sin medir' : `${celsius(this.read[i])}. Curva conocida: ${celsius(saturation(m * 100))}`, bad: this.isLate(i) },
    ] : []));
  }

  private isLate(tube: number): boolean { const t = this.read[tube]; return t !== null && t < this.point(tube) - LATE; }

  get slips(): SolubilitySlipId[] {
    if (this.mode === 'basico') return [];
    const slips: SolubilitySlipId[] = [];
    if (this.masses.some((_, i) => this.isLate(i))) slips.push('tarde');
    const sorted = this.masses.filter((m) => m > 0).sort((a, b) => a - b);
    if (sorted.some((m, i) => i > 0 && m - sorted[i - 1] < 0.12)) slips.push('parecidos');
    return slips;
  }

  protected questions(): Question[] {
    const [first, second, last] = this.order;
    const at = (i: number) => celsius(this.read[i]!);
    if (this.mode === 'basico') {
      return [
        {
          question: '¿Por qué salieron cristales?', data: `${grams(this.masses[first])}: cristales a ${at(first)}. ${grams(this.masses[second])}: cristales a ${at(second)}.`,
          method: 'La solubilidad del KNO₃ baja con la temperatura, y lo que ya no cabe se separa como sólido',
          options: [
            ['Se disuelve menos'],
            ['Se fue el agua', 'El agua sigue en los tubos: solo cambió la temperatura.'],
            ['Es otra sustancia', 'Los cristales son el mismo KNO₃: si calientas, se disuelven otra vez.'],
          ],
        },
        {
          question: 'Con cristales en el fondo, ¿cómo es la solución?', data: 'El agua tiene disuelto todo el KNO₃ que puede a esa temperatura.',
          method: 'Una solución saturada tiene el máximo de soluto disuelto a esa temperatura',
          options: [
            ['Saturada'],
            ['No saturada', 'Si cupiera más soluto, los cristales se disolverían.'],
            ['Sin soluto', 'Una parte del KNO₃ sigue disuelta.'],
          ],
        },
      ];
    }
    const [a, b, c] = [this.masses[first], this.masses[second], this.masses[last]];
    const s = b * 100;
    const mass = [s - 30, s, s + 30][this.pick];
    const states = [
      ['No saturada', 'La cantidad disuelta no es menor que la solubilidad.'],
      ['Saturada', 'La cantidad disuelta no es igual a la solubilidad.'],
      ['Sobresaturada', 'La cantidad disuelta no supera la solubilidad.'],
    ] as const;
    return [
      {
        question: `¿Cuál es la solubilidad del KNO₃ a ${at(first)}?`, data: `A esa temperatura cristalizó el tubo con ${grams(a)} de KNO₃ en 1 mL de agua.`,
        method: `${grams(a)} ÷ 1 mL × 100 mL = ${number(a * 100, 0)} g en 100 mL`,
        options: [
          [per100(a * 100)],
          [`${number(a, 2)}\u00a0g/100\u00a0mL`, 'Eso es lo que hay en 1 mL. Llévalo a 100 mL.'],
          [per100(100 / a), 'Está al revés: se divide la masa entre el volumen.'],
        ],
      },
      {
        question: `¿Cuánto KNO₃ cristaliza en ese tubo si llega a ${at(last)}?`, data: `Tenía ${grams(a)} en 1 mL. A ${at(last)}, 1 mL de agua disuelve ${grams(c)}.`,
        method: `${grams(a)} − ${grams(c)} que siguen disueltos = ${grams(a - c)}`,
        options: [
          [grams(a - c)],
          [grams(c), 'Eso es lo que sigue disuelto.'],
          [grams(a + c), 'Se resta lo que sigue disuelto, no se suma.'],
          [grams(a), 'No cristaliza todo: una parte sigue disuelta.'],
        ],
      },
      {
        question: '¿Cómo es una solución así?', data: `A ${at(second)} la solubilidad es ${per100(s)}. Hay ${number(mass, 0)} g disueltos en 100 mL y no se ven cristales.`,
        method: `${number(mass, 0)} g es ${['menos que', 'igual a', 'más que'][this.pick]} la solubilidad, ${number(s, 0)} g: es ${states[this.pick][0].toLowerCase()}`,
        options: [[states[this.pick][0]], ...states.filter((_, i) => i !== this.pick).map(([t, f]): [string, string] => [t, f])],
      },
    ];
  }
}
