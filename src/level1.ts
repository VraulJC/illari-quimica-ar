import { classify, type Category, type RGB } from './chemistry';

export interface Substance {
  id: string;
  name: string;
  label: string;
  pH: number;
  color: RGB;
  fact: string;
}

/** Valores de pH típicos: los reales varían según la marca y la concentración. */
export const SUBSTANCES: Substance[] = [
  { id: 'limon', name: 'jugo de limón', label: 'Limón', pH: 2.3, color: [244, 236, 170], fact: 'Lo agrio que sientes en la boca es su ácido cítrico.' },
  { id: 'bicarbonato', name: 'agua con bicarbonato', label: 'Bicarbonato', pH: 8.3, color: [236, 242, 246], fact: 'Es una base suave. Con un ácido suelta gas, y así esponja los queques.' },
  { id: 'agua', name: 'agua pura', label: 'Agua pura', pH: 7, color: [205, 230, 244], fact: 'Ni ácida ni básica: a 25 °C tiene tantos H⁺ como OH⁻.' },
  { id: 'soda', name: 'soda cáustica', label: 'Soda cáustica', pH: 13, color: [230, 236, 240], fact: 'Es NaOH, una base fuerte que destapa cañerías y quema la piel. En la vida real, siempre con guantes y lentes.' },
  { id: 'vinagre', name: 'vinagre', label: 'Vinagre', pH: 2.9, color: [240, 226, 196], fact: 'Su ácido acético es débil: solo una pequeña parte de sus moléculas libera H⁺.' },
  { id: 'jabon', name: 'agua jabonosa', label: 'Jabón', pH: 10, color: [226, 234, 240], fact: '¿Notaste que el jabón resbala? Es típico de las bases.' },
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
    { text: 'Un poco más', correct: false, feedback: 'La escala engaña: un solo paso parece poco, pero no suma, multiplica. ¿Por cuánto?' },
    { text: 'El doble', correct: false, feedback: 'Vas bien, sí multiplica, pero por más que 2. Piensa en 10⁻³ y 10⁻⁴.' },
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
  if (step === 1) return 'Fíjate solo en el color del vaso. ¿En qué parte de la escala lo encuentras?';
  if (step === 2) return 'Puse una flecha donde la escala tiene ese mismo color. ¿De qué lado del 7 quedó?';
  return {
    acido: 'La flecha está antes del 7. De ese lado hay más H⁺ que en el agua pura, y a esas sustancias las llamamos ácidos.',
    neutro: 'La flecha está justo en el 7, donde hay tantos H⁺ como OH⁻. A ese punto medio lo llamamos neutro.',
    base: 'La flecha está después del 7. De ese lado hay menos H⁺ que en el agua pura, y a esas sustancias las llamamos bases.',
  }[category];
}
