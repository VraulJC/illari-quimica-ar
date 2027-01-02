import { inText } from './practice';
import { ACIDS, type CurveRun, type IodineRun, LEGS, type LensRun, type MeltRun, STATE_SLIPS, type VacuumRun } from './states';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

const START = { title: '', body: '' };
const slipped = (run: MeltRun | VacuumRun) => run.slips.map((s) => STATE_SLIPS[s].short);

export function talkCurve(run: CurveRun, context: Context): Talk {
  const leg = LEGS.filter((l) => run.heat >= l).length;
  return talkRoutine(run, {
    working: run.active === 'mechero' ? [
      { title: 'El hielo se calienta', body: 'La temperatura sube.' }, { title: 'El hielo se derrite', body: 'Mira: la temperatura no sube.' },
      { title: 'El agua se calienta', body: 'Ya no queda hielo.' }, { title: 'El agua hierve', body: 'Otra vez no sube.' },
    ][leg] : run.active ? { title: 'Al vaso', body: 'Mantenlo ahí hasta completar la barra.' } : null,
    start: START,
    help: ['Llévalo hasta el vaso.', 'Llévalo hasta el vaso.', 'Suelta el mechero bajo el vaso.'][run.step] ?? '',
    result: () => ({ title: 'Cambiar de estado gasta calor', body: 'Se derrite a 0 °C y hierve a 100 °C. Mientras cambia, la temperatura no sube.' }),
  }, context);
}

export const talkLens = (run: LensRun, context: Context): Talk => talkRoutine(run, {
  working: run.active ? { title: 'Mira cómo se mueven', body: '¿Están ordenadas? ¿Se tocan?' } : null,
  start: START,
  help: run.step ? 'Lleva la superlupa a otro frasco.' : 'Lleva la superlupa a cualquiera de los tres.',
  result: () => ({ title: 'Las mismas partículas', body: 'En el hielo vibran en orden, en el agua se deslizan y en el vapor vuelan separadas.' }),
}, context);

export const talkIodine = (run: IodineRun, context: Context): Talk => talkRoutine(run, {
  working: run.active === 'mechero' ? (run.extent > 0.4 ? { title: 'Aparecen cristales arriba', body: 'El vidrio está frío.' } : run.warm > 0.4 ? { title: 'Sale vapor violeta', body: 'Mira si hay líquido en el fondo.' } : { title: 'Calentando el yodo', body: 'Todavía no cambia.' })
    : run.active ? { title: 'Al vaso', body: 'Mantenlo ahí hasta completar la barra.' } : null,
  start: START,
  help: ['Llévalo hasta el vaso.', 'Ponlo encima del vaso.', 'Suelta el mechero bajo el vaso.'][run.step] ?? '',
  result: () => ({ title: 'De sólido a gas, y de vuelta', body: 'Pasar de sólido a gas se llama sublimación.' }),
}, context);

export const talkMelt = (run: MeltRun, context: Context): Talk => talkRoutine(run, {
  working: run.active === 'mechero' ? (run.melted >= 1 ? { title: 'Ya está toda líquida', body: 'Toca el cuaderno para anotar.' } : run.melted > 0.03 ? { title: 'La muestra cambia', body: 'Toca el cuaderno para anotar.' } : { title: run.strong ? 'Llama fuerte' : 'Llama suave', body: 'Toca la perilla para cambiar la llama.' })
    : run.active ? { title: 'En su lugar', body: 'Mantenlo ahí hasta completar la barra.' } : null,
  start: { title: 'Descubre qué sólido es', body: `Ponlo en el tubo, coloca el termómetro y calienta. Toca el cuaderno apenas empiece a fundirse. La perilla cambia la llama: fuerte o suave. ${howToUse(context.useHands)}` },
  help: '',
  result: () => {
    const slips = slipped(run);
    const text = `Era ${inText(ACIDS[run.sample].name)}, que se funde a ${ACIDS[run.sample].melts} °C.`;
    return run.right && !slips.length ? { title: `${context.student}, lo reconociste`, body: text }
      : { title: `${context.student}, hubo errores`, body: `${text}${slips.length ? ` Un descuido: ${list(slips)}.` : ''}` };
  },
}, context);

export const talkVacuum = (run: VacuumRun, context: Context): Talk => talkRoutine(run, {
  working: run.active === 'bomba' ? (run.boiling(run.at) ? { title: '¡Está hirviendo!', body: 'Aleja la bomba para anotar la presión.' } : { title: 'Sacando aire', body: 'Detente apenas empiece a hervir.' }) : run.active ? { title: 'Cerrando el matraz', body: 'Mantenlo ahí hasta completar la barra.' } : null,
  start: { title: 'Haz hervir agua sin fuego', body: `Tapa cada matraz y saca el aire con la bomba. Aléjala apenas empiece a hervir: esa es la presión que se anota. ${howToUse(context.useHands)}` },
  help: '',
  result: () => {
    const slips = slipped(run);
    const text = `Ubicaste ${run.hits} de 2 matraces.`;
    return run.hits === 2 && !slips.length ? { title: `${context.student}, lo hiciste bien`, body: `${text} Con menos presión, el agua hierve a menor temperatura.` }
      : { title: `${context.student}, hubo errores`, body: `${text}${slips.length ? ` Un descuido: ${list(slips)}.` : ''}` };
  },
}, context);
