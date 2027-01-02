import { GRAHAM_SLIPS, GrahamRun, grahamToolName } from './graham';
import { MOLAR_SLIPS, type MolarRun } from './molar';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

type Text = Omit<Talk, 'actions'>;

function molarWork({ active }: MolarRun): Text | null {
  switch (active) {
    case null: return null;
    case 'acido': return { title: 'Agregando HCl', body: 'Tú decides cuánto: retira el frasco cuando quieras.' };
    case 'agua': return { title: 'Llenando la bureta', body: 'Sigue hasta arriba: el aire que quede también ocupa lugar.' };
    case 'magnesio': return { title: 'Cortando la cinta de Mg', body: 'Tú decides cuánto: retírala cuando tenga el largo que quieras.' };
    case 'bureta': return { title: 'Bureta invertida', body: 'El ácido baja hasta el magnesio y el gas empuja el agua.' };
    case 'barometro': return { title: 'Midiendo el aire', body: 'Mantén el barómetro sobre la mesa.' };
    default: return { title: 'Midiendo el gas', body: 'Mantén la regla junto a la bureta.' };
  }
}

function grahamWork({ active, probe, mode }: GrahamRun): Text | null {
  switch (active) {
    case null: return null;
    case 'amoniaco': case 'acido': return { title: `Mojando un algodón con ${grahamToolName(active)}`, body: 'Tú decides cuántas gotas: retira el frasco cuando quieras.' };
    case 'papel': return { title: 'Secando el tubo', body: 'Mantén el papel ahí hasta que no queden gotas.' };
    case 'algodon': return { title: 'Los gases avanzan', body: 'El color es solo una ayuda: los dos gases son invisibles.' };
    default: return { title: mode === 'basico' ? 'Midiendo las distancias' : `Midiendo el lado del ${grahamToolName(probe)}`, body: 'Mantén la regla junto al tubo.' };
  }
}

/** Resultado de avanzado: el valor obtenido contra el conocido. */
function verdict(run: MolarRun | GrahamRun, slips: string[], student: string, cause: string): Text {
  const [value, expected] = [run.show(run.result!), run.show(run.expected)];
  return slips.length
    ? { title: `${student}, el resultado no es confiable`, body: `Salió ${value}, y el valor esperado es ${expected}. Lo alteró: ${list(slips)}.` }
    : { title: `${student}, obtuviste ${value}`, body: `El valor esperado es ${expected}. ${cause}` };
}

export function talkLaw(run: MolarRun | GrahamRun, context: Context): Talk {
  const how = howToUse(context.useHands);
  if (run instanceof GrahamRun) {
    return talkRoutine(run, {
      working: grahamWork(run),
      start: { title: 'Compara la velocidad del NH₃ y del HCl', body: `Prepara el tubo y los algodones, y mide hasta dónde llega cada gas. ${how}` },
      help: ['El NH₃ va al algodón de la izquierda y el HCl, al de la derecha.', '', 'Toma el algodón de la izquierda y llévalo al tubo: el otro se mueve igual.', 'Lleva la regla al tubo.'][run.step] ?? '',
      result: () => (run.mode === 'basico'
        ? { title: 'El gas más liviano llegó más lejos', body: 'Es la ley de Graham: a igual temperatura, cuanto menor es la masa molar, más rápido se difunde un gas.', numbers: 'NH₃ + HCl → NH₄Cl' }
        : verdict(run, run.slips.map((s) => GRAHAM_SLIPS[s].short), context.student, 'La diferencia viene de que los gases avanzan chocando con el aire del tubo.')),
    }, context);
  }
  return talkRoutine(run, {
    working: molarWork(run),
    start: { title: 'Mide el volumen de un mol de H₂', body: `Prepara la bureta con HCl, agua y magnesio, e inviértela en el vaso. También necesitas los datos del aire. ${how}` },
    help: [how, '', 'El magnesio ya viene con su corcho.', 'Toma la bureta y llévala al vaso con agua.', 'Lleva la regla a la bureta.'][run.step] ?? '',
    result: () => (run.mode === 'basico'
      ? { title: `Obtuviste ${String(run.volume).replace('.', ',')} mL de H₂`, body: 'El volumen de un gas depende de cuántas moléculas hay, no de qué gas es: un mol ocupa 22,4 L a 0 °C y 1 atm.', numbers: 'Mg + 2 HCl → MgCl₂ + H₂' }
      : verdict(run, run.slips.map((s) => MOLAR_SLIPS[s].short), context.student, 'La diferencia viene de gas que se pierde o se disuelve y de medir con un solo decimal.')),
  }, context);
}
