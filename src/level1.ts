import { classify, type Category, type RGB } from './chemistry';

export interface Substance {
  id: string;
  name: string;
  label: string;
  /** Presentación. No debe delatar si es ácido o base. */
  detail: string;
  pH: number;
  color: RGB;
  /** Qué tan turbio o denso se ve, de 0 a 1. */
  opacity: number;
  plastic?: boolean;
  fact: string;
  /** Lo que ocurre al estar en agua. */
  reaction: string;
}

/** Valores de pH típicos: los reales varían según la marca y la concentración. */
export const SUBSTANCES: Substance[] = [
  { id: 'limon', name: 'jugo de limón', label: 'Limón', detail: 'Jugo colado', pH: 2.3, color: [226, 214, 128], opacity: 0.72, fact: 'Su sabor agrio viene del ácido cítrico.', reaction: 'C₆H₈O₇ ⇌ H⁺ + C₆H₇O₇⁻' },
  { id: 'bicarbonato', name: 'agua con bicarbonato', label: 'Bicarbonato', detail: 'Solución 1 %', pH: 8.3, color: [214, 224, 230], opacity: 0.3, fact: 'Es una base suave. Al reaccionar con un ácido libera CO₂, el gas que esponja la masa al hornear.', reaction: 'HCO₃⁻ + H₂O ⇌ H₂CO₃ + OH⁻' },
  { id: 'agua', name: 'agua pura', label: 'Agua', detail: 'Destilada', pH: 7, color: [196, 218, 230], opacity: 0.2, fact: 'A 25 °C tiene la misma concentración de H⁺ que de OH⁻.', reaction: '2 H₂O ⇌ H₃O⁺ + OH⁻' },
  { id: 'soda', name: 'soda cáustica', label: 'Soda cáustica', detail: 'NaOH 0,1 mol/L', pH: 13, color: [200, 214, 224], opacity: 0.24, plastic: true, fact: 'Es NaOH, una base fuerte. Ataca el vidrio y se guarda en plástico. Concentrada quema la piel: exige guantes y lentes.', reaction: 'NaOH → Na⁺ + OH⁻' },
  { id: 'vinagre', name: 'vinagre', label: 'Vinagre', detail: 'Blanco, comercial', pH: 2.9, color: [222, 196, 140], opacity: 0.4, fact: 'El ácido acético es débil: solo una pequeña parte de sus moléculas libera H⁺.', reaction: 'CH₃COOH ⇌ H⁺ + CH₃COO⁻' },
  { id: 'jabon', name: 'agua jabonosa', label: 'Jabón', detail: 'Solución diluida', pH: 10, color: [222, 226, 226], opacity: 0.55, fact: 'La sensación resbalosa del jabón es característica de las bases.', reaction: 'RCOO⁻ + H₂O ⇌ RCOOH + OH⁻' },
];

export const TARGET_ML = 50;
export const DROPS = 3;
export const MAX_HINTS = 3;

/**
 * verter → predecir → indicador → responder → resultado, una vez por sustancia.
 * Al terminar todas: reto → completo.
 */
export type Phase =
  | 'verter' | 'predecir' | 'indicador' | 'responder' | 'resultado' | 'reto' | 'completo';

export interface ChallengeOption { text: string; correct: boolean; feedback: string }

/** Pregunta de transferencia. Cada respuesta equivocada recibe una explicación de su causa. */
export const CHALLENGE = {
  question: 'Un jugo tiene pH 3 y otro tiene pH 4. ¿Cuánto más H⁺ tiene el de pH 3?',
  options: [
    { text: 'Un poco más', correct: false, feedback: 'La diferencia es mayor de lo que parece: cada paso de la escala no suma, multiplica. ¿Por cuánto?' },
    { text: 'El doble', correct: false, feedback: 'Es cierto que multiplica, pero por más que 2. Compara 10⁻³ con 10⁻⁴.' },
    { text: '10 veces más', correct: true, feedback: 'Cada paso de la escala multiplica o divide los H⁺ por 10. De pH 3 a pH 5 ya son 100 veces.' },
  ] satisfies ChallengeOption[],
};

export class Level1 {
  phase: Phase = 'verter';
  current: Substance | null = null;
  volume = 0;
  drops = 0;
  /** Pistas mostradas para la sustancia actual. */
  hints = 0;
  lastWrong: Category | null = null;
  challengeWrong: ChallengeOption | null = null;
  readonly predictions = new Map<string, Category>();
  readonly tested: string[] = [];

  canPour(id: string): boolean {
    return (
      this.phase === 'verter' &&
      !this.tested.includes(id) &&
      (this.current === null || this.current.id === id)
    );
  }

  pour(id: string, ml: number): boolean {
    if (!this.canPour(id) || ml <= 0) return false;
    this.current ??= SUBSTANCES.find((s) => s.id === id) ?? null;
    if (!this.current) return false;
    this.volume = Math.min(TARGET_ML, this.volume + ml);
    if (this.volume >= TARGET_ML) this.phase = 'predecir';
    return true;
  }

  /** La predicción no se califica: sirve para comparar lo que se esperaba con lo que pasó. */
  predict(category: Category): void {
    if (this.phase !== 'predecir' || !this.current) return;
    this.predictions.set(this.current.id, category);
    this.phase = 'indicador';
  }

  addDrop(): boolean {
    if (this.phase !== 'indicador') return false;
    this.drops++;
    if (this.drops >= DROPS) this.phase = 'responder';
    return true;
  }

  askHint(): void {
    if (this.phase === 'responder') this.hints = Math.min(MAX_HINTS, this.hints + 1);
  }

  answer(category: Category): boolean {
    if (this.phase !== 'responder' || !this.current) return false;
    if (category !== classify(this.current.pH)) {
      this.lastWrong = category;
      this.askHint();
      return false;
    }
    this.lastWrong = null;
    this.tested.push(this.current.id);
    this.phase = 'resultado';
    return true;
  }

  get predictionCameTrue(): boolean {
    return !!this.current && this.predictions.get(this.current.id) === classify(this.current.pH);
  }

  /** Sustancias que resultaron distintas de lo que se predijo. */
  get surprises(): Substance[] {
    return SUBSTANCES.filter((s) => this.tested.includes(s.id) && this.predictions.get(s.id) !== classify(s.pH));
  }

  answerChallenge(option: ChallengeOption): void {
    if (this.phase !== 'reto') return;
    this.challengeWrong = option.correct ? null : option;
    if (option.correct) this.phase = 'completo';
  }

  /** Vacía y enjuaga el vaso. Lo ya clasificado se conserva. */
  empty(): void {
    this.current = null;
    this.volume = 0;
    this.drops = 0;
    this.hints = 0;
    this.lastWrong = null;
    this.phase = this.tested.length === SUBSTANCES.length ? 'reto' : 'verter';
  }
}

/** Pistas de lo general a lo específico. La última explica, pero deja responder al estudiante. */
export function hintText(substance: Substance, step: number): string {
  const category = classify(substance.pH);
  if (step === 1) return 'Observa solo el color del vaso. ¿En qué parte de la escala aparece?';
  if (step === 2) return 'La flecha marca dónde está ese color en la escala. ¿De qué lado del 7 quedó?';
  return {
    acido: 'La flecha está antes del 7. De ese lado hay más H⁺ que en el agua pura, y esas sustancias se llaman ácidos.',
    neutro: 'La flecha está justo en el 7, donde hay tantos H⁺ como OH⁻. Ese punto medio se llama neutro.',
    base: 'La flecha está después del 7. De ese lado hay menos H⁺ que en el agua pura, y esas sustancias se llaman bases.',
  }[category];
}
