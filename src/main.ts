import '@fontsource-variable/outfit';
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
import { MATERIALS, QUESTION, ROUNDS, Sorting } from './materials';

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

type ActivityId = 'materiales' | 'acidos';
const DONE_KEYS: Record<ActivityId, string> = { materiales: 'illari.materiales', acidos: 'illari.nivel1' };
const LEVELS: { title: string; about: string; id?: ActivityId }[] = [
  { id: 'materiales', title: 'Materiales de laboratorio', about: 'Ordena un estante: lleva cada material a su nombre y descubre para qué sirve.' },
  { id: 'acidos', title: 'Ácidos y bases', about: 'Predice si seis sustancias son ácidas, neutras o básicas y compruébalo con un indicador.' },
  { title: 'Concentraciones', about: 'Prepara soluciones y calcula su molaridad al diluirlas.' },
  { title: 'Estequiometría', about: 'Encuentra el reactivo limitante y realiza una titulación.' },
  { title: 'Equilibrio ácido-base', about: 'Trabaja con Ka, pKa y soluciones amortiguadoras.' },
];

function renderHome(): void {
  $('levels').replaceChildren(
    ...LEVELS.map(({ id, title, about }, i) => {
      const li = el('li');
      li.append(el('h2', `Nivel ${i + 1}: ${title}`), el('p', id ? about : `${about} En preparación.`));
      if (id && localStorage.getItem(DONE_KEYS[id]) !== null) li.append(el('p', 'Completado. Puedes repetirlo cuando quieras.'));
      if (id) {
        const start = el('div', '', 'start');
        start.append(
          button('Usar cámara y manos', () => void enter(id, true), 'primary'),
          button('Usar solo la pantalla', () => void enter(id, false)),
        );
        li.append(start);
      }
      return li;
    }),
  );
}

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
  void Promise.all([import('./demo'), document.fonts.load('600 50px "Outfit Variable"')]).then(([{ Demo }]) => {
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
let notice = '';
let wakeLock: WakeLockSentinel | null = null;

const video = $<HTMLVideoElement>('camera');
const canvas = $<HTMLCanvasElement>('scene');
const status = (text: string) => { if ($('hand-status').textContent !== text) $('hand-status').textContent = text; };

async function keepAwake(): Promise<void> {
  try {
    if (running) wakeLock = await navigator.wakeLock?.request('screen');
  } catch { /* Opcional: sin esto la pantalla se apaga como siempre. */ }
}

async function loadStage(id: ActivityId): Promise<Stage> {
  const [{ createRenderer }] = await Promise.all([import('./stage'), document.fonts.load('650 84px "Outfit Variable"')]);
  renderer ??= createRenderer(canvas);
  if (id === 'acidos') {
    const { Lab } = await import('./lab');
    return (stages[id] ??= new Lab(renderer, () => level));
  }
  const { Storeroom } = await import('./storeroom');
  return (stages[id] ??= new Storeroom(renderer, () => sorting));
}

async function enter(id: ActivityId, withHands: boolean): Promise<void> {
  activity = id;
  lab = null;
  level = new Level1();
  sorting = new Sorting();
  $('lab').dataset.activity = id;
  notice = '';
  useHands = false;
  running = true;
  $('home').hidden = true;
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
  status('Preparando la cámara…');
  const flip = $<HTMLButtonElement>('flip');
  flip.disabled = true;
  try {
    const { HandTracker } = await import('./hands');
    tracker ??= new HandTracker(video);
    video.classList.add('on');
    await tracker.start(facing);
    if (!running) return stopCamera();
    useHands = true;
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
  status('');
}

function exit(): void {
  running = false;
  stopCamera();
  void wakeLock?.release();
  wakeLock = null;
  $('lab').hidden = true;
  $('home').hidden = false;
  renderHome();
  demo?.wake();
}

function layout(): void {
  if (!lab || !running) return;
  const panel = $('panel').getBoundingClientRect();
  const side = panel.left > 0;
  lab.resize(innerWidth, innerHeight, {
    top: $('bar').getBoundingClientRect().bottom + 8,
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
  if (activity !== 'acidos') return '';
  if (id === 'gotero') return level.phase === 'verter' ? 'Primero llena el vaso hasta la marca de 50 mL.' : '';
  if (level.tested.includes(id)) return 'Esa sustancia ya está en la escala. Elige otra.';
  if (level.phase === 'verter') return 'Mezclar sustancias sin saber cómo reaccionan es peligroso. Vacía el vaso antes de cambiar.';
  return '';
}

/** Cambia cuando el panel debe decir otra cosa. */
const progress = () => (activity === 'acidos'
  ? `${level.phase} ${level.current?.id}`
  : `${sorting.phase} ${sorting.round} ${sorting.placed.size} ${sorting.totalMisses}`);
let shownProgress = '';

let previous = 0;
function loop(now: number): void {
  if (!running || !lab) return;
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  if (useHands && tracker) followHand(now);
  lab.update(dt);
  if (progress() !== shownProgress) renderPanel();
  requestAnimationFrame(loop);
}

function followHand(now: number): void {
  const hand = tracker!.poll(now, { width: innerWidth, height: innerHeight });
  const cursor = $('cursor');
  cursor.hidden = !hand;
  if (!hand) {
    if (wasPinching) lab!.release();
    wasPinching = armed = false;
    status('Muestra una mano');
    return;
  }
  cursor.style.transform = `translate(${hand.x}px, ${hand.y}px)`;
  cursor.classList.toggle('pinching', hand.pinching);
  if (!hand.pinching) armed = true;
  if (hand.pinching && !wasPinching && armed) {
    const target = document.elementFromPoint(hand.x, hand.y);
    if (target instanceof HTMLButtonElement) target.click();
    else grab(hand.x, hand.y, hand.roll);
  } else if (!hand.pinching && wasPinching) {
    lab!.drop();
  }
  wasPinching = hand.pinching;
  lab!.move(hand.x, hand.y, hand.roll);
  status(lab!.holding ? 'En la mano' : armed ? 'Mano detectada' : 'Abre la mano');
}

// ---------- Panel ----------

const NAMES: [Category, string][] = [['acido', 'Ácido'], ['neutro', 'Neutro'], ['base', 'Base']];
const IN_TEXT: Record<Category, string> = { acido: 'ácido', neutro: 'neutro', base: 'base' };
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

interface Talk {
  title: string;
  body: string;
  numbers?: string;
  /** Algo que llenar, debajo del texto. */
  field?: HTMLElement;
  actions?: HTMLButtonElement[];
}

/** Ejecuta una acción del estudiante y actualiza el panel. */
const act = (text: string, run: () => void, className = '') =>
  button(text, () => { run(); notice = ''; renderPanel(); }, className);

const list = (names: string[]) => new Intl.ListFormat('es').format(names);

function talkSorting(): Talk {
  const { phase, last, round } = sorting;
  if (phase === 'ordenar') {
    if (!last) {
      return {
        title: round ? 'Ahora, los materiales para separar mezclas' : 'Lleva cada material a su nombre',
        body: useHands
          ? 'Junta el pulgar y el índice para tomar un material. Abre la mano sobre su nombre para dejarlo.'
          : 'Arrastra un material del estante desordenado y suéltalo sobre su nombre.',
      };
    }
    const { item, slot } = last;
    if (item === slot) return { title: `${item.name}: correcto`, body: item.use };
    return {
      title: `No es ${slot.called}`,
      body: `${capitalize(slot.called)} ${slot.look}. ${sorting.reveal ? 'El nombre correcto está iluminado.' : 'Compara y prueba otra vez.'}`,
    };
  }
  if (phase === 'ordenado') {
    return {
      title: `${last!.item.name}: correcto`,
      body: last!.item.use,
      actions: [act(round + 1 < ROUNDS.length ? 'Estante ordenado. Ir al siguiente' : 'Ir a la pregunta final', () => sorting.next(), 'primary')],
    };
  }
  if (phase === 'pregunta') {
    return {
      title: QUESTION.question,
      body: sorting.wrongOptions.at(-1)?.feedback ?? 'Pregunta final. Piensa en cuál mide con más exactitud.',
      actions: QUESTION.options.map((option) => act(option.text, () => {
        sorting.answer(option);
        if (sorting.phase === 'completo') localStorage.setItem(DONE_KEYS.materiales, '1');
      }, 'primary')),
    };
  }
  const { missed } = sorting;
  return {
    title: `Ubicaste ${MATERIALS.length - missed.length} de ${MATERIALS.length} al primer intento`,
    body: `${QUESTION.options.find((o) => o.correct)!.feedback} Descarga tu reporte con los aciertos y errores.`,
    field: nameField(),
    actions: [
      button('Descargar reporte en PDF', (e) => void saveReport(e.currentTarget as HTMLButtonElement), 'primary wide'),
      act('Repetir', () => { sorting = new Sorting(); }),
      button('Volver al inicio', exit),
    ],
  };
}

function nameField(): HTMLElement {
  const label = el('label', 'Nombre para el reporte (opcional)');
  const input = el('input');
  Object.assign(input, { id: 'student', type: 'text', maxLength: 60, autocomplete: 'name', enterKeyHint: 'done' });
  input.onkeydown = (e) => { if (e.key === 'Enter') input.blur(); };
  label.append(input);
  return label;
}

/** El PDF se arma en el teléfono; ni el nombre ni los resultados salen de él. */
async function saveReport(source: HTMLButtonElement): Promise<void> {
  const text = source.textContent;
  source.disabled = true;
  source.textContent = 'Creando el reporte…';
  try {
    const { buildReport, download } = await import('./report');
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    download(await buildReport(sorting, $<HTMLInputElement>('student').value, now), `illari-materiales-${day}.pdf`);
    source.textContent = text;
  } catch (error) {
    console.error(error);
    source.textContent = 'No se pudo crear. Intentar otra vez';
  } finally {
    source.disabled = false;
  }
}

function talk(): Talk {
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
      actions: [act('Vaciar y elegir otra', () => level.empty())],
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
      button('Volver al inicio', exit, 'primary'),
    ],
  };
}

function renderPanel(): void {
  shownProgress = progress();
  const { title, body, numbers, field, actions = [] } = talk();
  const message: HTMLElement[] = [el('h2', title), el('p', notice || body)];
  if (numbers) message.push(el('p', numbers, 'numbers'));
  if (field) message.push(field);
  $('message').replaceChildren(...message);
  $('actions').replaceChildren(...actions);
  renderScale();
  layout();
}

const css = (pH: number) => `rgb(${universalIndicator(pH).join(' ')})`;
document.documentElement.style.setProperty(
  '--escala', `linear-gradient(90deg, ${Array.from({ length: 15 }, (_, i) => css(i)).join(', ')})`);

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
$('exit').onclick = exit;
$('flip').onclick = () => void startCamera(tracker?.facing === 'user' ? 'environment' : 'user');
addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void keepAwake(); });

if (import.meta.env.DEV) {
  Object.assign(window, { illari: { level: () => level, sorting: () => sorting, where: (id: string) => lab?.screenPosition(id) } });
}
setupDemo();
renderHome();
