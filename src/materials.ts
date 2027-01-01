export interface Material {
  id: string;
  name: string;
  /** Con artículo, para usarlo dentro de una frase. */
  called: string;
  /** Cómo reconocerlo. */
  look: string;
  /** Para qué sirve. */
  use: string;
}

/** Dos estantes: primero lo que contiene y mide líquidos; luego lo que se usa para separar una mezcla. */
export const ROUNDS: Material[][] = [
  [
    { id: 'vaso', name: 'Vaso de precipitado', called: 'el vaso de precipitado',
      look: 'es ancho, de boca abierta y con un pico para verter',
      use: 'Sirve para mezclar, disolver y calentar. Sus marcas son solo aproximadas.' },
    { id: 'erlenmeyer', name: 'Matraz Erlenmeyer', called: 'el matraz Erlenmeyer',
      look: 'es un cono de base ancha y cuello angosto',
      use: 'Permite agitar sin salpicar. Por eso recibe la muestra en una titulación.' },
    { id: 'fiola', name: 'Fiola', called: 'la fiola',
      look: 'tiene forma de pera y una sola marca en su cuello largo',
      use: 'Prepara un volumen exacto al llenarla hasta la marca. También se llama matraz aforado.' },
    { id: 'probeta', name: 'Probeta', called: 'la probeta',
      look: 'es un cilindro alto y graduado que se sostiene en su propia base',
      use: 'Mide volúmenes con rapidez. Es más exacta que un vaso y menos que una pipeta.' },
    { id: 'pipeta', name: 'Pipeta volumétrica', called: 'la pipeta volumétrica',
      look: 'es un tubo delgado con un ensanchamiento en el centro',
      use: 'Transfiere un único volumen con mucha exactitud. Se llena con propipeta, nunca con la boca.' },
    { id: 'bureta', name: 'Bureta', called: 'la bureta',
      look: 'es un tubo largo y graduado, con una llave cerca de la punta',
      use: 'Deja caer líquido gota a gota y mide cuánto se usó. Es clave en una titulación.' },
  ],
  [
    { id: 'embudo', name: 'Embudo', called: 'el embudo',
      look: 'es un cono abierto que termina en un tubo',
      use: 'Sostiene el papel de filtro y ayuda a pasar líquidos a frascos de boca angosta.' },
    { id: 'capsula', name: 'Cápsula de porcelana', called: 'la cápsula de porcelana',
      look: 'es un recipiente blanco, bajo y opaco',
      use: 'Resiste el calor. En ella se evapora el agua para recuperar la sal disuelta.' },
    { id: 'luna', name: 'Luna de reloj', called: 'la luna de reloj',
      look: 'es un disco de vidrio apenas cóncavo',
      use: 'Sostiene sólidos para pesarlos o secarlos. También se llama vidrio de reloj.' },
    { id: 'bagueta', name: 'Bagueta', called: 'la bagueta',
      look: 'es una varilla maciza, sin marcas',
      use: 'Agita mezclas y guía el líquido al filtrar. También se llama varilla de agitación.' },
    { id: 'piceta', name: 'Piceta', called: 'la piceta',
      look: 'es un frasco de plástico flexible con un tubo doblado',
      use: 'Al apretarla lanza un chorro fino de agua destilada para enjuagar y lavar.' },
    { id: 'mechero', name: 'Mechero de Bunsen', called: 'el mechero de Bunsen',
      look: 'es metálico, con base pesada y entrada de gas',
      use: 'Calienta con gas. Al abrir la entrada de aire, la llama se vuelve azul y más caliente.' },
  ],
];

export const MATERIALS = ROUNDS.flat();
const byId = (id: string) => MATERIALS.find((m) => m.id === id)!;

export const QUESTION = {
  question: 'Debes preparar exactamente 100 mL de una solución. ¿Dónde completas el volumen?',
  options: [
    { text: 'Vaso', correct: false, feedback: 'Las marcas del vaso son aproximadas: pueden fallar por varios mililitros.' },
    { text: 'Probeta', correct: false, feedback: 'La probeta mide mejor que el vaso, pero hay un material hecho para un solo volumen exacto.' },
    { text: 'Fiola', correct: true, feedback: 'El cuello angosto de la fiola hace que una gota de más se note en la marca.' },
  ],
};
export type Option = (typeof QUESTION.options)[number];

export function shuffle<T>(list: readonly T[], random: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Básico corrige en el momento. Avanzado deja los errores puestos y los muestra al entregar. */
export type Mode = 'basico' | 'avanzado';
export const MODE_NAMES: Record<Mode, string> = { basico: 'Básico', avanzado: 'Avanzado' };

export type Phase = 'ordenar' | 'ordenado' | 'pregunta' | 'completo';

export class Sorting {
  phase: Phase = 'ordenar';
  round = 0;
  /** Nombre en el que está cada material. En básico siempre es el suyo. */
  readonly placed = new Map<string, string>();
  /** Solo en básico: por cada material, los nombres equivocados donde se intentó dejar. */
  readonly misses = new Map<string, Material[]>();
  /** Solo en básico: qué material se dejó en qué nombre la última vez. */
  last: { item: Material; slot: Material } | null = null;
  /** Solo en avanzado: tras entregar, muestra cada material en su nombre. */
  corrected = false;
  /** Respuestas incorrectas a la pregunta final. */
  readonly wrongOptions: Option[] = [];
  /** Respondió la pregunta final, que solo aparece después de los dos estantes. */
  complete = false;
  private readonly startedAt = Date.now();
  private finishedAt: number | null = null;
  /** Orden en cada estante. */
  mess: Material[] = [];
  slots: Material[] = [];

  constructor(readonly mode: Mode = 'basico', private readonly random: () => number = Math.random) { this.fill(); }

  private fill(): void {
    this.mess = shuffle(ROUNDS[this.round], this.random);
    this.slots = shuffle(ROUNDS[this.round], this.random);
  }

  /** Material que ocupa un nombre. */
  occupant(slotId: string): string | null {
    for (const [id, slot] of this.placed) if (slot === slotId) return id;
    return null;
  }

  /** Deja un material en un nombre. Devuelve si quedó ahí. */
  place(id: string, slotId: string): boolean {
    if (this.phase !== 'ordenar') return false;
    const occupant = this.occupant(slotId);
    if (this.mode === 'avanzado') {
      if (occupant === id) return true;
      // Si el nombre estaba ocupado, los materiales se intercambian.
      const from = this.placed.get(id);
      if (occupant && from) this.placed.set(occupant, from);
      else if (occupant) this.placed.delete(occupant);
      this.placed.set(id, slotId);
      return true;
    }
    if (this.placed.has(id) || occupant) return false;
    this.last = { item: byId(id), slot: byId(slotId) };
    if (id !== slotId) {
      this.misses.set(id, [...(this.misses.get(id) ?? []), this.last.slot]);
      return false;
    }
    this.placed.set(id, slotId);
    if (this.full) this.phase = 'ordenado';
    return true;
  }

  canMove(id: string): boolean {
    return this.phase === 'ordenar' && (this.mode === 'avanzado' || !this.placed.has(id));
  }

  /** Devuelve al desorden un material ya puesto. */
  remove(id: string): void {
    if (this.mode === 'avanzado' && this.phase === 'ordenar') this.placed.delete(id);
  }

  /** Todos los materiales de este estante tienen un nombre. */
  get full(): boolean { return ROUNDS[this.round].every((m) => this.placed.has(m.id)); }

  /** En avanzado, cierra el estante para revisarlo. */
  deliver(): void {
    if (this.phase === 'ordenar' && this.full) this.phase = 'ordenado';
  }

  /** Tras dos errores con el mismo material se ilumina su nombre. */
  get reveal(): string | null {
    const id = this.last?.item.id;
    return id && !this.placed.has(id) && (this.misses.get(id)?.length ?? 0) >= 2 ? id : null;
  }

  next(): void {
    if (this.phase !== 'ordenado') return;
    this.last = null;
    if (this.round + 1 < ROUNDS.length) {
      this.round++;
      this.corrected = false;
      this.phase = 'ordenar';
      this.fill();
    } else this.phase = 'pregunta';
  }

  /** En básico se responde hasta acertar; en avanzado hay un solo intento. */
  answer(option: Option): void {
    if (this.phase !== 'pregunta') return;
    if (!option.correct && !this.wrongOptions.includes(option)) this.wrongOptions.push(option);
    if (!option.correct && this.mode === 'basico') return;
    this.complete = true;
    this.finish();
  }

  /** Corta la práctica donde esté. */
  finish(): void {
    if (this.phase === 'completo') return;
    this.phase = 'completo';
    this.finishedAt = Date.now();
  }

  /** Nombres equivocados en los que se dejó un material. */
  confusions(id: string): Material[] {
    if (this.mode === 'basico') return this.misses.get(id) ?? [];
    const slot = this.placed.get(id);
    return slot && slot !== id ? [byId(slot)] : [];
  }

  /** Ubicados en su nombre sin ningún error. */
  get hits(): number { return [...this.placed.keys()].filter((id) => !this.confusions(id).length).length; }

  get totalMisses(): number { return MATERIALS.reduce((n, m) => n + this.confusions(m.id).length, 0); }

  get missed(): Material[] { return MATERIALS.filter((m) => this.confusions(m.id).length); }

  /** Milisegundos desde que empezó hasta que terminó. */
  get duration(): number { return (this.finishedAt ?? Date.now()) - this.startedAt; }
}
