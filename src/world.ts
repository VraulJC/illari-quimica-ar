import { type Laboratory, tables } from './course';
import type { Mode } from './materials';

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
  | 'mesita' | 'alfombra' | 'recepcion' | 'bidon' | 'ropero' | 'banca' | 'mesa' | 'tacho' | 'valla'
  | 'arbol' | 'arbusto' | 'flores' | 'farol';

export interface Thing extends Box {
  kind: Kind;
  /** Por dónde no se puede pasar; sin esto, no estorba. */
  solid?: Box;
  action?: Action;
  /** Una o dos líneas de un letrero. */
  label?: string[];
  variant?: number;
}

export interface Room extends Box {
  floor: 'madera' | 'losa' | 'laboratorio';
  /** Aberturas de la pared de abajo. */
  gaps: { x: number; w: number }[];
}

export interface Outside {
  paths: Box[];
  road: Box;
  /** Dónde se cruza la pista. */
  crossings: number[];
}

/** Alguien que va y viene por sus puntos. Cada tramo es horizontal o vertical. */
export interface Person {
  route: Spot[];
  /** Cuál de los aspectos tiene. */
  look: number;
  /** Lo que dice cuando alguien se acerca. */
  says: string;
  at: Spot;
  facing: Direction;
  moving: boolean;
  next: number;
  back: boolean;
  /** Segundos que le quedan de pausa, y los que lleva esperando a que le dejen pasar. */
  rest: number;
  waiting: number;
}

export interface Car extends Box { right: boolean; speed: number; variant: number; stopped: boolean }

export interface Scene {
  id: SceneId;
  name: string;
  w: number;
  h: number;
  room: Room;
  /** Lo que rodea al edificio; sin esto, solo se ve la sala. */
  outside?: Outside;
  /** Paredes que se ven de frente. */
  walls: Box[];
  people: Person[];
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
/** Lo que ocupa un auto en la pista. */
const CAR = { w: 44, h: 13 };

const VECTORS: Record<Direction, Spot> = {
  arriba: { x: 0, y: -1 }, abajo: { x: 0, y: 1 }, izquierda: { x: -1, y: 0 }, derecha: { x: 1, y: 0 },
};

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const feet = ({ x, y }: Spot): Box => ({ x: x - FEET.left, y: y - FEET.up, w: FEET.left + FEET.right, h: FEET.up + FEET.down });

// ---------- Construcción ----------

/** Mosaicos que se ven a lo ancho en un teléfono vertical. */
export const WIDE = 12;

/** Alto de la fachada, vista desde afuera. */
export const FRONT = 18;

/** Un mueble: `x`, `y` en mosaicos, apoyado en `y`; `deep` es cuánto ocupa en el suelo. */
function furniture(kind: Kind, x: number, y: number, w: number, deep: number, extra: Partial<Thing> = {}): Thing {
  const box = { x: x * TILE, y: y * TILE - deep * TILE, w: w * TILE, h: deep * TILE };
  return { kind, ...box, solid: box, ...extra };
}
const tree = (x: number, y: number, variant = 0): Thing =>
  ({ kind: 'arbol', x: x * TILE, y: y * TILE - 6, w: 32, h: 6, solid: { x: x * TILE + 11, y: y * TILE - 6, w: 10, h: 6 }, variant });
const bush = (x: number, y: number): Thing => furniture('arbusto', x, y, 1.5, 0.5);
const flowers = (x: number, y: number, variant = 0): Thing => ({ kind: 'flores', x: x * TILE, y: y * TILE - 6, w: 20, h: 6, variant });

/** Algo colgado de la pared cuya base está en `base`. */
const hung = (kind: Kind, x: number, base: number, w: number, extra: Partial<Thing> = {}): Thing =>
  ({ kind, x: x * TILE, y: base - WALL, w: w * TILE, h: WALL, ...extra });

const door = (x: number, base: number, label: string[], action: Action): Thing => hung('puerta', x, base, 2, { label, action });

const person = (look: number, says: string, ...route: [number, number][]): Person => {
  const points = route.map(([x, y]) => ({ x: x * TILE, y: y * TILE }));
  return { route: points, look, says, at: points[0], facing: 'abajo', moving: false, next: 1, back: false, rest: 1, waiting: 0 };
};

/** Lados y pared de abajo de una sala, con sus aberturas. Con `front`, la fachada también ocupa. */
function edges({ x, y, w, h, gaps }: Room, front = 0): Box[] {
  const parts = [{ x, y, w: EDGE, h: h + front }, { x: x + w - EDGE, y, w: EDGE, h: h + front }];
  let from = x;
  for (const gap of gaps) {
    parts.push({ x: from, y: y + h - EDGE, w: gap.x - from, h: EDGE + front });
    from = gap.x + gap.w;
  }
  return [...parts, { x: from, y: y + h - EDGE, w: x + w - from, h: EDGE + front }];
}

/** El borde del mapa. */
const border = (w: number, h: number): Box[] => [{ x: -8, y: 0, w: 14, h }, { x: w - 6, y: 0, w: 14, h }, { x: 0, y: -8, w, h: 14 }, { x: 0, y: h - 6, w, h: 14 }];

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

/** Lo que hay delante del edificio, desde `top` en mosaicos: vereda, jardín, pista y otra vereda. */
function street(w: number, top: number, entrances: number[]): { h: number; outside: Outside; things: Thing[] } {
  const wide = w * TILE;
  const at = (y: number) => (top + y) * TILE;
  const things: Thing[] = [];
  const clear = (x: number, size: number) => entrances.every((e) => x + size < e - 1.4 || x > e + 1.4);
  for (let i = 0; i * 4.4 + 1.2 < w - 2; i++) {
    const x = i * 4.4 + 1.2;
    if (clear(x, 2)) things.push(tree(x, top + 4.1, i % 3));
    if (clear(x + 2.4, 1.5) && x + 4 < w) things.push(i % 2 ? bush(x + 2.4, top + 3.7) : flowers(x + 2.5, top + 3.5, i % 3));
    things.push(tree(x - 0.4, top + 12, (i + 1) % 3));
    if (x + 3.6 < w) things.push(i % 2 ? flowers(x + 2.2, top + 11.4, i % 3) : bush(x + 2.1, top + 11.5));
  }
  for (const e of entrances) things.push(furniture('farol', e - 2, top + 2.5, 0.5, 0.3), furniture('farol', e + 1.5, top + 2.5, 0.5, 0.3));
  return {
    h: top + 12.5, things,
    outside: {
      paths: [
        { x: 0, y: at(0.2), w: wide, h: 2 * TILE }, { x: 0, y: at(8.6), w: wide, h: 1.6 * TILE },
        ...entrances.map((e) => ({ x: (e - 1) * TILE, y: at(-1.3), w: 2 * TILE, h: 5.7 * TILE })),
      ],
      road: { x: 0, y: at(4.4), w: wide, h: 4.2 * TILE }, crossings: entrances.map((e) => (e - 1) * TILE),
    },
  };
}

function waitingRoom(): Scene {
  const W = 34;
  const { h: H, outside, things } = street(W, 15.3, [17]);
  const room: Room = { x: 6 * TILE, y: 2 * TILE, w: 22 * TILE, h: 12 * TILE, floor: 'madera', gaps: [{ x: 16 * TILE, w: 2 * TILE }] };
  const base = room.y + WALL;
  const walls = [{ x: room.x, y: room.y, w: room.w, h: WALL }];
  const doors = [
    door(8.6, base, ['Biología'], { type: 'obra', name: 'Biología' }),
    door(16, base, ['Química'], { type: 'ir', to: 'quimica' }),
    door(23.4, base, ['Física'], { type: 'obra', name: 'Física' }),
  ];
  const lounge = (x: number): Thing[] => [
    { kind: 'alfombra', x: x * TILE, y: 7.2 * TILE, w: 4 * TILE, h: 6.2 * TILE },
    furniture('sofa', x + 0.25, 8.5, 3.5, 1), furniture('mesita', x + 1, 10.6, 2, 0.9),
    furniture('sillon', x + 0.4, 12.8, 1.2, 0.9), furniture('sillon', x + 2.4, 12.8, 1.2, 0.9, { variant: 1 }),
  ];
  const [w, h] = [W * TILE, H * TILE];
  return {
    id: 'espera', name: 'Sala de espera', w, h, room, outside, walls,
    solids: [...border(w, h), ...edges(room, FRONT), ...wallSolids(walls[0], doors)],
    things: [
      ...doors, ...things,
      furniture('valla', 8.6, 5.7, 2, 0.5), furniture('valla', 23.4, 5.7, 2, 0.5),
      hung('ventana', 6.7, base, 1.4), hung('ventana', 11, base, 1.2), hung('ventana', 21.9, base, 1.2), hung('ventana', 26, base, 1.4),
      furniture('ropero', 19.5, 6, 2.2, 0.9, { action: { type: 'vestidor' }, label: ['Vestidor'] }),
      furniture('planta', 14.8, 5.8, 1, 0.6), furniture('planta', 18.3, 5.8, 1, 0.6), furniture('estante', 12.6, 5.9, 2, 0.8),
      furniture('recepcion', 11.6, 12.4, 3.5, 1, { label: ['Illari OpenLab'] }),
      furniture('bidon', 19, 13.3, 0.9, 0.7), furniture('tacho', 15.1, 13.4, 0.8, 0.5),
      ...lounge(20.8), ...lounge(6.9),
      tree(2.6, 4.5, 1), tree(1.2, 9, 0), tree(3.2, 13, 2), tree(29.6, 5, 0), tree(31.2, 9.5, 1), tree(29.4, 13.4, 2), bush(1, 12), bush(30.6, 7), flowers(3.6, 8.6, 1), flowers(29.5, 10, 2),
    ],
    people: [
      person(0, '¡Te damos la bienvenida!', [13.4, 11.3]),
      person(1, '¿Ya te pusiste la bata?', [8, 6.8], [26.6, 6.8], [26.6, 13], [26.6, 6.8]),
      person(2, 'Voy a mi práctica.', [17, 16.5], [17, 9.4], [19.6, 9.4]),
      person(3, '¡Hola!', [1, 16.6], [33, 16.6]),
      person(4, 'Cruza por las líneas blancas.', [32, 24.7], [2, 24.7]),
    ],
    arrive: { start: { x: 17 * TILE, y: 12.6 * TILE }, quimica: { x: 17 * TILE, y: base + 14 } },
  };
}

/** Separación entre las puertas del pasillo. */
const STEP = 5.4;
function corridor(labs: Laboratory[]): Scene {
  const W = 9 + labs.length * STEP;
  const gates = [15.4, 15.4 + 4 * STEP].filter((x) => x < W - 4);
  const { h: H, outside, things } = street(W, 11, gates);
  const [w, h] = [W * TILE, H * TILE];
  const room: Room = { x: 1.5 * TILE, y: TILE, w: w - 3 * TILE, h: 8.7 * TILE, floor: 'losa', gaps: gates.map((x) => ({ x: (x - 1) * TILE, w: 2 * TILE })) };
  const base = room.y + WALL;
  const walls = [{ x: room.x, y: room.y, w: room.w, h: WALL }];
  const doors = [door(3, base, ['Sala de', 'espera'], { type: 'ir', to: 'espera' })];
  const arrive: Scene['arrive'] = { start: { x: 4 * TILE, y: base + 14 } };
  labs.forEach((lab, i) => {
    const x = 8.2 + i * STEP;
    const name = `Laboratorio ${i + 1}`;
    doors.push(door(x, base, [name, lab.short], lab.id ? { type: 'ir', to: `lab${i}` } : { type: 'obra', name }));
    if (lab.id) arrive[`lab${i}`] = { x: (x + 1) * TILE, y: base + 14 };
    else things.push(furniture('valla', x, base / TILE + 0.7, 2, 0.5));
    things.push(hung('ventana', x + 3.2, base, 1.3));
    things.push(i % 2 ? hung('extintor', x - 1, base, 0.6) : furniture('planta', x + 2.3, base / TILE + 0.7, 1, 0.6));
    const front = x - 1.6;
    if (gates.every((g) => front + 2.6 < g - 1.2 || front > g + 1.2)) things.push(furniture('banca', front, 9.2, 2.6, 0.5));
    else things.push(furniture('tacho', front - 1, 9.2, 0.8, 0.4));
  });
  const end = W - 3;
  return {
    id: 'quimica', name: 'Pasillo de Química', w, h, room, outside, walls,
    solids: [...border(w, h), ...edges(room, FRONT), ...wallSolids(walls[0], doors)], things: [...doors, ...things], arrive,
    people: [
      person(5, 'Con guantes se trabaja mejor.', [6, 6.4], [end, 6.4]),
      person(6, '¡Me salió el precipitado azul!', [end - 1, 7.9], [9, 7.9]),
      person(7, 'Salgo a tomar aire.', [gates[0], 7.2], [gates[0], 12], [gates.at(-1)!, 12], [gates.at(-1)!, 7.2]),
      person(1, 'El ácido se echa sobre el agua.', [W / 2, 5.4], [W / 2 + 6, 5.4]),
      person(3, '¡Hola!', [2, 12.7], [W - 2, 12.7]),
      person(4, 'Qué bonito día.', [W - 3, 20.5], [3, 20.5]),
    ],
  };
}

function laboratory(lab: Laboratory, index: number, mode: Mode): Scene {
  const shown = tables(lab, mode);
  const W = shown.length > 1 ? 20 : 14;
  const [w, h] = [W * TILE, 12 * TILE];
  const middle = w / 2;
  const walls = [{ x: 0, y: 0, w, h: WALL }];
  const room: Room = { x: 0, y: 0, w, h, floor: 'laboratorio', gaps: [{ x: middle - TILE, w: 2 * TILE }] };
  const width = (W - 2) / shown.length;
  const places = shown.map((experiment, i) => furniture('mesa', 1 + width * (i + 0.5) - 2, 8, 4, 1.3, {
    action: { type: 'experimento', lab: index, experiment }, label: [`Experimento ${i + 1}`], variant: index * 10 + experiment,
  }));
  return {
    id: `lab${index}`, name: `Laboratorio ${index + 1}`, w, h, room, walls,
    solids: [...edges(room), ...walls],
    things: [
      { kind: 'salida', x: middle - TILE, y: h - 14, w: 2 * TILE, h: 14, action: { type: 'ir', to: 'quimica' } },
      ...places,
      hung('pizarra', W / 2 - 2.75, WALL, 5.5, { label: [`Laboratorio ${index + 1}`, lab.short] }),
      hung('ventana', W - 2.5, WALL, 1.5), furniture('campana', 0.45, 3.8, 2.6, 0.8), furniture('lavadero', W - 3.05, 3.8, 2.6, 0.8),
      ...(W > 14 ? [furniture('estante', 3.9, 3.7, 2, 0.7), hung('ventana', W - 5.6, WALL, 1.5), hung('extintor', W - 6.6, WALL, 0.6)] : []),
      furniture('planta', 0.6, 11.4, 1, 0.6), furniture('tacho', W - 1.4, 11.4, 0.8, 0.5),
    ],
    people: [],
    arrive: { start: { x: middle, y: h - 22 } },
  };
}

// ---------- Recorrido ----------

export class World {
  readonly scenes = new Map<SceneId, Scene>();
  scene: Scene;
  at: Spot;
  facing: Direction = 'arriba';
  /** Lleva puesto el equipo de protección: sin él, los laboratorios no abren. */
  ready = false;
  cars: Car[] = [];

  constructor(labs: Laboratory[], mode: Mode) {
    const all = [waitingRoom(), corridor(labs), ...labs.flatMap((lab, i) => (lab.id ? [laboratory(lab, i, mode)] : []))];
    for (const scene of all) {
      scene.solids.push(...scene.things.flatMap((t) => (t.solid ? [t.solid] : [])));
      this.scenes.set(scene.id, scene);
    }
    this.scene = this.scenes.get('espera')!;
    this.at = this.scene.arrive.start;
    this.fill();
  }

  /** Pone los autos de la pista. */
  private fill(): void {
    const road = this.scene.outside?.road;
    this.cars = !road ? [] : [0, 1, 2, 3].map((i) => {
      const right = i % 2 === 0;
      return { x: ((i * 0.27 + 0.12) % 1) * this.scene.w, y: road.y + (right ? 44 : 12), w: CAR.w, h: CAR.h, right, speed: right ? 52 : 44, variant: i, stopped: false };
    });
  }

  locked({ action }: Thing): boolean { return !this.ready && action?.type === 'ir' && action.to.startsWith('lab'); }

  go(to: SceneId): void {
    const from = this.scene.id;
    this.scene = this.scenes.get(to)!;
    const spot = this.scene.arrive[from];
    this.at = spot ?? this.scene.arrive.start;
    this.fill();
    // Se sale de una puerta mirando hacia afuera.
    this.facing = spot ? 'abajo' : 'arriba';
  }

  private free(at: Spot): boolean {
    const box = feet(at);
    return !this.scene.solids.some((solid) => overlaps(box, solid)) && !this.cars.some((car) => overlaps(box, car))
      && !this.scene.things.some((thing) => this.locked(thing) && overlaps(box, thing));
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

  /** Mueve a las personas y los autos. */
  tick(dt: number): void {
    const { scene, at, cars } = this;
    for (const one of scene.people) this.stroll(one, dt);
    for (const car of cars) {
      const ahead = { ...car, x: car.right ? car.x + car.w : car.x - 30, w: 30, y: car.y - 3, h: car.h + 6 };
      // Frena por quien cruza y por el auto de adelante.
      car.stopped = overlaps(feet(at), ahead) || cars.some((other) => other !== car && overlaps(other, ahead));
      if (car.stopped) continue;
      car.x += (car.right ? 1 : -1) * car.speed * dt;
      if (car.right && car.x > scene.w + 20) car.x = -car.w - 20;
      if (!car.right && car.x < -car.w - 20) car.x = scene.w + 20;
    }
  }

  private stroll(one: Person, dt: number): void {
    one.moving = false;
    if (one.route.length < 2) return;
    if (one.rest > 0) { one.rest -= dt; return; }
    const to = one.route[one.next];
    const [dx, dy] = [to.x - one.at.x, to.y - one.at.y];
    const left = Math.abs(dx) + Math.abs(dy);
    const step = 34 * dt;
    if (left <= step) {
      one.at = to;
      if (one.back ? one.next === 0 : one.next === one.route.length - 1) { one.back = !one.back; one.rest = 1.5 + Math.random() * 2; }
      one.next += one.back ? -1 : 1;
      return;
    }
    one.facing = Math.abs(dx) > 0.01 ? (dx > 0 ? 'derecha' : 'izquierda') : dy > 0 ? 'abajo' : 'arriba';
    const { x, y } = VECTORS[one.facing];
    // Cede el paso un momento si tiene a alguien delante.
    const ahead = Math.hypot(one.at.x + x * 12 - this.at.x, one.at.y + y * 12 - this.at.y) < 11;
    one.waiting = ahead ? one.waiting + dt : 0;
    if (ahead && one.waiting < 2.5) return;
    one.at = { x: one.at.x + x * step, y: one.at.y + y * step };
    one.moving = true;
  }

  /** Puerta o salida que se está cruzando. */
  get crossing(): SceneId | null {
    const { at, scene } = this;
    for (const { kind, action, x, y, w, h } of scene.things) {
      if (action?.type !== 'ir' || this.locked({ action } as Thing) || at.x < x || at.x > x + w) continue;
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
