import { number } from './practice';
import { CASES, type ClipRun, type FormulaRun, type MolarRun, MOLE_SLIPS } from './mole';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

const START = { title: '', body: '' };

export const talkClips = (run: ClipRun, context: Context): Talk => talkRoutine(run, {
  working: run.active ? { title: 'Pesando', body: 'Mantenlos ahí hasta completar la barra.' } : null,
  start: START,
  help: 'Llévalos al plato de la balanza.',
  result: () => ({ title: 'Contaste sin contar', body: `Había ${run.count} clips. Con los átomos se hace lo mismo: se pesan y se calcula cuántos hay.` }),
}, context);

export const talkMolar = (run: MolarRun, context: Context): Talk => talkRoutine(run, {
  working: run.active ? { title: 'Hasta llegar a 1 mol', body: 'La balanza ya descuenta el vaso.' } : null,
  start: START,
  help: run.step ? 'Lleva otro frasco a su vaso.' : 'Lleva un frasco al vaso con su nombre.',
  result: () => ({ title: 'Igual cantidad, distinta masa', body: 'En los tres vasos hay 6,02 × 10²³ partículas: 1 mol.' }),
}, context);

export function talkFormula(run: FormulaRun, context: Context): Talk {
  const oxide = run.item === 'oxido';
  const { pot, the } = CASES[run.item];
  const name = pot.toLowerCase();
  return talkRoutine(run, {
    working: run.active === 'mechero' ? (run.reacting ? (oxide ? { title: run.lid ? 'El magnesio arde' : 'Sale humo blanco', body: run.lid ? 'Espera a que deje de brillar.' : 'Ese humo es parte del producto.' } : { title: 'Sale vapor de agua', body: 'El color cambia poco a poco.' })
      : run.extent >= 1 ? (run.spoiled > 0.15 && !oxide ? { title: 'El sólido se oscurece', body: 'Devuelve el mechero a su estante.' } : { title: 'Ya no cambia', body: 'Devuelve el mechero a su estante.' }) : { title: `Calentando ${the}`, body: 'Todavía no cambia.' })
      : run.active ? { title: 'Agregando la muestra', body: 'Aléjala cuando tengas la cantidad que quieras, entre 0,5 y 2 g.' } : null,
    start: {
      title: oxide ? 'Descubre la fórmula del óxido' : 'Descubre cuánta agua esconde',
      body: `Anota ${the} sin nada y con la muestra. Llévalo al trípode, caliéntalo y vuelve a pesarlo. Toca ${the} para cambiarlo de sitio, el cuaderno para anotar${oxide ? ' y la tapa para ponerla o quitarla' : ''}. ${howToUse(context.useHands)}`.replace(/Llévalo|caliéntalo|pesarlo|cambiarlo/g, (w) => (oxide ? w : `${w.slice(0, -1)}a`)),
    },
    help: '',
    result: () => {
      const slips = run.slips.map((s) => MOLE_SLIPS[s].short);
      const text = `Según tus masas hay ${number(run.ratio ?? 0, 2)} ${oxide ? 'O por cada Mg' : 'H₂O por cada CuSO₄'}. La fórmula es ${CASES[run.item].slots.bien}.`;
      return slips.length || !run.right ? { title: `${context.student}, hubo errores`, body: `${text}${slips.length ? ` Lo alteró: ${list(slips)}.` : ` Guardaste ${the === 'el crisol' ? 'el' : 'la'} ${name} en otra.`}` }
        : { title: `${context.student}, la descubriste`, body: text };
    },
  }, context);
}
