import { FAULTS, percent, STEPS, TOOLS, type Mixture, type ToolId } from './mixture';

/** Lo que dice el panel. */
export interface Talk {
  title: string;
  body: string;
  numbers?: string;
  actions?: HTMLButtonElement[];
}

interface Context {
  useHands: boolean;
  student: string;
  /** Botón que ejecuta algo y actualiza el panel. */
  act(text: string, run: () => void, className?: string): HTMLButtonElement;
  finishButton(): HTMLButtonElement;
  /** Enviar, descargar, repetir e inicio. */
  closing(): HTMLButtonElement[];
  onComplete(): void;
}

const WORKING: Record<ToolId, [string, string]> = {
  piceta: ['Agregando agua destilada…', 'Observa qué pasa con los sólidos.'],
  acido: ['Agregando HCl 4 M…', 'Observa si aparecen burbujas.'],
  bagueta: ['Agitando…', 'Observa cuánto sólido queda en el fondo.'],
  embudo: ['Filtrando…', 'El papel retiene los granos y deja pasar la solución.'],
  mechero: ['Calentando la cápsula…', 'El agua se evapora y el sólido disuelto se queda.'],
  estufa: ['Secando a 90 °C…', 'Se seca y se pesa varias veces, hasta que la masa no cambie.'],
};

export function talkMixture(mix: Mixture, { useHands, student, act, finishButton, closing, onComplete }: Context): Talk {
  const { mode, phase, busy, step, message, refused, calculation } = mix;
  const advanced = mode === 'avanzado';

  if (phase === 'practica' && busy) {
    const [title, body] = WORKING[busy.tool];
    return { title, body };
  }
  if (phase === 'practica') {
    const how = useHands ? 'Toma lo que necesites con la pinza y suéltalo sobre la mesa.' : 'Arrastra lo que necesites del estante a la mesa.';
    const first = advanced
      ? `Hay 3,00 g de sal, caliza y arena. Averigua cuánto hay de cada una. ${how}`
      : `El vaso tiene 3,00 g de sal, caliza y arena. ${how}`;
    const actions = [finishButton()];
    if (advanced) return { title: refused ? 'Eso no sirve ahora' : step ? '¿Qué sigue?' : 'Separa la mezcla a tu manera', body: message || first, actions };
    if (refused) {
      return { title: `Prueba con otra cosa`, body: `${STEPS[step].goal}. ${message}${mix.reveal ? ' El nombre correcto está iluminado.' : ''}`, actions };
    }
    return { title: `${step + 1} de ${STEPS.length}. ${STEPS[step].goal}`, body: message || first, actions };
  }
  if (calculation) {
    const index = mix.calculations.indexOf(calculation);
    const feedback = calculation.wrong.at(-1)?.feedback;
    return {
      title: calculation.question,
      body: feedback ?? `${index ? '' : `${message} `}Cálculo ${index + 1} de 3.${advanced ? ' Tienes un solo intento.' : ''}`,
      numbers: calculation.data,
      actions: [
        ...calculation.options.map((option) => act(option.text, () => {
          mix.answer(option);
          if (mix.complete) onComplete();
        }, 'primary')),
        finishButton(),
      ],
    };
  }
  if (!mix.complete) {
    const last = mix.used.at(-1);
    return {
      title: `${student}, la separación quedó sin terminar`,
      body: last ? `Lo último que usaste fue: ${TOOLS.find((t) => t.id === last)!.name}. El reporte indica lo que faltó.` : 'El reporte indica lo que faltó.',
      actions: closing(),
    };
  }
  const { result, sample, faults } = mix;
  const line = (c: typeof sample) => `sal ${percent(c.sal)}, caliza ${percent(c.caliza)}, arena ${percent(c.arena)}`;
  return {
    title: faults.length ? `${student}, las masas no coinciden con la muestra` : `${student}, separaste la mezcla`,
    body: faults.length
      ? `Según tus masas: ${line(result!)}. La muestra tenía: ${line(sample)}. Lo alteró: ${new Intl.ListFormat('es').format(faults.map((f) => FAULTS[f].short))}.`
      : `La muestra tenía: ${line(sample)}.`,
    numbers: `Cálculos ${advanced ? 'correctos' : 'al primer intento'}: ${mix.rightCalculations} de 3`,
    actions: closing(),
  };
}
