import type { Basics } from './basics';
import { EXERCISES, FAULTS, percent, STORE_GOAL, TOOLS, type Mixture, type ToolId } from './mixture';
import { grams } from './practice';
import { type Context, howToUse, list, type Talk, talkCalculation, talkSeries } from './talk';

const WORKING: Record<ToolId, [string, string]> = {
  piceta: ['Agregando agua destilada', 'Mantén el frasco ahí hasta completar la barra.'],
  acido: ['Agregando HCl 4 M', 'Mantén el frasco ahí y observa si aparecen burbujas.'],
  bagueta: ['Agita la mezcla', 'Mueve la bagueta de lado a lado dentro del vaso.'],
  embudo: ['Filtrando', 'El papel retiene los granos y deja pasar la solución.'],
  mechero: ['Calentando la cápsula', 'El agua se evapora y el sólido disuelto se queda.'],
  estufa: ['Secando a 90 °C', 'Se seca hasta que la masa ya no cambie.'],
};

export function talkMixture(mix: Mixture, context: Context): Talk {
  const { useHands, student, act, finishButton, closing } = context;
  const { mode, phase, active, step, message, refused, exercise, totalSteps } = mix;
  const advanced = mode === 'avanzado';

  if (phase === 'practica' && active) {
    if (active === 'mechero' && advanced) return { title: WORKING.mechero[0], body: 'Decide cuándo retirar el mechero y devuélvelo a su estante.' };
    if (active === 'mechero' && mix.enough) return { title: 'La cápsula está seca', body: 'Toma el mechero y devuélvelo a su estante.' };
    if (active === 'estufa' && mix.enough) return { title: 'La arena está seca', body: 'Toma la estufa y devuélvela a su estante.' };
    const [title, body] = WORKING[active];
    return { title, body };
  }
  if (phase === 'practica') {
    const first = `${exercise?.start ?? 'Hay 3,00 g de sal, caliza y arena. Averigua cuánto hay de cada una.'} ${howToUse(useHands)}`;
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
  const question = talkCalculation(mix, context);
  if (question) return question;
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

export const talkBasics = (basics: Basics, context: Context): Talk => talkSeries(basics, {
  items: EXERCISES,
  one: 'separación',
  many: 'separaciones',
  next: 'En avanzado las unirás para separar una mezcla de sal, caliza y arena.',
  during: talkMixture,
  result: ({ exercise, sample }) => {
    const parts = (['sal', 'caliza', 'arena'] as const).filter((key) => sample[key]).map((key) => `${key} ${grams(sample[key])}`);
    return { title: `${exercise!.name}: separación lista`, body: exercise!.idea, numbers: `Había: ${list(parts)}.` };
  },
}, context);
