import { type BottleRun, MASS_SLIPS, type WoolRun } from './mass';
import { grams } from './practice';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

const KEEP = 'Mantenlo ahí hasta completar la barra.';

export function talkBottle(run: BottleRun, context: Context): Talk {
  const { active, item, mode } = run;
  const slips = run.slips.map((s) => MASS_SLIPS[s].short);
  const note = 'Toca el cuaderno para anotar lo que marca la balanza.';
  const tilt = 'Toma la botella y levántala.';
  return talkRoutine(run, {
    working: !active ? null : active === 'botella'
      ? { title: 'Mezclando sin sacar nada', body: 'Mantenla levantada hasta completar la barra.' }
      : { title: active === 'agua' ? 'Agua en la botella' : 'CaCO₃ en la botella', body: mode === 'avanzado' ? 'Tú decides cuánto: retíralo cuando quieras.' : KEEP },
    start: { title: 'Comprueba si la masa cambia', body: `Pesa la botella antes de mezclar, después con la tapa puesta, y otra vez al quitarla. Toca el cuaderno para anotar y la tapa para abrir. ${howToUse(context.useHands)}` },
    help: (item === 'azucar' ? ['Acerca el frasco a la botella.', 'Suéltalo sobre la botella.', note, tilt, note]
      : ['Acerca el frasco a la botella.', 'Suéltalo sobre la botella.', ...(item === 'cerrado' ? ['Suéltala sobre la botella.'] : []), note, tilt, `Cuando no salgan burbujas, ${note[0].toLowerCase()}${note.slice(1)}`])[run.step] ?? '',
    result: () => {
      if (item === 'azucar') return { title: 'El azúcar no desapareció', body: `Antes y después, la balanza marcó ${grams(run.after!)}. El azúcar sigue ahí, disuelta.` };
      if (item === 'abierto') return { title: 'Lo que falta está en el aire', body: `La masa bajó ${grams(run.result!)}. Es el CO₂ que salió de la botella.` };
      if (item === 'cerrado') return { title: 'La masa no cambió', body: `Antes y después, la balanza marcó ${grams(run.closed!)}. Se formó un gas, pero no pudo salir.` };
      const text = `Salieron ${grams(run.result!)} de CO₂. Según los cálculos debían ser ${grams(run.expected)}.`;
      return slips.length
        ? { title: `${context.student}, hubo errores`, body: `${text} Lo alteró: ${list(slips)}.` }
        : { title: `${context.student}, lo comprobaste`, body: `Cerrada, la masa no cambió. ${text}` };
    },
  }, context);
}

export function talkWool(run: WoolRun, context: Context): Talk {
  const slips = run.slips.map((s) => MASS_SLIPS[s].short);
  return talkRoutine(run, {
    working: !run.active ? null : { title: run.active === 'pinza' ? 'Separando la lana' : 'Encendiendo la lana', body: KEEP },
    start: { title: 'Quema lana de acero', body: `Pésala antes y después de arder. Toca el cuaderno para anotar lo que marca la balanza. ${howToUse(context.useHands)}` },
    help: '',
    result: () => {
      const text = `La masa subió ${grams(run.result!)}: es oxígeno que salió del aire y se unió al hierro.`;
      return slips.length
        ? { title: `${context.student}, hubo errores`, body: `${text} Lo alteró: ${list(slips)}.` }
        : { title: `${context.student}, mediste bien`, body: text };
    },
  }, context);
}
