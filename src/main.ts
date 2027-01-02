import '@fontsource-variable/montserrat';
import '@fontsource/jersey-15/400.css';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import {
  formatPH, formatScientific, hydrogenConcentration, indicatorColorName, universalIndicator, type Category,
} from './chemistry';
import type { Demo } from './demo';
import type { HandTracker } from './hands';
import type { WebGLRenderer } from 'three';
import type { Stage } from './stage';
import { CHALLENGE, hintText, Level1, MAX_HINTS, SUBSTANCES } from './level1';
import { loadLook, missing } from './avatar';
import { Campus } from './campus';
import { type ActivityId, isDone, LABS, markDone, numberOf, progressText, tables } from './course';
import { type GasId, GasRun } from './gas';
import { talkGas } from './gas-talk';
import { type HeatId, HeatRun } from './heat';
import { talkHeat } from './heat-talk';
import { GrahamRun } from './graham';
import { talkLaw } from './law-talk';
import { type KineticsId, KineticsRun } from './kinetics';
import { talkKinetics } from './kinetics-talk';
import { type ElectrolysisId, ElectrolysisRun, GalvanicRun } from './cells';
import { talkElectrolysis, talkGalvanic } from './cells-talk';
import { LiquidRun, type SolidId, SolidRun } from './density';
import { type FlameId, FlameRun } from './flame';
import { talkFlame } from './flame-talk';
import { BakeRun, TrioRun, type TubeId, TubeRun } from './types';
import { talkBake, talkTrio, talkTube } from './types-talk';
import { VolumeRun, type WeighId, WeighRun } from './precision';
import { talkVolume, talkWeigh } from './precision-talk';
import { CurveRun, IodineRun, LensRun, MeltRun, VacuumRun } from './states';
import { talkCurve, talkIodine, talkLens, talkMelt, talkVacuum } from './states-talk';
import { ClipRun, FormulaRun, MolarRun as MoleRun } from './mole';
import { talkClips, talkFormula, talkMolar as talkMoles } from './mole-talk';
import { ColorRun, CopperRun, PlasticRun, RainRun, TurbidRun } from './env';
import { talkColor, talkCopper, talkPlastic, talkRain, talkTurbid } from './env-talk';
import { AspirinRun, RightRun, SlimeRun, SoapRun, StarchRun } from './organic';
import { talkAspirin, talkRight, talkSlime, talkSoap, talkStarch } from './organic-talk';
import { InkRun, MilkRun, StillRun } from './still';
import { talkInk, talkMilk, talkStill } from './still-talk';
import { type BottleId, BottleRun, WoolRun } from './mass';
import { talkBottle, talkWool } from './mass-talk';
import { talkLiquid, talkSolid } from './density-talk';
import { type HydrolysisId, HydrolysisRun } from './hydrolysis';
import { type TitrationId, TitrationRun } from './titration';
import { talkHydrolysis, talkTitration } from './titration-talk';
import { SolubilityRun } from './solubility';
import { type SolutionId, SolutionRun } from './solution';
import { talkSolubility, talkSolution } from './solution-talk';
import { MolarRun } from './molar';
import { type ExerciseId, Mixture } from './mixture';
import { talkMixture } from './mixture-talk';
import { Precipitation, type ReactionId } from './precipitation';
import { talkPrecipitation } from './precipitation-talk';
import type { Chemistry } from './practice';
import type { Talk } from './talk';
import { MATERIALS, type Mode, QUESTION, ROUNDS, Sorting } from './materials';
import { icon } from './icons';
import { openPlaces, setupWardrobe } from './campus-menus';
import type { Direction, Scene, Thing } from './world';

registerSW({ immediate: true });

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};
const button = (text: string, onClick: (e: MouseEvent) => void, className = '') => {
  const node = el('button', text, className);
  node.type = 'button';
  node.onclick = onClick;
  return node;
};

// ---------- Inicio ----------

/** Una mesa: el laboratorio y el experimento. */
interface Spot { lab: number; experiment: number }

const MODE_KEY = 'illari.modalidad';
/** Lo que se eligió en la portada: qué experimentos se muestran. */
let modality: Mode = localStorage.getItem(MODE_KEY) === 'avanzado' ? 'avanzado' : 'basico';

function renderHome(): void {
  $('list-mode').textContent = `Modalidad: ${modality === 'basico' ? 'básico' : 'avanzado'}.`;
  $('labs').replaceChildren(...LABS.map(({ id, title, about, experiments }, lab) => {
    const li = el('li');
    li.append(el('h3', `Laboratorio ${lab + 1}: ${title}`), el('p', id ? about : `${about} En construcción.`));
    if (!id) return li;
    const progress = progressText(lab, modality);
    if (progress) li.append(el('p', progress, 'progress'));
    li.append(...tables(LABS[lab], modality).map((experiment, i) => {
      const { name } = experiments[experiment];
      const node = button('', () => begin({ lab, experiment }));
      node.append(el('b', `Experimento ${i + 1}`), el('span', name));
      if (isDone(lab, experiment)) node.append(el('i', 'Hecho'));
      return node;
    }));
    return li;
  }));
}

/** Nombre o pseudónimo que sale en el reporte. Se olvida al cerrar la app. */
let student = '';
/** La mesa que se está por usar y la que se usó. */
let pending: Spot = { lab: 0, experiment: 0 };
let chosen = pending;
const table = () => LABS[chosen.lab].experiments[chosen.experiment];
let mode: Mode = 'basico';

/** Antes de empezar se elige cómo trabajar; los experimentos con reporte piden además el nombre. */
function begin(spot: Spot): void {
  pending = spot;
  const { id, title, experiments } = LABS[spot.lab];
  const { name, about } = experiments[spot.experiment];
  const plain = id === 'acidos';
  $('who-title').textContent = `Experimento ${numberOf(spot.lab, spot.experiment)}: ${name}`;
  $('who-about').textContent = `${title}. ${about}`;
  $('who-person').hidden = plain;
  const input = $<HTMLInputElement>('student');
  input.value = student;
  input.setCustomValidity('');
  const dialog = $<HTMLDialogElement>('who');
  dialog.classList.toggle('pixel', walking);
  dialog.showModal();
  dialog.scrollTop = 0;
  // En el celular, el teclado taparía las opciones.
  if (!plain && matchMedia('(pointer: fine)').matches) input.select();
  else (document.activeElement as HTMLElement | null)?.blur();
}

// ---------- Plano ----------

let campus: Campus | null = null;
/** Se está en el recorrido: al salir de un experimento se vuelve junto a su mesa. */
let walking = false;

async function openCampus(): Promise<void> {
  walking = true;
  $('home').hidden = true;
  $('campus').hidden = false;
  await Promise.all([document.fonts.load('14px "Jersey 15"'), document.fonts.load('700 14px "Montserrat Variable"')]);
  if (!walking || running) return;
  campus ??= new Campus($<HTMLCanvasElement>('plan'), LABS, modality, loadLook(), { change: showPlace, use, done: isDone });
  campus.name = student;
  campus.start();
}

/** Navegación convencional: la lista de laboratorios. */
function openList(): void {
  walking = false;
  campus?.stop();
  $('campus').hidden = true;
  $('home').hidden = false;
  renderHome();
  scrollTo(0, 0);
  setupDemo();
}

/** La portada, con el logo y la modalidad. */
function openStart(): void {
  walking = false;
  campus?.stop();
  $('campus').hidden = $('home').hidden = true;
  $('start').hidden = false;
}

/** Qué hay cerca y qué se puede hacer con eso. */
function describe(scene: Scene, focus: Thing | null): { title: string; body: string; action?: string } {
  const near = focus?.action;
  if (near?.type === 'experimento') {
    const { name, about } = LABS[near.lab].experiments[near.experiment];
    return { title: `Experimento ${numberOf(near.lab, near.experiment)}: ${name}`, body: `${about}${isDone(near.lab, near.experiment) ? ' Ya lo hiciste.' : ''}`, action: 'Experimentar' };
  }
  if (near?.type === 'vestidor') return { title: 'Vestidor', body: 'Cambia el cabello, el traje y más.', action: 'Cambiar avatar' };
  if (near?.type === 'obra') return { title: near.name, body: 'En construcción. Pronto podrás entrar.' };
  if (near?.type === 'ir' && near.to.startsWith('lab')) {
    const index = Number(near.to.slice(3));
    const lacks = missing(avatar());
    if (lacks.length) return { title: `Laboratorio ${index + 1}: ${LABS[index].title}`, body: `Para entrar te falta: ${list(lacks)}.`, action: 'Ponerme el equipo' };
    return { title: `Laboratorio ${index + 1}: ${LABS[index].title}`, body: `${progressText(index, modality)} Cruza la puerta para entrar.`.trim() };
  }
  if (near?.type === 'ir' && near.to === 'espera') return { title: 'Sala de espera', body: 'Cruza la puerta para volver.' };
  if (near?.type === 'ir') return { title: 'Química', body: 'Cruza la puerta para ir a los laboratorios.' };
  return {
    title: scene.name,
    body: scene.id === 'espera' ? (missing(avatar()).length ? 'Ponte el equipo en el vestidor y ve a Química.' : 'Camina hasta la puerta de Química.') : scene.id === 'quimica' ? 'Cada puerta es un laboratorio.' : 'Acércate a la mesa de un experimento.',
  };
}

function showPlace(scene: Scene, focus: Thing | null): void {
  const { title, body, action } = describe(scene, focus);
  $('room').replaceChildren(el('h2', title), el('p', body));
  $('act').hidden = !action;
  $('act-text').textContent = action ?? '';
  $('act').querySelector('svg')?.replaceWith(icon(focus?.action?.type === 'vestidor' || focus?.action?.type === 'ir' ? 'avatar' : 'usar'));
}

function use({ action }: Thing): void {
  if (action?.type === 'experimento') begin(action);
  if (action?.type === 'vestidor' || action?.type === 'ir') openWardrobe();
}

const { open: openWardrobe, look: avatar } = setupWardrobe($<HTMLDialogElement>('wardrobe'), (look) => { if (campus) campus.look = look; });
for (const node of document.querySelectorAll<HTMLElement>('[data-icon]')) node.prepend(icon(node.dataset.icon!));
$('act').onclick = () => campus?.use();
$('conventional').onclick = openList;
$('dress').onclick = () => openWardrobe();
$('go').onclick = () => campus && openPlaces($<HTMLDialogElement>('places'), campus.world.scene.id, modality, (to) => {
  // Tampoco por este atajo se entra a un laboratorio sin equipo.
  if (to.startsWith('lab') && missing(avatar()).length) openWardrobe(() => campus?.visit(to));
  else campus?.visit(to);
});
$('cover').onclick = openStart;
$<HTMLInputElement>('advanced').checked = modality === 'avanzado';
function renderMode(): void {
  const advanced = $<HTMLInputElement>('advanced').checked;
  modality = advanced ? 'avanzado' : 'basico';
  $('mode-about').textContent = advanced ? 'Prácticas completas, sin pistas y con cálculos.' : 'Experimentos cortos, con pistas.';
}
$('advanced').onchange = renderMode;
renderMode();
$('start-form').onsubmit = (e) => {
  e.preventDefault();
  localStorage.setItem(MODE_KEY, modality);
  $('start').hidden = true;
  campus?.reset(modality);
  void openCampus();
};
for (const node of $('pad').querySelectorAll('button')) {
  const go = node.dataset.go as Direction;
  const lift = () => { campus?.lift(go); node.classList.remove('on'); };
  node.onpointerdown = (e) => { e.preventDefault(); node.setPointerCapture(e.pointerId); campus?.press(go); node.classList.add('on'); };
  node.onpointerup = node.onpointercancel = node.onlostpointercapture = lift;
  node.oncontextmenu = (e) => e.preventDefault();
}
$('walk').onclick = () => void openCampus();
$('to-start').onclick = openStart;

const EXAMPLES: [number, string][] = [
  [0.8, 'ácido de batería'], [1.7, 'jugo gástrico'], [2.5, 'gaseosa cola'], [4.2, 'jugo de tomate'],
  [5, 'café'], [6.6, 'leche'], [7.4, 'sangre'], [8.1, 'agua de mar'], [9, 'pasta dental'],
  [10.5, 'leche de magnesia'], [11.5, 'amoníaco doméstico'], [12.6, 'lejía'],
];

let demo: Demo | null = null;

let demoReady = false;
function setupDemo(): void {
  if (demoReady) return demo?.wake();
  demoReady = true;
  const range = $<HTMLInputElement>('demo-range');
  const update = () => {
    const pH = Number(range.value);
    const [, name] = EXAMPLES.reduce((a, b) => (Math.abs(b[0] - pH) < Math.abs(a[0] - pH) ? b : a));
    $('demo-text').replaceChildren(el('strong', `pH ${formatPH(pH)}`), el('span', `Similar a: ${name}`));
    range.setAttribute('aria-valuetext', `pH ${formatPH(pH)}, similar a ${name}`);
    demo?.show(pH);
  };
  range.oninput = update;
  update();
  void Promise.all([import('./demo'), document.fonts.load('600 50px "Montserrat Variable"')]).then(([{ Demo }]) => {
    demo = new Demo($<HTMLCanvasElement>('demo-scene'));
    demo.show(Number(range.value));
  }).catch((error: unknown) => {
    // Sin WebGL la portada sigue funcionando, solo que sin el vaso.
    console.error(error);
    $('demo-scene').hidden = true;
  });
  addEventListener('resize', () => demo?.wake());
}

// ---------- Laboratorio ----------

let activity: ActivityId = 'materiales';
let level = new Level1();
let sorting = new Sorting();
const newBenches = () => {
  const { item } = table();
  return {
    mezcla: new Mixture(activity === 'mezcla' ? item as ExerciseId : null),
    precipitados: new Precipitation(activity === 'precipitados' ? item as ReactionId : null),
    gases: new GasRun(activity === 'gases' ? item as GasId : null),
    calor: new HeatRun(activity === 'calor' ? item as HeatId : undefined, mode),
    leyes: item === 'graham' ? new GrahamRun(mode) : new MolarRun(mode),
    soluciones: item === 'dilucion' || item === 'naoh' ? new SolutionRun(item, mode) : new SolubilityRun(mode),
    cinetica: new KineticsRun(activity === 'cinetica' ? item as KineticsId : 'concentracion', mode),
    organica: item === 'slime' ? new SlimeRun(mode) : item === 'jabon' ? new SoapRun(mode) : item === 'aspirina' ? new AspirinRun(mode) : item === 'justo' ? new RightRun(mode) : new StarchRun(mode),
    ambiente: item === 'lluvia' ? new RainRun(mode) : item === 'color' ? new ColorRun(mode) : item === 'plasticos' ? new PlasticRun(mode) : item === 'cobre' ? new CopperRun(mode) : new TurbidRun(mode),
    mol: activity === 'mol' && item === 'moles' ? new MoleRun(mode) : item === 'hidrato' || item === 'oxido' ? new FormulaRun(item, mode) : new ClipRun(mode),
    estados: activity === 'estados' && item === 'particulas' ? new LensRun(mode) : item === 'yodo' ? new IodineRun(mode) : item === 'incognita' ? new MeltRun(mode) : item === 'presion' ? new VacuumRun(mode) : new CurveRun(mode),
    precision: activity === 'precision' && item !== 'volumen' ? new WeighRun(item as WeighId, mode) : new VolumeRun(mode),
    tipos: activity !== 'tipos' ? new TubeRun('redox', mode) : item === 'trio' ? new TrioRun(mode) : item === 'masa' ? new BakeRun(mode) : new TubeRun(item as TubeId, mode),
    separar: item === 'leche' ? new MilkRun(mode) : activity === 'separar' && item === 'alcohol' ? new StillRun(mode) : new InkRun(mode),
    llama: new FlameRun(activity === 'llama' ? item as FlameId : 'aire', mode),
    masa: activity === 'masa' && item === 'lana' ? new WoolRun(mode) : new BottleRun(activity === 'masa' ? item as BottleId : 'azucar', mode),
    densidad: activity === 'densidad' && item !== 'liquidos' ? new SolidRun(item as SolidId, mode) : new LiquidRun(mode),
    electroquimica: activity === 'electroquimica' && item !== 'pila' ? new ElectrolysisRun(item as ElectrolysisId, mode) : new GalvanicRun(mode),
    titulacion: new TitrationRun(activity === 'titulacion' ? item as TitrationId : 'hcl', mode),
    equilibrio: new HydrolysisRun(activity === 'equilibrio' ? item as HydrolysisId : 'sales', mode),
  };
};
let benches = newBenches();
/** Lo que está ahora sobre la mesa. */
const onBench = () => (activity === 'materiales' || activity === 'acidos' ? null : benches[activity]);
/** Práctica en curso, de las que tienen reporte. */
const practice = () => onBench() ?? sorting;

function restart(): void {
  sorting = new Sorting(mode);
  benches = newBenches();
  report = null;
  confirming = false;
}

let renderer: WebGLRenderer | null = null;
const stages: Partial<Record<ActivityId | 'graham' | `soluciones-${string}` | `cinetica-${string}` | `titulacion-${string}` | `equilibrio-${string}` | `electroquimica-${string}` | `densidad-${string}` | `masa-${string}` | `llama-${string}` | `separar-${string}` | `tipos-${string}` | `precision-${string}` | `estados-${string}` | `mol-${string}` | `ambiente-${string}` | `organica-${string}`, Stage>> = {};
/** Escena en uso. */
let lab: Stage | null = null;
let tracker: HandTracker | null = null;
let useHands = false;
let running = false;
let wasPinching = false;
/** Hay que mostrar la mano abierta antes de agarrar; evita tomar cosas al reaparecer con el puño cerrado. */
let armed = false;
let handSeen = 0;
let notice = '';
let wakeLock: WakeLockSentinel | null = null;

const video = $<HTMLVideoElement>('camera');
const canvas = $<HTMLCanvasElement>('scene');
/** Símbolo de la mano. El texto solo lo leen los lectores de pantalla. */
const HAND = {
  cargando: ['mano', 'Preparando la cámara'],
  buscando: ['mano', 'Muestra una mano'],
  lejos: ['mano', 'Aleja la mano: debe verse entera'],
  cerrada: ['pinza', 'Abre la mano'],
  vista: ['mano', 'Mano detectada'],
  pinza: ['pinza', 'Dedos juntos'],
  tomado: ['puno', 'En la mano'],
} as const;
function status(state: keyof typeof HAND | null): void {
  const box = $('hand');
  if (box.dataset.state === (state ?? '')) return;
  box.dataset.state = state ?? '';
  box.hidden = !state;
  const [icon, text] = state ? HAND[state] : ['mano', ''];
  $('hand-icon').setAttribute('href', `#i-${icon}`);
  $('hand-status').textContent = text;
}

async function keepAwake(): Promise<void> {
  try {
    if (running) wakeLock = await navigator.wakeLock?.request('screen');
  } catch { /* Opcional: sin esto la pantalla se apaga como siempre. */ }
}

async function loadStage(id: ActivityId): Promise<Stage> {
  const [{ createRenderer }] = await Promise.all([import('./stage'), document.fonts.load('650 84px "Montserrat Variable"')]);
  renderer ??= createRenderer(canvas);
  if (id === 'acidos') {
    const { Lab } = await import('./lab');
    return (stages[id] ??= new Lab(renderer, () => level));
  }
  if (id === 'mezcla') {
    const { MixLab } = await import('./mixlab');
    return (stages[id] ??= new MixLab(renderer, () => benches.mezcla));
  }
  if (id === 'precipitados') {
    const { PrecipLab } = await import('./preciplab');
    return (stages[id] ??= new PrecipLab(renderer, () => benches.precipitados));
  }
  if (id === 'gases') {
    const { GasLab } = await import('./gaslab');
    return (stages[id] ??= new GasLab(renderer, () => benches.gases));
  }
  if (id === 'calor') {
    const { HeatLab } = await import('./heatlab');
    return (stages[id] ??= new HeatLab(renderer, () => benches.calor));
  }
  if (id === 'leyes' && table().item === 'graham') {
    const { GrahamLab } = await import('./grahamlab');
    return (stages.graham ??= new GrahamLab(renderer, () => benches.leyes as GrahamRun));
  }
  if (id === 'leyes') {
    const { MolarLab } = await import('./molarlab');
    return (stages[id] ??= new MolarLab(renderer, () => benches.leyes as MolarRun));
  }
  if (id === 'soluciones') {
    // Cada mesa tiene su propio estante de productos.
    const item = table().item as SolutionId | 'solubilidad';
    if (item === 'solubilidad') {
      const { SolubilityLab } = await import('./solubilitylab');
      return (stages[`soluciones-${item}-${mode}`] ??= new SolubilityLab(renderer, () => benches.soluciones as SolubilityRun));
    }
    const { SolutionLab } = await import('./solutionlab');
    return (stages[`soluciones-${item}`] ??= new SolutionLab(renderer, () => benches.soluciones as SolutionRun));
  }
  if (id === 'cinetica') {
    const { KineticsLab, kineticsKey } = await import('./kineticslab');
    const { item, count } = benches.cinetica;
    return (stages[kineticsKey(item, count)] ??= new KineticsLab(renderer, () => benches.cinetica));
  }
  if (id === 'llama') {
    const { FlameLab } = await import('./flamelab');
    const { item } = benches.llama;
    // Las placas de las incógnitas cambian en cada práctica: las pone la propia escena.
    return (stages[`llama-${item}`] ??= new FlameLab(renderer, () => benches.llama));
  }
  if (id === 'organica') {
    const { AspirinLab, RightLab, SlimeLab, SoapLab, StarchLab } = await import('./organiclab');
    const { organica: run } = benches;
    if (run instanceof SlimeRun) return (stages['organica-slime'] ??= new SlimeLab(renderer, () => benches.organica as SlimeRun));
    if (run instanceof SoapRun) return (stages['organica-jabon'] ??= new SoapLab(renderer, () => benches.organica as SoapRun));
    if (run instanceof AspirinRun) return (stages['organica-aspirina'] ??= new AspirinLab(renderer, () => benches.organica as AspirinRun));
    if (run instanceof RightRun) return (stages['organica-justo'] ??= new RightLab(renderer, () => benches.organica as RightRun));
    return stages['organica-papa'] ??= new StarchLab(renderer, () => benches.organica as StarchRun);
  }
  if (id === 'ambiente') {
    const { ColorLab, FilterLab, PlasticLab, RainLab } = await import('./envlab');
    const { ambiente: run } = benches;
    if (run instanceof RainRun) return (stages['ambiente-lluvia'] ??= new RainLab(renderer, () => benches.ambiente as RainRun));
    if (run instanceof ColorRun) return (stages['ambiente-color'] ??= new ColorLab(renderer, () => benches.ambiente as ColorRun));
    if (run instanceof PlasticRun) return (stages['ambiente-plasticos'] ??= new PlasticLab(renderer, () => benches.ambiente as PlasticRun));
    return stages[`ambiente-${run.item}`] ??= new FilterLab(renderer, () => benches.ambiente as TurbidRun | CopperRun);
  }
  if (id === 'mol') {
    const { ClipLab, FormulaLab, MolarLab: MoleLab } = await import('./molelab');
    const { mol: run } = benches;
    if (run instanceof FormulaRun) return stages[`mol-${run.item}`] ??= new FormulaLab(renderer, () => benches.mol as FormulaRun);
    return run instanceof MoleRun ? (stages['mol-moles'] ??= new MoleLab(renderer, () => benches.mol as MoleRun)) : (stages['mol-clips'] ??= new ClipLab(renderer, () => benches.mol as ClipRun));
  }
  if (id === 'estados') {
    const { CurveLab, IodineLab, LensLab, MeltLab, VacuumLab } = await import('./stateslab');
    const { estados: run } = benches;
    if (run instanceof CurveRun) return stages['estados-curva'] ??= new CurveLab(renderer, () => benches.estados as CurveRun);
    if (run instanceof LensRun) return stages['estados-particulas'] ??= new LensLab(renderer, () => benches.estados as LensRun);
    if (run instanceof IodineRun) return stages['estados-yodo'] ??= new IodineLab(renderer, () => benches.estados as IodineRun);
    if (run instanceof MeltRun) return stages['estados-incognita'] ??= new MeltLab(renderer, () => benches.estados as MeltRun);
    return stages['estados-presion'] ??= new VacuumLab(renderer, () => benches.estados as VacuumRun);
  }
  if (id === 'precision') {
    const { VolumeLab, WeighLab } = await import('./precisionlab');
    const { precision: run } = benches;
    return run instanceof WeighRun ? (stages[`precision-${run.item}`] ??= new WeighLab(renderer, () => benches.precision as WeighRun))
      : (stages[`precision-volumen-${run.mode}`] ??= new VolumeLab(renderer, () => benches.precision as VolumeRun));
  }
  if (id === 'tipos') {
    const { BakeLab, TrioLab, TubeLab } = await import('./typeslab');
    const { tipos: run } = benches;
    if (run instanceof TrioRun) return (stages['tipos-trio'] ??= new TrioLab(renderer, () => benches.tipos as TrioRun));
    if (run instanceof BakeRun) return (stages['tipos-masa'] ??= new BakeLab(renderer, () => benches.tipos as BakeRun));
    return (stages[`tipos-${run.item}`] ??= new TubeLab(renderer, () => benches.tipos as TubeRun));
  }
  if (id === 'separar') {
    const { InkLab, MilkLab, StillLab } = await import('./stilllab');
    const { separar: run } = benches;
    if (run instanceof MilkRun) return (stages['separar-leche'] ??= new MilkLab(renderer, () => benches.separar as MilkRun));
    if (run instanceof StillRun) return (stages['separar-alcohol'] ??= new StillLab(renderer, () => benches.separar as StillRun));
    return (stages[`separar-tinta-${run.mode}`] ??= new InkLab(renderer, () => benches.separar as InkRun));
  }
  if (id === 'masa') {
    const { BottleLab, WoolLab } = await import('./masslab');
    const { masa: run } = benches;
    return (stages[`masa-${run.item}`] ??= run.item === 'lana'
      ? new WoolLab(renderer, () => benches.masa as WoolRun) : new BottleLab(renderer, () => benches.masa as BottleRun));
  }
  if (id === 'densidad') {
    const { LiquidLab, SolidLab } = await import('./densitylab');
    const { densidad: run } = benches;
    return (stages[`densidad-${run.item}-${run.mode}`] ??= run.item === 'liquidos'
      ? new LiquidLab(renderer, () => benches.densidad as LiquidRun) : new SolidLab(renderer, () => benches.densidad as SolidRun));
  }
  if (id === 'electroquimica') {
    const { ElectrolysisLab, GalvanicLab } = await import('./cellslab');
    const { electroquimica: run } = benches;
    return (stages[`electroquimica-${run.item === 'pila' ? 'pila' : run.samples.length}`] ??= run.item === 'pila'
      ? new GalvanicLab(renderer, () => benches.electroquimica as GalvanicRun) : new ElectrolysisLab(renderer, () => benches.electroquimica as ElectrolysisRun));
  }
  if (id === 'titulacion') {
    const { TitrationLab } = await import('./titrationlab');
    const { item, dilutes } = benches.titulacion;
    return (stages[`titulacion-${item}-${dilutes}`] ??= new TitrationLab(renderer, () => benches.titulacion));
  }
  if (id === 'equilibrio') {
    const { HydrolysisLab } = await import('./hydrolysislab');
    return (stages[`equilibrio-${benches.equilibrio.item}`] ??= new HydrolysisLab(renderer, () => benches.equilibrio));
  }
  const { Storeroom } = await import('./storeroom');
  return (stages[id] ??= new Storeroom(renderer, () => sorting));
}

async function enter(spot: Spot, withHands: boolean): Promise<void> {
  chosen = spot;
  const id = activity = LABS[spot.lab].id!;
  mode = table().mode;
  lab = null;
  level = new Level1();
  restart();
  helping = false;
  folded = true;
  asking = '';
  $('lab').dataset.activity = id;
  notice = '';
  useHands = false;
  running = true;
  campus?.stop();
  $('home').hidden = $('campus').hidden = true;
  $('lab').hidden = false;
  renderPanel();
  const stage = await loadStage(id);
  // Se pudo salir, o entrar a otra actividad, mientras cargaba.
  if (!running || activity !== id || lab) return;
  lab = stage;
  layout();
  previous = performance.now();
  requestAnimationFrame(loop);
  void keepAwake();
  if (withHands) await startCamera('environment');
}

async function startCamera(facing: 'environment' | 'user'): Promise<void> {
  status('cargando');
  const flip = $<HTMLButtonElement>('flip');
  flip.disabled = true;
  try {
    const { HandTracker } = await import('./hands');
    tracker ??= new HandTracker(video);
    video.classList.add('on');
    await tracker.start(facing);
    if (!running) return stopCamera();
    useHands = true;
    handSeen = performance.now();
    flip.hidden = false;
  } catch (error) {
    console.error(error);
    stopCamera();
    const name = error instanceof DOMException ? error.name : '';
    notice =
      name === 'NotAllowedError' ? 'No hay permiso para usar la cámara. Puedes darlo en los ajustes del sitio, o seguir arrastrando con el dedo.'
      : name === 'SecurityError' ? 'La cámara solo funciona si la página se abre con https. Puedes seguir arrastrando con el dedo.'
      : 'No se pudo iniciar la cámara o el reconocimiento de manos. Puedes seguir arrastrando con el dedo.';
  } finally {
    flip.disabled = false;
    renderPanel();
  }
}

function stopCamera(): void {
  tracker?.stop();
  video.classList.remove('on');
  useHands = false;
  wasPinching = armed = false;
  lab?.release();
  $('cursor').hidden = true;
  $('flip').hidden = true;
  status(null);
}

function exit(): void {
  running = false;
  stopCamera();
  void wakeLock?.release();
  wakeLock = null;
  $('lab').hidden = true;
  if (walking) return void openCampus();
  $('home').hidden = false;
  renderHome();
  demo?.wake();
}

const low = matchMedia('(orientation: landscape) and (max-height: 600px)');

function layout(): void {
  if (!lab || !running) return;
  const panel = $('panel').getBoundingClientRect();
  const side = panel.left > 0;
  lab.resize(innerWidth, innerHeight, {
    // En horizontal los botones quedan en las esquinas: lo demás puede subir entre ellos.
    top: low.matches ? 10 : $('bar').getBoundingClientRect().bottom + 8,
    right: side ? panel.width : 0,
    bottom: side ? 0 : panel.height,
  });
}

function grab(x: number, y: number, roll: number | null): void {
  const id = lab?.grab(x, y, roll);
  if (!id) return;
  const before = notice;
  notice = lab!.holding ? '' : whyNot(id);
  if (notice !== before) renderPanel();
}

function whyNot(id: string): string {
  const bench = onBench();
  if (bench) {
    const { active } = bench;
    return active === 'estufa' ? 'Primero toma la estufa y devuélvela a su estante.' : active === 'mechero' ? 'Primero toma el mechero y devuélvelo a su estante.' : '';
  }
  if (activity !== 'acidos') return '';
  if (id === 'gotero') return level.phase === 'verter' ? 'Primero llena el vaso hasta la marca de 50 mL.' : '';
  if (level.tested.includes(id)) return 'Esa sustancia ya está en la escala. Elige otra.';
  if (level.phase === 'verter') return 'Mezclar sustancias sin saber cómo reaccionan es peligroso. Vacía el vaso antes de cambiar.';
  return '';
}

/** Cambia cuando el panel debe decir otra cosa. */
function progress(): string {
  const bench = onBench();
  if (bench) {
    const { phase, active, enough, used, wrong, stored, misstored, message, refused } = bench;
    return [phase, active, enough, used.length, wrong.length, [...stored], misstored.length, message, refused, 'ready' in bench && bench.ready, 'near' in bench && [bench.near, 'pink' in bench && bench.pink > 0], 'stage' in bench && bench.stage, 'steady' in bench && bench.steady, 'volume' in bench && [45, 90].filter((v) => Number(bench.volume) >= v).length].join(' ');
  }
  return activity === 'acidos' ? `${level.phase} ${level.current?.id}` : `${sorting.phase} ${sorting.round} ${[...sorting.placed]} ${sorting.totalMisses}`;
}
let shownProgress = '';

let previous = 0;
function loop(now: number): void {
  if (!running || !lab) return;
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  const started = performance.now();
  if (useHands && tracker) followHand(now);
  lab.busy = (performance.now() - started) / 1000;
  lab.update(dt);
  if (progress() !== shownProgress) {
    confirming = false;
    renderPanel();
  }
  if (onBench()) renderGauge();
  requestAnimationFrame(loop);
}

function followHand(now: number): void {
  const hand = tracker!.poll(now, { width: innerWidth, height: innerHeight });
  const cursor = $('cursor');
  cursor.hidden = !hand;
  if (!hand) {
    if (wasPinching) {
      lab!.release();
      armed = false;
    }
    wasPinching = false;
    // Si estaba abierta y se pierde un instante, al reaparecer cerrada todavía puede agarrar.
    if (now - handSeen > 1500) armed = false;
    // Pasado un rato, lo más común es que la mano esté demasiado cerca.
    status(now - handSeen > 5000 ? 'lejos' : 'buscando');
    return;
  }
  handSeen = now;
  cursor.style.transform = `translate(${hand.x}px, ${hand.y}px)`;
  cursor.classList.toggle('pinching', hand.pinching);
  if (!hand.pinching) armed = true;
  if (hand.pinching && !wasPinching && armed) {
    const target = document.elementFromPoint(hand.x, hand.y)?.closest('button');
    // Salir y girar la cámara quedan para el dedo: cerca del borde se tocarían sin querer.
    if (target?.matches('#exit, #flip')) { /* nada */ }
    else if (target) target.click();
    else grab(hand.x, hand.y, hand.roll);
  } else if (!hand.pinching && wasPinching) {
    lab!.drop();
  }
  wasPinching = hand.pinching;
  lab!.move(hand.x, hand.y, hand.roll);
  status(lab!.holding ? 'tomado' : !armed ? 'cerrada' : hand.pinching ? 'pinza' : 'vista');
}

// ---------- Panel ----------

const NAMES: [Category, string][] = [['acido', 'Ácido'], ['neutro', 'Neutro'], ['base', 'Base']];
const IN_TEXT: Record<Category, string> = { acido: 'ácido', neutro: 'neutro', base: 'base' };
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Ejecuta una acción del estudiante y actualiza el panel. */
const act = (text: string, run: () => void, className = '') =>
  button(text, () => { run(); notice = ''; renderPanel(); }, className);

const list = (names: string[]) => new Intl.ListFormat('es').format(names);

/** Se pidió finalizar y falta confirmarlo. */
let confirming = false;

/** Opciones que pueden esperar: no hacen que el menú se despliegue. */
const optional = (node: HTMLButtonElement) => { node.dataset.optional = ''; return node; };
const finishButton = () => optional(act('Finalizar práctica', () => { confirming = true; }, 'half'));

function talkConfirm(): Talk {
  return {
    title: '¿Finalizar la práctica ahora?',
    body: `${activity === 'materiales' ? `Ubicaste ${sorting.placed.size} de ${MATERIALS.length} materiales. ` : ''}El reporte indicará lo que quedó pendiente.`,
    actions: [
      act('Seguir', () => { confirming = false; }),
      act('Finalizar', () => {
        confirming = false;
        practice().finish();
        void makeReport().catch(console.error);
      }, 'primary'),
    ],
  };
}

/** Se guarda el avance y se prepara el PDF: el menú de compartir debe abrirse enseguida del toque. */
function complete(): void {
  markDone(chosen.lab, chosen.experiment);
  if (activity !== 'acidos') void makeReport().catch(console.error);
}

const closing = () => [
  ...(canSend() ? [button('Enviar reporte', (e) => void deliver(e, send), 'primary wide')] : []),
  button(canSend() ? 'Descargar' : 'Descargar PDF', (e) => void deliver(e, async (file) => (await import('./report')).download(file)),
    canSend() ? '' : 'primary wide'),
  act('Repetir', restart),
  button('Salir del experimento', exit),
];

function talkSorting(): Talk {
  const { phase, last, round } = sorting;
  const advanced = sorting.mode === 'avanzado';
  if (advanced && (phase === 'ordenar' || phase === 'ordenado')) return talkAdvanced();
  if (phase === 'ordenar') {
    if (!last) {
      return {
        title: round ? 'Ahora, los materiales para separar mezclas' : 'Lleva cada material a su nombre',
        body: useHands
          ? 'Junta el pulgar y el índice para tomar un material. Abre la mano sobre su nombre para dejarlo.'
          : 'Arrastra un material del estante desordenado y suéltalo sobre su nombre.',
        actions: [finishButton()],
      };
    }
    const { item, slot } = last;
    if (item === slot) return { title: `${item.name}: correcto`, body: item.use, actions: [finishButton()] };
    return {
      title: `No es ${slot.called}`,
      body: `${capitalize(slot.called)} ${slot.look}. ${sorting.reveal ? 'El nombre correcto está iluminado.' : 'Compara y prueba otra vez.'}`,
      actions: [finishButton()],
    };
  }
  if (phase === 'ordenado') {
    return {
      title: `${last!.item.name}: correcto`,
      body: last!.item.use,
      actions: [act(round + 1 < ROUNDS.length ? 'Estante ordenado. Ir al siguiente' : 'Ir a la pregunta final', () => sorting.next(), 'primary'), finishButton()],
    };
  }
  if (phase === 'pregunta') {
    return {
      title: QUESTION.question,
      body: sorting.wrongOptions.at(-1)?.feedback ?? (advanced ? 'Pregunta final. Tienes un solo intento.' : 'Pregunta final. Piensa en cuál mide con más exactitud.'),
      actions: [...QUESTION.options.map((option) => act(option.text, () => {
        sorting.answer(option);
        if (sorting.complete) complete();
      }, 'primary')), finishButton()],
    };
  }
  return {
    title: sorting.complete
      ? `${student}, ${advanced ? 'acertaste' : 'ubicaste'} ${sorting.hits} de ${MATERIALS.length}${advanced ? '' : ' al primer intento'}`
      : `${student}, ubicaste ${sorting.placed.size} de ${MATERIALS.length} materiales`,
    body: `${sorting.complete ? `${advanced && sorting.wrongOptions.length ? 'La respuesta era: fiola. ' : ''}${QUESTION.options.find((o) => o.correct)!.feedback}` : 'Práctica sin completar.'} ${
      canSend() ? 'Envía tu reporte a tu profesor o profesora.' : 'Descarga tu reporte para enviarlo a tu profesor o profesora.'}`,
    actions: closing(),
  };
}

function talkAdvanced(): Talk {
  const { phase, round, slots, corrected, full } = sorting;
  if (phase === 'ordenar') {
    return {
      title: full ? 'Revisa y entrega el estante' : round ? 'Segundo estante: separar mezclas' : 'Coloca cada material en su nombre',
      body: full
        ? 'Todavía puedes cambiar materiales de lugar. Al entregar verás los errores.'
        : 'No hay pistas. Puedes cambiar de lugar lo que ya colocaste.',
      actions: [...(full ? [act('Entregar estante', () => sorting.deliver(), 'primary wide')] : []), finishButton()],
    };
  }
  const wrong = slots.filter((m) => sorting.confusions(m.id).length);
  return {
    title: `Acertaste ${slots.length - wrong.length} de ${slots.length} en este estante`,
    body: !wrong.length ? 'Todos los materiales están en su nombre.'
      : corrected ? 'Este es el orden correcto.'
      : `Mal ubicados: ${list(wrong.map((m) => m.called.replace(/^(el|la) /, '')))}.`,
    actions: [
      act(round + 1 < ROUNDS.length ? 'Ir al siguiente estante' : 'Ir a la pregunta final', () => sorting.next(), 'primary wide'),
      ...(wrong.length ? [act(corrected ? 'Ver cómo lo dejé' : 'Ver orden correcto', () => { sorting.corrected = !corrected; })] : []),
      finishButton(),
    ],
  };
}

/** El PDF se arma en el dispositivo; solo sale de él si el estudiante lo envía. */
let report: Promise<File> | null = null;

function makeReport(): Promise<File> {
  report ??= import('./report').then(({ reportFile }) => reportFile(practice(), student));
  // Si falla, el siguiente toque lo intenta de nuevo.
  report.catch(() => { report = null; });
  return report;
}

const canSend = () => navigator.canShare?.({ files: [new File([''], 'reporte.pdf', { type: 'application/pdf' })] }) ?? false;

/** Abre el menú de compartir del teléfono. */
async function send(file: File): Promise<void> {
  try {
    await navigator.share({ files: [file], title: `Reporte de ${student}: ${LABS[chosen.lab].title}` });
  } catch (error) {
    // Cerrar el menú sin elegir una app no es un fallo.
    if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
  }
}

async function deliver(event: MouseEvent, how: (file: File) => Promise<void>): Promise<void> {
  const source = event.currentTarget as HTMLButtonElement;
  source.disabled = true;
  let failed = false;
  try {
    await how(await makeReport());
  } catch (error) {
    console.error(error);
    failed = true;
  }
  source.disabled = false;
  notice = failed ? `No se pudo entregar el reporte. Inténtalo otra vez${canSend() ? ' o descárgalo' : ''}.` : '';
  if (running && practice().phase === 'completo') renderPanel();
}

function talk(): Talk {
  if (activity !== 'acidos' && confirming) return talkConfirm();
  const context = { useHands, student, act, finishButton, closing, onComplete: complete };
  if (activity === 'mezcla') return talkMixture(benches.mezcla, context);
  if (activity === 'precipitados') return talkPrecipitation(benches.precipitados, context);
  if (activity === 'gases') return talkGas(benches.gases, context);
  if (activity === 'calor') return talkHeat(benches.calor, context);
  if (activity === 'leyes') return talkLaw(benches.leyes, context);
  if (activity === 'cinetica') return talkKinetics(benches.cinetica, context);
  if (activity === 'llama') return talkFlame(benches.llama, context);
  if (activity === 'organica') {
    const { organica: run } = benches;
    return run instanceof SlimeRun ? talkSlime(run, context) : run instanceof SoapRun ? talkSoap(run, context) : run instanceof AspirinRun ? talkAspirin(run, context) : run instanceof RightRun ? talkRight(run, context) : talkStarch(run, context);
  }
  if (activity === 'ambiente') {
    const { ambiente: run } = benches;
    return run instanceof RainRun ? talkRain(run, context) : run instanceof ColorRun ? talkColor(run, context) : run instanceof PlasticRun ? talkPlastic(run, context) : run instanceof CopperRun ? talkCopper(run, context) : talkTurbid(run, context);
  }
  if (activity === 'mol') {
    const { mol: run } = benches;
    return run instanceof FormulaRun ? talkFormula(run, context) : run instanceof MoleRun ? talkMoles(run, context) : talkClips(run, context);
  }
  if (activity === 'estados') {
    const { estados: run } = benches;
    return run instanceof CurveRun ? talkCurve(run, context) : run instanceof LensRun ? talkLens(run, context) : run instanceof IodineRun ? talkIodine(run, context) : run instanceof MeltRun ? talkMelt(run, context) : talkVacuum(run, context);
  }
  if (activity === 'precision') return benches.precision instanceof WeighRun ? talkWeigh(benches.precision, context) : talkVolume(benches.precision, context);
  if (activity === 'tipos') {
    const { tipos: run } = benches;
    return run instanceof TrioRun ? talkTrio(run, context) : run instanceof BakeRun ? talkBake(run, context) : talkTube(run, context);
  }
  if (activity === 'separar') {
    const { separar: run } = benches;
    return run instanceof InkRun ? talkInk(run, context) : run instanceof MilkRun ? talkMilk(run, context) : talkStill(run, context);
  }
  if (activity === 'masa') return benches.masa instanceof WoolRun ? talkWool(benches.masa, context) : talkBottle(benches.masa, context);
  if (activity === 'densidad') return benches.densidad instanceof SolidRun ? talkSolid(benches.densidad, context) : talkLiquid(benches.densidad, context);
  if (activity === 'electroquimica') return benches.electroquimica instanceof GalvanicRun ? talkGalvanic(benches.electroquimica, context) : talkElectrolysis(benches.electroquimica, context);
  if (activity === 'titulacion') return talkTitration(benches.titulacion, context);
  if (activity === 'equilibrio') return talkHydrolysis(benches.equilibrio, context);
  if (activity === 'soluciones') return benches.soluciones instanceof SolutionRun ? talkSolution(benches.soluciones, context) : talkSolubility(benches.soluciones, context);
  if (activity === 'materiales') return talkSorting();
  const { current, phase } = level;
  const count = level.tested.length;

  if (phase === 'verter' && !current) {
    return {
      title: count ? 'Elige la siguiente sustancia' : 'Elige una sustancia y viértela en el vaso',
      body: useHands
        ? 'Junta el pulgar y el índice para tomar un frasco. Llévalo sobre el vaso e inclina la mano.'
        : 'Arrastra un frasco con el dedo hasta ponerlo encima del vaso.',
    };
  }
  if (phase === 'verter') {
    return {
      title: `${capitalize(current!.name)}: vierte 50 mL`,
      body: `${current!.detail}. Sigue hasta la marca más alta del vaso.`,
      actions: [optional(act('Vaciar y elegir otra', () => level.empty()))],
    };
  }
  if (phase === 'predecir') {
    return {
      title: '¿Qué esperas que sea?',
      body: `Haz una predicción sobre ${current!.name} antes de usar el indicador. No se califica.`,
      actions: NAMES.map(([category, text]) => act(text, () => level.predict(category))),
    };
  }
  if (phase === 'indicador') {
    return {
      title: 'Comprueba tu predicción',
      body: 'Lleva el gotero sobre el vaso. El indicador universal cambia de color según el pH.',
    };
  }
  if (phase === 'responder') {
    const { hints, lastWrong } = level;
    const actions = NAMES.map(([category, text]) => act(text, () => level.answer(category), 'primary'));
    if (hints < MAX_HINTS) actions.push(act(hints ? 'Otra pista' : 'Ver una pista', () => level.askHint(), 'quiet'));
    return {
      title: lastWrong ? 'Aún no. Revisa esta pista'
        : hints ? 'Una pista'
        : `El líquido se volvió ${indicatorColorName(current!.pH)}`,
      body: hints ? hintText(current!, hints) : 'Busca ese color en la escala. ¿Qué es la sustancia?',
      actions,
    };
  }
  if (phase === 'resultado') {
    const { pH, id, fact } = current!;
    const expected = level.predictions.get(id)!;
    const left = SUBSTANCES.length - count;
    return {
      title: level.predictionCameTrue ? 'Correcto, como predijiste' : `Correcto. Habías predicho: ${IN_TEXT[expected]}`,
      body: fact,
      numbers: `pH ${formatPH(pH)}; [H⁺] = ${formatScientific(hydrogenConcentration(pH))} mol/L`,
      actions: [act(left ? `Lavar el vaso y seguir (${left === 1 ? 'falta 1' : `faltan ${left}`})` : 'Ir a la pregunta final', () => level.empty(), 'primary')],
    };
  }
  if (phase === 'reto') {
    return {
      title: CHALLENGE.question,
      body: level.challengeWrong?.feedback ?? 'Pregunta final. Piensa en cómo cambia [H⁺] a lo largo de la escala.',
      actions: CHALLENGE.options.map((option) => act(option.text, () => {
        level.answerChallenge(option);
        if (level.phase === 'completo') complete();
      }, 'primary')),
    };
  }
  const surprises = level.surprises.map((s) => s.name);
  return {
    title: 'Ácidos y bases: completado',
    body: `${CHALLENGE.options.find((o) => o.correct)!.feedback} ${
      surprises.length ? `Conviene repasar lo que no esperabas: ${list(surprises)}.` : 'Todas tus predicciones se cumplieron.'}`,
    actions: [
      act('Repetir', () => { level = new Level1(); }),
      button('Salir del experimento', exit, 'primary'),
    ],
  };
}

/** La reacción de este momento, o que no hay ninguna. */
function chemistry(): Chemistry & { title?: string } {
  const bench = onBench();
  if (bench) return bench.chemistry;
  if (activity === 'materiales') return { now: false, note: 'Ordenar materiales no cambia ninguna sustancia.' };
  const { current, phase } = level;
  if (!current) return { now: false, note: 'El vaso está vacío.' };
  // La reacción diría si es ácido o base antes de predecirlo.
  if (phase === 'verter' || phase === 'predecir') return { now: false, title: 'Primero haz tu predicción', note: 'Después verás aquí la reacción.' };
  return { now: true, equation: current.reaction, note: current.id === 'jabon' ? 'Ocurre en el agua. R es la cadena larga del jabón.' : 'Ocurre en el agua. Más H⁺ la hace ácida y más OH⁻, básica.' };
}

let helping = false;
function renderHelp(): void {
  $('help').setAttribute('aria-expanded', String(helping));
  $('reaction').hidden = !helping;
  if (!helping) return;
  const { now, equation, note, title } = chemistry();
  const parts = [el('h2', title ?? (now ? 'Reacción química' : 'No hay reacción'))];
  if (now && equation) parts.push(el('p', equation, 'equation'));
  parts.push(el('p', note));
  if (!now && equation) parts.push(el('p', 'Lo que ya ocurrió:'), el('p', equation, 'equation'));
  $('reaction').replaceChildren(...parts);
}

/** Menú plegado: solo una franja con la indicación, para que los materiales se vean más grandes. */
let folded = true;
/** Lo último que esperaba una respuesta; vacío si no hay nada que elegir. */
let asking = '';

function renderFold(title: string, actions: HTMLButtonElement[]): void {
  const asked = actions.some((a) => a.dataset.optional === undefined) ? title : '';
  if (asked !== asking) folded = !asked;
  asking = asked;
  $('lab').classList.toggle('folded', folded);
  $('fold').setAttribute('aria-expanded', String(!folded));
  $('fold').setAttribute('aria-label', folded ? 'Desplegar menú' : 'Plegar menú');
}

function toggleFold(): void { folded = !folded; renderPanel(); }

function renderPanel(): void {
  shownProgress = progress();
  const { title, body, numbers, actions = [] } = talk();
  const message = [el('h2', title), el('p', notice || body)];
  if (numbers) message.push(el('p', numbers, 'numbers'));
  $('message').replaceChildren(...message);
  $('actions').replaceChildren(...actions);
  renderFold(title, actions);
  renderScale();
  renderGauge();
  renderHelp();
  layout();
}

const css = (pH: number) => `rgb(${universalIndicator(pH).join(' ')})`;
document.documentElement.style.setProperty(
  '--escala', `linear-gradient(90deg, ${Array.from({ length: 15 }, (_, i) => css(i)).join(', ')})`);

/** Barra con el avance de lo que se está haciendo sobre la mesa. */
function renderGauge(): void {
  const gauge = onBench()?.gauge ?? null;
  const bar = $('gauge');
  bar.hidden = !gauge;
  if (!gauge) return;
  bar.dataset.state = gauge.state;
  bar.setAttribute('aria-valuenow', String(Math.round(gauge.value * 100)));
  bar.setAttribute('aria-valuetext', gauge.text);
  bar.style.setProperty('--value', `${gauge.value * 100}%`);
  bar.style.setProperty('--mark', gauge.mark ? `${gauge.mark * 100}%` : '-10px');
  const text = $('gauge-text');
  if (text.textContent !== gauge.text) text.textContent = gauge.text;
}

function renderScale(): void {
  $('scale').hidden = activity !== 'acidos';
  const ends = el('div', '', 'ends');
  ends.append(el('span', '0 ácido'), el('span', '7 neutro'), el('span', '14 base'));
  const at = (pH: number, className: string) => {
    const node = el('div', '', className);
    node.style.left = `${(pH / 14) * 100}%`;
    return node;
  };
  const marks = SUBSTANCES.filter((s) => level.tested.includes(s.id)).map((s) => {
    const mark = at(s.pH, s === level.current ? 'mark' : 'mark old');
    mark.style.background = css(s.pH);
    return mark;
  });
  if (level.phase === 'responder' && level.hints >= 2) marks.push(at(level.current!.pH, 'arrow'));
  $('scale').replaceChildren(el('div', '', 'track'), ends, ...marks);
}

// ---------- Eventos ----------

canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;
  canvas.setPointerCapture(e.pointerId);
  grab(e.clientX, e.clientY, null);
});
canvas.addEventListener('pointermove', (e) => { if (e.isPrimary && e.buttons) lab?.move(e.clientX, e.clientY, null); });
canvas.addEventListener('pointerup', (e) => { if (e.isPrimary) lab?.drop(); });
canvas.addEventListener('pointercancel', (e) => { if (e.isPrimary) lab?.release(); });
$('student').oninput = () => $<HTMLInputElement>('student').setCustomValidity('');
$('who-cancel').onclick = () => $<HTMLDialogElement>('who').close();
$('who-form').onsubmit = (e) => {
  e.preventDefault();
  const data = new FormData(e.currentTarget as HTMLFormElement);
  const input = $<HTMLInputElement>('student');
  const name = input.value.trim().replace(/\s+/g, ' ');
  const plain = LABS[pending.lab].id === 'acidos';
  if (!plain && !/[a-z0-9à-ÿ]/i.test(name)) {
    input.setCustomValidity('Escribe un nombre o pseudónimo con letras o números.');
    input.reportValidity();
    return;
  }
  if (!plain) student = name;
  $<HTMLDialogElement>('who').close();
  void enter(pending, data.get('control') === 'manos');
};
$('exit').onclick = exit;
$('fold').onclick = toggleFold;
$('message').onclick = () => { if (folded) toggleFold(); };
$('help').onclick = () => { helping = !helping; renderHelp(); };
$('flip').onclick = () => void startCamera(tracker?.facing === 'user' ? 'environment' : 'user');
addEventListener('resize', () => { layout(); if (!$('campus').hidden) campus?.resize(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) void keepAwake(); });

if (import.meta.env.DEV) {
  Object.assign(window, { illari: { level: () => level, sorting: () => sorting, mix: onBench, where: (id: string) => lab?.screenPosition(id), campus: () => campus } });
}
