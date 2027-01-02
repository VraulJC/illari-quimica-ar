import { type HydrolysisRun, HYDROLYSIS_SLIPS, SALTS } from './hydrolysis';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';
import { TITRATION_SLIPS, type TitrationRun } from './titration';

type Text = Omit<Talk, 'actions'>;

function titrating(run: TitrationRun): Text | null {
  const free = run.mode === 'avanzado' ? 'Tú decides cuánto: retíralo cuando quieras.' : 'Mantenlo ahí hasta completar la barra.';
  switch (run.active) {
    case null: return null;
    case 'pipeta': return run.loaded ? { title: 'Vaciando la pipeta', body: 'Mantenla ahí hasta que quede vacía.' } : { title: `Tomando ${run.toFlask ? 'vinagre' : run.sampleName}`, body: free };
    case 'agua': return run.intoFlask ? { title: 'Agua en la fiola', body: run.volume >= 45 ? 'Ahora cae despacio. Detente justo en la marca.' : free } : { title: 'Agua en el matraz', body: free };
    case 'soda': return { title: 'NaOH en la bureta', body: run.mode === 'avanzado' ? 'Un chorro corto la enjuaga; uno largo la llena.' : free };
    case 'indicador': return { title: 'Fenolftaleína en el matraz', body: 'Mantén el frasco ahí: son tres gotas.' };
    default:
      if (run.pink) return { title: '¡Rosa! Suelta la llave', body: 'El color se quedó: el ácido ya se acabó.' };
      if (run.near) return { title: 'Falta poco: gota a gota', body: 'El rosa aparece y se va. Acerca la mano a la llave para cerrarla un poco.' };
      return { title: 'Cae NaOH en el matraz', body: 'Jala hacia la derecha para abrir más la llave. Suelta para cerrarla.' };
  }
}

const TAP = 'Toma la llave de la bureta. Hacia la derecha se abre más; suelta para cerrar.';
const STEPS = {
  hcl: ['Lleva la pipeta al vaso con HCl.', 'Ahora lleva la pipeta al matraz.', 'Acerca el frasco al matraz.', TAP],
  vinagre: ['Lleva el NaOH a la bureta.', 'Lleva el NaOH a la bureta otra vez.', 'Acerca el frasco al matraz.', TAP],
};

export function talkTitration(run: TitrationRun, context: Context): Talk {
  const how = howToUse(context.useHands);
  const hcl = run.item === 'hcl';
  const slips = run.slips.map((s) => TITRATION_SLIPS[s].short);
  return talkRoutine(run, {
    working: titrating(run),
    start: hcl
      ? { title: 'Halla la concentración del HCl', body: `Mide una muestra con la pipeta, prepara la bureta con NaOH 0,05 M y neutraliza hasta el primer rosa. ${how}` }
      : { title: 'Halla cuánto ácido tiene el vinagre', body: `Diluye vinagre en la fiola de 50 mL, pasa una muestra al matraz y neutraliza con NaOH 0,1 M hasta el primer rosa. ${how}` },
    help: `${STEPS[run.item][run.step] ?? ''}`,
    result: () => {
      if (run.mode === 'basico') {
        return hcl
          ? { title: 'El HCl era 0,1 M', body: 'Los moles de NaOH que cayeron son iguales a los de HCl que había.', numbers: `0,05 M × 20 mL = 0,1 M × 10 mL` }
          : { title: 'El vinagre tiene 5 % de ácido', body: 'Se diluyó 10 veces, y 10 mL gastaron unos 8,3 mL de NaOH 0,1 M. Con eso se calcula cuánto ácido acético tenía.' };
      }
      const [value, expected] = [run.show(run.result!), run.show(run.expected)];
      const what = hcl ? 'de HCl' : 'de ácido acético';
      return slips.length
        ? { title: `${context.student}, obtuviste ${value}`, body: `El valor real era ${expected} ${what}. Lo alteró: ${list(slips)}.` }
        : { title: `${context.student}, valoraste bien`, body: `Obtuviste ${value} ${what}, y el valor real era ${expected}.` };
    },
  }, context);
}

function measuring(run: HydrolysisRun): Text | null {
  const free = run.mode === 'avanzado' ? 'Tú decides cuánto: retíralo cuando quieras.' : 'Mantenlo ahí hasta completar la barra.';
  const salts = run.item === 'sales';
  switch (run.active) {
    case null: return null;
    case 'phmetro': return { title: `Midiendo ${salts ? SALTS[run.probe].formula : 'NaCH₃COO'}`, body: run.mode === 'avanzado' ? 'Espera a que el número deje de cambiar y retíralo.' : run.enough ? 'El número ya no cambia. Retira el pHmetro.' : 'El número todavía cambia.' };
    case 'papel': return { title: 'Secando el pHmetro', body: 'Mantén el papel ahí.' };
    case 'acetato': return { title: 'Pesando acetato de sodio', body: 'La marca señala 1,4 g. Retira el frasco cuando quieras.' };
    case 'agua': return salts ? { title: 'Enjuagando el pHmetro', body: 'El agua se lleva los restos.' } : run.intoCup ? { title: 'Agua en el vaso', body: free } : { title: 'Agua en la fiola', body: run.volume >= 90 ? 'Ahora cae despacio. Detente justo en la marca.' : free };
    case 'bagueta': return { title: 'Agita el vaso', body: 'Mueve la bagueta de un lado a otro.' };
    case 'vaso': return { title: 'Pasando la solución a la fiola', body: 'El vaso se enjuaga con un poco de agua, que también va a la fiola.' };
    case 'tapon': return { title: 'Mezclando', body: 'La fiola se invierte para que la solución quede pareja.' };
    default: return { title: 'Sirviendo en el vaso', body: 'Mantén la fiola ahí.' };
  }
}

const CLEAN = ['Lleva el agua al pHmetro.', 'Lleva el papel al pHmetro.', 'Lleva el pHmetro a otro vaso.'];
const HELP = {
  sales: ['Lleva el pHmetro al vaso que quieras.', ...CLEAN, ...CLEAN],
  hidrolisis: ['Ya hay 1,40 g disueltos. Lleva el vaso a la fiola.', 'Cerca de la marca cae despacio.', 'Suelta el tapón sobre la fiola.', 'Toma la fiola y llévala al vaso.', 'Lleva el pHmetro al vaso.'],
};

export function talkHydrolysis(run: HydrolysisRun, context: Context): Talk {
  const how = howToUse(context.useHands);
  const salts = run.item === 'sales';
  const slips = run.slips.map((s) => HYDROLYSIS_SLIPS[s].short);
  return talkRoutine(run, {
    working: measuring(run),
    start: salts
      ? { title: 'Mide el pH de tres sales', body: 'Las tres soluciones son 0,1 M. Lleva el pHmetro a cada vaso, y cuida que llegue limpio y seco.' }
      : { title: 'Halla Kh del acetato de sodio', body: `Pesa cerca de 1,4 g, prepara 100 mL de solución, sirve un poco en el vaso y mide su pH. ${how}` },
    help: HELP[run.item][run.step] ?? '',
    result: () => {
      if (run.mode === 'basico') {
        return salts
          ? { title: 'Una sal también cambia el pH', body: 'El acetato dio básico; el sulfato de cobre, ácido; y el cloruro de sodio, neutro. Depende de si sus iones reaccionan con el agua.' }
          : { title: 'El acetato es básico', body: 'Una parte muy pequeña reaccionó con el agua y dejó OH⁻. Eso es la hidrólisis.' };
      }
      const value = run.show(run.result!);
      if (salts) {
        return slips.length
          ? { title: `${context.student}, hay lecturas desviadas`, body: `Se alejan ${value} del pH real, en promedio. Lo alteró: ${list(slips)}.` }
          : { title: `${context.student}, mediste bien`, body: `Tus lecturas se alejan solo ${value} del pH real, en promedio.` };
      }
      return slips.length
        ? { title: `${context.student}, Kh = ${value}`, body: `El valor conocido es ${run.show(run.expected)}. Hubo errores: ${list(slips)}.` }
        : { title: `${context.student}, Kh = ${value}`, body: `El valor conocido es ${run.show(run.expected)}. Un cambio de 0,02 en el pH ya mueve Kh un 10 %.` };
    },
  }, context);
}
