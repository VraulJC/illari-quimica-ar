import type { Series } from './basics';
import type { Practice, Routine } from './practice';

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
  /** Al empezar el nivel avanzado. */
  start: Omit<Talk, 'actions'>;
  /** Cómo hacer el paso actual, en básico. */
  help: string;
  /** El resultado del nivel avanzado. */
  result(): Omit<Talk, 'actions' | 'numbers'>;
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
      const left = run.products.filter((p) => !run.stored.has(p)).map((id) => run.productName(id).toLowerCase());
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
  return { ...result(), numbers: `Cálculos correctos: ${run.rightCalculations} de ${run.calculations.length}`, actions: closing() };
}

interface SeriesText<Id extends string, Run> {
  items: { id: Id; name: string }[];
  /** «separación» o «reacción», y su plural. */
  one: string;
  many: string;
  /** Qué viene en avanzado. */
  next: string;
  during(run: Run, context: Context): Talk;
  /** Resumen de un ejercicio terminado. */
  result(run: Run): Omit<Talk, 'actions'>;
}

/** El nivel básico: elegir un ejercicio, hacerlo y seguir con otro. */
export function talkSeries<Id extends string, Run extends { complete: boolean; finish(): void }>(
  series: Series<Id, Run>, { items, one, many, next, during, result }: SeriesText<Id, Run>, context: Context,
): Talk {
  const { student, act, finishButton, closing, onComplete } = context;
  const { current, left, done } = series;
  const total = items.length;
  if (series.phase === 'completo') {
    return {
      title: series.complete ? `${student}, hiciste las ${total} ${many}` : `${student}, terminaste ${done} de ${total} ${many}`,
      body: series.complete ? next : 'El reporte indica lo que faltó.',
      actions: closing(),
    };
  }
  if (series.choosing) {
    return {
      title: done ? `Elige otra ${one}` : `Elige una ${one}`,
      body: done ? `Llevas ${done} de ${total}.` : 'Son cortas e independientes. Hazlas en el orden que quieras.',
      actions: [...items.filter((e) => left.includes(e.id)).map((e) => act(e.name, () => series.choose(e.id), 'primary')), finishButton()],
    };
  }
  // Terminar un ejercicio no es terminar la práctica.
  if (!current.complete) return during(current, { ...context, onComplete: () => {} });
  return {
    ...result(current),
    actions: [act(left.length ? `Elegir otra ${one}` : 'Terminar', () => {
      series.next();
      if (series.complete) onComplete();
    }, 'primary wide')],
  };
}
