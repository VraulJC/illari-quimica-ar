import { percent } from './practice';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';
import { type BakeRun, type TrioRun, TRIO, type TubeRun, TYPE_SLIPS, typeName } from './types';

const KEEP = 'Mantenlo ahí hasta completar la barra.';
const RESULTS = {
  combinacion: 'El aluminio y el azufre se unieron en un solo compuesto.',
  descomposicion: 'El bicarbonato se rompió en carbonato de sodio, agua y CO₂.',
  redox: 'El aluminio entregó electrones y salió hidrógeno.',
};

export function talkTube(run: TubeRun, context: Context): Talk {
  const { active, item } = run;
  const pouring = item === 'redox' && run.step < 1 ? 'Acerca el frasco al tubo.' : 'Llévalo hasta la boca del tubo.';
  return talkRoutine(run, {
    working: !active ? null : active === 'mechero'
      ? (!run.reacting ? { title: 'Calentando el tubo', body: 'Todavía no cambia.' } : item === 'combinacion' ? { title: '¡Brilla!', body: 'Los dos elementos se están uniendo.' } : { title: 'Aparecen gotas', body: 'El bicarbonato se está rompiendo.' })
      : active === 'astilla' ? { title: 'Probando el gas', body: 'Mira qué le pasa a la llama.' } : { title: 'Al tubo', body: KEEP },
    start: { title: '', body: '' },
    help: run.step === 2 ? (item === 'combinacion' ? 'Suelta el mechero bajo el tubo.' : item === 'redox' && !run.stage ? 'Espera a que se junte gas.' : 'Llévala hasta la boca del tubo.')
      : run.step === 1 && item === 'descomposicion' ? 'Suelta el mechero bajo el tubo.' : pouring,
    result: () => ({ title: `Era una ${typeName(item).toLowerCase()}`, body: RESULTS[item] }),
  }, context);
}

export function talkTrio(run: TrioRun, context: Context): Talk {
  return talkRoutine(run, {
    working: !run.active ? null : { title: `En el tubo ${run.at + 1}`, body: KEEP },
    start: { title: 'Haz reaccionar los tres tubos', body: `Hay una neutralización, un doble desplazamiento y una óxido-reducción. Elige qué agregar a cada tubo y mira qué pasa. ${howToUse(context.useHands)}` },
    help: '',
    result: () => {
      const wrong = [...run.stored].filter(([p, s]) => p !== s).map(([p]) => `el tubo ${TRIO.findIndex((t) => t.type === p) + 1} era ${typeName(p).toLowerCase()}`);
      const slips = run.slips.map((s) => TYPE_SLIPS[s].short);
      const text = `Reconociste ${run.hits} de 3.`;
      return wrong.length || slips.length
        ? { title: `${context.student}, hubo errores`, body: `${text}${wrong.length ? ` Corrige: ${list(wrong)}.` : ''}${slips.length ? ` Un descuido: ${list(slips)}.` : ''}` }
        : { title: `${context.student}, los reconociste todos`, body: text };
    },
  }, context);
}

export function talkBake(run: BakeRun, context: Context): Talk {
  return talkRoutine(run, {
    working: run.active === 'mechero' ? (run.extent >= 1 ? { title: 'Ya no sale vapor', body: 'Devuelve el mechero a su estante.' } : run.steaming ? { title: 'Sale vapor', body: 'El bicarbonato se está rompiendo.' } : { title: 'Calentando la cápsula', body: 'Todavía no cambia.' })
      : run.active ? { title: 'Bicarbonato en la cápsula', body: 'Aléjalo cuando tengas la cantidad que quieras, entre 0,5 y 2 g.' } : null,
    start: { title: 'Mide cuánto se descompone', body: `Anota la cápsula vacía y con bicarbonato. Llévala al trípode, caliéntala y vuelve a pesarla. Toca la cápsula para cambiarla de sitio y el cuaderno para anotar. ${howToUse(context.useHands)}` },
    help: '',
    result: () => {
      const slips = run.slips.map((s) => TYPE_SLIPS[s].short);
      const right = run.stored.get('descomposicion') === 'descomposicion';
      const text = `Según tus masas, se descompuso ${percent(run.result ?? 0)}.`;
      return slips.length || !right
        ? { title: `${context.student}, hubo errores`, body: `${text}${slips.length ? ` Lo alteró: ${list(slips)}.` : ''}${right ? '' : ' Era una descomposición: de una sustancia salieron tres.'}` }
        : { title: `${context.student}, lo mediste bien`, body: text };
    },
  }, context);
}
