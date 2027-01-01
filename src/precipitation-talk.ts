import type { Precipitations } from './basics';
import { type InstrumentId, isReagent, type Precipitation, REACTIONS, REAGENTS, SLIPS } from './precipitation';
import { number } from './practice';
import { type Context, howToUse, list, type Talk, talkCalculation, talkSeries } from './talk';

const WORKING: Partial<Record<InstrumentId, [string, string]>> = {
  vaso: ['Filtrando', 'Mantén el vaso sobre el embudo. El papel retiene el sólido.'],
  piceta: ['Lavando el sólido', 'Mantén el frasco ahí hasta completar la barra.'],
  bagueta: ['Agita la mezcla', 'Mueve la bagueta de lado a lado dentro del vaso.'],
  estufa: ['Secando a 90 °C', 'Se seca hasta que la masa ya no cambie.'],
};

export function talkPrecipitation(run: Precipitation, context: Context): Talk {
  const { student, act, finishButton, closing, useHands } = context;
  const { phase, active, step, message, refused, goals, reaction } = run;
  const advanced = run.mode === 'avanzado';
  const actions = [finishButton()];

  if (phase === 'practica' && active) {
    if (isReagent(active)) {
      const { formula, ml } = REAGENTS[active];
      if (run.filtered) return { title: `Agregando gotas de ${formula}`, body: 'Observa si cambia el filtrado de ese tubo.' };
      return { title: `Vertiendo ${formula}`, body: advanced ? `El procedimiento pide ${ml} mL. Retira el frasco al llegar.` : 'Mantén el frasco sobre el vaso hasta completar la barra.' };
    }
    if (active === 'estufa' && run.enough) return { title: 'El sólido está seco', body: 'Toma la estufa y devuélvela a su estante.' };
    const [title, body] = WORKING[active]!;
    return { title, body };
  }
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
    if (advanced) {
      return {
        title: refused ? 'Eso no sirve ahora' : step ? '¿Qué sigue?' : 'Obtén PbI₂ y calcula el rendimiento',
        body: message || `Mezcla 15 mL de KI y 15 mL de Pb(NO₃)₂, ambos 0,5 M. Luego averigua cuál era el limitante. ${howToUse(useHands)}`,
        actions,
      };
    }
    if (refused) return { title: 'Prueba con otra cosa', body: `${message}${run.reveal ? ' El nombre correcto está iluminado.' : ''}`, actions };
    const help = step === 2 ? 'Toma el vaso y llévalo sobre el embudo.' : step ? '' : howToUse(useHands);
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
  const yielded = `${number(run.yielded! * 100, 1)}\u00a0%`;
  return {
    title: run.slips.length ? `${student}, el rendimiento no es confiable` : `${student}, obtuviste ${reaction.solid}`,
    body: run.slips.length ? `Salió ${yielded}. Lo alteró: ${list(run.slips.map((s) => SLIPS[s].short))}.`
      : `Rendimiento: ${yielded}. No llega a 100 % porque algo de sólido se queda en el papel.`,
    numbers: `Cálculos correctos: ${run.rightCalculations} de ${run.calculations.length}`,
    actions: closing(),
  };
}

export const talkPrecipitations = (series: Precipitations, context: Context): Talk => talkSeries(series, {
  items: REACTIONS,
  one: 'reacción',
  many: 'reacciones',
  next: 'En avanzado medirás cuánto PbI₂ se obtiene y qué reactivo se acaba primero.',
  during: talkPrecipitation,
  result: ({ reaction }) => ({ title: `${reaction.name}: obtuviste ${reaction.solid}`, body: reaction.idea, numbers: reaction.equation }),
}, context);
