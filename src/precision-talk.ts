import { inText } from './practice';
import { PRECISION_SLIPS, TRUE_G, verdictName, type VolumeRun, type WeighRun } from './precision';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

const summary = (student: string, hits: string, wrong: string[], slips: string[]) => (wrong.length || slips.length
  ? { title: `${student}, hubo errores`, body: `${hits}${wrong.length ? ` Corrige: ${list(wrong)}.` : ''}${slips.length ? ` Un descuido: ${list(slips)}.` : ''}` }
  : { title: `${student}, lo hiciste bien`, body: hits });

export function talkWeigh(run: WeighRun, context: Context): Talk {
  const tare = run.item === 'tara';
  return talkRoutine(run, {
    working: run.active ? { title: run.steady ? 'El número se detuvo' : 'El número se mueve', body: run.mode === 'avanzado' ? 'Si la quitas antes, anotas un número que no es.' : 'Espera sin quitar la pesa.' } : null,
    start: { title: 'Descubre cómo es cada balanza', body: `Pesa ${TRUE_G} g tres veces en cada una. Los puntos muestran cada medida, y la línea, el valor verdadero. ${howToUse(context.useHands)}` },
    help: tare ? (run.step === 1 ? 'Toca el botón azul «0».' : 'Lleva la pesa al plato y espera.') : run.step % 3 ? 'Aléjala y vuelve a ponerla en el plato.' : `Lleva la pesa al plato de la balanza ${run.step ? 'B' : 'A'}.`,
    result: () => {
      if (tare) return { title: 'Era un error sistemático', body: 'Sumaba 2,00 g a todo. Repetir no lo arregla; poner la balanza en cero, sí.' };
      if (run.mode === 'basico') return { title: 'Precisa no es lo mismo que exacta', body: 'Precisa: repite casi el mismo número. Exacta: ese número es el verdadero.' };
      return summary(context.student, `Reconociste ${run.hits} de 3 balanzas.`, [...run.stored].filter(([p, s]) => p !== s).map(([p]) => `la ${run.productName(p).slice(-1)} era ${inText(verdictName(p))}`), run.slips.map((s) => PRECISION_SLIPS[s].short));
    },
  }, context);
}

export function talkVolume(run: VolumeRun, context: Context): Talk {
  const pouring = run.active === run.at;
  return talkRoutine(run, {
    working: !run.active ? null : pouring ? { title: 'Vaciando en la balanza', body: 'Cada mL de agua pesa 1 g.' } : { title: 'Llenando hasta la raya', body: run.mode === 'avanzado' ? 'Suelta cuando el agua llegue a la raya naranja.' : 'Mantenlo ahí hasta completar la barra.' },
    start: { title: 'Mide 25 mL con tres recipientes', body: `Llena cada uno hasta la raya naranja y vacíalo en la balanza. La pipeta se llena con la pera. ${howToUse(context.useHands)}` },
    help: ['Acerca el agua al vaso.', 'Llévalo hasta la balanza.', 'Acerca el agua a la probeta.', 'Llévala hasta la balanza.', 'Acerca la pera a la pipeta.', 'Llévala hasta la balanza.'][run.step] ?? '',
    result: () => (run.mode === 'basico' ? { title: 'No todos miden igual de bien', body: 'El vaso solo da una idea, la probeta se acerca y la pipeta casi no se equivoca.' }
      : summary(context.student, `Ubicaste ${run.hits} de 3 recipientes según su error.`, [], run.slips.map((s) => PRECISION_SLIPS[s].short))),
  }, context);
}
