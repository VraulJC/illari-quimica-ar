import { MATERIALS, MODE_NAMES, QUESTION, type Mode, Sorting } from './materials';
import { FAULTS, grams, percent, Mixture, TOOLS, toolName, type Composition, EXERCISES, STORE_GOAL } from './mixture';
import { Basics } from './basics';
import { BAD, formatDate, formatDuration, GOOD, GREY, plural, Sheet, type Cell } from './sheet';

type Practice = Sorting | Mixture | Basics;

const BLANK = '______________________________';

function opening(sheet: Sheet, practice: Practice, student: string, date: Date, unfinished: string): void {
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

function calculations(sheet: Sheet, mix: Mixture): void {
  for (const c of mix.calculations) {
    const mistakes = c.wrong.length ? ` Respondió mal: ${c.wrong.map((o) => o.text).join(' y ')}.` : '';
    sheet.note(c.question, c.done ? `${c.method}.${mistakes}` : `Sin resolver.${mistakes}`);
  }
}

/** Básico: cada separación con sus pasos y su cálculo. */
async function basicsReport(basics: Basics, student: string, date: Date, logo?: Uint8Array): Promise<Uint8Array> {
  const sheet = await Sheet.create('Separación de mezclas', logo);
  opening(sheet, basics, student, date, `terminó ${basics.done} de ${EXERCISES.length} separaciones`);
  const runs = [...basics.runs.values()];
  const rows = (mix: Mixture) => [
    ...mix.exercise!.steps.map((step, i) => ({
      goal: step.goal, misses: mix.wrong.filter((w) => w.step === i).length, done: i < mix.used.length, chosen: wrongAt(mix, i),
    })),
    {
      goal: STORE_GOAL, misses: mix.misstored.length, done: mix.allStored,
      chosen: [...new Set(mix.misstored.map((m) => mix.productName(m.product).toLowerCase()))].join(', '),
    },
  ];
  const steps = EXERCISES.reduce((sum, e) => sum + e.steps.length + 1, 0);
  const sum = (count: (mix: Mixture) => number) => runs.reduce((n, mix) => n + count(mix), 0);
  const mistakes = sum((mix) => mix.wrong.length + mix.misstored.length);
  sheet.figures([
    [`${sum((mix) => rows(mix).filter((row) => row.done && !row.misses).length)} de ${steps}`, 'pasos al primer intento'],
    [`${sum((mix) => mix.rightCalculations)} de ${EXERCISES.length}`, 'cálculos al primer intento'],
    [String(mistakes), mistakes === 1 ? 'elección equivocada' : 'elecciones equivocadas'],
  ]);
  for (const { id, name } of EXERCISES) {
    const mix = basics.runs.get(id);
    sheet.heading(name, 90);
    if (!mix) { sheet.text('Sin hacer.', { color: GREY }); continue; }
    sheet.table([265, 92, 150], ['Paso', 'Resultado', 'Eligió por error'], rows(mix).map(({ goal, misses, done, chosen }, i): Cell[] => [
      { text: `${i + 1}. ${goal}` },
      { text: misses ? plural(misses, 'error', 'errores') : done ? 'Acierto' : 'Sin hacer', bold: true, color: misses ? BAD : done ? GOOD : GREY },
      { text: chosen },
    ]));
    sheet.gap(8);
    calculations(sheet, mix);
  }
  return sheet.save();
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

  if (mix.stored.size) {
    sheet.heading('Estante de productos');
    sheet.table([167, 340], ['Producto', 'Dónde lo guardó'], mix.products.map((id): Cell[] => {
      const slot = mix.stored.get(id);
      return [
        { text: mix.productName(id), bold: true },
        { text: slot ? (slot === id ? 'En su lugar' : `En el lugar de: ${mix.productName(slot).toLowerCase()}`) : 'Sin guardar', bold: true, color: slot ? (slot === id ? GOOD : BAD) : GREY },
      ];
    }));
  }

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
  return practice instanceof Basics ? basicsReport(practice, student, date, logo) : mixtureReport(practice, student, date, logo);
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
  const name = reportName(practice instanceof Sorting ? 'materiales' : 'mezclas', student, practice.mode, date);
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
