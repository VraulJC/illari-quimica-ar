import '@fontsource-variable/gabarito';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import {
  formatPH, formatScientific, hydrogenConcentration, indicatorColorName, universalIndicator, type Category,
} from './chemistry';
import type { HandTracker } from './hands';
import { Illa, type Mood } from './illa';
import type { Lab } from './lab';
import { CHALLENGE, hintText, Level1, MAX_HINTS, SUBSTANCES } from './level1';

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
  { title: 'Ácidos y bases', about: '¿Qué tienen en común el limón y el vinagre? Haz tu apuesta, échales indicador y descúbrelo.' },
  { title: 'Concentraciones', about: 'Prepara soluciones y dilúyelas sin pasarte.' },
  { title: 'Estequiometría', about: 'Descubre qué reactivo se acaba primero.' },
  { title: 'Equilibrio ácido-base', about: 'Ka, pKa y soluciones que se resisten a cambiar de pH.' },
];

function renderHome(): void {
  $('levels').replaceChildren(
    ...LEVELS.map(({ title, about }, i) => {
      const li = el('li');
      const ready = i === 0;
      const done = ready && localStorage.getItem(DONE_KEY) !== null;
      li.append(el('h2', `Nivel ${i + 1}: ${title}`), el('p', ready ? about : `${about} Muy pronto.`));
      if (done) li.append(el('p', '¡Ya lo completaste! Vuelve cuando quieras.'));
      if (ready) {
        const start = el('div', '', 'start');
        start.append(
          button('Jugar con las manos', () => void enter(true), 'primary'),
          button('Jugar con el dedo', () => void enter(false)),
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

function setupDemo(): void {
  const illa = new Illa();
  $('demo-illa').append(illa.element);
  const range = $<HTMLInputElement>('demo-range');
  const update = () => {
    const pH = Number(range.value);
    const [, name] = EXAMPLES.reduce((a, b) => (Math.abs(b[0] - pH) < Math.abs(a[0] - pH) ? b : a));
    const extreme = pH < 1.2 || pH > 12;
    illa.show(extreme ? 'sorprendida' : 'feliz', pH);
    $('demo-text').replaceChildren(el('strong', `pH ${formatPH(pH)}`), el('span', `Así me pongo con algo como ${name}.`));
    range.setAttribute('aria-valuetext', `pH ${formatPH(pH)}, ${name}`);
  };
  range.oninput = update;
  update();
  $('demo-text').lastElementChild!.textContent = 'Soy Illa, una gota de indicador. Mueve la escala y mira cómo cambio.';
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
    const [{ Lab }] = await Promise.all([import('./lab'), document.fonts.load('650 84px "Gabarito Variable"')]);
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
  if (id === 'gotero') return level.phase === 'verter' ? 'Todavía no me toca. Primero llena el vaso hasta la rayita de arriba.' : '';
  if (level.tested.includes(id)) return 'Esa ya la tenemos. Mira su punto en la escala y elige otra.';
  if (level.phase === 'verter') return 'Mejor no las mezclemos: en un laboratorio puede ser peligroso. Toca «Mejor elijo otro» para cambiar.';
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
    onDrop: () => { if (level.addDrop()) lab!.bubble(6); },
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

const NAMES: [Category, string][] = [['acido', 'Ácido'], ['neutro', 'Neutro'], ['base', 'Base']];
const IN_TEXT: Record<Category, string> = { acido: 'un ácido', neutro: 'algo neutro', base: 'una base' };
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
const guide = new Illa();
$('guide').append(guide.element);

interface Talk {
  mood: Mood;
  title: string;
  body: string;
  numbers?: string;
  actions?: HTMLButtonElement[];
}

/** Ejecuta una acción del estudiante y actualiza el panel. */
const act = (text: string, run: () => void, className = '') =>
  button(text, () => { run(); notice = ''; renderPanel(); }, className);

function talk(): Talk {
  const { current, phase } = level;
  const count = level.tested.length;

  if (phase === 'verter' && !current) {
    return {
      mood: count ? 'tranquila' : 'feliz',
      title: count ? '¿Con cuál seguimos?' : '¡Hola! Soy Illa. ¿Con qué empezamos?',
      body: useHands
        ? 'Junta el pulgar y el índice para tomar un frasco. Llévalo sobre el vaso e inclina la mano.'
        : 'Arrastra un frasco con el dedo hasta ponerlo encima del vaso.',
    };
  }
  if (phase === 'verter') {
    return {
      mood: 'tranquila',
      title: `${capitalize(current!.name)}, ¡buena elección!`,
      body: 'Llena el vaso hasta la rayita de arriba.',
      actions: [act('Mejor elijo otro', () => level.empty())],
    };
  }
  if (phase === 'predecir') {
    return {
      mood: 'curiosa',
      title: 'Antes del indicador, ¿tú qué crees que es?',
      body: `Piensa dónde has visto ${current!.name}. Aquí no hay respuesta mala, ¡es tu apuesta!`,
      actions: NAMES.map(([category, text]) => act(text, () => level.predict(category))),
    };
  }
  if (phase === 'indicador') {
    return {
      mood: 'curiosa',
      title: 'Veamos si aciertas. ¡Me toca!',
      body: 'Lleva el gotero rojo sobre el vaso. Está lleno de gotas como yo, que cambian de color según el pH.',
    };
  }
  if (phase === 'responder') {
    const { hints, lastWrong } = level;
    const actions = NAMES.map(([category, text]) => act(text, () => { if (level.answer(category)) lab?.bubble(26); }, 'primary'));
    if (hints < MAX_HINTS) actions.push(act(hints ? 'Otra pista' : 'Dame una pista', () => level.askHint(), 'quiet'));
    return {
      mood: 'curiosa',
      title: lastWrong ? 'Casi. Mirémoslo juntos'
        : hints ? 'Ahí va una pista'
        : `¡Nos pusimos de color ${indicatorColorName(current!.pH)}!`,
      body: hints ? hintText(current!, hints) : 'Busca ese color en la escala. Entonces, ¿qué es?',
      actions,
    };
  }
  if (phase === 'resultado') {
    const { pH, id, fact } = current!;
    const expected = level.predictions.get(id)!;
    const left = SUBSTANCES.length - count;
    return {
      mood: level.predictionCameTrue ? 'feliz' : 'sorprendida',
      title: level.predictionCameTrue ? '¡Lo sabías! Tu apuesta se cumplió' : `¡Sorpresa! Creías que era ${IN_TEXT[expected]}`,
      body: fact,
      numbers: `pH ${formatPH(pH)}, es decir, [H⁺] = ${formatScientific(hydrogenConcentration(pH))} mol/L`,
      actions: [act(left ? `Lavar el vaso y seguir (${left === 1 ? 'falta 1' : `faltan ${left}`})` : 'Ir al reto final', () => level.empty(), 'primary')],
    };
  }
  if (phase === 'reto') {
    return {
      mood: 'curiosa',
      title: CHALLENGE.question,
      body: level.challengeWrong?.feedback ?? 'Último reto, sin vaso ni gotero. Solo tú y la escala.',
      actions: CHALLENGE.options.map((option) => act(option.text, () => {
        level.answerChallenge(option);
        if (level.phase === 'completo') localStorage.setItem(DONE_KEY, '1');
      }, 'primary')),
    };
  }
  const surprises = level.surprises.map((s) => s.name);
  const list = new Intl.ListFormat('es').format(surprises);
  return {
    mood: 'feliz',
    title: '¡Nivel 1 completado!',
    body: `${CHALLENGE.options.find((o) => o.correct)!.feedback} ${
      surprises.length ? `Recuerda lo que te sorprendió: ${list}.` : 'Y acertaste todas tus apuestas.'}`,
    actions: [
      act('Jugar otra vez', () => { level = new Level1(); }),
      button('Volver al inicio', exit, 'primary'),
    ],
  };
}

function renderPanel(): void {
  const { mood, title, body, numbers, actions = [] } = talk();
  const message = [el('h2', title), el('p', notice || body)];
  if (numbers) message.push(el('p', numbers, 'numbers'));
  $('message').replaceChildren(...message);
  $('actions').replaceChildren(...actions);
  const revealed = level.phase === 'responder' || level.phase === 'resultado';
  guide.show(mood, revealed ? level.current!.pH : null);
  renderScale();
  layout();
}

const css = (pH: number) => `rgb(${universalIndicator(pH).join(' ')})`;
document.documentElement.style.setProperty(
  '--escala', `linear-gradient(90deg, ${Array.from({ length: 15 }, (_, i) => css(i)).join(', ')})`);

function renderScale(): void {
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
setupDemo();
renderHome();
