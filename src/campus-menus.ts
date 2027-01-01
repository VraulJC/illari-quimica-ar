import { COLORS, EXTRAS, GEAR, HAIR_COLORS, HAIRS, loadLook, type Look, missing, OUTFITS, PANTS, randomLook, saveLook, SKINS, SPRITE, Sprites } from './avatar';
import { LABS, progressText } from './course';
import { icon } from './icons';
import type { Mode } from './materials';
import type { Direction, SceneId } from './world';

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}
function press(run: () => void, className: string, ...children: (Node | string)[]): HTMLButtonElement {
  const node = make('button', className, ...children);
  node.type = 'button';
  node.onclick = run;
  return node;
}
function head(dialog: HTMLDialogElement, id: string, text: string): HTMLElement {
  const title = make('h2', '', text);
  title.id = id;
  const close = press(() => dialog.close(), '', icon('cerrar'));
  close.ariaLabel = 'Cerrar';
  return make('div', 'head', title, close);
}

// ---------- Ir a un lugar ----------

export function openPlaces(dialog: HTMLDialogElement, here: SceneId, mode: Mode, go: (to: SceneId) => void): void {
  const place = (name: string, to: SceneId | null, note = '') => {
    const button = press(() => { dialog.close(); if (to) go(to); }, to === here ? 'primary' : '', make('span', '', name), make('small', '', to === here ? 'Estás aquí' : note));
    button.disabled = !to;
    return make('li', '', button);
  };
  const works = 'En construcción';
  dialog.replaceChildren(head(dialog, 'places-title', '¿A dónde vas?'), make('ul', '',
    place('Sala de espera', 'espera'), place('Pasillo de Química', 'quimica'),
    ...LABS.map((lab, i) => place(`${i + 1}. ${lab.short}`, lab.id ? `lab${i}` : null, lab.id ? progressText(i, mode).replace(' experimentos', '').replace('.', '') : works)),
    place('Biología', null, works), place('Física', null, works)));
  dialog.showModal();
  dialog.scrollTop = 0;
}

// ---------- Mi avatar ----------

const TURNS: Direction[] = ['abajo', 'derecha', 'arriba', 'izquierda'];

/** Lo que se puede cambiar: con `names` se muestra el avatar puesto; con `colors`, el color. */
interface Part { key: keyof Look; title: string; names?: string[]; colors?: string[] }
const TABS: { name: string; parts: Part[] }[] = [
  { name: 'Cabello', parts: [{ key: 'hair', title: 'Peinado', names: HAIRS }, { key: 'hairColor', title: 'Color', colors: HAIR_COLORS }] },
  { name: 'Traje', parts: [
    { key: 'outfit', title: 'Ropa', names: OUTFITS }, { key: 'color', title: 'Color de ropa y accesorios', colors: COLORS }, { key: 'pants', title: 'Pantalón', colors: PANTS },
  ] },
  { name: 'Más', parts: [{ key: 'skin', title: 'Piel', colors: SKINS }, { key: 'extra', title: 'Accesorio', names: EXTRAS }] },
];

function show(canvas: HTMLCanvasElement, look: Look, direction: Direction): HTMLCanvasElement {
  canvas.width = SPRITE.w;
  canvas.height = SPRITE.h;
  canvas.getContext('2d')!.drawImage(new Sprites(look).get(direction, 'quieto'), 0, 0);
  return canvas;
}

/** Cómo abrir el vestidor y qué lleva puesto el avatar. Cada cambio se guarda en el momento. */
export function setupWardrobe(dialog: HTMLDialogElement, change: (look: Look) => void): { open(then?: () => void): void; look(): Look } {
  let tab = 0;
  let turn = 0;
  /** A dónde se iba cuando faltó equipo. */
  let after: (() => void) | undefined;
  let look = loadLook();
  const preview = make('canvas');
  preview.setAttribute('role', 'img');
  preview.ariaLabel = 'Tu avatar';
  const draw = () => show(preview, look, TURNS[turn]);
  const set = (next: Look) => { look = next; saveLook(look); change(look); draw(); renderOptions(); renderGear(); };
  const options = make('div', 'panel');
  const tabs = make('div', 'tabs', ...TABS.map(({ name }, i) => press(() => { tab = i; renderOptions(); }, '', name)));

  function renderOptions(): void {
    const focused = (document.activeElement as HTMLElement | null)?.dataset.option;
    [...tabs.children].forEach((node, i) => { node.ariaPressed = String(i === tab); node.className = i === tab ? 'primary' : ''; });
    options.replaceChildren(...TABS[tab].parts.flatMap(({ key, title, names, colors }) => [
      make('h3', '', names ? `${title}: ${names[look[key]].toLowerCase()}` : title),
      make('div', 'options', ...(names ?? colors!).map((value, i) => {
        const node = press(() => set({ ...look, [key]: i }), names ? '' : 'swatch');
        if (names) node.append(show(make('canvas'), { ...look, [key]: i }, 'abajo'));
        else { node.style.background = value; node.style.borderColor = '#fff6df'; }
        node.ariaLabel = names ? value : `${title} ${i + 1}`;
        node.ariaPressed = String(look[key] === i);
        node.dataset.option = `${key}${i}`;
        return node;
      })),
    ]));
    if (focused) options.querySelector<HTMLElement>(`[data-option=${focused}]`)?.focus();
  }

  const gear = make('div', 'gear');
  const pieces = GEAR.map(({ key, name }) => {
    const node = press(() => set({ ...look, [key]: look[key] ? 0 : 1 }), '', icon(key), make('span', '', name));
    gear.append(node);
    return { key, node };
  });
  const note = make('p');
  note.ariaLive = 'polite';
  gear.prepend(make('h3', '', 'Obligatorio para los laboratorios'));
  gear.append(note);
  function renderGear(): void {
    for (const { key, node } of pieces) {
      node.ariaPressed = String(look[key] === 1);
      node.querySelector('.tick')?.remove();
      if (look[key]) { const tick = icon('si'); tick.classList.add('tick'); node.append(tick); }
    }
    const lacks = missing(look);
    note.textContent = lacks.length ? `Te falta: ${new Intl.ListFormat('es').format(lacks)}.` : 'Ya puedes entrar.';
    note.className = lacks.length ? 'lacks' : 'complete';
  }

  const around = press(() => { turn = (turn + 1) % 4; draw(); }, '', icon('girar'));
  around.ariaLabel = 'Girar';
  const surprise = press(() => set(randomLook(look)), '', icon('azar'));
  surprise.ariaLabel = 'Al azar';
  dialog.append(head(dialog, 'wardrobe-title', 'Mi avatar'), make('div', 'top', make('div', 'stage', preview, around, surprise), gear), tabs, options, press(() => dialog.close(), 'primary ready', 'Listo'));
  dialog.addEventListener('close', () => {
    const go = after;
    after = undefined;
    if (!missing(look).length) go?.();
  });
  return {
    look: () => look,
    open: (then) => { after = then; turn = 0; draw(); renderOptions(); renderGear(); dialog.showModal(); dialog.scrollTop = 0; },
  };
}
