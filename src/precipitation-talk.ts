import type { Precipitations } from './basics';
import { type InstrumentId, isReagent, type Precipitation, REACTIONS, REAGENTS, SLIPS } from './precipitation';
import { percent, summary } from './practice';
import { type Context, howToUse, list, type Talk, talkRoutine, talkSeries } from './talk';

const WORKING: Partial<Record<InstrumentId, [string, string]>> = {
  vaso: ['Filtrando', 'Mantén el vaso sobre el embudo. El papel retiene el sólido.'],
  piceta: ['Lavando el sólido', 'Mantén el frasco ahí hasta completar la barra.'],
  bagueta: ['Agita la mezcla', 'Mueve la bagueta de lado a lado dentro del vaso.'],
  estufa: ['Secando a 90 °C', 'Se seca hasta que la masa ya no cambie.'],
};

function working(run: Precipitation): Omit<Talk, 'actions'> | null {
  const { active } = run;
  if (!active) return null;
  if (isReagent(active)) {
    const { formula } = REAGENTS[active];
    if (run.filtered) return { title: `Agregando gotas de ${formula}`, body: 'Observa si cambia el filtrado de ese tubo.' };
    return {
      title: `Vertiendo ${formula}`,
      body: 'Tú decides cuánto: retira el frasco cuando quieras.',
    };
  }
  if (active === 'estufa' && run.enough) return { title: 'El sólido está seco', body: 'Toma la estufa y devuélvela a su estante.' };
  const [title, body] = WORKING[active]!;
  return { title, body };
}

export const talkPrecipitation = (run: Precipitation, context: Context): Talk => talkRoutine(run, {
  working: working(run),
  start: {
    title: 'Obtén PbI₂ y calcula el rendimiento',
    body: `Mezcla KI y Pb(NO₃)₂, ambos 0,5 M, en las cantidades que quieras. Luego averigua cuál se acabó. ${howToUse(context.useHands)}`,
  },
  help: run.step === 2 ? 'Toma el vaso y llévalo sobre el embudo.' : run.step ? '' : howToUse(context.useHands),
  result: () => (run.slips.length
    ? { title: `${context.student}, el rendimiento no es confiable`, body: `Salió ${percent(run.yielded!)}. Lo alteró: ${list(run.slips.map((s) => SLIPS[s].short))}.` }
    : { title: `${context.student}, obtuviste ${run.reaction.solid}`, body: `Rendimiento: ${percent(run.yielded!)}. No llega a 100 % porque algo de sólido se queda en el papel.` }),
}, context);

export const talkPrecipitations = (series: Precipitations, context: Context): Talk => talkSeries(series, {
  items: REACTIONS,
  one: 'reacción',
  many: 'reacciones',
  next: 'En avanzado medirás cuánto PbI₂ se obtiene y qué reactivo se acaba primero.',
  during: talkPrecipitation,
  result: ({ reaction, reactants }) => ({ title: `${reaction.name}: obtuviste ${reaction.solid}`, body: `${reaction.idea} ${summary(...reactants)}`, numbers: reaction.equation }),
}, context);
