import { type KineticsRun, KINETICS_SLIPS, kineticsToolName } from './kinetics';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

type Text = Omit<Talk, 'actions'>;

function working(run: KineticsRun): Text | null {
  const { active } = run;
  if (!active) return null;
  if (run.isDrop(active)) return { title: `Una gota de ${kineticsToolName(active)} en A${run.probe + 1}`, body: 'Mantén el frasco sobre el tubo.' };
  switch (active) {
    case 'persulfato': return { title: 'Sirviendo los tubos A', body: 'Cada ensayo recibe la cantidad que le toca.' };
    case 'yoduro': return { title: 'Sirviendo KI en los tubos B', body: 'Cada ensayo recibe la cantidad que le toca.' };
    case 'agua': return { title: 'Igualando los volúmenes', body: 'El agua completa cada mezcla hasta 10 mL.' };
    case 'bagueta': return { title: 'Agita la mezcla', body: 'Mueve la bagueta de un lado a otro.' };
    case 'bano': return { title: 'Colocando el baño', body: 'Rodea el segundo par de tubos.' };
    default: return { title: 'Juntando los dos líquidos', body: 'Ten listo el cronómetro.' };
  }
}

/** Los pasos de básico que se repiten para cada mezcla. */
const MEASURE = ['Toma un tubo A y llévalo sobre el B que tiene al lado.', 'Toca el cronómetro.', 'Mira el tubo B y toca el cronómetro otra vez.'];
const FIRST = {
  concentracion: [''],
  temperatura: ['', 'Suelta el baño sobre la mesa.'],
  catalizador: ['Acerca el frasco a un tubo A.', 'Acerca el agua al tubo A que falta.'],
};

const START = {
  concentracion: { title: 'Halla el orden de la reacción y su k', body: 'Son tres ensayos. Sirve los tubos, mezcla cada par, agita y mide cuánto tarda el azul.' },
  temperatura: { title: 'Mide cuánto acelera el calor', body: 'Compara la misma mezcla a 25 °C y a 45 °C. Sirve los tubos, calienta el segundo par y mide cuánto tarda el azul.' },
  catalizador: { title: 'Descubre cuál gota es un catalizador', body: 'Sirve los tubos y pon en cada tubo A una gota distinta: cobre, plata o agua. Mide cuánto tarda el azul.' },
};

const BASIC = {
  concentracion: { title: 'Más concentrada, más rápida', body: 'Con más partículas en el mismo volumen hay más choques, y la reacción avanza más rápido.' },
  temperatura: { title: 'Más caliente, más rápida', body: 'Con calor las partículas chocan más seguido y con más energía.' },
  catalizador: { title: 'El cobre es un catalizador', body: 'Acelera la reacción sin gastarse. La gota de agua sirvió para comparar.' },
};

export function talkKinetics(run: KineticsRun, context: Context): Talk {
  const how = howToUse(context.useHands);
  const slips = run.slips.map((s) => KINETICS_SLIPS[s].short);
  const first = FIRST[run.item];
  const waiting = run.trials.some((t) => t.time !== null && t.blue < 1);
  const talk = talkRoutine(run, {
    working: working(run),
    start: { ...START[run.item], body: `${START[run.item].body} ${how} El cronómetro se toca para iniciar y para detener.` },
    help: (run.step < first.length ? first[run.step] : MEASURE[(run.step - first.length) % 3]) || how,
    result: () => {
      const numbers = run.trials.map((t, i) => `${run.label(i)}: ${String(t.time?.toFixed(1)).replace('.', ',')} s`).join('. ');
      if (run.mode === 'basico') return { ...BASIC[run.item], numbers };
      const [value, expected] = [run.show(run.result!), run.show(run.expected)];
      const what = run.item === 'concentracion' ? 'k' : run.item === 'temperatura' ? 'La mezcla caliente fue' : 'Con cobre fue';
      const obtained = run.item === 'concentracion' ? `k = ${value}` : `${what} ${value} más rápida`;
      return slips.length
        ? { title: `${context.student}, el resultado no es confiable`, body: `${obtained}. Se esperaba ${expected}. Lo alteró: ${list(slips)}.` }
        : { title: `${context.student}, mediste bien`, body: `${obtained}. Se esperaba ${expected}. La diferencia viene de tu tiempo de reacción con el cronómetro.` };
    },
  }, context);
  return waiting && run.phase === 'practica' && !run.active && !run.refused ? { ...talk, title: 'Espera a que cambie de color' } : talk;
}
