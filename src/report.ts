import { MATERIALS, MODE_NAMES, QUESTION, type Mode, Sorting } from './materials';
import { FAULTS, grams, percent, type Mixture, STEPS, TOOLS, toolName, type Composition, PRODUCTS, STORE_GOAL, TOTAL_STEPS, type ProductId } from './mixture';
import { BAD, formatDate, formatDuration, GOOD, GREY, plural, Sheet, type Cell } from './sheet';

const BLANK = '______________________________';

function opening(sheet: Sheet, practice: Sorting | Mixture, student: string, date: Date, unfinished: string): void {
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

const productName = (id: ProductId) => PRODUCTS.find((p) => p.id === id)!.name;

async function mixtureReport(mix: Mixture, student: string, date: Date, logo?: Uint8Array): Promise<Uint8Array> {
  const sheet = await Sheet.create('Separación de una mezcla', logo);
  const advanced = mix.mode === 'avanzado';
  const { result, sample, faults, wrong } = mix;
  opening(sheet, mix, student, date,
    mix.phase === 'completo' && result ? 'faltaron cálculos'
      : advanced ? `hizo ${plural(mix.used.length, 'operación', 'operaciones')}, sin llegar al pesado final`
      : `hizo ${mix.used.length} de ${TOTAL_STEPS} pasos`);
  const failedSteps = new Set(wrong.map((w) => w.step));
  const allStored = mix.allStored;
  const right = mix.used.filter((_, i) => !failedSteps.has(i)).length + (allStored && !mix.misstored.length ? 1 : 0);
  sheet.figures([
    advanced ? [String(faults.length), faults.length === 1 ? 'error de procedimiento' : 'errores de procedimiento']
      : [`${right} de ${TOTAL_STEPS}`, 'pasos al primer intento'],
    [`${mix.rightCalculations} de 3`, advanced ? 'cálculos correctos' : 'cálculos al primer intento'],
    [String(wrong.length), `${wrong.length === 1 ? 'elección' : 'elecciones'} ${advanced ? 'sin efecto' : wrong.length === 1 ? 'equivocada' : 'equivocadas'}`],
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
  const wrongAt = (i: number) => wrong.filter((w) => w.step === i).map((w) => toolName(w.tool)).join(', ');
  if (advanced) {
    sheet.table([40, 190, 277], ['Orden', 'Usó', 'Antes intentó, sin efecto'], [
      ...mix.used.map((tool, i): Cell[] => [
        { text: String(i + 1) }, { text: TOOLS.find((t) => t.id === tool)!.name, bold: true }, { text: wrongAt(i) },
      ]),
      ...(wrongAt(mix.used.length) ? [[{ text: '' }, { text: '' }, { text: wrongAt(mix.used.length) }]] : []),
    ]);
  } else {
    sheet.table([265, 92, 150], ['Paso', 'Resultado', 'Eligió por error'], STEPS.map((step, i): Cell[] => {
      const misses = wrong.filter((w) => w.step === i).length;
      const done = i < mix.used.length;
      return [
        { text: `${i + 1}. ${step.goal}` },
        { text: misses ? plural(misses, 'error', 'errores') : done ? 'Acierto' : 'Sin hacer', bold: true, color: misses ? BAD : done ? GOOD : GREY },
        { text: wrongAt(i) },
      ];
    }).concat([[
      { text: `${TOTAL_STEPS}. ${STORE_GOAL}` },
      {
        text: mix.misstored.length ? plural(mix.misstored.length, 'error', 'errores') : allStored ? 'Acierto' : 'Sin hacer',
        bold: true, color: mix.misstored.length ? BAD : allStored ? GOOD : GREY,
      },
      { text: [...new Set(mix.misstored.map((m) => productName(m.product).toLowerCase()))].join(', ') },
    ]]));
  }

  if (advanced && mix.stored.size) {
    sheet.heading('Estante de productos');
    sheet.table([167, 340], ['Producto', 'Dónde lo guardó'], mix.products.map((id): Cell[] => {
      const slot = mix.stored.get(id);
      return [
        { text: productName(id), bold: true },
        { text: slot ? (slot === id ? 'En su lugar' : `En el lugar de: ${productName(slot).toLowerCase()}`) : 'Sin guardar', bold: true, color: slot ? (slot === id ? GOOD : BAD) : GREY },
      ];
    }));
  }

  if (faults.length) {
    sheet.heading('Qué alteró el resultado');
    for (const id of faults) sheet.text(FAULTS[id].text);
  }

  if (mix.calculations.length) {
    sheet.heading('Cálculos', 70);
    for (const c of mix.calculations) {
      const mistakes = c.wrong.length ? ` Respondió mal: ${c.wrong.map((o) => o.text).join(' y ')}.` : '';
      sheet.note(c.question, c.done ? `${c.method}.${mistakes}` : `Sin resolver.${mistakes}`);
    }
  }
  return sheet.save();
}

export const buildReport = (practice: Sorting | Mixture, student: string, date = new Date(), logo?: Uint8Array) =>
  (practice instanceof Sorting ? sortingReport(practice, student, date, logo) : mixtureReport(practice, student, date, logo));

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

export async function reportFile(practice: Sorting | Mixture, student: string, date = new Date()): Promise<File> {
  const bytes = await buildReport(practice, student, date, await loadLogo());
  const name = reportName(practice instanceof Sorting ? 'materiales' : 'mezcla', student, practice.mode, date);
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
