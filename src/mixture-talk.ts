import type { Basics } from './basics';
import { EXERCISES, FAULTS, grams, percent, STORE_GOAL, TOOLS, type Mixture, type ToolId } from './mixture';

/** Lo que dice el panel. */
export interface Talk {
  title: string;
  body: string;
  numbers?: string;
  actions?: HTMLButtonElement[];
}

const list = (names: string[]) => new Intl.ListFormat('es').format(names);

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
  piceta: ['Agregando agua destilada', 'Mantén el frasco ahí hasta completar la barra.'],
  acido: ['Agregando HCl 4 M', 'Mantén el frasco ahí y observa si aparecen burbujas.'],
  bagueta: ['Agita la mezcla', 'Mueve la bagueta de lado a lado dentro del vaso.'],
  embudo: ['Filtrando', 'El papel retiene los granos y deja pasar la solución.'],
  mechero: ['Calentando la cápsula', 'El agua se evapora y el sólido disuelto se queda.'],
  estufa: ['Secando a 90 °C', 'Se seca hasta que la masa ya no cambie.'],
};

export function talkMixture(mix: Mixture, { useHands, student, act, finishButton, closing, onComplete }: Context): Talk {
  const { mode, phase, active, step, message, refused, calculation, exercise, totalSteps } = mix;
  const advanced = mode === 'avanzado';

  if (phase === 'practica' && active) {
    if (active === 'mechero' && advanced) return { title: WORKING.mechero[0], body: 'Decide cuándo retirar el mechero y devuélvelo a su estante.' };
    if (active === 'mechero' && mix.enough) return { title: 'La cápsula está seca', body: 'Toma el mechero y devuélvelo a su estante.' };
    if (active === 'estufa' && mix.enough) return { title: 'La arena está seca', body: 'Toma la estufa y devuélvela a su estante.' };
    const [title, body] = WORKING[active];
    return { title, body };
  }
  if (phase === 'practica') {
    const how = useHands ? 'Toma lo que necesites con la pinza y suéltalo sobre la mesa.' : 'Arrastra lo que necesites del estante a la mesa.';
    const first = `${exercise?.start ?? 'Hay 3,00 g de sal, caliza y arena. Averigua cuánto hay de cada una.'} ${how}`;
    const actions = [finishButton()];
    if (mix.weighed) {
      const left = mix.products.filter((p) => !mix.stored.has(p)).map((id) => mix.productName(id).toLowerCase());
      if (!left.length) {
        return { title: 'Todo está guardado', body: 'Puedes cambiar algo de lugar antes de seguir.', actions: [act('Ir a los cálculos', () => mix.calculate(), 'primary wide'), finishButton()] };
      }
      return {
        title: refused ? 'Ese no es su lugar' : advanced ? 'Guarda los productos en el estante vacío' : `${totalSteps} de ${totalSteps}. ${STORE_GOAL}`,
        body: refused ? message : `${message} Falta guardar: ${list(left)}.`.trim(),
        actions,
      };
    }
    if (!exercise) return { title: refused ? 'Eso no sirve ahora' : step ? '¿Qué sigue?' : 'Separa la mezcla a tu manera', body: message || first, actions };
    const { goal } = exercise.steps[step];
    if (refused && mix.unfinished) return { title: 'Falta terminar el paso anterior', body: message, actions };
    if (refused) {
      return { title: `Prueba con otra cosa`, body: `${goal}. ${message}${mix.reveal ? ' El nombre correcto está iluminado.' : ''}`, actions };
    }
    return { title: `${step + 1} de ${totalSteps}. ${goal}`, body: message || first, actions };
  }
  if (calculation) {
    const index = mix.calculations.indexOf(calculation);
    const feedback = calculation.wrong.at(-1)?.feedback;
    return {
      title: calculation.question,
      body: feedback ?? (advanced ? `Cálculo ${index + 1} de 3. Tienes un solo intento.` : 'Último paso: un cálculo con lo que pesaste.'),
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
      ? `Según tus masas: ${line(result!)}. La muestra tenía: ${line(sample)}. Lo alteró: ${list(faults.map((f) => FAULTS[f].short))}.`
      : `La muestra tenía: ${line(sample)}.`,
    numbers: `Cálculos correctos: ${mix.rightCalculations} de 3`,
    actions: closing(),
  };
}

/** El nivel básico: elegir una separación, hacerla y seguir con otra. */
export function talkBasics(basics: Basics, context: Context): Talk {
  const { student, act, finishButton, closing, onComplete } = context;
  const { current, left, done } = basics;
  const total = EXERCISES.length;
  if (basics.phase === 'completo') {
    return {
      title: basics.complete ? `${student}, hiciste las ${total} separaciones` : `${student}, terminaste ${done} de ${total} separaciones`,
      body: basics.complete ? 'En avanzado las unirás para separar una mezcla de sal, caliza y arena.' : 'El reporte indica lo que faltó.',
      actions: closing(),
    };
  }
  if (basics.choosing) {
    return {
      title: done ? 'Elige otra separación' : 'Elige una separación',
      body: done ? `Llevas ${done} de ${total}.` : 'Son cortas e independientes. Hazlas en el orden que quieras.',
      actions: [
        ...EXERCISES.filter((e) => left.includes(e.id)).map((e) => act(e.name, () => basics.choose(e.id), 'primary')),
        finishButton(),
      ],
    };
  }
  // Terminar una separación no es terminar la práctica.
  if (!current.complete) return talkMixture(current, { ...context, onComplete: () => {} });
  const names = { sal: 'sal', caliza: 'caliza', arena: 'arena' };
  const parts = (Object.keys(names) as (keyof typeof names)[]).filter((key) => current.sample[key]).map((key) => `${names[key]} ${grams(current.sample[key])}`);
  return {
    title: `${current.exercise!.name}: separación lista`,
    body: current.exercise!.idea,
    numbers: `Había: ${list(parts)}.`,
    actions: [act(left.length ? 'Elegir otra separación' : 'Terminar', () => {
      basics.next();
      if (basics.complete) onComplete();
    }, 'primary wide')],
  };
}
