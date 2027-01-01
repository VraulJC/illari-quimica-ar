import '@fontsource-variable/montserrat';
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
import type { Direction } from './building';
import { Campus } from './campus';
import { Basics, Gases, Precipitations } from './basics';
import { GasRun } from './gas';
import { talkGas, talkGases } from './gas-talk';
import { Mixture } from './mixture';
import { talkBasics, talkMixture } from './mixture-talk';
import { Precipitation } from './precipitation';
import { talkPrecipitation, talkPrecipitations } from './precipitation-talk';
import type { Chemistry } from './practice';
import type { Talk } from './talk';
import { MATERIALS, type Mode, QUESTION, ROUNDS, Sorting } from './materials';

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

type ActivityId = 'materiales' | 'mezcla' | 'precipitados' | 'gases' | 'acidos';
const DONE_KEYS: Record<ActivityId, string> = { materiales: 'illari.materiales', mezcla: 'illari.mezcla', precipitados: 'illari.precipitados', gases: 'illari.gases', acidos: 'illari.nivel1' };
const advancedKey = (id: ActivityId) => `${DONE_KEYS[id]}.avanzado`;
const LEVELS: { title: string; about: string; short?: string; id?: ActivityId }[] = [
  { id: 'materiales', title: 'Materiales de laboratorio', short: 'Materiales', about: 'Ordena un estante: lleva cada material a su nombre y descubre para qué sirve.' },
  { id: 'mezcla', title: 'Separación de mezclas', short: 'Mezclas', about: 'Haz tres separaciones cortas y, en avanzado, separa una mezcla de sal, caliza y arena.' },
  { id: 'precipitados', title: 'Precipitación y reactivo limitante', short: 'Precipitación', about: 'Mezcla dos líquidos, obtén un sólido de color y, en avanzado, calcula el rendimiento.' },
  { id: 'gases', title: 'Gases y rendimiento', short: 'Gases', about: 'Produce tres gases y reconócelos con fuego. En avanzado, obtén oxígeno y calcula el rendimiento.' },
  { id: 'acidos', title: 'Ácidos y bases', about: 'Predice si seis sustancias son ácidas, neutras o básicas y compruébalo con un indicador.' },
  { title: 'Concentraciones', about: 'Prepara soluciones y calcula su molaridad al diluirlas.' },
  { title: 'Titulación', about: 'Mide la concentración de un ácido con una base.' },
  { title: 'Equilibrio ácido-base', short: 'Equilibrio', about: 'Trabaja con Ka, pKa y soluciones amortiguadoras.' },
];

/** En qué dificultades se completó; vacío si en ninguna. */
function doneText(id: ActivityId): string {
  const basic = localStorage.getItem(DONE_KEYS[id]) !== null;
  const advanced = id !== 'acidos' && localStorage.getItem(advancedKey(id)) !== null;
  if (!basic && !advanced) return '';
  return `Completado${id === 'acidos' ? '' : basic && advanced ? ' en básico y avanzado' : advanced ? ' en avanzado' : ' en básico'}.`;
}

function renderHome(): void {
  $('levels').replaceChildren(
    ...LEVELS.map(({ id, title, about }, i) => {
      const li = el('li');
      li.append(el('h2', `Nivel ${i + 1}: ${title}`), el('p', id ? about : `${about} En preparación.`));
      const done = id && doneText(id);
      if (done) li.append(el('p', `${done} Puedes repetirlo cuando quieras.`));
      if (id) li.append(button(`Entrar al nivel ${i + 1}`, () => begin(id)));
      return li;
    }),
  );
}

/** Nombre o pseudónimo que sale en el reporte. Se olvida al cerrar la app. */
let student = '';
let mode: Mode = 'basico';
let pending: ActivityId = 'materiales';

/** Qué cambia entre básico y avanzado. */
const MODE_TEXT: Record<Exclude<ActivityId, 'acidos'>, [string, string]> = {
  materiales: ['Si te equivocas, recibes una pista y pruebas otra vez.', 'Sin pistas. Los errores se quedan y los ves al entregar.'],
  mezcla: ['Tres separaciones cortas, cada una por su cuenta y con pistas.', 'La mezcla completa de sal, caliza y arena, sin pistas.'],
  precipitados: ['Tres reacciones cortas, cada una por su cuenta y con pistas.', 'El experimento completo con PbI₂, sin pistas y con cálculos.'],
  gases: ['Tres gases, cada uno por su cuenta y con pistas.', 'Obtener O₂ calentando KClO₃, sin pistas y con cálculos.'],
};

/** Antes de empezar se elige cómo trabajar; las actividades con reporte piden además el nombre y la dificultad. */
function begin(id: ActivityId): void {
  pending = id;
  const plain = id === 'acidos';
  $('who-title').textContent = LEVELS.find((l) => l.id === id)!.title;
  $('who-person').hidden = $('who-mode').hidden = plain;
  const input = $<HTMLInputElement>('student');
  input.value = student;
  input.setCustomValidity('');
  if (!plain) [$('about-basic').textContent, $('about-advanced').textContent] = MODE_TEXT[id];
  const dialog = $<HTMLDialogElement>('who');
  dialog.returnValue = '';
  dialog.showModal();
  dialog.scrollTop = 0;
  // En el celular, el teclado taparía las opciones.
  if (!plain && matchMedia('(pointer: fine)').matches) input.select();
  else (document.activeElement as HTMLElement | null)?.blur();
}

// ---------- Plano ----------

let campus: Campus | null = null;
/** Se llegó a la sala caminando: al salir se vuelve al pasillo. */
let walking = false;

async function openCampus(): Promise<void> {
  walking = true;
  $('home').hidden = true;
  $('campus').hidden = false;
  await document.fonts.load('700 14px "Montserrat Variable"');
  if (!walking || running) return;
  campus ??= new Campus($<HTMLCanvasElement>('plan'), LEVELS.map((l) => !!l.id), { near: showRoom, enter: (i) => begin(LEVELS[i].id!) });
  campus.name = student;
  campus.start(LEVELS.map(({ id, title, short }) => ({ title: short ?? title, open: !!id, done: !!id && !!doneText(id) })));
}

function closeCampus(): void {
  walking = false;
  campus?.stop();
  $('campus').hidden = true;
  $('home').hidden = false;
  renderHome();
  demo?.wake();
}

function showRoom(index: number | null): void {
  const room = index === null ? null : LEVELS[index];
  $('room').replaceChildren(...(room
    ? [el('h2', `Nivel ${index! + 1}: ${room.title}`), el('p', room.id ? `${doneText(room.id)} Cruza la puerta para entrar.`.trim() : 'Esta sala está en preparación.')]
    : [el('h2', 'Laboratorio Illari'), el('p', 'Camina por el pasillo y cruza la puerta de una sala.')]));
}

/** Sale de la sala a la que se entró, o que se dejó sin empezar. */
function backToHall(): void {
  campus?.leave(LEVELS.findIndex((l) => l.id === pending));
  void openCampus();
}

for (const node of $('pad').querySelectorAll('button')) {
  const go = node.dataset.go as Direction;
  const lift = () => { campus?.lift(go); node.classList.remove('on'); };
  node.onpointerdown = (e) => { e.preventDefault(); node.setPointerCapture(e.pointerId); campus?.press(go); node.classList.add('on'); };
  node.onpointerup = node.onpointercancel = node.onlostpointercapture = lift;
  node.oncontextmenu = (e) => e.preventDefault();
}
$('walk').onclick = () => void openCampus();
$('leave').onclick = closeCampus;

const EXAMPLES: [number, string][] = [
  [0.8, 'ácido de batería'], [1.7, 'jugo gástrico'], [2.5, 'gaseosa cola'], [4.2, 'jugo de tomate'],
  [5, 'café'], [6.6, 'leche'], [7.4, 'sangre'], [8.1, 'agua de mar'], [9, 'pasta dental'],
  [10.5, 'leche de magnesia'], [11.5, 'amoníaco doméstico'], [12.6, 'lejía'],
];

let demo: Demo | null = null;

function setupDemo(): void {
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
/** Prácticas sobre la mesa: en básico, una serie de ejercicios cortos; en avanzado, la rutina completa. */
const newBenches = () => ({
  mezcla: { series: new Basics(), routine: new Mixture() },
  precipitados: { series: new Precipitations(), routine: new Precipitation() },
  gases: { series: new Gases(), routine: new GasRun() },
});
let benches = newBenches();
const onBench = () => (activity === 'materiales' || activity === 'acidos' ? null : benches[activity]);
/** Lo que está ahora sobre la mesa. */
const mixture = () => (mode === 'basico' ? benches.mezcla.series.current : benches.mezcla.routine);
const precipitation = () => (mode === 'basico' ? benches.precipitados.series.current : benches.precipitados.routine);
const gas = () => (mode === 'basico' ? benches.gases.series.current : benches.gases.routine);
const experiment = () => (activity === 'precipitados' ? precipitation() : activity === 'gases' ? gas() : mixture());
/** Práctica en curso, de las que tienen dificultad y reporte. */
function practice() {
  const bench = onBench();
  return !bench ? sorting : mode === 'basico' ? bench.series : bench.routine;
}

function restart(): void {
  sorting = new Sorting(mode);
  benches = newBenches();
  report = null;
  confirming = false;
}

let renderer: WebGLRenderer | null = null;
const stages: Partial<Record<ActivityId, Stage>> = {};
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
    return (stages[id] ??= new MixLab(renderer, mixture));
  }
  if (id === 'precipitados') {
    const { PrecipLab } = await import('./preciplab');
    return (stages[id] ??= new PrecipLab(renderer, precipitation));
  }
  if (id === 'gases') {
    const { GasLab } = await import('./gaslab');
    return (stages[id] ??= new GasLab(renderer, gas));
  }
  const { Storeroom } = await import('./storeroom');
  return (stages[id] ??= new Storeroom(renderer, () => sorting));
}

async function enter(id: ActivityId, withHands: boolean): Promise<void> {
  activity = id;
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
  if (walking) return backToHall();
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
  // Primero se elige qué ejercicio hacer.
  if (mode === 'basico' && onBench()?.series.choosing) return;
  const id = lab?.grab(x, y, roll);
  if (!id) return;
  const before = notice;
  notice = lab!.holding ? '' : whyNot(id);
  if (notice !== before) renderPanel();
}

function whyNot(id: string): string {
  if (onBench()) {
    const { active } = experiment();
    return active === 'estufa' ? 'Primero toma la estufa y devuélvela a su estante.' : active === 'mechero' ? 'Primero toma el mechero y devuélvelo a su estante.' : '';
  }
  if (activity !== 'acidos') return '';
  if (id === 'gotero') return level.phase === 'verter' ? 'Primero llena el vaso hasta la marca de 50 mL.' : '';
  if (level.tested.includes(id)) return 'Esa sustancia ya está en la escala. Elige otra.';
  if (level.phase === 'verter') return 'Mezclar sustancias sin saber cómo reaccionan es peligroso. Vacía el vaso antes de cambiar.';
  return '';
}

/** Cambia cuando el panel debe decir otra cosa. */
const progress = (): string => (activity === 'acidos' ? `${level.phase} ${level.current?.id}`
  : onBench() ? benchProgress()
  : `${sorting.phase} ${sorting.round} ${[...sorting.placed]} ${sorting.totalMisses}`);
function benchProgress(): string {
  const { phase, active, enough, used, wrong, stored, misstored, message, refused } = experiment();
  const { choosing, runs } = onBench()!.series;
  return [phase, active, enough, used.length, wrong.length, [...stored], misstored.length, message, refused, choosing, runs.size].join(' ');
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
  localStorage.setItem(mode === 'avanzado' ? advancedKey(activity) : DONE_KEYS[activity], '1');
  void makeReport().catch(console.error);
}

const closing = () => [
  ...(canSend() ? [button('Enviar reporte', (e) => void deliver(e, send), 'primary wide')] : []),
  button(canSend() ? 'Descargar' : 'Descargar PDF', (e) => void deliver(e, async (file) => (await import('./report')).download(file)),
    canSend() ? '' : 'primary wide'),
  act('Repetir', restart),
  button('Salir de la sala', exit),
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
    await navigator.share({ files: [file], title: `Reporte de ${student}: ${LEVELS.find((l) => l.id === activity)!.title}` });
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
  const { mezcla, precipitados, gases } = benches;
  if (activity === 'mezcla') return mode === 'basico' ? talkBasics(mezcla.series, context) : talkMixture(mezcla.routine, context);
  if (activity === 'precipitados') return mode === 'basico' ? talkPrecipitations(precipitados.series, context) : talkPrecipitation(precipitados.routine, context);
  if (activity === 'gases') return mode === 'basico' ? talkGases(gases.series, context) : talkGas(gases.routine, context);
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
        if (level.phase === 'completo') localStorage.setItem(DONE_KEYS.acidos, '1');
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
      button('Salir de la sala', exit, 'primary'),
    ],
  };
}

/** La reacción de este momento, o que no hay ninguna. */
function chemistry(): Chemistry & { title?: string } {
  const bench = onBench();
  if (bench && mode === 'basico' && bench.series.choosing) return { now: false, note: 'Todavía no has elegido qué hacer.' };
  if (bench) return experiment().chemistry;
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
  const gauge = onBench() ? experiment().gauge : null;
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
$<HTMLDialogElement>('who').onclose = () => { if (walking && $<HTMLDialogElement>('who').returnValue !== 'empezar') backToHall(); };
$('who-form').onsubmit = (e) => {
  e.preventDefault();
  const data = new FormData(e.currentTarget as HTMLFormElement);
  const input = $<HTMLInputElement>('student');
  const name = input.value.trim().replace(/\s+/g, ' ');
  if (pending !== 'acidos' && !/[a-z0-9à-ÿ]/i.test(name)) {
    input.setCustomValidity('Escribe un nombre o pseudónimo con letras o números.');
    input.reportValidity();
    return;
  }
  if (pending !== 'acidos') {
    student = name;
    mode = data.get('mode') as Mode;
  }
  $<HTMLDialogElement>('who').close('empezar');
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
  Object.assign(window, { illari: { level: () => level, sorting: () => sorting, mix: experiment, series: () => onBench()?.series, where: (id: string) => lab?.screenPosition(id), campus: () => campus } });
}
setupDemo();
renderHome();
