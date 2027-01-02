import { number } from './practice';
import { type ColorRun, type CopperRun, ENV_SLIPS, type PlasticRun, type RainRun, type TurbidRun } from './env';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

const START = { title: '', body: '' };
const KEEP = 'Mantenlo ahí hasta completar la barra.';

export const talkTurbid = (run: TurbidRun, context: Context): Talk => talkRoutine(run, {
  working: run.active ? { title: { alumbre: 'Agregando alumbre', bagueta: 'Mezclando', vaso: 'Filtrando' }[run.active as 'vaso'], body: run.active === 'bagueta' ? 'Mueve la bagueta dentro del vaso.' : KEEP } : null,
  start: START,
  help: ['Lleva el frasco al vaso.', 'Muévela dentro del vaso.', 'Espera sin moverla.', 'Lleva el vaso al embudo.'][run.step] ?? '',
  result: () => ({ title: 'Agua más clara', body: 'El alumbre juntó el barro y el papel lo retuvo. Para beberla todavía falta desinfectarla.' }),
}, context);

export const talkRain = (run: RainRun, context: Context): Talk => (run.burning && run.phase === 'practica' && !run.refused ? { title: 'El azufre arde', body: 'Mira el color del agua. Espera a que se apague.', actions: [context.finishButton()] } : talkRoutine(run, {
  working: run.active ? { title: { indicador: 'Agregando indicador', azufre: 'Agregando azufre', fosforo: 'Encendiendo el azufre', marmol: 'Salen burbujas' }[run.active as 'marmol'], body: KEEP } : null,
  start: START,
  help: ['Lleva el frasco al vaso.', 'Lleva el frasco al vaso.', 'Acerca el fósforo.', 'Llévalo al agua.'][run.step] ?? '',
  result: () => ({ title: 'Hiciste lluvia ácida', body: 'El gas del azufre volvió ácida el agua, y el ácido gastó el mármol. Así se dañan estatuas y edificios.' }),
}, context));

export const talkColor = (run: ColorRun, context: Context): Talk => talkRoutine(run, {
  working: run.active ? { title: run.active === 'tenida' ? 'El agua baja' : 'Llenando el tubo', body: KEEP } : null,
  start: START,
  help: run.step < 2 ? 'Lleva la arena o el carbón a su tubo.' : 'Lleva el agua con tinte a un tubo.',
  result: () => ({ title: 'El carbón atrapó el color', body: 'El tinte se pegó al carbón y pasó de largo por la arena.' }),
}, context);

export const talkPlastic = (run: PlasticRun, context: Context): Talk => talkRoutine(run, {
  working: run.active ? { title: 'Soltando burbujas', body: 'Mueve la bagueta dentro del vaso.' } : null,
  start: { title: 'Reconoce cuatro plásticos', body: `Mete las piezas en los líquidos y mira si flotan. Las burbujas pegadas engañan: suéltalas con la bagueta. Cuando sepas cuál es cuál, toca el cuaderno. ${howToUse(context.useHands)}` },
  help: '',
  result: () => {
    const body = `Ubicaste ${run.hits} de 4 piezas.${run.slips.length ? ` Un descuido: ${list(run.slips.map((s) => ENV_SLIPS[s].short))}.` : ''}`;
    return { title: `${context.student}, ${run.hits === 4 && !run.slips.length ? 'las separaste todas' : 'hubo errores'}`, body };
  },
}, context);

export const talkCopper = (run: CopperRun, context: Context): Talk => talkRoutine(run, {
  working: run.active ? {
    cal: { title: 'Agregando cal', body: 'Aléjala cuando quieras. El pH cambia al mezclar.' }, bagueta: { title: 'Mezclando', body: 'Mueve la bagueta dentro del vaso.' },
    vaso: { title: 'Filtrando', body: KEEP }, tira: { title: 'Midiendo el cobre', body: KEEP },
  }[run.active as 'vaso'] : null,
  start: { title: 'Limpia el agua de una mina', body: `Tiene 600 mg/L de cobre. Agrega cal de a pocos, mezcla y mira el pH. Fíltrala y mide el cobre con la tira. Meta: hasta 0,5 mg/L y un pH entre 6 y 9. ${howToUse(context.useHands)}` },
  help: '',
  result: () => {
    const slips = run.slips.map((s) => ENV_SLIPS[s].short);
    const text = `Quedaron ${number(run.final ?? 0, 1)} mg/L de cobre, con pH ${number(run.pH, 1)}. ${run.clean ? 'Se puede verter.' : 'Todavía no se puede verter.'}`;
    return { title: `${context.student}, ${slips.length || !run.right ? 'hubo errores' : 'limpiaste el agua'}`, body: `${text}${slips.length ? ` Un descuido: ${list(slips)}.` : run.right ? '' : ' Algo quedó en otro lugar.'}` };
  },
}, context);
