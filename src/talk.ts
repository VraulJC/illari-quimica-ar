import { inText, type Practice, type Routine } from './practice';

/** Lo que dice el panel. */
export interface Talk {
  title: string;
  body: string;
  numbers?: string;
  actions?: HTMLButtonElement[];
}

export interface Context {
  useHands: boolean;
  student: string;
  /** Botón que ejecuta algo y actualiza el panel. */
  act(text: string, run: () => void, className?: string): HTMLButtonElement;
  finishButton(): HTMLButtonElement;
  /** Enviar, descargar, repetir e inicio. */
  closing(): HTMLButtonElement[];
  onComplete(): void;
}

export const list = (names: string[]) => new Intl.ListFormat('es').format(names);

export const howToUse = (useHands: boolean) => (useHands
  ? 'Toma lo que necesites con la pinza y suéltalo sobre la mesa.' : 'Arrastra lo que necesites del estante a la mesa.');

/** La pregunta o el cálculo que toca responder. */
export function talkCalculation(practice: Practice, { act, finishButton, onComplete }: Context): Talk | null {
  const { calculation, calculations, mode } = practice;
  if (!calculation) return null;
  const index = calculations.indexOf(calculation);
  return {
    title: calculation.question,
    body: calculation.wrong.at(-1)?.feedback
      ?? (mode === 'avanzado' ? `Cálculo ${index + 1} de ${calculations.length}. Tienes un solo intento.` : 'Último paso: responde con lo que observaste.'),
    numbers: calculation.data,
    actions: [
      ...calculation.options.map((option) => act(option.text, () => {
        practice.answer(option);
        if (practice.complete) onComplete();
      }, 'primary')),
      finishButton(),
    ],
  };
}

interface RoutineText {
  /** Mientras se usa algo. */
  working: Omit<Talk, 'actions'> | null;
  /** Al empezar en avanzado. */
  start: Omit<Talk, 'actions'>;
  /** Cómo hacer el paso actual, en básico. */
  help: string;
  /** Qué se obtuvo al terminar. */
  result(): Omit<Talk, 'actions'>;
}

/** Una práctica de principio a fin: usar, guardar, responder y cerrar. */
export function talkRoutine<T extends string, P extends string>(
  run: Routine<T, P> & { reveal: string | null }, { working, start, help, result }: RoutineText, context: Context,
): Talk {
  const { student, act, finishButton, closing } = context;
  const { phase, step, message, refused, goals } = run;
  const advanced = run.mode === 'avanzado';
  const actions = [finishButton()];
  if (phase === 'practica' && run.active) return working!;
  if (phase === 'practica') {
    if (run.ready) {
      const left = run.products.filter((p) => !run.stored.has(p)).map((id) => inText(run.productName(id)));
      if (!left.length) {
        return { title: 'Todo está guardado', body: 'Puedes cambiar algo de lugar antes de seguir.', actions: [act('Ir a los cálculos', () => run.calculate(), 'primary wide'), ...actions] };
      }
      return {
        title: refused ? 'Ese no es su lugar' : advanced ? 'Guarda los productos en el estante vacío' : `${goals.length} de ${goals.length}. ${goals.at(-1)}`,
        body: refused ? message : `${message} Falta guardar: ${list(left)}.`.trim(),
        actions,
      };
    }
    if (refused && run.unfinished) return { title: 'Falta terminar el paso anterior', body: message, actions };
    if (advanced) return { title: refused ? 'Eso no sirve ahora' : step ? '¿Qué sigue?' : start.title, body: message || start.body, actions };
    if (refused) return { title: 'Prueba con otra cosa', body: `${message}${run.reveal ? ' El nombre correcto está iluminado.' : ''}`, actions };
    return { title: `${step + 1} de ${goals.length}. ${goals[step]}`, body: `${message} ${help}`.trim(), actions };
  }
  const question = talkCalculation(run, context);
  if (question) return question;
  if (!run.complete) {
    const last = run.used.at(-1);
    return {
      title: `${student}, la práctica quedó sin terminar`,
      body: `${last ? `Lo último que hiciste fue: ${last}. ` : ''}El reporte indica lo que faltó.`,
      actions: closing(),
    };
  }
  return { numbers: `Cálculos correctos: ${run.rightCalculations} de ${run.calculations.length}`, ...result(), actions: closing() };
}
