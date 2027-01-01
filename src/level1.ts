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
  { id: 'limon', name: 'jugo de limón', label: 'Limón', pH: 2.3, color: [244, 236, 170], fact: 'El ácido cítrico le da el sabor agrio.' },
  { id: 'bicarbonato', name: 'agua con bicarbonato', label: 'Bicarbonato', pH: 8.3, color: [236, 242, 246], fact: 'Es una base muy suave. Por eso se usa para hornear.' },
  { id: 'agua', name: 'agua pura', label: 'Agua pura', pH: 7, color: [205, 230, 244], fact: 'A 25 °C tiene la misma cantidad de H⁺ que de OH⁻.' },
  { id: 'soda', name: 'soda cáustica', label: 'Soda cáustica', pH: 13, color: [230, 236, 240], fact: 'Es NaOH, una base fuerte. Quema la piel: en la vida real se usan guantes y lentes.' },
  { id: 'vinagre', name: 'vinagre', label: 'Vinagre', pH: 2.9, color: [240, 226, 196], fact: 'Contiene ácido acético, que es un ácido débil.' },
  { id: 'jabon', name: 'agua jabonosa', label: 'Jabón', pH: 10, color: [226, 234, 240], fact: 'Las bases suelen sentirse resbalosas, como el jabón.' },
];

export const TARGET_ML = 50;
export const DROPS = 3;

export type Phase = 'verter' | 'indicador' | 'responder' | 'resultado' | 'completo';

export class Level1 {
  phase: Phase = 'verter';
  current: Substance | null = null;
  volume = 0;
  drops = 0;
  mistakes = 0;
  lastWrong: Category | null = null;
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
    if (this.volume >= TARGET_ML) this.phase = 'indicador';
    return true;
  }

  addDrop(): boolean {
    if (this.phase !== 'indicador') return false;
    this.drops++;
    if (this.drops >= DROPS) this.phase = 'responder';
    return true;
  }

  answer(category: Category): boolean {
    if (this.phase !== 'responder' || !this.current) return false;
    if (category !== classify(this.current.pH)) {
      this.mistakes++;
      this.lastWrong = category;
      return false;
    }
    this.lastWrong = null;
    this.tested.push(this.current.id);
    this.phase = 'resultado';
    return true;
  }

  /** Vacía y enjuaga el vaso. Lo ya clasificado se conserva. */
  empty(): void {
    this.current = null;
    this.volume = 0;
    this.drops = 0;
    this.lastWrong = null;
    this.phase = this.tested.length === SUBSTANCES.length ? 'completo' : 'verter';
  }
}
