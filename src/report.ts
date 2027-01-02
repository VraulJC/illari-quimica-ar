import { MATERIALS, MODE_NAMES, QUESTION, type Mode, Sorting } from './materials';
import { FAULTS, percent, Mixture, TOOLS, toolName, type Composition, type ProductId, type ToolId } from './mixture';
import { GAS_SLIPS, GasRun, gasToolName } from './gas';
import { degrees, HEAT_SLIPS, type HeatToolId, FLOWS, HeatRun, heatToolName, REAGENTS as HEAT_REAGENTS } from './heat';
import { GRAHAM_SLIPS, GrahamRun, grahamToolName } from './graham';
import { MOLAR_SLIPS, MolarRun, molarToolName } from './molar';
import { KINETICS_SLIPS, KineticsRun, kineticsToolName, paceSlots } from './kinetics';
import { ELECTROLYSIS_POLES, ELECTROLYSIS_SLIPS, ElectrolysisRun, electrolysisToolName, GALVANIC_POLES, GALVANIC_SLIPS, GalvanicRun, galvanicToolName } from './cells';
import { FLAME_SLIPS, flameName, FlameRun } from './flame';
import { bakeName, BakeRun, trioName, TrioRun, TubeRun, tubeToolName, TYPE_SLIPS, typeName } from './types';
import { ACIDS, type AcidId, CurveRun, curveName, IodineRun, iodineName, LensRun, lensName, MeltRun, meltName, type PlaceId, STATE_SLIPS, VACUUM_SLOTS, VacuumRun, vacuumName } from './states';
import { aspirinName, AspirinRun, GOAL_CM, ORGANIC_SLIPS, RIGHT_SLOTS, rightName, RightRun, slimeName, SlimeRun, soapName, SoapRun, starchName, StarchRun } from './organic';
import { colorName, ColorRun, COPPER_SLOTS, copperName, CopperRun, ENV_SLIPS, type PlasticId, PLASTICS, plasticName, PlasticRun, rainName, RainRun, turbidName, TurbidRun } from './env';
import { CASES, ClipRun, clipName, type FormulaId, FormulaRun, formulaToolName, MolarRun as MoleRun, molarName as moleToolName, MOLE_SLIPS } from './mole';
import { PRECISION_SLIPS, verdictName, volumeName, VolumeRun, volumeSlots, weighName, WeighRun } from './precision';
import { INKS, inkName, InkRun, inkSlots, milkName, MilkRun, STILL_SLIPS, STILL_SLOTS, stillName, StillRun } from './still';
import { BottleRun, bottleToolName, FATES, MASS_SLIPS, woolName, WoolRun } from './mass';
import { DENSITY_SLIPS, LIQUID_SLOTS, liquidPlate, LiquidRun, SolidRun, solidSlots, solidToolName } from './density';
import { HYDROLYSIS_SLIPS, HydrolysisRun, hydrolysisToolName, natures } from './hydrolysis';
import { PINKS, TITRATION_SLIPS, TitrationRun, titrationToolName } from './titration';
import { SOLUBILITY_SLIPS, SolubilityRun, solubilityToolName, turnSlots } from './solubility';
import { PLACES, SOLUTION_SLIPS, SolutionRun, solutionToolName } from './solution';
import { grams, inText, mmol, number, type Practice as Exercise, percent as portion, type Routine, summary } from './practice';
import { instrumentName, Precipitation, REAGENTS, SLIPS, type InstrumentId, type OutcomeId } from './precipitation';
import { BAD, formatDate, formatDuration, GOOD, GREY, plural, Sheet, type Cell } from './sheet';

type Practice = Sorting | Mixture | Precipitation | GasRun | HeatRun | MolarRun | GrahamRun | SolubilityRun | SolutionRun | KineticsRun | TitrationRun | HydrolysisRun | GalvanicRun | ElectrolysisRun | SolidRun | LiquidRun | BottleRun | WoolRun | FlameRun | InkRun | MilkRun | StillRun | TubeRun | TrioRun | BakeRun | WeighRun | VolumeRun | CurveRun | LensRun | IodineRun | MeltRun | VacuumRun | ClipRun | MoleRun | FormulaRun | TurbidRun | RainRun | ColorRun | PlasticRun | CopperRun | StarchRun | SlimeRun | SoapRun | AspirinRun | RightRun;

const BLANK = '______________________________';

function opening(sheet: Sheet, practice: Pick<Exercise, 'mode' | 'complete' | 'duration'>, student: string, date: Date, unfinished: string): void {
  sheet.facts([
    ['Estudiante', sheet.clean(student) || BLANK],
    ['Fecha', formatDate(date)],
    ['Duración', formatDuration(practice.duration)],
    ['Modalidad', `${MODE_NAMES[practice.mode]}. ${practice.complete ? 'Práctica completa' : `Práctica incompleta: ${unfinished}`}`],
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
interface ExercisePage {
  title: string;
  /** Preguntas que tiene, si aún no llegó a ellas. */
  questions: number;
  tool(id: string): string;
  product(id: string): string;
}

/** Básico: los pasos y las preguntas de un ejercicio corto. */
async function exerciseReport(run: Run, { title, questions, tool, product }: ExercisePage, student: string, date: Date, logo?: Uint8Array): Promise<Uint8Array> {
  const sheet = await Sheet.create(title, logo);
  const rows = run.goals.map((goal, i) => {
    const storing = i === run.goals.length - 1;
    const chosen = storing ? run.misstored.map((m) => inText(product(m.product))) : run.wrong.filter((w) => w.step === i).map((w) => tool(w.tool));
    return { goal, misses: chosen.length, done: storing ? run.allStored : i < run.used.length, chosen: [...new Set(chosen)].join(', ') };
  });
  opening(sheet, run, student, date, `hizo ${rows.filter((row) => row.done).length} de ${rows.length} pasos`);
  const mistakes = run.wrong.length + run.misstored.length;
  sheet.figures([
    [`${rows.filter((row) => row.done && !row.misses).length} de ${rows.length}`, 'pasos al primer intento'],
    [`${run.rightCalculations} de ${run.calculations.length || questions}`, 'preguntas al primer intento'],
    [String(mistakes), mistakes === 1 ? 'elección equivocada' : 'elecciones equivocadas'],
  ]);
  sheet.heading('Procedimiento');
  sheet.table([265, 92, 150], ['Paso', 'Resultado', 'Eligió por error'], rows.map(({ goal, misses, done, chosen }, i): Cell[] => [
    { text: `${i + 1}. ${goal}` },
    { text: misses ? plural(misses, 'error', 'errores') : done ? 'Acierto' : 'Sin hacer', bold: true, color: misses ? BAD : done ? GOOD : GREY },
    { text: chosen },
  ]));
  if (run.calculations.length) {
    sheet.heading('Preguntas', 70);
    calculations(sheet, run);
  }
  return sheet.save();
}

const mixtureExercise = (mix: Mixture, ...rest: [string, Date, Uint8Array?]) => exerciseReport(mix, {
  title: `Separación de mezclas: ${mix.exercise!.name.toLowerCase()}`,
  questions: 1,
  tool: (id) => toolName(id as ToolId),
  product: (id) => mix.productName(id as ProductId),
}, ...rest);

const precipitationExercise = (run: Precipitation, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run, {
  title: `Precipitación: ${run.reaction.solid}`,
  questions: 2,
  tool: (id) => instrumentName(id as InstrumentId),
  product: (id) => run.productName(id as OutcomeId),
}, ...rest);

const gasExercise = (run: GasRun, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run, {
  title: `Obtención de gases: ${run.reaction!.gas}`,
  questions: 2,
  tool: (id) => gasToolName(id as Parameters<typeof gasToolName>[0]),
  product: (id) => run.productName(id as 'gas'),
}, ...rest);

const heatExercise = (run: HeatRun, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run, {
  title: `Termoquímica: ${run.task.name.toLowerCase()}`,
  questions: run.task.concepts.length,
  tool: (id) => heatToolName(id as HeatToolId),
  product: (id) => run.productName(id as 'libera'),
}, ...rest);

interface RoutinePage<T> {
  title: string;
  equation: string;
  /** Lo que se buscaba y su nombre. */
  figure: [string, string];
  /** Se llegó a la última medida. */
  measured: boolean;
  /** Nombre de cada lugar del estante, si no es el del producto. */
  slotName?(id: string): string;
  measures: { name: string; value: string; bad?: boolean }[];
  tool(id: T): string;
  /** Errores que alteraron el resultado. */
  slips: string[];
}

/** Avanzado: el experimento completo, con su rendimiento. */
async function routineReport<T extends string, P extends string>(
  run: Routine<T, P>, { title, equation, figure, measured, slotName, measures, tool, slips }: RoutinePage<T>, student: string, date: Date, logo?: Uint8Array,
): Promise<Uint8Array> {
  const sheet = await Sheet.create(title, logo);
  const { wrong, used } = run;
  opening(sheet, run, student, date, run.ready ? 'faltó guardar los productos o calcular'
    : `hizo ${plural(used.length, 'operación', 'operaciones')}, sin completar el experimento`);
  sheet.figures([
    figure,
    [run.calculations.length ? `${run.rightCalculations} de ${run.calculations.length}` : 'Sin hacer', 'cálculos correctos'],
    [String(slips.length), slips.length === 1 ? 'error de procedimiento' : 'errores de procedimiento'],
  ]);
  sheet.gap(8);
  sheet.text(equation, { bold: true });
  if (measured) {
    sheet.heading('Datos');
    sheet.table([250, 257], ['Medida', 'Valor'], measures.map(({ name, value, bad }): Cell[] => [{ text: name }, { text: value, bold: true, ...(bad ? { color: BAD } : {}) }]));
  }
  sheet.heading('Procedimiento');
  const failed = (i: number) => wrong.filter((w) => w.step === i).map((w) => tool(w.tool)).join(', ');
  sheet.table([40, 240, 227], ['Orden', 'Hizo', 'Antes intentó, sin efecto'], [
    ...used.map((text, i): Cell[] => [{ text: String(i + 1) }, { text, bold: true }, { text: failed(i) }]),
    ...(failed(used.length) ? [[{ text: '' }, { text: '' }, { text: failed(used.length) }]] : []),
  ]);
  if (run.stored.size) productsTable(sheet, run.products.map((id) => ({ id, name: run.productName(id), slot: run.stored.get(id) })), slotName ?? ((id) => run.productName(id as P)));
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

const yieldFigure = (n: number | null): [string, string] => [n === null ? 'Sin pesar' : portion(n), 'rendimiento'];

const precipitationReport = (run: Precipitation, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Precipitación y reactivo limitante',
  equation: run.reaction.equation,
  figure: yieldFigure(run.yielded),
  measured: run.yielded !== null,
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
    figure: yieldFigure(run.yielded),
  measured: run.yielded !== null,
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

const heatReport = (run: HeatRun, ...rest: [string, Date, Uint8Array?]) => {
  const { task, result } = run;
  const metal = task.id === 'metal';
  const read = (n: number | null) => (n === null ? 'Sin medir' : degrees(n));
  return routineReport(run, {
    title: metal ? 'Calor específico del zinc' : run.salt ? 'Calor de disolución' : 'Calor de neutralización',
    equation: task.equation ?? 'Calor que cede el zinc = calor que absorbe el agua',
    figure: [result === null ? 'Sin medir' : run.show(result), metal ? 'calor específico' : 'ΔH'],
    measured: result !== null,
    slotName: (id) => FLOWS.find((f) => f.id === id)!.name,
    measures: [
      ...task.pair.map((id) => ({ name: HEAT_REAGENTS[id].label ?? `${HEAT_REAGENTS[id].name}, ${HEAT_REAGENTS[id].formula}`, value: `${number(run.amount(id), HEAT_REAGENTS[id].unit === 'mL' ? 0 : 1)} ${HEAT_REAGENTS[id].unit}` })),
      { name: 'Temperatura antes de mezclar', value: read(run.startT) },
      ...(metal ? [{ name: 'Temperatura del zinc caliente', value: read(run.hotT), bad: run.slips.includes('frio') }] : []),
      { name: 'Temperatura después de mezclar', value: read(run.finalT), bad: run.slips.includes('tapa') || run.slips.includes('agitar') },
      { name: run.change < 0 ? 'Calor que perdió el agua' : 'Calor que absorbió el agua', value: `${number(run.heatJ, 0)} J` },
      { name: 'Valor conocido', value: run.show(run.expected) },
    ],
    tool: heatToolName,
    slips: run.slips.map((id) => HEAT_SLIPS[id].text),
  }, ...rest);
};

const molarReport = (run: MolarRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: 'Gases: hidrógeno en la bureta', questions: 2, tool: (id) => molarToolName(id as 'agua'), product: (id) => run.productName(id as 'gas'),
}, ...rest) : routineReport(run, {
  title: 'Volumen molar del H₂',
  equation: 'Mg + 2 HCl → MgCl₂ + H₂',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'volumen molar'],
  measured: run.result !== null,
  measures: run.measures,
  tool: molarToolName,
  slips: run.slips.map((id) => MOLAR_SLIPS[id].text),
}, ...rest));

const grahamReport = (run: GrahamRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: 'Gases: carrera de NH₃ y HCl', questions: 2, tool: (id) => grahamToolName(id as 'agua'), product: (id) => run.productName(id as 'rapido'),
}, ...rest) : routineReport(run, {
  title: 'Ley de Graham',
  equation: 'NH₃ + HCl → NH₄Cl',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'veces más rápido el NH₃'],
  measured: run.result !== null,
  slotName: (id) => (id === 'rapido' ? 'Más rápido' : 'Más lento'),
  measures: run.measures,
  tool: grahamToolName,
  slips: run.slips.map((id) => GRAHAM_SLIPS[id].text),
}, ...rest));

const solubilityReport = (run: SolubilityRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: 'Solubilidad: cristales al enfriar', questions: 2, tool: (id) => solubilityToolName(id as 'agua'), product: (id) => run.productName(id as 'primero'),
}, ...rest) : routineReport(run, {
  title: 'Curva de solubilidad del KNO₃',
  equation: 'KNO₃(s) → K⁺ + NO₃⁻',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'diferencia con la curva'],
  measured: run.result !== null,
  slotName: (id) => turnSlots('avanzado').find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: solubilityToolName,
  slips: run.slips.map((id) => SOLUBILITY_SLIPS[id].text),
}, ...rest));

const solutionReport = (run: SolutionRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: run.item === 'dilucion' ? 'Soluciones: diluye un ácido' : 'Soluciones: de sólido a solución', questions: 2, tool: (id) => solutionToolName(id as 'agua'), product: (id) => run.productName(id as 'diluida'),
}, ...rest) : routineReport(run, {
  title: `Preparación de ${run.formula} ${run.goal}`,
  equation: run.item === 'dilucion' ? 'C₁ × V₁ = C₂ × V₂' : 'masa = M × V × masa molar',
  figure: [run.result === null ? 'Sin preparar' : run.show(run.result), 'molaridad obtenida'],
  measured: run.result !== null,
  slotName: (id) => PLACES[run.item].find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: solutionToolName,
  slips: run.slips.map((id) => SOLUTION_SLIPS[id].text),
}, ...rest));

const kineticsReport = (run: KineticsRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: `Cinética: ${{ concentracion: 'más concentrada', temperatura: 'más caliente', catalizador: 'con un catalizador' }[run.item]}`, questions: 2,
  tool: (id) => kineticsToolName(id as 'agua'), product: (id) => run.productName(id as 'rapido'),
}, ...rest) : routineReport(run, {
  title: { concentracion: 'Orden de la reacción', temperatura: 'Efecto de la temperatura', catalizador: 'Efecto del catalizador' }[run.item],
  equation: '2 I⁻ + S₂O₈²⁻ → I₂ + 2 SO₄²⁻',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result).split('\u00a0L/')[0], run.item === 'concentracion' ? 'constante k, en L/(mol·s)' : run.item === 'temperatura' ? 'más rápida en caliente' : 'más rápida con cobre'],
  measured: run.result !== null,
  slotName: (id) => paceSlots(3).find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: kineticsToolName,
  slips: run.slips.map((id) => KINETICS_SLIPS[id].text),
}, ...rest));

const titrationReport = (run: TitrationRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: `Titulación: ${run.item === 'hcl' ? 'hasta el primer rosa' : 'ácido del vinagre'}`, questions: 2,
  tool: (id) => titrationToolName(id as 'agua'), product: (id) => run.productName(id as 'palido'),
}, ...rest) : routineReport(run, {
  title: run.item === 'hcl' ? 'Valoración del HCl' : 'Acidez del vinagre',
  equation: run.item === 'hcl' ? 'HCl + NaOH → NaCl + H₂O' : 'CH₃COOH + NaOH → CH₃COONa + H₂O',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), run.item === 'hcl' ? 'concentración del HCl' : 'ácido acético, en m/V'],
  measured: run.result !== null,
  slotName: (id) => PINKS.find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: titrationToolName,
  slips: run.slips.map((id) => TITRATION_SLIPS[id].text),
}, ...rest));

const galvanicReport = (run: GalvanicRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: 'Electroquímica: pila de zinc y cobre', questions: 2, tool: (id) => galvanicToolName(id as 'agua'), product: (id) => run.productName(id as 'anodo'),
}, ...rest) : routineReport(run, {
  title: 'Voltaje de la pila Zn-Cu',
  equation: 'Zn + Cu²⁺ → Zn²⁺ + Cu',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'voltaje de la pila'],
  measured: run.result !== null,
  slotName: (id) => GALVANIC_POLES.find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: galvanicToolName,
  slips: run.slips.map((id) => GALVANIC_SLIPS[id].text),
}, ...rest));

const electrolysisReport = (run: ElectrolysisRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: `Electrólisis del KI: ${run.item === 'catodo' ? 'rosa en el cátodo' : 'yodo en el ánodo'}`, questions: 2,
  tool: (id) => electrolysisToolName(id as 'ki'), product: (id) => run.productName(id as 'anodo'),
}, ...rest) : routineReport(run, {
  title: 'Electrólisis del KI',
  equation: '2 I⁻ + 2 H₂O → I₂ + H₂ + 2 OH⁻',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'yodo que formó la corriente'],
  measured: run.result !== null,
  slotName: (id) => ELECTROLYSIS_POLES.find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: electrolysisToolName,
  slips: run.slips.map((id) => ELECTROLYSIS_SLIPS[id].text),
}, ...rest));

const FLAME_TITLES = { aire: 'llama amarilla y azul', comunes: 'sodio y cobre', otras: 'potasio y estroncio', incognitas: 'tres muestras desconocidas', mezcla: 'un color escondido' };
const flameReport = (run: FlameRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: `Ensayo a la llama: ${FLAME_TITLES[run.item]}`, questions: 2,
  tool: (id) => flameName(id as 'asa'), product: (id) => run.productName(id as 'na'),
}, ...rest) : routineReport(run, {
  title: `Ensayo a la llama: ${FLAME_TITLES[run.item]}`,
  equation: 'Cada metal da un color propio',
  figure: [`${run.hits} de 3`, 'muestras identificadas'],
  measured: run.seen.some((s) => s !== null),
  slotName: (id) => run.slotName(id as 'na'),
  measures: run.measures,
  tool: flameName,
  slips: run.slips.map((id) => FLAME_SLIPS[id].text),
}, ...rest));

const inkReport = (run: InkRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: 'Cromatografía: los colores de una tinta', questions: 2,
  tool: (id) => inkName(id as 'hoja'), product: (id) => run.productName(id as 'azul'),
}, ...rest) : routineReport(run, {
  title: 'Cromatografía: el Rf de cada color',
  equation: 'Rf = avance del color ÷ avance del alcohol',
  figure: [`${INKS.filter((id) => run.stored.get(id) === id).length} de 3`, 'colores con su Rf'],
  measured: run.result !== null,
  slotName: (id) => inkSlots('avanzado').find((s) => s.id === id)!.name,
  measures: run.measures,
  tool: inkName,
  slips: run.slips.map((id) => STILL_SLIPS[id].text),
}, ...rest));
const milkReport = (run: MilkRun, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run, {
  title: 'Filtración: leche con vinagre', questions: 2,
  tool: (id) => milkName(id as 'vaso'), product: (id) => run.productName(id as 'suero'),
}, ...rest);
const stillReport = (run: StillRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: 'Destilación: alcohol y agua', questions: 2,
  tool: (id) => stillName(id as 'llave'), product: (id) => run.productName(id as 'residuo'),
}, ...rest) : routineReport(run, {
  title: 'Destilación: alcohol recuperado',
  equation: 'Alcohol: 78 °C. Agua: 100 °C',
  figure: [run.result === null ? BLANK : portion(run.result), 'de alcohol en el destilado'],
  measured: run.result !== null,
  slotName: (id) => STILL_SLOTS.find((s) => s.id === id)!.name,
  measures: run.measures,
  tool: stillName,
  slips: run.slips.map((id) => STILL_SLIPS[id].text),
}, ...rest));

const TUBE_TITLES = { combinacion: 'combinación', descomposicion: 'descomposición', redox: 'óxido-reducción', doble: '', neutral: '' };
const tubeReport = (run: TubeRun, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run, {
  title: `Tipos de reacciones: ${TUBE_TITLES[run.item]}`, questions: 2,
  tool: (id) => tubeToolName(id as 'naoh'), product: () => 'Tubo',
}, ...rest);
const trioReport = (run: TrioRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Tipos de reacciones: tres tubos',
  equation: 'Neutralización, doble desplazamiento y óxido-reducción',
  figure: [`${run.hits} de 3`, 'reacciones reconocidas'],
  measured: run.seen.some((s) => s !== null),
  slotName: (id) => typeName(id as 'redox'),
  measures: run.measures,
  tool: trioName,
  slips: run.slips.map((id) => TYPE_SLIPS[id].text),
}, ...rest);
const bakeReport = (run: BakeRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Descomposición del bicarbonato',
  equation: '2 NaHCO₃ → Na₂CO₃ + H₂O + CO₂',
  figure: [run.result === null ? BLANK : portion(run.result), 'de bicarbonato descompuesto'],
  measured: run.empty !== null,
  slotName: (id) => typeName(id as 'redox'),
  measures: run.measures,
  tool: bakeName,
  slips: run.slips.map((id) => TYPE_SLIPS[id].text),
}, ...rest);

const organicReport = (run: StarchRun | SlimeRun | SoapRun, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run as SlimeRun, {
  title: { papa: 'Orgánica: plástico de papa', slime: 'Orgánica: de líquido a slime', jabon: 'Orgánica: aceite a jabón' }[run.item], questions: 2,
  tool: (id) => (run instanceof StarchRun ? starchName(id as 'sal') : run instanceof SoapRun ? soapName(id as 'sal') : slimeName(id as 'sal')),
  product: (id) => (run as SlimeRun).productName(id as 'estira'),
}, ...rest);
const aspirinReport = (run: AspirinRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Orgánica: fabricar aspirina',
  equation: run.chemistry.equation!,
  figure: [run.yield === null ? '-' : portion(run.yield), 'de rendimiento'],
  measured: run.mass !== null,
  slotName: (id) => (id === 'pura' ? 'Pura' : 'Impura'),
  measures: run.measures,
  tool: aspirinName,
  slips: run.slips.map((id) => ORGANIC_SLIPS[id].text),
}, ...rest);
const rightReport = (run: RightRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Orgánica: el slime justo',
  equation: `Meta: que una mezcla se estire al menos ${GOAL_CM} cm`,
  figure: [run.length[run.best] === null ? '-' : `${number(run.length[run.best]!, 1)} cm`, 'se estiró el mejor'],
  measured: run.length[run.best] !== null,
  slotName: (id) => RIGHT_SLOTS.find((s) => s.id === id)!.name.replaceAll('\u00a0', ' '),
  measures: run.measures,
  tool: rightName,
  slips: run.slips.map((id) => ORGANIC_SLIPS[id].text),
}, ...rest);
const envReport = (run: TurbidRun | RainRun | ColorRun, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run as RainRun, {
  title: { turbia: 'Ambiente: agua turbia', lluvia: 'Ambiente: lluvia ácida', color: 'Ambiente: atrapar un color' }[run.item], questions: 2,
  tool: (id) => (run instanceof TurbidRun ? turbidName(id as 'sal') : run instanceof ColorRun ? colorName(id as 'sal') : rainName(id as 'sal')),
  product: (id) => (run as RainRun).productName(id as 'acida'),
}, ...rest);
const plasticReport = (run: PlasticRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Ambiente: ¿qué plástico es?',
  equation: 'Un sólido flota si es menos denso que el líquido',
  figure: [`${run.hits} de 4`, 'piezas bien ubicadas'],
  measured: run.step > 0,
  slotName: (id) => PLASTICS[id as PlasticId].name,
  measures: run.measures,
  tool: (id) => plasticName(id).replaceAll('\u00a0', ' '),
  slips: run.slips.map((id) => ENV_SLIPS[id].text),
}, ...rest);
const copperReport = (run: CopperRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Ambiente: agua con cobre',
  equation: run.chemistry.equation!,
  figure: [run.final === null ? '-' : number(run.final, 1), 'mg/L de cobre al final'],
  measured: run.final !== null,
  slotName: (id) => COPPER_SLOTS.find((s) => s.id === id)!.name.replaceAll('\u00a0', ' '),
  measures: run.measures,
  tool: copperName,
  slips: run.slips.map((id) => ENV_SLIPS[id].text),
}, ...rest);
const countReport = (run: ClipRun | MoleRun, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run as ClipRun, {
  title: run instanceof ClipRun ? 'El mol: contar pesando' : 'El mol: un mol de cada cosa', questions: 2,
  tool: (id) => (run instanceof ClipRun ? clipName(id as 'diez') : moleToolName(id as 'agua')),
  product: (id) => (run as ClipRun).productName(id as 'c50'),
}, ...rest);
const formulaReport = (run: FormulaRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: run.item === 'oxido' ? 'El mol: fórmula de un óxido' : 'El mol: el agua escondida',
  equation: CASES[run.item].equation,
  figure: [run.ratio === null ? '-' : run.ratio.toFixed(2).replace('.', ','), run.item === 'oxido' ? 'O por cada Mg' : 'aguas por cada CuSO₄'],
  measured: run.after !== null,
  slotName: (id) => CASES[run.item].slots[id as FormulaId],
  measures: run.measures,
  tool: (id) => formulaToolName(run.item, id).replaceAll('\u00a0', ' '),
  slips: run.slips.map((id) => MOLE_SLIPS[id].text),
}, ...rest);
const stateReport = (run: CurveRun | LensRun | IodineRun, ...rest: [string, Date, Uint8Array?]) => exerciseReport(run as IodineRun, {
  title: { curva: 'Estados: de hielo a vapor', particulas: 'Estados: las partículas', yodo: 'Estados: directo a gas' }[run.item], questions: 2,
  tool: (id) => (run instanceof CurveRun ? curveName(id as 'hielo') : run instanceof LensRun ? lensName(id as 'lupa') : iodineName(id as 'yodo')),
  product: (id) => (run as IodineRun).productName(id as 'sublima'),
}, ...rest);
const meltReport = (run: MeltRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Estados: ¿qué sólido es?',
  equation: 'Cada sustancia pura tiene su punto de fusión',
  figure: [run.stored.size ? (run.right ? 'Sí' : 'No') : '-', 'reconoció la muestra'],
  measured: run.noted !== null,
  slotName: (id) => ACIDS[id as AcidId].name,
  measures: run.measures,
  tool: meltName,
  slips: run.slips.map((id) => STATE_SLIPS[id].text),
}, ...rest);
const vacuumReport = (run: VacuumRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Estados: hervir con menos presión',
  equation: 'H₂O(l) → H₂O(g)',
  figure: [`${run.hits} de 2`, 'matraces bien ubicados'],
  measured: run.noted.some((p) => p !== null),
  slotName: (id) => VACUUM_SLOTS.find((s) => s.id === (id as PlaceId))!.name.replaceAll('\u00a0', ' '),
  measures: run.measures,
  tool: vacuumName,
  slips: run.slips.map((id) => STATE_SLIPS[id].text),
}, ...rest);
const weighReport = (run: WeighRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: run.item === 'tara' ? 'Exactitud: la balanza sin cero' : 'Precisión y exactitud: dos balanzas', questions: 2,
  tool: (id) => weighName(id as 'pesa'), product: (id) => run.productName(id as 'ambas'),
}, ...rest) : routineReport(run, {
  title: 'Precisión y exactitud: tres balanzas',
  equation: 'Error relativo = |promedio - verdadero| ÷ verdadero × 100',
  figure: [`${run.hits} de 3`, 'balanzas reconocidas'],
  measured: run.readings.some((r) => r.length > 0),
  slotName: (id) => verdictName(id as 'ambas'),
  measures: run.measures,
  tool: weighName,
  slips: run.slips.map((id) => PRECISION_SLIPS[id].text),
}, ...rest));
const volumeReport = (run: VolumeRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: 'Precisión y exactitud: tres recipientes', questions: 2,
  tool: (id) => volumeName(id as 'agua'), product: (id) => run.productName(id as 'vaso'),
}, ...rest) : routineReport(run, {
  title: 'Precisión y exactitud: 25 mL',
  equation: 'Cada mL de agua pesa 1 g',
  figure: [`${run.hits} de 3`, 'recipientes bien ubicados'],
  measured: run.mass.vaso !== null || run.mass.probeta !== null || run.mass.pipeta !== null,
  slotName: (id) => volumeSlots('avanzado').find((s) => s.id === id)!.name,
  measures: run.measures,
  tool: volumeName,
  slips: run.slips.map((id) => PRECISION_SLIPS[id].text),
}, ...rest));

const fateName = (id: string) => FATES.find((t) => t.id === id)!.name;
const bottleReport = (run: BottleRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: `Conservación de la masa: ${run.item === 'azucar' ? 'azúcar en agua' : run.item === 'abierto' ? 'sin tapa' : 'con tapa'}`, questions: 2,
  tool: (id) => bottleToolName(run.item)(id as 'tubo'), product: (id) => run.productName(id as 'igual'),
}, ...rest) : routineReport(run, {
  title: 'Conservación de la masa',
  equation: 'CaCO₃ + 2 HCl → CaCl₂ + H₂O + CO₂',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'CO₂ que salió al abrir'],
  measured: run.result !== null,
  slotName: fateName,
  measures: run.measures,
  tool: bottleToolName(run.item),
  slips: run.slips.map((id) => MASS_SLIPS[id].text),
}, ...rest));

const woolReport = (run: WoolRun, ...rest: [string, Date, Uint8Array?]) => routineReport(run, {
  title: 'Lana de acero que arde',
  equation: '3 Fe + 2 O₂ → Fe₃O₄',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'oxígeno que se unió'],
  measured: run.result !== null,
  slotName: fateName,
  measures: run.measures,
  tool: woolName,
  slips: run.slips.map((id) => MASS_SLIPS[id].text),
}, ...rest);

const solidReport = (run: SolidRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: `Densidad: ${run.item === 'piedra' ? 'la piedra en el agua' : 'dos esferas iguales'}`, questions: 2,
  tool: (id) => solidToolName(run.item)(id as 'agua'), product: (id) => run.productName(id as 'vidrio'),
}, ...rest) : routineReport(run, {
  title: 'Densidad de sólidos',
  equation: 'densidad = masa ÷ volumen',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'densidad de la piedra A'],
  measured: run.result !== null,
  slotName: (id) => solidSlots(run.item).find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: solidToolName(run.item),
  slips: run.slips.map((id) => DENSITY_SLIPS[id].text),
}, ...rest));

const liquidReport = (run: LiquidRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: 'Densidad: agua y aceite', questions: 2, tool: (id) => liquidPlate(id as 'agua', run.mode), product: (id) => run.productName(id as 'mas'),
}, ...rest) : routineReport(run, {
  title: 'Densidad de líquidos',
  equation: 'densidad = masa ÷ volumen',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), 'densidad de la muestra'],
  measured: run.result !== null,
  slotName: (id) => LIQUID_SLOTS.find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: (id) => liquidPlate(id, run.mode),
  slips: run.slips.map((id) => DENSITY_SLIPS[id].text),
}, ...rest));

const hydrolysisReport = (run: HydrolysisRun, ...rest: [string, Date, Uint8Array?]) => (run.mode === 'basico' ? exerciseReport(run, {
  title: `Equilibrio: ${run.item === 'sales' ? '¿ácida, neutra o básica?' : 'hidrólisis del acetato'}`, questions: 2,
  tool: (id) => hydrolysisToolName(id as 'agua'), product: (id) => run.productName(id as 'acida'),
}, ...rest) : routineReport(run, {
  title: run.item === 'sales' ? 'pH de las sales' : 'Constante de hidrólisis del acetato',
  equation: 'CH₃COO⁻ + H₂O → CH₃COOH + OH⁻',
  figure: [run.result === null ? 'Sin medir' : run.show(run.result), run.item === 'sales' ? 'diferencia con el pH real' : 'constante Kh'],
  measured: run.result !== null,
  slotName: (id) => natures('sales').find((t) => t.id === id)!.name,
  measures: run.measures,
  tool: hydrolysisToolName,
  slips: run.slips.map((id) => HYDROLYSIS_SLIPS[id].text),
}, ...rest));

/** Dónde quedó cada producto. */
function productsTable(sheet: Sheet, products: { id: string; name: string; slot?: string }[], nameOf: (slot: string) => string): void {
  sheet.heading('Estante de productos');
  sheet.table([167, 340], ['Producto', 'Dónde lo guardó'], products.map(({ id, name, slot }): Cell[] => [
    { text: name, bold: true },
    { text: slot ? (slot === id ? 'En su lugar' : `En el lugar de: ${inText(nameOf(slot))}`) : 'Sin guardar', bold: true, color: slot ? (slot === id ? GOOD : BAD) : GREY },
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
  if (practice instanceof GasRun) return practice.reaction ? gasExercise(practice, student, date, logo) : gasReport(practice, student, date, logo);
  if (practice instanceof MolarRun) return molarReport(practice, student, date, logo);
  if (practice instanceof GrahamRun) return grahamReport(practice, student, date, logo);
  if (practice instanceof FlameRun) return flameReport(practice, student, date, logo);
  if (practice instanceof AspirinRun) return aspirinReport(practice, student, date, logo);
  if (practice instanceof RightRun) return rightReport(practice, student, date, logo);
  if (practice instanceof StarchRun || practice instanceof SlimeRun || practice instanceof SoapRun) return organicReport(practice, student, date, logo);
  if (practice instanceof PlasticRun) return plasticReport(practice, student, date, logo);
  if (practice instanceof CopperRun) return copperReport(practice, student, date, logo);
  if (practice instanceof TurbidRun || practice instanceof RainRun || practice instanceof ColorRun) return envReport(practice, student, date, logo);
  if (practice instanceof FormulaRun) return formulaReport(practice, student, date, logo);
  if (practice instanceof ClipRun || practice instanceof MoleRun) return countReport(practice, student, date, logo);
  if (practice instanceof CurveRun || practice instanceof LensRun || practice instanceof IodineRun) return stateReport(practice, student, date, logo);
  if (practice instanceof MeltRun) return meltReport(practice, student, date, logo);
  if (practice instanceof VacuumRun) return vacuumReport(practice, student, date, logo);
  if (practice instanceof WeighRun) return weighReport(practice, student, date, logo);
  if (practice instanceof VolumeRun) return volumeReport(practice, student, date, logo);
  if (practice instanceof TubeRun) return tubeReport(practice, student, date, logo);
  if (practice instanceof TrioRun) return trioReport(practice, student, date, logo);
  if (practice instanceof BakeRun) return bakeReport(practice, student, date, logo);
  if (practice instanceof InkRun) return inkReport(practice, student, date, logo);
  if (practice instanceof MilkRun) return milkReport(practice, student, date, logo);
  if (practice instanceof StillRun) return stillReport(practice, student, date, logo);
  if (practice instanceof BottleRun) return bottleReport(practice, student, date, logo);
  if (practice instanceof WoolRun) return woolReport(practice, student, date, logo);
  if (practice instanceof SolidRun) return solidReport(practice, student, date, logo);
  if (practice instanceof LiquidRun) return liquidReport(practice, student, date, logo);
  if (practice instanceof GalvanicRun) return galvanicReport(practice, student, date, logo);
  if (practice instanceof ElectrolysisRun) return electrolysisReport(practice, student, date, logo);
  if (practice instanceof TitrationRun) return titrationReport(practice, student, date, logo);
  if (practice instanceof HydrolysisRun) return hydrolysisReport(practice, student, date, logo);
  if (practice instanceof KineticsRun) return kineticsReport(practice, student, date, logo);
  if (practice instanceof SolubilityRun) return solubilityReport(practice, student, date, logo);
  if (practice instanceof SolutionRun) return solutionReport(practice, student, date, logo);
  if (practice instanceof HeatRun) return (practice.mode === 'basico' ? heatExercise : heatReport)(practice, student, date, logo);
  if (practice instanceof Precipitation) return (practice.mode === 'basico' ? precipitationExercise : precipitationReport)(practice, student, date, logo);
  return (practice.exercise ? mixtureExercise : mixtureReport)(practice, student, date, logo);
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
  const name = reportName(practice instanceof Sorting ? 'materiales' : practice instanceof Mixture ? 'mezclas' : practice instanceof GasRun ? 'gases' : practice instanceof HeatRun ? 'termoquimica' : practice instanceof MolarRun ? 'volumen-molar' : practice instanceof GrahamRun ? 'graham' : practice instanceof FlameRun ? `llama-${practice.item}` : practice instanceof StarchRun || practice instanceof SlimeRun || practice instanceof SoapRun || practice instanceof AspirinRun || practice instanceof RightRun ? `organica-${practice.item}` : practice instanceof TurbidRun || practice instanceof RainRun || practice instanceof ColorRun || practice instanceof PlasticRun || practice instanceof CopperRun ? `ambiente-${practice.item}` : practice instanceof ClipRun || practice instanceof MoleRun || practice instanceof FormulaRun ? `mol-${practice.item}` : practice instanceof CurveRun || practice instanceof LensRun || practice instanceof IodineRun || practice instanceof MeltRun || practice instanceof VacuumRun ? `estados-${practice.item}` : practice instanceof WeighRun ? `precision-${practice.item}` : practice instanceof VolumeRun ? 'precision-volumen' : practice instanceof TubeRun ? `reaccion-${practice.item}` : practice instanceof TrioRun ? 'tipos-de-reaccion' : practice instanceof BakeRun ? 'descomposicion-masa' : practice instanceof InkRun ? 'cromatografia' : practice instanceof MilkRun ? 'leche' : practice instanceof StillRun ? 'destilacion' : practice instanceof BottleRun || practice instanceof WoolRun ? `masa-${practice.item}` : practice instanceof SolidRun || practice instanceof LiquidRun ? `densidad-${practice.item}` : practice instanceof GalvanicRun ? 'pila' : practice instanceof ElectrolysisRun ? `electrolisis${practice.mode === 'basico' ? `-${practice.item}` : ''}` : practice instanceof TitrationRun ? `titulacion-${practice.item}` : practice instanceof HydrolysisRun ? `equilibrio-${practice.item}` : practice instanceof KineticsRun ? `cinetica-${practice.item}` : practice instanceof SolubilityRun ? 'solubilidad' : practice instanceof SolutionRun ? (practice.item === 'dilucion' ? 'dilucion' : 'solucion-naoh') : 'precipitacion', student, practice.mode, date);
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
