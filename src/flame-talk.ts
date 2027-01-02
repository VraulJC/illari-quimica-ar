import { FLAME_SLIPS, type FlameRun, METALS } from './flame';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

function working(run: FlameRun): Omit<Talk, 'actions'> | null {
  const { active } = run;
  if (!active) return null;
  const body = 'Mantenlo ahí hasta completar la barra.';
  if (active === 'fosforo') return { title: 'Encendiendo el mechero', body };
  if (active !== 'asa') return { title: `Cápsula en la llama ${run.air ? 'azul' : 'amarilla'}`, body };
  return run.at === 'llama' ? { title: 'Mira el color de la llama', body } : { title: run.at === 'hcl' ? 'Limpiando el asa' : 'Tomando un poco de sal', body };
}

export function talkFlame(run: FlameRun, context: Context): Talk {
  const { item, mode } = run;
  const slips = run.slips.map((s) => FLAME_SLIPS[s].short);
  const flame = 'Acércala a la punta del mechero.';
  return talkRoutine(run, {
    working: working(run),
    start: item === 'mezcla'
      ? { title: 'Una muestra esconde dos metales', body: `Prueba cada muestra en la llama azul. Si da amarillo, pon el vidrio azul y repite: el sodio tapa al potasio. Limpia el asa entre una y otra. ${howToUse(context.useHands)}` }
      : { title: 'Descubre el metal de cada muestra', body: `Enciende el mechero, toca la entrada de aire y prueba cada muestra con el asa. Límpiala en HCl entre una y otra. ${howToUse(context.useHands)}` },
    help: (item === 'aire'
      ? ['Acerca el fósforo a la punta del mechero.', flame, 'Toca el aro del mechero.', flame]
      : ['Mete la punta del asa en una de las sales.', flame, 'Mete la punta en el vaso con HCl.', 'Mete la punta del asa en la otra sal.', flame])[run.step] ?? '',
    result: () => {
      if (item === 'aire') return { title: 'La llama azul quema mejor', body: 'Con poco aire la llama es amarilla y deja hollín. Con aire suficiente es azul, más caliente y limpia.' };
      if (mode === 'basico') return { title: 'Cada metal tiene su color', body: `${run.metals.map(([m]) => `${METALS[m].metal}: ${METALS[m].seen}`).join('. ')}.` };
      const wrong = [...run.stored].filter(([p, s]) => p !== s).map(([p]) => run.productName(p));
      const real = `${run.metals.map((m, i) => `${run.sampleName(i)}: ${m.map((x) => METALS[x].metal.toLowerCase()).join(' y ')}`).join('. ')}.`;
      if (slips.length || wrong.length) return { title: `${context.student}, hubo errores`, body: `${real}${wrong.length ? ` En otro lugar: ${list(wrong)}.` : ''}${slips.length ? ` Lo alteró: ${list(slips)}.` : ''}` };
      return { title: `${context.student}, las reconociste todas`, body: real };
    },
  }, context);
}
