import { MATERIALS, MODE_NAMES, QUESTION, type Mode, Sorting } from './materials';
import { FAULTS, percent, Mixture, TOOLS, toolName, type Composition, EXERCISES, type ProductId, type ToolId } from './mixture';
import { GAS_SLIPS, GASES, GasRun, gasToolName } from './gas';
import { grams, mmol, number, type Practice as Exercise, percent as portion, type Routine, summary } from './practice';
import { Basics, Gases, Precipitations, type Series } from './basics';
import { instrumentName, Precipitation, REACTIONS, REAGENTS, SLIPS, type InstrumentId, type OutcomeId } from './precipitation';
import { BAD, formatDate, formatDuration, GOOD, GREY, plural, Sheet, type Cell } from './sheet';

type Practice = Sorting | Mixture | Basics | Precipitation | Precipitations | GasRun | Gases;

const BLANK = '______________________________';

function opening(sheet: Sheet, practice: Pick<Exercise, 'mode' | 'complete' | 'duration'>, student: string, date: Date, unfinished: string): void {
  sheet.facts([
    ['Estudiante', sheet.clean(student) || BLANK],
    ['Fecha', formatDate(date)],
    ['Duración', formatDuration(practice.duration)],
    ['Nivel', `${MODE_NAMES[practice.mode]}. ${practice.complete ? 'Práctica completa' : `Práctica incompleta: ${unfinished}`}`],
  ]);
}

async function sortingReport(sorting: Sorting, student: string, date: Date, logo?: Uint8Array): Promise<Uint8Array> {
  const sheet = await Sheet.create('Materiales de laboratorio', logo);
  const advanced = sorting.mode === 'avanzado';
  const tries = sorting.wrongOptions.length + 1;
  opening(sheet, sorting, student, date, `colocó ${sorting.placed.size} de ${MATERIALS.length} materiales`);
  sheet.figures([
    [`${sorting.hits} de ${MATERIALS.length}`, advanced ? 'aciertos' : 'aciertos al primer intento'],
    [String(sorting.totalMisses), sorting.totalMisses === 1 ? 'error al ubicar' : 'errores al ubicar'],
    [!sorting.complete ? 'Sin resolver' : tries === 1 ? 'Correcta' : advanced ? 'Incorrecta' : `${tries} intentos`, 'pregunta final'],
  ]);

  sheet.heading('Detalle por material');
  sheet.table([160, 150, 197], ['Material', 'Resultado', advanced ? 'Se dejó en' : 'Se confundió con'], MATERIALS.map(({ id, name }) => {
    const wrong = sorting.confusions(id);
    const counts = new Map<string, number>();
    for (const m of wrong) counts.set(m.name, (counts.get(m.name) ?? 0) + 1);
    const placed = sorting.placed.has(id);
    const errors = plural(wrong.length, 'error', 'errores');
    const result = placed ? (wrong.length ? (advanced ? 'Error' : errors) : 'Acierto') : (wrong.length ? `${errors}, sin ubicar` : 'Sin ubicar');
    return [
      { text: name, bold: true },
      { text: result, bold: true, color: wrong.length ? BAD : placed ? GOOD : GREY },
      { text: [...counts].map(([n, times]) => (times > 1 ? `${n} (${times} veces)` : n)).join(', ') },
    ];
  }));

  const answer = QUESTION.options.find((o) => o.correct)!;
  sheet.heading('Pregunta final', 70);
  sheet.text(QUESTION.question);
  if (sorting.wrongOptions.length) {
    const label = sorting.wrongOptions.length > 1 ? 'Respuestas incorrectas' : 'Respuesta incorrecta';
    sheet.text(`${label}: ${sorting.wrongOptions.map((o) => o.text).join(', ')}`, { bold: true, color: BAD });
  }
  // Sin resolver no se revela la respuesta: el estudiante puede repetir la práctica.
  sheet.text(sorting.complete ? `Respuesta correcta: ${answer.text}. ${answer.feedback}` : 'Sin resolver.', {}, 0);

  if (sorting.missed.length) {
    sheet.heading('Para repasar');
    for (const m of sorting.missed) sheet.note(m.name, `${m.look[0].toUpperCase()}${m.look.slice(1)}. ${m.use}`);
  }
  return sheet.save();
}

const wrongAt = (mix: Mixture, i: number) => mix.wrong.filter((w) => w.step === i).map((w) => toolName(w.tool)).join(', ');

function calculations(sheet: Sheet, mix: Exercise): void {
  for (const c of mix.calculations) {
    const mistakes = c.wrong.length ? ` Respondió mal: ${c.wrong.map((o) => o.text).join(' y ')}.` : '';
    sheet.note(c.question, c.done ? `${c.method}.${mistakes}` : `Sin resolver.${mistakes}`);
  }
}

/** Un ejercicio corto, visto desde el reporte. */
interface Run extends Exercise {
  goals: string[];
  used: unknown[];
  wrong: { step: number; tool: string }[];
  misstored: { product: string }[];
  allStored: boolean;
}
interface SeriesPage<R> {
  title: string;
  many: string;
  items: { id: string; name: string; steps: number }[];
  /** Preguntas de un ejercicio que aún no llegó a ellas. */
  questions?: number;
  tool(run: R, id: string): string;
  product(run: R, id: string): string;
}

/** Básico: cada ejercicio con sus pasos y su pregunta. */
async function seriesReport<Id extends string, R extends Run>(
  series: Series<Id, R>, { title, many, items, questions = 1, tool, product }: SeriesPage<R>, student: string, date: Date, logo?: Uint8Array,
): Promise<Uint8Array> {
  const sheet = await Sheet.create(title, logo);
  opening(sheet, series, student, date, `terminó ${series.done} de ${items.length} ${many}`);
  const runs = [...series.runs.values()];
  const rows = (run: R) => run.goals.map((goal, i) => {
    const storing = i === run.goals.length - 1;
    const wrong = run.wrong.filter((w) => w.step === i).map((w) => tool(run, w.tool));
    const chosen = storing ? run.misstored.map((m) => product(run, m.product).toLowerCase()) : wrong;
    return { goal, misses: chosen.length, done: storing ? run.allStored : i < run.used.length, chosen: [...new Set(chosen)].join(', ') };
  });
  const sum = (count: (run: R) => number) => runs.reduce((n, run) => n + count(run), 0);
  const mistakes = sum((run) => run.wrong.length + run.misstored.length);
  sheet.figures([
    [`${sum((run) => rows(run).filter((row) => row.done && !row.misses).length)} de ${items.reduce((n, e) => n + e.steps, 0)}`, 'pasos al primer intento'],
    [`${sum((run) => run.rightCalculations)} de ${items.reduce((n, { id }) => n + (series.runs.get(id as Id)?.calculations.length || questions), 0)}`, 'preguntas al primer intento'],
    [String(mistakes), mistakes === 1 ? 'elección equivocada' : 'elecciones equivocadas'],
  ]);
  for (const { id, name } of items) {
    const run = series.runs.get(id as Id);
    // El ejercicio entero va en la misma página.
    sheet.heading(name, run ? 190 : 90);
    if (!run) { sheet.text('Sin hacer.', { color: GREY }); continue; }
    sheet.table([265, 92, 150], ['Paso', 'Resultado', 'Eligió por error'], rows(run).map(({ goal, misses, done, chosen }, i): Cell[] => [
      { text: `${i + 1}. ${goal}` },
      { text: misses ? plural(misses, 'error', 'errores') : done ? 'Acierto' : 'Sin hacer', bold: true, color: misses ? BAD : done ? GOOD : GREY },
      { text: chosen },
    ]));
    sheet.gap(8);
    calculations(sheet, run);
  }
  return sheet.save();
}

const basicsReport = (basics: Basics, ...rest: [string, Date, Uint8Array?]) => seriesReport(basics, {
  title: 'Separación de mezclas',
  many: 'separaciones',
  items: EXERCISES.map(({ id, name, steps }) => ({ id, name, steps: steps.length + 1 })),
  tool: (_, id) => toolName(id as ToolId),
  product: (run, id) => run.productName(id as ProductId),
}, ...rest);

const precipitationsReport = (series: Precipitations, ...rest: [string, Date, Uint8Array?]) => seriesReport(series, {
  title: 'Precipitación',
  many: 'reacciones',
  questions: 2,
  items: REACTIONS.map(({ id, name, solid }) => ({ id, name: `${name}: ${solid}`, steps: 4 })),
  tool: (_, id) => instrumentName(id as InstrumentId),
  product: (run, id) => run.productName(id as OutcomeId),
}, ...rest);

const gasesReport = (series: Gases, ...rest: [string, Date, Uint8Array?]) => seriesReport(series, {
  title: 'Obtención de gases',
  many: 'reacciones',
  questions: 2,
  items: GASES.map(({ id, name, gas }) => ({ id, name: `${name}: ${gas}`, steps: 5 })),
  tool: (_, id) => gasToolName(id as Parameters<typeof gasToolName>[0]),
  product: (run, id) => run.productName(id as 'gas'),
}, ...rest);

interface RoutinePage<T> {
  title: string;
  equation: string;
  /** Rendimiento de 0 a 1, o null si no se llegó a pesar. */
  yielded: number | null;
  measures: { name: string; value: string; bad?: boolean }[];
  tool(id: T): string;
  /** Errores que alteraron el resultado. */
  slips: string[];
}

/** Avanzado: el experimento completo, con su rendimiento. */
async function routineReport<T extends string, P extends string>(
  run: Routine<T, P>, { title, equation, yielded, measures, tool, slips }: RoutinePage<T>, student: string, date: Date, logo?: Uint8Array,
): Promise<Uint8Array> {
  const sheet = await Sheet.create(title, logo);
  const { wrong, used } = run;
  opening(sheet, run, student, date, run.ready ? 'faltó guardar los productos o calcular'
    : `hizo ${plural(used.length, 'operación', 'operaciones')}, sin completar el experimento`);
  sheet.figures([
    [yielded === null ? 'Sin pesar' : portion(yielded), 'rendimiento'],
    [run.calculations.length ? `${run.rightCalculations} de ${run.calculations.length}` : 'Sin hacer', 'cálculos correctos'],
    [String(slips.length), slips.length === 1 ? 'error de procedimiento' : 'errores de procedimiento'],
  ]);
  sheet.gap(8);
  sheet.text(equation, { bold: true });
  if (yielded !== null) {
    sheet.heading('Datos');
    sheet.table([250, 257], ['Medida', 'Valor'], measures.map(({ name, value, bad }): Cell[] => [{ text: name }, { text: value, bold: true, ...(bad ? { color: BAD } : {}) }]));
  }
  sheet.heading('Procedimiento');
  const failed = (i: number) => wrong.filter((w) => w.step === i).map((w) => tool(w.tool)).join(', ');
  sheet.table([40, 240, 227], ['Orden', 'Hizo', 'Antes intentó, sin efecto'], [
    ...used.map((text, i): Cell[] => [{ text: String(i + 1) }, { text, bold: true }, { text: failed(i) }]),
    ...(failed(used.length) ? [[{ text: '' }, { text: '' }, { text: failed(used.length) }]] : []),
  ]);
  if (run.stored.size) productsTable(sheet, run.products.map((id) => ({ id, name: run.productName(id), slot: run.stored.get(id) })), (id) => run.productName(id as P));
  if (slips.length) {
    sheet.heading('Qué alteró el resultado');
    for (const text of slips) sheet.text(text);
  }
  if (run.calculations.length) {
    sheet.heading('Cálculos', 70);
    calculations(sheet, run);
  }
  return sheet.save();
}

const precipitationReport = (run: Precipitation, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Precipitación y reactivo limitante',
  equation: run.reaction.equation,
  yielded: run.yielded,
  measures: [
    ...run.reaction.reagents.map((id) => ({
      name: `${REAGENTS[id].formula} 0,5 M`, value: `${number(run.ml(id), 1)} mL = ${mmol(run.ml(id) * REAGENTS[id].molar)}`,
    })),
    { name: 'Comparación', value: summary(...run.reactants) },
    { name: 'PbI₂ obtenido, seco', value: grams(run.massG ?? 0) },
    { name: 'PbI₂ máximo con esas cantidades', value: grams(run.theoreticalG) },
  ],
  tool: instrumentName,
  slips: run.slips.map((id) => SLIPS[id].text),
}, ...rest);

const gasReport = (run: GasRun, ...rest: [string, Date, Uint8Array?]) => {
  const mass = (n: number | null) => (n === null ? 'Sin pesar' : `${number(n, 3)} g`);
  return routineReport(run, {
    title: 'Gases y rendimiento',
    equation: run.equation,
    yielded: run.yielded,
    measures: [
      { name: 'KClO₃', value: mass(run.amount('clorato')) },
      { name: 'MnO₂, catalizador', value: mass(run.amount('manganeso')), bad: run.slips.includes('catalizador') },
      { name: 'Tubo vacío', value: mass(run.emptyG) },
      { name: 'Tubo con los sólidos', value: mass(run.beforeG) },
      { name: 'Tubo con el residuo', value: mass(run.afterG), bad: run.slips.includes('caliente') || run.slips.includes('succion') },
      { name: 'O₂ desprendido', value: mass(run.oxygenG) },
      { name: 'O₂ máximo con ese KClO₃', value: mass(run.theoreticalG) },
    ],
    tool: gasToolName,
    slips: run.slips.map((id) => GAS_SLIPS[id].text),
  }, ...rest);
};

/** Dónde quedó cada producto. */
function productsTable(sheet: Sheet, products: { id: string; name: string; slot?: string }[], nameOf: (slot: string) => string): void {
  sheet.heading('Estante de productos');
  sheet.table([167, 340], ['Producto', 'Dónde lo guardó'], products.map(({ id, name, slot }): Cell[] => [
    { text: name, bold: true },
    { text: slot ? (slot === id ? 'En su lugar' : `En el lugar de: ${nameOf(slot).toLowerCase()}`) : 'Sin guardar', bold: true, color: slot ? (slot === id ? GOOD : BAD) : GREY },
  ]));
}

/** Avanzado: la mezcla completa. */
async function mixtureReport(mix: Mixture, student: string, date: Date, logo?: Uint8Array): Promise<Uint8Array> {
  const sheet = await Sheet.create('Separación de mezclas', logo);
  const { result, sample, faults, wrong } = mix;
  opening(sheet, mix, student, date, mix.phase === 'completo' && result ? 'faltó guardar los productos o calcular'
    : `hizo ${plural(mix.used.length, 'operación', 'operaciones')}, sin llegar al pesado final`);
  sheet.figures([
    [String(faults.length), faults.length === 1 ? 'error de procedimiento' : 'errores de procedimiento'],
    [`${mix.rightCalculations} de 3`, 'cálculos correctos'],
    [String(wrong.length), `${wrong.length === 1 ? 'elección' : 'elecciones'} sin efecto`],
  ]);

  if (result) {
    sheet.heading('Composición de la muestra de 3,00 g');
    const names: [keyof Composition, string][] = [['sal', 'Sal común, NaCl'], ['caliza', 'Caliza, CaCO₃'], ['arena', 'Arena, SiO₂']];
    sheet.table([167, 170, 170], ['Componente', 'Según las masas pesadas', 'Valor real'], names.map(([key, name]): Cell[] => [
      { text: name, bold: true },
      { text: `${grams(result[key])} (${percent(result[key])})`, color: Math.abs(result[key] - sample[key]) < 0.005 ? GOOD : BAD, bold: true },
      { text: `${grams(sample[key])} (${percent(sample[key])})` },
    ]));
  }

  sheet.heading('Procedimiento');
  sheet.table([40, 190, 277], ['Orden', 'Usó', 'Antes intentó, sin efecto'], [
    ...mix.used.map((tool, i): Cell[] => [
      { text: String(i + 1) }, { text: TOOLS.find((t) => t.id === tool)!.name, bold: true }, { text: wrongAt(mix, i) },
    ]),
    ...(wrongAt(mix, mix.used.length) ? [[{ text: '' }, { text: '' }, { text: wrongAt(mix, mix.used.length) }]] : []),
  ]);

  if (mix.stored.size) productsTable(sheet, mix.products.map((id) => ({ id, name: mix.productName(id), slot: mix.stored.get(id) })), (id) => mix.productName(id as ProductId));

  if (faults.length) {
    sheet.heading('Qué alteró el resultado');
    for (const id of faults) sheet.text(FAULTS[id].text);
  }

  if (mix.calculations.length) {
    sheet.heading('Cálculos', 70);
    calculations(sheet, mix);
  }
  return sheet.save();
}

export function buildReport(practice: Practice, student: string, date = new Date(), logo?: Uint8Array): Promise<Uint8Array> {
  if (practice instanceof Sorting) return sortingReport(practice, student, date, logo);
  if (practice instanceof Basics) return basicsReport(practice, student, date, logo);
  if (practice instanceof Precipitations) return precipitationsReport(practice, student, date, logo);
  if (practice instanceof Gases) return gasesReport(practice, student, date, logo);
  if (practice instanceof GasRun) return gasReport(practice, student, date, logo);
  return practice instanceof Precipitation ? precipitationReport(practice, student, date, logo) : mixtureReport(practice, student, date, logo);
}

/** Sin el logo el reporte sale igual, con el nombre en texto. */
async function loadLogo(): Promise<Uint8Array | undefined> {
  try {
    const response = await fetch(new URL('logo.png', document.baseURI));
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  }
}

/** Nombre de archivo con quién y cuándo, para que no se confundan al recibir varios. */
export function reportName(activity: string, student: string, mode: Mode, date: Date): string {
  const who = student.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return [activity, mode, who, day].filter(Boolean).join('-') + '.pdf';
}

export async function reportFile(practice: Practice, student: string, date = new Date()): Promise<File> {
  const bytes = await buildReport(practice, student, date, await loadLogo());
  const name = reportName(practice instanceof Sorting ? 'materiales' : practice instanceof Basics || practice instanceof Mixture ? 'mezclas' : practice instanceof Gases || practice instanceof GasRun ? 'gases' : 'precipitacion', student, practice.mode, date);
  return new File([bytes as Uint8Array<ArrayBuffer>], name, { type: 'application/pdf' });
}

export function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  // Android puede tardar en leer el archivo.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
