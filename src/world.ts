import type { Laboratory } from './course';

/** El mundo del recorrido: escenas hechas con mosaicos de 16 píxeles. Las medidas están en píxeles del dibujo. */
export const TILE = 16;
/** Alto de las paredes que se ven de frente. */
export const WALL = 48;
/** Grosor de los bordes vistos desde arriba. */
export const EDGE = 6;

export interface Spot { x: number; y: number }
export interface Box extends Spot { w: number; h: number }
export type Direction = 'arriba' | 'abajo' | 'izquierda' | 'derecha';
export type SceneId = 'espera' | 'quimica' | `lab${number}`;

export type Action =
  | { type: 'ir'; to: SceneId }
  | { type: 'experimento'; lab: number; experiment: number }
  | { type: 'vestidor' }
  | { type: 'obra'; name: string };

export type Kind =
  | 'puerta' | 'salida' | 'ventana' | 'pizarra' | 'extintor' | 'estante' | 'campana' | 'lavadero' | 'planta' | 'sofa' | 'sillon'
  | 'mesita' | 'alfombra' | 'recepcion' | 'bidon' | 'ropero' | 'banca' | 'mesa' | 'tacho' | 'valla';

export interface Thing extends Box {
  kind: Kind;
  /** Por dónde no se puede pasar; sin esto, no estorba. */
  solid?: Box;
  action?: Action;
  /** Una o dos líneas de un letrero. */
  label?: string[];
  variant?: number;
}

export interface Scene {
  id: SceneId;
  name: string;
  w: number;
  h: number;
  floor: 'madera' | 'losa' | 'laboratorio';
  /** Paredes que se ven de frente. */
  walls: Box[];
  solids: Box[];
  things: Thing[];
  /** Dónde se aparece, según de dónde se viene. */
  arrive: Partial<Record<SceneId, Spot>> & { start: Spot };
}

/** Lo que ocupan los pies. */
const FEET = { left: 5, right: 5, up: 4, down: 1 };
const SPEED = 92;
/** Cuánto se corrige solo para pasar junto a una esquina. */
const NUDGE = 9;
const REACH = 18;

const VECTORS: Record<Direction, Spot> = {
  arriba: { x: 0, y: -1 }, abajo: { x: 0, y: 1 }, izquierda: { x: -1, y: 0 }, derecha: { x: 1, y: 0 },
};

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const feet = ({ x, y }: Spot): Box => ({ x: x - FEET.left, y: y - FEET.up, w: FEET.left + FEET.right, h: FEET.up + FEET.down });

// ---------- Construcción ----------

/** Ancho de todas las escenas, en mosaicos: el que se ve completo en un teléfono vertical. */
export const WIDE = 12;
const MIDDLE = (WIDE * TILE) / 2;

/** Un mueble: `x`, `y` en mosaicos, apoyado en `y`; `deep` es cuánto ocupa en el suelo. */
function furniture(kind: Kind, x: number, y: number, w: number, deep: number, extra: Partial<Thing> = {}): Thing {
  const box = { x: x * TILE, y: y * TILE - deep * TILE, w: w * TILE, h: deep * TILE };
  return { kind, ...box, solid: box, ...extra };
}

/** Algo colgado de la pared cuya base está en `base`. */
const hung = (kind: Kind, x: number, base: number, w: number, extra: Partial<Thing> = {}): Thing =>
  ({ kind, x: x * TILE, y: base - WALL, w: w * TILE, h: WALL, ...extra });

const DOOR_W = 2;
function door(x: number, base: number, label: string[], action: Action): Thing {
  return hung('puerta', x, base, DOOR_W, { label, action });
}

/** Salida en el borde de abajo. */
const way = (x: number, h: number, to: SceneId): Thing =>
  ({ kind: 'salida', x: x * TILE, y: h - 14, w: 2 * TILE, h: 14, action: { type: 'ir', to } });

/** Bordes de la escena, con hueco para la salida de abajo. */
function edges(w: number, h: number, exit?: Thing): Box[] {
  const bottom = h - EDGE;
  const sides = [{ x: 0, y: 0, w: EDGE, h }, { x: w - EDGE, y: 0, w: EDGE, h }];
  if (!exit) return [...sides, { x: 0, y: bottom, w, h: EDGE }];
  return [...sides, { x: 0, y: bottom, w: exit.x, h: EDGE }, { x: exit.x + exit.w, y: bottom, w: w - exit.x - exit.w, h: EDGE }];
}

/** Una pared de frente detiene, salvo en el vano de sus puertas abiertas. */
function wallSolids(wall: Box, doors: Thing[]): Box[] {
  const open = doors.filter((d) => d.action?.type === 'ir' && d.y === wall.y && d.x >= wall.x && d.x < wall.x + wall.w).sort((a, b) => a.x - b.x);
  const parts: Box[] = [];
  let x = wall.x;
  for (const d of open) {
    parts.push({ ...wall, x, w: d.x + 4 - x }, { x: d.x, y: wall.y, w: d.w, h: wall.h - 12 });
    x = d.x + d.w - 4;
  }
  return [...parts, { ...wall, x, w: wall.x + wall.w - x }];
}

function waitingRoom(): Scene {
  const [w, h] = [WIDE * TILE, 16 * TILE];
  const walls = [{ x: 0, y: 0, w, h: WALL }];
  const doors = [
    door(0.9, WALL, ['Biología'], { type: 'obra', name: 'Biología' }),
    door(5, WALL, ['Química'], { type: 'ir', to: 'quimica' }),
    door(9.1, WALL, ['Física'], { type: 'obra', name: 'Física' }),
  ];
  return {
    id: 'espera', name: 'Sala de espera', w, h, floor: 'madera', walls,
    solids: [...edges(w, h), ...wallSolids(walls[0], doors)],
    things: [
      ...doors,
      furniture('valla', 0.9, 3.7, 2, 0.5), furniture('valla', 9.1, 3.7, 2, 0.5),
      hung('ventana', 3.35, WALL, 1.25), hung('ventana', 7.4, WALL, 1.25),
      furniture('planta', 3.5, 3.8, 1, 0.6), furniture('planta', 7.5, 3.8, 1, 0.6),
      // El centro queda libre: de la entrada a Química se va derecho.
      furniture('ropero', 0.6, 7.8, 2.2, 0.9, { action: { type: 'vestidor' }, label: ['Vestidor'] }),
      furniture('bidon', 0.6, 10.4, 0.9, 0.7), furniture('estante', 1.9, 10.5, 2, 0.8),
      furniture('recepcion', 0.6, 14, 3.5, 1, { label: ['Illari OpenLab'] }),
      { kind: 'alfombra', x: 7.5 * TILE, y: 6.4 * TILE, w: 4 * TILE, h: 6.2 * TILE },
      furniture('sofa', 7.75, 7.6, 3.5, 1), furniture('mesita', 8.5, 9.8, 2, 0.9),
      furniture('sillon', 7.9, 12, 1.2, 0.9), furniture('sillon', 9.9, 12, 1.2, 0.9, { variant: 1 }),
      furniture('planta', 10.4, 15.2, 1, 0.7), furniture('tacho', 0.7, 15.3, 0.8, 0.5),
    ],
    arrive: { start: { x: MIDDLE, y: 13.5 * TILE }, quimica: { x: MIDDLE, y: WALL + 14 } },
  };
}

const ROW = 6;
function corridor(labs: Laboratory[]): Scene {
  const rows = Math.ceil(labs.length / 2);
  const [w, h] = [WIDE * TILE, (rows * ROW + 3) * TILE];
  const exit = way(5, h, 'espera');
  const walls: Box[] = [];
  const doors: Thing[] = [];
  const things: Thing[] = [exit];
  const arrive: Scene['arrive'] = { start: { x: MIDDLE, y: h - 22 } };
  for (let row = 0; row < rows; row++) {
    const y = (rows - 1 - row) * ROW * TILE;
    const base = y + WALL;
    // La última pared cierra el pasillo; las demás dejan pasar por el centro.
    if (row === rows - 1) walls.push({ x: 0, y, w, h: WALL });
    else walls.push({ x: 0, y, w: 4 * TILE, h: WALL }, { x: 8 * TILE, y, w: 4 * TILE, h: WALL });
    for (const side of [0, 1]) {
      const index = row * 2 + side;
      const lab = labs[index];
      if (!lab) continue;
      const x = side ? 9 : 1;
      const name = `Laboratorio ${index + 1}`;
      const at = door(x, base, [name, lab.short], lab.id ? { type: 'ir', to: `lab${index}` } : { type: 'obra', name });
      doors.push(at);
      if (lab.id) arrive[`lab${index}`] = { x: at.x + TILE, y: base + 14 };
      else things.push(furniture('valla', x, base / TILE + 0.7, 2, 0.5));
    }
    things.push(hung('extintor', 3.25, base, 0.6), furniture('tacho', 8.1, base / TILE + 0.6, 0.8, 0.5));
    if (row < rows - 1) things.push(furniture('banca', 0.6, base / TILE + 2.9, 2.6, 0.6), furniture('planta', 10.5, base / TILE + 2.95, 1, 0.6));
    else things.push(hung('ventana', 4.3, base, 1.5), hung('ventana', 6.2, base, 1.5));
  }
  return {
    id: 'quimica', name: 'Pasillo de Química', w, h, floor: 'losa', walls,
    solids: [...edges(w, h, exit), ...walls.flatMap((wall) => wallSolids(wall, doors))], things: [...doors, ...things], arrive,
  };
}

function laboratory(lab: Laboratory, index: number): Scene {
  const count = lab.experiments.length;
  const [w, h] = [WIDE * TILE, (count > 2 ? 15.6 : 12) * TILE];
  const exit = way(5, h, 'quimica');
  const walls = [{ x: 0, y: 0, w, h: WALL }];
  const places: [number, number][] = count === 1 ? [[4, 7.8]] : [[0.6, 7.4], [7.4, 7.4], [0.6, 12.2], [7.4, 12.2]];
  const tables = lab.experiments.map((_, experiment) => {
    const [x, y] = places[experiment];
    return furniture('mesa', x, y, 4, 1.3, {
      action: { type: 'experimento', lab: index, experiment }, label: [`Experimento ${experiment + 1}`], variant: index * 10 + experiment,
    });
  });
  return {
    id: `lab${index}`, name: `Laboratorio ${index + 1}`, w, h, floor: 'laboratorio', walls,
    solids: [...edges(w, h, exit), ...walls],
    things: [
      exit, ...tables,
      hung('pizarra', 3.25, WALL, 5.5, { label: [`Laboratorio ${index + 1}`, lab.short] }),
      hung('ventana', 9.5, WALL, 1.5),
      furniture('campana', 0.45, 3.8, 2.6, 0.8), furniture('lavadero', 8.95, 3.8, 2.6, 0.8),
      furniture('planta', 0.6, h / TILE - 0.6, 1, 0.6), furniture('tacho', 10.6, h / TILE - 0.6, 0.8, 0.5),
    ],
    arrive: { start: { x: MIDDLE, y: h - 22 } },
  };
}

// ---------- Recorrido ----------

export class World {
  readonly scenes = new Map<SceneId, Scene>();
  scene: Scene;
  at: Spot;
  facing: Direction = 'arriba';

  constructor(labs: Laboratory[]) {
    const all = [waitingRoom(), corridor(labs), ...labs.flatMap((lab, i) => (lab.id ? [laboratory(lab, i)] : []))];
    for (const scene of all) {
      scene.solids.push(...scene.things.flatMap((t) => (t.solid ? [t.solid] : [])));
      this.scenes.set(scene.id, scene);
    }
    this.scene = this.scenes.get('espera')!;
    this.at = this.scene.arrive.start;
  }

  go(to: SceneId): void {
    const from = this.scene.id;
    this.scene = this.scenes.get(to)!;
    const spot = this.scene.arrive[from];
    this.at = spot ?? this.scene.arrive.start;
    // Se sale de una puerta mirando hacia afuera.
    this.facing = spot ? 'abajo' : 'arriba';
  }

  private free(at: Spot): boolean {
    const box = feet(at);
    return !this.scene.solids.some((solid) => overlaps(box, solid));
  }

  /** Un paso. Devuelve si hubo movimiento. */
  walk(direction: Direction, dt: number, pace = 1): boolean {
    this.facing = direction;
    const { x, y } = VECTORS[direction];
    const step = SPEED * pace * Math.min(dt, 0.05);
    const next = { x: this.at.x + x * step, y: this.at.y + y * step };
    if (this.free(next)) { this.at = next; return true; }
    // Cerca de una esquina se acomoda de lado, para no quedarse atascado por unos píxeles.
    for (let off = 1; off <= NUDGE; off++) {
      for (const side of [-1, 1]) {
        const shift = (amount: number) => ({ x: this.at.x + (x ? 0 : amount * side), y: this.at.y + (y ? 0 : amount * side) });
        const aside = shift(off);
        if (!this.free({ x: aside.x + x * 2, y: aside.y + y * 2 })) continue;
        const move = shift(Math.min(off, step));
        if (this.free(move)) { this.at = move; return true; }
      }
    }
    return false;
  }

  /** Puerta o salida que se está cruzando. */
  get crossing(): SceneId | null {
    const { at, scene } = this;
    for (const { kind, action, x, y, w, h } of scene.things) {
      if (action?.type !== 'ir' || at.x < x || at.x > x + w) continue;
      if (kind === 'puerta' ? at.y > y && at.y < y + h - 3 : at.y > y + h - 4) return action.to;
    }
    return null;
  }

  /** Lo más cercano con lo que se puede hacer algo. */
  get focus(): Thing | null {
    const { at, scene } = this;
    let best: Thing | null = null;
    let nearest = REACH;
    for (const thing of scene.things) {
      if (!thing.action || thing.kind === 'salida') continue;
      const d = Math.hypot(
        Math.max(thing.x - at.x, 0, at.x - thing.x - thing.w), Math.max(thing.y - at.y, 0, at.y - thing.y - thing.h));
      if (d < nearest) { nearest = d; best = thing; }
    }
    return best;
  }
}
