import { degrees, HEAT_SLIPS, type HeatRun, isReagent, REAGENTS } from './heat';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

function working(run: HeatRun): Omit<Talk, 'actions'> | null {
  const { active } = run;
  if (!active) return null;
  if (isReagent(active)) return { title: `Agregando ${REAGENTS[active].formula}`, body: 'Tú decides cuánto: retira el frasco cuando quieras.' };
  switch (active) {
    case 'termometro': return { title: run.probe === 'tubo' ? 'Midiendo el zinc' : 'Midiendo el vaso', body: 'Mantén el termómetro ahí hasta que deje de cambiar.' };
    case 'bagueta': return { title: 'Agita la mezcla', body: 'Mueve la bagueta de lado a lado dentro del vaso.' };
    case 'tubo': return { title: 'Vertiendo el zinc', body: 'Mantén el tubo sobre el vaso.' };
    default: return { title: 'Tapando el vaso', body: 'El termómetro y la bagueta entran por la tapa.' };
  }
}

const START: Record<HeatRun['task']['id'], { title: string; body: string }> = {
  neutralizacion: { title: 'Mide el calor de neutralización', body: 'Mezcla HCl y NaOH en el vaso de tecnopor y mide cuánto cambia la temperatura.' },
  disolucion: { title: 'Mide el calor de disolución del NaCl', body: 'Disuelve sal en el agua del vaso de tecnopor y mide cuánto cambia la temperatura.' },
  metal: { title: 'Mide el calor específico del zinc', body: 'Pon zinc en el tubo del agua hirviendo y luego viértelo en el agua del vaso. El termómetro sirve en los dos.' },
};

export const talkHeat = (run: HeatRun, context: Context): Talk => talkRoutine(run, {
  working: working(run),
  start: { title: START[run.task.id].title, body: `${START[run.task.id].body} ${howToUse(context.useHands)}` },
  help: run.step === 0 ? howToUse(context.useHands) : run.step === 2 && run.task.id === 'metal' ? 'Toma el tubo del agua hirviendo y llévalo al vaso.'
    : run.step === 1 || run.step === 3 ? 'Lleva el termómetro al vaso.' : '',
  result: () => {
    if (run.mode === 'basico') {
      const { change } = run;
      return { title: `La temperatura ${change > 0 ? 'subió' : 'bajó'} ${degrees(Math.abs(change))}`, body: run.task.idea, numbers: run.task.equation };
    }
    const value = run.show(run.result!);
    const expected = run.show(run.expected);
    return run.slips.length
      ? { title: `${context.student}, el resultado no es confiable`, body: `Salió ${value}, y el valor conocido es ${expected}. Lo alteró: ${list(run.slips.map((s) => HEAT_SLIPS[s].short))}.` }
      : { title: `${context.student}, obtuviste ${value}`, body: `El valor conocido es ${expected}. La diferencia viene del calor que se escapa y de medir con un solo decimal.` };
  },
}, context);
