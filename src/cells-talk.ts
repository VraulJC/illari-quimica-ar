import { ELECTROLYSIS_SLIPS, type ElectrolysisRun, GALVANIC_SLIPS, type GalvanicRun } from './cells';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

type Text = Omit<Talk, 'actions'>;
const FREE = 'Tú decides cuánto: retíralo cuando quieras.';
const KEEP = 'Mantenlo ahí hasta completar la barra.';

function assembling(run: GalvanicRun): Text | null {
  switch (run.active) {
    case null: return null;
    case 'cuso4': return { title: 'CuSO₄ en el vaso', body: `La marca señala 100 mL. ${FREE}` };
    case 'znso4': return { title: 'ZnSO₄ en la cerámica', body: FREE };
    case 'agua': return { title: 'Agua en el CuSO₄', body: 'Diluirlo cambia un poco el voltaje. Retírala cuando quieras.' };
    case 'lija': return { title: 'Lijando las barras', body: 'Mantén la lija ahí: quita el óxido.' };
    default: return { title: 'Midiendo el voltaje', body: 'Los electrones van del zinc al cobre por el cable.' };
  }
}

export function talkGalvanic(run: GalvanicRun, context: Context): Talk {
  const slips = run.slips.map((s) => GALVANIC_SLIPS[s].short);
  const bars = 'El cobre va en el vaso azul, CuSO₄. El zinc va en el de cerámica, ZnSO₄.';
  const clips = 'Lleva la pinza roja al cobre y la negra al zinc.';
  return talkRoutine(run, {
    working: assembling(run),
    start: { title: 'Arma la pila y mide su voltaje', body: `Sirve las soluciones, limpia las barras, arma la pila y conéctala al voltímetro. ${howToUse(context.useHands)}` },
    help: [bars, bars, 'Toma el vaso de cerámica y suéltalo sobre el otro.', clips, clips, 'Toca el voltímetro.'][run.step] ?? '',
    result: () => {
      const value = run.show(run.result!);
      if (run.mode === 'basico') return { title: `Tu pila dio ${value}`, body: 'El zinc entregó electrones y el cobre los recibió. Esa corriente sirve para encender algo pequeño.' };
      const nernst = `Según Nernst eran ${run.show(run.expected)}.`;
      return slips.length
        ? { title: `${context.student}, mediste ${value}`, body: `${nernst} Lo alteró: ${list(slips)}.` }
        : { title: `${context.student}, la pila quedó bien`, body: `Mediste ${value}. ${nernst}` };
    },
  }, context);
}

function splitting(run: ElectrolysisRun): Text | null {
  const free = run.mode === 'avanzado';
  switch (run.active) {
    case null: return null;
    case 'ki': return { title: 'KI en el tubo en U', body: FREE };
    case 'fuente': return { title: 'Pasa corriente por el KI', body: free ? 'Toca la fuente para apagarla. La marca señala 7 minutos.' : 'Mira los dos lados del tubo.' };
    case 'pipeta': return run.loaded ? { title: 'Vaciando la pipeta', body: 'Mantenla ahí hasta que quede vacía.' } : { title: `Muestra del lado ${run.pole(run.limb) === 'anodo' ? 'positivo' : 'negativo'}`, body: KEEP };
    case 'fenolftaleina': return { title: 'Fenolftaleína en el tubo', body: 'Basta una gota.' };
    case 'cloroformo': return { title: 'Cloroformo en el tubo', body: 'Sus vapores dañan: se usa en la campana extractora.' };
    default: return { title: 'Agita el tubo', body: 'Mueve la bagueta de lado a lado.' };
  }
}

export function talkElectrolysis(run: ElectrolysisRun, context: Context): Talk {
  const pink = run.item === 'catodo';
  const slips = run.slips.map((s) => ELECTROLYSIS_SLIPS[s].short);
  return talkRoutine(run, {
    working: splitting(run),
    start: { title: 'Descompón el KI con corriente', body: `Llena el tubo en U, pon las barras, conéctalas y deja pasar corriente 7 minutos. Luego prueba una muestra de cada lado. ${howToUse(context.useHands)}` },
    help: [
      'Lleva las barras al tubo en U.', 'Toca la fuente.', pink ? 'Lleva la pipeta al lado del cable negro.' : 'Lleva la pipeta al lado del cable rojo.', 'Ahora lleva la pipeta al tubo de ensayo.',
      'Acerca el frasco al tubo de ensayo.', 'Mueve la bagueta dentro del tubo de ensayo.',
    ][run.step] ?? '',
    result: () => {
      if (run.mode === 'basico') {
        return pink
          ? { title: 'En el cátodo se formó OH⁻', body: 'También salió hidrógeno, que eran las burbujas. El agua ganó electrones.' }
          : { title: 'En el ánodo se formó yodo', body: 'El yoduro perdió electrones. El yodo es marrón en agua y violeta en cloroformo.' };
      }
      const sum = `Pasaron ${run.chargeText} y se formaron ${run.show(run.result!)} de I₂.`;
      return slips.length
        ? { title: `${context.student}, hubo errores`, body: `${sum} Falló esto: ${list(slips)}.` }
        : { title: `${context.student}, reconociste los dos productos`, body: sum };
    },
  }, context);
}
