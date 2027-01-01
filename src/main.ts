import '@fontsource-variable/outfit';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { formatPH, formatScientific, hydrogenConcentration, universalIndicator, type Category } from './chemistry';
import type { HandTracker } from './hands';
import type { Lab } from './lab';
import { Level1, SUBSTANCES, TARGET_ML } from './level1';

registerSW({ immediate: true });

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};
const button = (text: string, onClick: () => void, className = '') => {
  const node = el('button', text, className);
  node.type = 'button';
  node.onclick = onClick;
  return node;
};

// ---------- Inicio ----------

const DONE_KEY = 'illari.nivel1';
const LEVELS = [
  { title: 'Ácidos y bases', about: 'Secundaria, básico. Escala de pH e indicadores de color.' },
  { title: 'Concentraciones', about: 'Secundaria, avanzado. Molaridad, soluciones y diluciones.' },
  { title: 'Estequiometría', about: 'Preuniversitario. Reactivo limitante y titulación.' },
  { title: 'Equilibrio ácido-base', about: 'Universidad. Ka, pKa, amortiguadores y curvas de titulación.' },
];

function renderHome(): void {
  $('levels').replaceChildren(
    ...LEVELS.map(({ title, about }, i) => {
      const li = el('li');
      const ready = i === 0;
      const done = ready && localStorage.getItem(DONE_KEY) !== null;
      li.append(el('h2', `Nivel ${i + 1}: ${title}`), el('p', about));
      if (!ready) li.append(el('p', 'En preparación.'));
      if (done) li.append(el('p', 'Completado. Puedes repetirlo cuando quieras.'));
      if (ready) {
        const start = el('div', '', 'start');
        start.append(
          button('Empezar con cámara y manos', () => void enter(true), 'primary'),
          button('Empezar sin cámara', () => void enter(false)),
        );
        li.append(start);
      }
      return li;
    }),
  );
}

// ---------- Laboratorio ----------

let level = new Level1();
let lab: Lab | null = null;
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

async function enter(withHands: boolean): Promise<void> {
  level = new Level1();
  notice = '';
  useHands = false;
  running = true;
  $('home').hidden = true;
  $('lab').hidden = false;
  renderPanel();
  if (!lab) {
    const [{ Lab }] = await Promise.all([import('./lab'), document.fonts.load('650 84px "Outfit Variable"')]);
    lab = new Lab(canvas, () => level);
  }
  if (!running) return;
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
  if (id === 'gotero') return level.phase === 'verter' ? 'Primero llena el vaso hasta la marca de 50 mL.' : '';
  if (level.tested.includes(id)) return 'Esa sustancia ya la clasificaste. Elige otra.';
  if (level.phase === 'verter') return 'No mezcles sustancias: vacía el vaso antes de cambiar.';
  return '';
}

let previous = 0;
function loop(now: number): void {
  if (!running || !lab) return;
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  if (useHands && tracker) followHand(now);
  const phase = level.phase;
  const started = level.current;
  lab.update(dt, {
    onPour: (id, ml) => level.pour(id, ml),
    onDrop: () => level.addDrop(),
  });
  if (phase !== level.phase || started !== level.current) renderPanel();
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
    lab!.release();
  }
  wasPinching = hand.pinching;
  lab!.move(hand.x, hand.y, hand.roll);
  status(lab!.holding ? 'Objeto en la mano' : armed ? 'Mano detectada' : 'Abre la mano');
}

// ---------- Panel ----------

const CATEGORY_NAME: Record<Category, string> = { acido: 'ácido', neutro: 'neutro', base: 'base' };

function renderPanel(): void {
  const { current, phase } = level;
  const say = (title: string, body: string) =>
    $('message').replaceChildren(el('h2', title), el('p', notice || body));
  const empty = (text: string, className = '') =>
    button(text, () => { level.empty(); notice = ''; finishIfDone(); renderPanel(); }, className);
  const actions: HTMLButtonElement[] = [];

  if (phase === 'verter' && !current) {
    say('Elige un frasco y viértelo en el vaso', useHands
      ? 'Junta el pulgar y el índice para tomarlo. Llévalo sobre el vaso e inclina la mano.'
      : 'Arrástralo con el dedo hasta dejarlo encima del vaso.');
  } else if (phase === 'verter') {
    say(`Vierte ${TARGET_ML} mL de ${current!.name}`, 'Sigue hasta llegar a la marca más alta.');
    actions.push(empty('Vaciar el vaso'));
  } else if (phase === 'indicador') {
    say('Agrega el indicador', 'Lleva el gotero rojo sobre el vaso. El indicador universal cambia de color según el pH.');
  } else if (phase === 'responder') {
    const hint = 'Rojo y naranja indican ácido; verde, neutro; azul y violeta, base.';
    say(
      level.lastWrong ? `No es ${CATEGORY_NAME[level.lastWrong]}. Mira otra vez el color` : 'Según su color, ¿qué es?',
      level.lastWrong ? hint : `El vaso contiene ${current!.name}. Compara su color con la escala de arriba.`,
    );
    for (const [category, text] of [['acido', 'Ácido'], ['neutro', 'Neutro'], ['base', 'Base']] as const) {
      actions.push(button(text, () => { level.answer(category); notice = ''; renderPanel(); }, 'primary'));
    }
  } else if (phase === 'resultado') {
    const { pH, fact } = current!;
    say(`Correcto: pH ${formatPH(pH)}`, `[H⁺] = ${formatScientific(hydrogenConcentration(pH))} mol/L. ${fact}`);
    const left = SUBSTANCES.length - level.tested.length;
    actions.push(empty(left ? `Vaciar y seguir (${left === 1 ? 'queda 1' : `quedan ${left}`})` : 'Terminar', 'primary'));
  } else {
    say('Nivel 1 completado', `Clasificaste ${SUBSTANCES.length} sustancias con ${level.mistakes === 1 ? '1 error' : `${level.mistakes} errores`}. Cada unidad de pH equivale a 10 veces más o menos H⁺.`);
    actions.push(
      button('Repetir', () => { level = new Level1(); renderPanel(); }),
      button('Volver al inicio', exit, 'primary'),
    );
  }
  $('actions').replaceChildren(...actions);
  renderScale();
  layout();
}

function finishIfDone(): void {
  if (level.phase === 'completo') localStorage.setItem(DONE_KEY, String(level.mistakes));
}

const css = (pH: number) => `rgb(${universalIndicator(pH).join(' ')})`;

function renderScale(): void {
  const track = el('div', '', 'track');
  track.style.background = `linear-gradient(90deg, ${Array.from({ length: 15 }, (_, i) => css(i)).join(', ')})`;
  const ends = el('div', '', 'ends');
  ends.append(el('span', '0 ácido'), el('span', '7 neutro'), el('span', '14 base'));
  const marks = SUBSTANCES.filter((s) => level.tested.includes(s.id)).map((s) => {
    const mark = el('div', '', s === level.current ? 'mark' : 'mark old');
    mark.style.left = `${(s.pH / 14) * 100}%`;
    mark.style.background = css(s.pH);
    return mark;
  });
  $('scale').replaceChildren(track, ends, ...marks);
}

// ---------- Eventos ----------

canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;
  canvas.setPointerCapture(e.pointerId);
  grab(e.clientX, e.clientY, null);
});
canvas.addEventListener('pointermove', (e) => { if (e.isPrimary && e.buttons) lab?.move(e.clientX, e.clientY, null); });
for (const type of ['pointerup', 'pointercancel'] as const) {
  canvas.addEventListener(type, (e) => { if (e.isPrimary) lab?.release(); });
}
$('exit').onclick = exit;
$('flip').onclick = () => void startCamera(tracker?.facing === 'user' ? 'environment' : 'user');
addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void keepAwake(); });

if (import.meta.env.DEV) {
  Object.assign(window, { illari: { level: () => level, where: (id: string) => lab?.screenPosition(id) } });
}
renderHome();
