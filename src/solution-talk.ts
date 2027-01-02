import { type SolubilityRun, SOLUBILITY_SLIPS } from './solubility';
import { SolutionRun, SOLUTION_SLIPS } from './solution';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

type Text = Omit<Talk, 'actions'>;

function solubilityWork(run: SolubilityRun): Text | null {
  switch (run.active) {
    case null: return null;
    case 'nitrato': return { title: `KNO₃ en el tubo ${run.probe + 1}`, body: 'Tú decides cuánto: retira el frasco cuando quieras.' };
    case 'agua': return { title: 'Agregando 1 mL a cada tubo', body: 'Mantén el frasco ahí hasta llenarlos todos.' };
    case 'mechero': return { title: 'Calentando el baño', body: 'Mira el fondo de los tubos: el sólido se va disolviendo.' };
    default: return run.crystals(run.probe) ? { title: 'Aparecieron cristales', body: 'Mantén el termómetro ahí.' } : { title: `Espera los cristales del tubo ${run.probe + 1}`, body: 'El baño se enfría poco a poco. No retires el termómetro.' };
  }
}

export function talkSolubility(run: SolubilityRun, context: Context): Talk {
  const how = howToUse(context.useHands);
  const slips = run.slips.map((s) => SOLUBILITY_SLIPS[s].short);
  return talkRoutine(run, {
    working: solubilityWork(run),
    start: { title: 'Traza la curva de solubilidad del KNO₃', body: `Pon una masa distinta en cada tubo, con 1 mL de agua. Disuelve todo con calor y mide cuándo aparecen cristales. ${how}` },
    help: [how, 'Acerca el frasco al tubo vacío.', 'El agua va a los dos tubos.', 'Suelta el mechero bajo el baño.', 'Lleva el termómetro al tubo con más KNO₃.', 'Lleva el termómetro al otro tubo.'][run.step] ?? '',
    result: () => {
      if (run.mode === 'basico') return { title: 'Más caliente, más se disuelve', body: 'El tubo con más KNO₃ cristalizó a mayor temperatura. Cada medida es un punto de la curva de solubilidad.' };
      const off = run.show(run.result!);
      return slips.length
        ? { title: `${context.student}, la curva no es confiable`, body: `Tus puntos se alejan ${off} de la curva conocida, en promedio. Lo alteró: ${list(slips)}.` }
        : { title: `${context.student}, tu curva es buena`, body: `Tus puntos se alejan solo ${off} de la curva conocida, en promedio.` };
    },
  }, context);
}

function solutionWork(run: SolutionRun): Text | null {
  const free = run.mode === 'avanzado' ? 'Tú decides cuánto: retíralo cuando quieras.' : 'Mantenlo ahí hasta completar la barra.';
  switch (run.active) {
    case null: return null;
    case 'agua': return run.intoCup ? { title: 'Agua en el vaso', body: free } : { title: 'Agua en la fiola', body: run.volume >= 90 ? 'Ahora cae despacio. Detente justo en la marca.' : free };
    case 'pipeta': return run.loaded ? { title: 'Vaciando la pipeta', body: 'Mantenla en la fiola hasta que quede vacía.' } : { title: 'Tomando HCl 2 M', body: free };
    case 'soda': return { title: 'Pesando NaOH', body: free };
    case 'bagueta': return { title: 'Agita el vaso', body: 'Mueve la bagueta de un lado a otro.' };
    case 'vaso': return { title: 'Pasando la solución a la fiola', body: 'Mantén el vaso ahí hasta que quede vacío.' };
    default: return { title: 'Mezclando', body: 'La fiola se invierte para que la solución quede pareja.' };
  }
}

const HELP = {
  dilucion: ['', 'Lleva la pipeta al vaso con HCl.', 'Ahora lleva la pipeta a la fiola.', 'Cerca de la marca cae despacio.', 'Suelta el tapón sobre la fiola.'],
  naoh: ['0,1 M × 0,1 L × 40 g/mol = 0,40 g. El vaso ya está en la balanza.', '', 'Mueve la bagueta dentro del vaso.', 'Toma el vaso y llévalo a la fiola.', 'Cerca de la marca cae despacio.', 'Suelta el tapón sobre la fiola.'],
};

export function talkSolution(run: SolutionRun, context: Context): Talk {
  const how = howToUse(context.useHands);
  const dilution = run.item === 'dilucion';
  const slips = run.slips.map((s) => SOLUTION_SLIPS[s].short);
  return talkRoutine(run, {
    working: solutionWork(run),
    start: {
      title: `Prepara 100 mL de ${run.formula} ${run.goal}`,
      body: `${dilution ? 'Tienes HCl 2 M. Calcula cuánto tomar y complétalo con agua en la fiola.' : 'Calcula cuánto NaOH pesar, disuélvelo en el vaso y complétalo con agua en la fiola.'} ${how}`,
    },
    help: HELP[run.item][run.step] || (run.step ? '' : how),
    result: () => {
      const value = run.show(run.result!);
      if (run.mode === 'basico') {
        return dilution
          ? { title: 'Preparaste HCl 1 M', body: 'Diluir reparte los mismos moles en más volumen: con el doble de volumen, la concentración baja a la mitad.', numbers: '2 M × 50 mL = 1 M × 100 mL' }
          : { title: 'Preparaste NaOH 0,1 M', body: 'Primero se disuelve en poca agua y al final se completa hasta la marca: así el volumen es exacto.', numbers: '0,40 g ÷ 40 g/mol ÷ 0,1 L = 0,1 M' };
      }
      return slips.length
        ? { title: `${context.student}, obtuviste ${value}`, body: `Se pedía ${run.goal}. Hubo errores: ${list(slips)}.` }
        : { title: `${context.student}, obtuviste ${value}`, body: `Se pedía ${run.goal}. La solución está bien preparada.` };
    },
  }, context);
}
