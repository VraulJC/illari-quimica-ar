import { DENSITY_SLIPS, isPiece, type LiquidRun, PIECES, SAMPLES, type SolidRun } from './density';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

type Text = Omit<Talk, 'actions'>;
const FREE = 'Tú decides cuánto: retíralo cuando quieras.';
const KEEP = 'Mantenlo ahí hasta completar la barra.';

function sizing(run: SolidRun): Text | null {
  const { active } = run;
  if (!active) return null;
  if (active === 'agua') return { title: 'Agua en la probeta', body: run.mode === 'avanzado' ? FREE : KEEP };
  if (active === 'papel') return { title: 'Secando', body: KEEP };
  const where = isPiece(active) ? run.pieces[Number(active[1])].at : null;
  const name = isPiece(active) ? PIECES[run.item][Number(active[1])].name : '';
  return { title: `${name} en la ${where}`, body: where === 'probeta' ? 'El agua sube: eso es su volumen.' : 'Espera a que el número deje de cambiar.' };
}

export function talkSolid(run: SolidRun, context: Context): Talk {
  const { item, mode } = run;
  const slips = run.slips.map((s) => DENSITY_SLIPS[s].short);
  return talkRoutine(run, {
    working: sizing(run),
    start: { title: 'Halla de qué es cada sólido', body: `Pésalos y mide su volumen: la esfera con la regla y las piedras con agua. Luego compara su densidad con las placas, en g/mL. ${howToUse(context.useHands)}` },
    help: (item === 'esferas'
      ? ['Suéltala sobre la balanza.', 'Suéltala sobre la balanza.', 'Suéltala sobre la regla.', 'Suéltala sobre la regla.']
      : ['Suéltala sobre la balanza.', 'Acerca el frasco a la probeta.', 'Suéltala sobre la probeta.'])[run.step] ?? '',
    result: () => {
      if (mode === 'basico') {
        return item === 'esferas'
          ? { title: 'Iguales por fuera, distintas por dentro', body: 'Ocupan lo mismo, pero la de acero pesa unas tres veces más que la de vidrio. Su densidad las delata.' }
          : { title: `La piedra era ${run.pieces[0].stuff}`, body: `${run.pieces[0].mass!.toFixed(1).replace('.', ',')} g ÷ ${run.pieces[0].rise!.toFixed(1).replace('.', ',')} mL = ${run.show(run.result!)}. Cada material tiene su densidad.` };
      }
      const wrong = [...run.stored].filter(([p, s]) => p !== s).map(([p]) => run.productName(p));
      const text = `La ${run.subject} dio ${run.show(run.result!)}, y su valor real es ${run.show(run.expected)}.`;
      if (slips.length || wrong.length) return { title: `${context.student}, hubo errores`, body: `${text}${slips.length ? ` Lo alteró: ${list(slips)}.` : ''}${wrong.length ? ` En otro material: ${list(wrong)}.` : ''}` };
      return { title: `${context.student}, los reconociste todos`, body: text };
    },
  }, context);
}

function pouring(run: LiquidRun): Text | null {
  const { active } = run;
  if (!active) return null;
  if (active === 'papel') return { title: 'Secando por fuera', body: KEEP };
  if (active === 'agua' || active === 'muestra') return { title: 'Llenando el picnómetro', body: 'Tiene que quedar lleno hasta arriba.' };
  return { title: `Picnómetro ${active.toUpperCase()} en la balanza`, body: 'Espera a que el número deje de cambiar.' };
}

export function talkLiquid(run: LiquidRun, context: Context): Talk {
  const slips = run.slips.map((s) => DENSITY_SLIPS[s].short);
  const { tare: a } = run.flasks.a;
  const { tare: b } = run.flasks.b;
  const fill = 'Acerca un frasco a un picnómetro.';
  const show = (n: number | null) => (n ?? 0).toFixed(2).replace('.', ',');
  return talkRoutine(run, {
    working: pouring(run),
    start: { title: 'Descubre qué líquido es la muestra', body: `Pesa los picnómetros vacíos. Llena uno con agua y otro con la muestra, y vuelve a pesarlos. Cada uno tiene 25,0 mL. ${howToUse(context.useHands)}` },
    help: [`${fill} Vacíos pesan ${show(a)} g y ${show(b)} g.`, 'Suéltalo sobre la balanza.', fill, 'Suéltalo sobre la balanza.'][run.step] ?? '',
    result: () => {
      if (run.mode === 'basico') return { title: 'El aceite es menos denso', body: `En los mismos 25 mL hay menos masa: ${run.show(run.result!)}, contra 1,00 g/mL del agua. Por eso flota.` };
      const text = `Obtuviste ${run.show(run.result!)}. Era ${SAMPLES[run.sample].name.toLowerCase()}, con ${run.show(run.expected)}.`;
      return slips.length
        ? { title: `${context.student}, hubo errores`, body: `${text} Lo alteró: ${list(slips)}.` }
        : { title: `${context.student}, mediste bien`, body: text };
    },
  }, context);
}
