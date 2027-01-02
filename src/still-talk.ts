import { percent } from './practice';
import { type InkRun, type MilkRun, type StillRun, STILL_SLIPS } from './still';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

type Text = Omit<Talk, 'actions'>;
const KEEP = 'Mantenlo ahí hasta completar la barra.';
const NONE: Text = { title: '', body: '' };

export function talkInk(run: InkRun, context: Context): Talk {
  const slips = run.slips.map((s) => STILL_SLIPS[s].short);
  return talkRoutine(run, {
    working: !run.active ? null : run.active === 'plumon' ? { title: 'Marcando el punto', body: KEEP }
      : { title: 'Alcohol en el vaso', body: run.mode === 'avanzado' ? 'No debe llegar a la línea de partida, a 2,0 cm.' : KEEP },
    start: { title: 'Separa los colores de una tinta', body: `Marca un punto, pon poco alcohol y cuelga la tira. Tócala para sacarla antes de que el alcohol llegue al borde. Luego calcula el Rf de cada color. ${howToUse(context.useHands)}` },
    help: ['Acerca el plumón a la tira.', 'Acerca el frasco al vaso.', 'Toma la tira y suéltala sobre el vaso.', !run.stage ? 'Espera a que el alcohol llegue a la línea de arriba.' : 'Ahora toca la tira.'][run.step] ?? '',
    result: () => {
      if (run.mode === 'basico') return { title: 'El negro eran tres colores', body: 'El azul, el rojo y el amarillo suben distinto por el papel. Así se separan.' };
      const wrong = [...run.stored].filter(([p, s]) => p !== s).map(([p]) => run.productName(p).toLowerCase());
      const text = `El Rf del amarillo dio ${run.measured('amarillo').toFixed(2).replace('.', ',')}.`;
      return slips.length || wrong.length
        ? { title: `${context.student}, hubo errores`, body: `${text}${slips.length ? ` Lo alteró: ${list(slips)}.` : ''}${wrong.length ? ` En otro lugar: ${list(wrong)}.` : ''}` }
        : { title: `${context.student}, los separaste bien`, body: text };
    },
  }, context);
}

export function talkMilk(run: MilkRun, context: Context): Talk {
  return talkRoutine(run, {
    working: !run.active ? null : { title: run.active === 'vinagre' ? 'Vinagre en la leche' : run.active === 'bagueta' ? 'Mezclando' : 'Filtrando', body: run.active === 'bagueta' ? 'Mueve la bagueta dentro del vaso.' : KEEP },
    start: NONE,
    help: ['Acerca el frasco al vaso.', 'Mueve la bagueta dentro del vaso.', 'Lleva el vaso hacia el embudo.'][run.step] ?? '',
    result: () => ({ title: 'La leche era una mezcla', body: 'El vinagre juntó las proteínas en grumos. El papel los retuvo y dejó pasar el suero.' }),
  }, context);
}

export function talkStill(run: StillRun, context: Context): Talk {
  const slips = run.slips.map((s) => STILL_SLIPS[s].short);
  const advanced = run.mode === 'avanzado';
  return talkRoutine(run, {
    working: run.active !== 'mechero' ? null : run.heat < 1 ? { title: 'Calentando el balón', body: 'Todavía no hierve. Mira el termómetro.' }
      : !run.beads ? { title: 'El líquido salta', body: 'Sin perlas, parte de la mezcla pasa sin evaporarse.' }
        : !run.cold ? { title: 'Se escapa vapor', body: 'El tubo no está frío: parte del vapor se pierde.' }
          : { title: 'El vapor se enfría y gotea', body: advanced ? 'Toma el mechero y devuélvelo al estante cuando quieras parar.' : 'El destilado cae en la probeta.' },
    start: { title: 'Recupera el alcohol de una mezcla', body: `Hay 60 mL con 40 % de alcohol. Prepara el equipo, calienta y vigila la temperatura: cuando sube mucho, ya casi sale solo agua. Devuelve el mechero para parar. ${howToUse(context.useHands)}` },
    help: ['Suéltalas sobre el balón.', 'Toca la llave azul.', 'Suéltalo bajo el balón.'][run.step] ?? '',
    result: () => {
      if (!advanced) return { title: 'Separaste alcohol del agua', body: `El destilado tiene ${percent(run.purity)} de alcohol, y la mezcla tenía 40 %. El colorante se quedó en el balón.` };
      const text = `El destilado tiene ${percent(run.purity)} de alcohol. La mezcla tenía 40 %.`;
      return slips.length ? { title: `${context.student}, hubo errores`, body: `${text} Lo alteró: ${list(slips)}.` } : { title: `${context.student}, destilaste bien`, body: text };
    },
  }, context);
}
