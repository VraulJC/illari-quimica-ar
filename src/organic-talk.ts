import { number, percent } from './practice';
import { type AspirinRun, ORGANIC_SLIPS, type RightRun, type SlimeRun, type SoapRun, type StarchRun } from './organic';
import { type Context, howToUse, list, type Talk, talkRoutine } from './talk';

const START = { title: '', body: '' };
const KEEP = 'Mantenlo ahí hasta completar la barra.';
const working = (run: StarchRun | SlimeRun | SoapRun) => (run.active ? { title: run.doing, body: run.active === 'bagueta' ? 'Mueve la bagueta dentro del vaso.' : KEEP } : null);
/** Mientras algo avanza solo, no se pide el paso siguiente. */
const waiting = (title: string, body: string, context: Context): Talk => ({ title, body, actions: [context.finishButton()] });

export const talkStarch = (run: StarchRun, context: Context): Talk => (run.drying && run.phase === 'practica' ? waiting('La lámina se seca', 'En la realidad tarda un día o más.', context) : talkRoutine(run, {
  working: working(run),
  start: START,
  help: run.step < 3 ? 'Usa almidón, vinagre y glicerina.' : run.step === 3 ? 'Muévela dentro del vaso.' : run.step === 4 ? 'Pon el mechero debajo.' : 'Toca una lámina.',
  result: () => ({ title: 'Hiciste un plástico', body: 'Las cadenas del almidón formaron una lámina. La glicerina la hizo flexible.' }),
}, context));

export const talkSlime = (run: SlimeRun, context: Context): Talk => talkRoutine(run, {
  working: working(run),
  start: START,
  help: ['Lleva la cola al vaso.', 'Lleva el frasco al vaso.', 'Muévela dentro del vaso.', 'Llévala al vaso.'][run.step] ?? '',
  result: () => ({ title: 'De líquido a slime', body: 'El bórax unió las cadenas de la cola con uniones débiles. Por eso se estira y se vuelve a juntar.' }),
}, context);

export const talkSoap = (run: SoapRun, context: Context): Talk => (run.resting && run.phase === 'practica' ? waiting('Déjalos reposar', 'Mira cuál se separa en dos capas.', context) : talkRoutine(run, {
  working: working(run),
  start: START,
  help: ['Lleva el frasco al vaso.', 'Lleva el frasco al vaso.', 'Pon el mechero debajo.', 'Muévela dentro del vaso.', 'Lleva el vaso al tubo de la derecha.', 'Toca los tubos.'][run.step] ?? '',
  result: () => ({ title: 'Hiciste jabón', body: 'El aceite y el NaOH dieron jabón, y el jabón mantuvo juntos el agua y el aceite.' }),
}, context));

export const talkAspirin = (run: AspirinRun, context: Context): Talk => (run.on && !run.active && !run.refused && run.phase === 'practica'
  ? waiting('La mezcla se calienta', 'Toca la placa otra vez para apagarla.', context) : talkRoutine(run, {
    working: run.active ? {
      salicilico: { title: 'Agregando ácido salicílico', body: 'Aléjalo cuando quieras, entre 0,5 y 2 g.' }, anhidrido: { title: 'Agregando anhídrido', body: KEEP }, acido: { title: 'Agregando unas gotas', body: KEEP },
      hielo: { title: 'Enfriando', body: KEEP }, vaso: { title: 'Filtrando', body: KEEP }, piceta: { title: 'Lavando los cristales', body: 'Aléjala cuando quieras. Poca agua no limpia y mucha disuelve.' }, fecl: { title: 'Probando la pureza', body: KEEP }, placa: START,
    }[run.active] : null,
    start: { title: 'Prepara aspirina', body: `Junta los reactivos en el vaso y toca la placa para calentarlos. Apágala, enfría, filtra y lava los cristales. Al final, pruébalos con FeCl₃: violeta significa impura. ${howToUse(context.useHands)}` },
    help: '',
    result: () => {
      const slips = run.slips.map((s) => ORGANIC_SLIPS[s].short);
      const text = `Obtuviste ${number(run.mass ?? 0, 2)} g, un rendimiento de ${percent(run.yield ?? 0)}. Los cristales son ${run.pure ? 'puros' : 'impuros'}.`;
      return { title: `${context.student}, ${slips.length || !run.right ? 'hubo errores' : 'hiciste aspirina'}`, body: `${text}${slips.length ? ` Lo alteró: ${list(slips)}.` : run.right ? '' : ' La guardaste en otro lugar.'}` };
    },
  }, context));

export const talkRight = (run: RightRun, context: Context): Talk => talkRoutine(run, {
  working: run.active ? {
    borax: { title: 'Agregando bórax', body: 'Aléjalo cuando quieras.' }, bagueta: { title: 'Mezclando', body: 'Mueve la bagueta dentro del vaso.' }, regla: { title: 'Estirando', body: KEEP }, agua: START, sal: START, papel: START,
  }[run.active] : null,
  start: { title: 'Busca el mejor slime', body: `Cada vaso tiene 20 mL de cola. Pon una cantidad distinta de bórax en cada uno, mezcla y mide cuánto se estira. Meta: que uno pase de 30 cm. ${howToUse(context.useHands)}` },
  help: '',
  result: () => {
    const slips = run.slips.map((s) => ORGANIC_SLIPS[s].short);
    const text = `El vaso ${run.best.toUpperCase()} fue el mejor: ${number(run.length[run.best] ?? 0, 1)} cm con ${number(run.borax[run.best], 1)} mL de bórax.`;
    return { title: `${context.student}, ${slips.length || !run.right ? 'hubo errores' : 'encontraste la receta'}`, body: `${text}${slips.length ? ` Un descuido: ${list(slips)}.` : run.right ? '' : ' Algún vaso quedó en otro lugar.'}` };
  },
}, context);
