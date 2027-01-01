import type { Gases } from './basics';
import { GAS_SLIPS, GASES, type GasRun, isSubstance, SUBSTANCES } from './gas';
import { percent, summary } from './practice';
import { type Context, howToUse, list, type Talk, talkRoutine, talkSeries } from './talk';

function working(run: GasRun): Omit<Talk, 'actions'> | null {
  const { active, reaction } = run;
  if (!active) return null;
  if (isSubstance(active)) return { title: `Agregando ${SUBSTANCES[active].formula}`, body: 'Tú decides cuánto: retira el frasco cuando quieras.' };
  switch (active) {
    case 'bagueta': return { title: 'Mezcla los sólidos', body: 'Mueve la bagueta de lado a lado dentro del tubo.' };
    case 'balanza': return { title: 'Pesando el tubo', body: 'Mantén la balanza ahí hasta que termine.' };
    case 'astilla': return { title: 'Probando el gas', body: 'Mira qué le pasa a la llama.' };
    case 'tapon': return reaction
      ? { title: `Recogiendo ${reaction.gas}`, body: 'El gas pasa por la manguera y desplaza el agua del tubo.' }
      : { title: 'Tapando el tubo', body: 'La manguera lleva el gas al vaso con agua.' };
    default: return { title: 'Calentando el KClO₃', body: run.hoseIn ? 'Observa las burbujas y decide cuándo terminar.' : 'La manguera ya está fuera del agua.' };
  }
}

export const talkGas = (run: GasRun, context: Context): Talk => talkRoutine(run, {
  working: working(run),
  start: {
    title: 'Obtén O₂ del KClO₃ y calcula el rendimiento',
    body: `Tú decides cuánto KClO₃ usar. El O₂ sale del tubo, así que se mide por la masa que falta. ${howToUse(context.useHands)}`,
  },
  help: run.step === 2 ? 'Toma el tapón de la mesa y ponlo en el tubo.' : run.step === 3 ? 'Acerca la astilla encendida al tubo.' : run.step ? '' : howToUse(context.useHands),
  result: () => (run.slips.length
    ? { title: `${context.student}, el rendimiento no es confiable`, body: `Salió ${percent(run.yielded!)}. Lo alteró: ${list(run.slips.map((s) => GAS_SLIPS[s].short))}.` }
    : { title: `${context.student}, obtuviste O₂`, body: `Rendimiento: ${percent(run.yielded!)}. No llega a 100 % porque algo de KClO₃ queda sin descomponerse.` }),
}, context);

export const talkGases = (series: Gases, context: Context): Talk => talkSeries(series, {
  items: GASES.map(({ id, name }) => ({ id, name })),
  one: 'reacción',
  many: 'reacciones',
  next: 'En avanzado medirás cuánto oxígeno sale del KClO₃ al calentarlo.',
  during: talkGas,
  result: ({ reaction, reactants }) => ({ title: `Obtuviste ${reaction!.name.toLowerCase()}, ${reaction!.gas}`, body: reactants ? `${reaction!.idea} ${summary(...reactants)}` : reaction!.idea, numbers: reaction!.equation }),
}, context);
