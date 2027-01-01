import { Building, type Direction, DOOR, type Rect, type Room, type Spot, WALL } from './building';

export interface RoomInfo { title: string; open: boolean; done: boolean }

/** Ancho del plano que siempre debe verse, y alto mínimo. */
const VIEW = { w: 424, h: 290 };
const ANGLES: Record<Direction, number> = { arriba: 0, derecha: Math.PI / 2, abajo: Math.PI, izquierda: -Math.PI / 2 };
const KEYS: Record<string, Direction> = {
  ArrowUp: 'arriba', ArrowDown: 'abajo', ArrowLeft: 'izquierda', ArrowRight: 'derecha',
  w: 'arriba', s: 'abajo', a: 'izquierda', d: 'derecha',
};
const FONT = '"Montserrat Variable", sans-serif';
const BLUE = '#1b2f6e';
type Pen = CanvasRenderingContext2D;

// ---------- Dibujo del plano ----------

function box(c: Pen, { x, y, w, h }: Rect, fill: string, shadow = 0): void {
  c.save();
  if (shadow) { c.shadowColor = 'rgb(16 28 70 / .35)'; c.shadowBlur = shadow * 2; c.shadowOffsetY = shadow; }
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
  c.restore();
}

function disc(c: Pen, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fillStyle = fill;
  c.fill();
}

/** Recipiente de vidrio visto desde arriba. */
function glass(c: Pen, x: number, y: number, r: number, liquid = '#d9e8ee'): void {
  c.save();
  c.shadowColor = 'rgb(16 28 70 / .4)'; c.shadowBlur = 4; c.shadowOffsetY = 2;
  disc(c, x, y, r, '#eef5f8');
  c.restore();
  disc(c, x, y, r * 0.82, liquid);
  const shade = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r * 0.82);
  shade.addColorStop(0, 'rgb(255 255 255 / .55)');
  shade.addColorStop(0.5, 'rgb(255 255 255 / 0)');
  shade.addColorStop(1, 'rgb(10 20 50 / .22)');
  disc(c, x, y, r * 0.82, shade);
  c.lineWidth = 1;
  c.strokeStyle = '#8fa9b5';
  c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.stroke();
}

function bench(c: Pen, r: Rect): void {
  box(c, r, '#c9ced4', 3);
  box(c, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 }, '#dfe3e7');
}

const stool = (c: Pen, x: number, y: number) => { disc(c, x, y + 1.5, 8, 'rgb(16 28 70 / .25)'); disc(c, x, y, 8, '#4b566b'); disc(c, x, y, 5.5, '#66728a'); };

function line(c: Pen, color: string, width: number, ...points: [number, number][]): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round';
  c.stroke();
}

/** Lo que hay sobre la mesa de cada sala. `x`, `y`: esquina de una mesa de 110 × 34. */
const TABLES: ((c: Pen, x: number, y: number) => void)[] = [
  // Materiales: recipientes de todo tamaño y una bagueta.
  (c, x, y) => { glass(c, x + 16, y + 17, 11); glass(c, x + 38, y + 13, 6); glass(c, x + 38, y + 26, 5); glass(c, x + 58, y + 17, 9); line(c, '#8fa9b5', 2.5, [x + 75, y + 27], [x + 84, y + 7]); glass(c, x + 97, y + 17, 8); },
  // Mezclas: embudo con papel, vaso y vidrio de reloj con sal.
  (c, x, y) => {
    glass(c, x + 20, y + 17, 12, '#f6f4ee');
    for (let i = 0; i < 6; i++) line(c, '#cfcabd', 0.8, [x + 20, y + 17], [x + 20 + 9 * Math.cos(i * Math.PI / 3), y + 17 + 9 * Math.sin(i * Math.PI / 3)]);
    glass(c, x + 55, y + 17, 11, '#c9dde6'); glass(c, x + 90, y + 17, 11, '#e4eaed'); disc(c, x + 90, y + 17, 5, '#fff');
  },
  // Precipitación: los tres sólidos.
  (c, x, y) => { glass(c, x + 20, y + 17, 12, '#f2c21a'); glass(c, x + 55, y + 17, 12, '#4a9edb'); glass(c, x + 90, y + 17, 12, '#f3f2ec'); },
  // Gases: tubo sobre la llama, manguera y vaso con agua.
  (c, x, y) => { line(c, '#c8662b', 3, [x + 28, y + 15], [x + 48, y + 8], [x + 78, y + 17]); disc(c, x + 20, y + 17, 10, '#2f6fd0'); disc(c, x + 20, y + 17, 6, '#8fc4ff'); glass(c, x + 20, y + 17, 5, '#fff'); glass(c, x + 86, y + 17, 13, '#a9cfe3'); glass(c, x + 86, y + 17, 5, '#e9f5fa'); },
  // Ácidos y bases: colores del indicador.
  (c, x, y) => ['#d63a2f', '#eb9a3a', '#e9d24a', '#57ad57', '#3470c4', '#5c3a94'].forEach((color, i) => glass(c, x + 12 + i * 17.2, y + 17, 7.5, color)),
  // Concentraciones: la misma solución, cada vez más diluida.
  (c, x, y) => ['#cf6a12', '#e0934d', '#ecbb8d', '#f6e0cc'].forEach((color, i) => glass(c, x + 16 + i * 26, y + 17, 10, color)),
  // Titulación: matraz rosado bajo la bureta.
  (c, x, y) => { glass(c, x + 55, y + 17, 13, '#efb0cb'); line(c, '#59616e', 3, [x + 55, y + 17], [x + 82, y + 17]); disc(c, x + 84, y + 17, 5, '#59616e'); glass(c, x + 55, y + 17, 4); glass(c, x + 18, y + 17, 9); },
  // Equilibrio.
  (c, x, y) => { glass(c, x + 22, y + 17, 12, '#8d63ad'); glass(c, x + 55, y + 17, 12, '#5f8fb8'); glass(c, x + 88, y + 17, 12, '#5fa37c'); },
];

function text(c: Pen, value: string, x: number, y: number, size: number, color: string, weight = 700): void {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(value, x, y);
}

function drawRoom(c: Pen, room: Room, { title, done }: RoomInfo): void {
  const { x, y, w, h, index, open, door, side } = room;
  const middle = x + w / 2;
  box(c, room, open ? '#eef6f8' : '#cfd9dd');
  c.save();
  c.globalAlpha = open ? 1 : 0.45;
  bench(c, { x: middle - 58, y: y + 8, w: 116, h: 34 });
  TABLES[index]?.(c, middle - 55, y + 8);
  for (const dx of [-34, 0, 34]) stool(c, middle + dx, y + 55);
  c.restore();
  text(c, `Nivel ${index + 1}`, middle, y + h - 50, 12, '#37474f', 600);
  text(c, title, middle, y + h - 33, 14.5, BLUE);
  if (done || !open) text(c, open ? 'Completado' : 'En preparación', middle, y + h - 15, 12, open ? '#1e7b34' : '#37474f', 600);
  // Umbral, u hoja cerrada.
  const leaf = { x: door.x - WALL / 2, y: door.y - DOOR / 2, w: WALL, h: DOOR };
  if (!open) return;
  box(c, leaf, '#e3a43c');
  // Hoja abierta hacia dentro.
  const inward = side === 'izquierda' ? -1 : 1;
  line(c, '#8a5a24', 4, [door.x + inward * 4, leaf.y], [door.x + inward * 24, leaf.y + 5]);
}

function drawBuilding(c: Pen, building: Building, rooms: RoomInfo[]): void {
  const { hall, lobby, width, height } = building;
  box(c, { x: 0, y: 0, w: width, h: height }, '#dbe7ea', 6);
  // Baldosas del pasillo y la entrada.
  c.strokeStyle = 'rgb(27 47 110 / .09)';
  c.lineWidth = 1;
  for (const area of [hall, lobby]) {
    c.save();
    c.beginPath(); c.rect(area.x, area.y, area.w, area.h); c.clip();
    c.beginPath();
    for (let x = 0; x < width; x += 19) { c.moveTo(x, 0); c.lineTo(x, height); }
    for (let y = 0; y < height; y += 19) { c.moveTo(0, y); c.lineTo(width, y); }
    c.stroke();
    c.restore();
  }
  building.rooms.forEach((room, i) => drawRoom(c, room, rooms[i]));
  for (const wall of building.walls) box(c, wall, '#24397d');
  for (const room of building.rooms) {
    if (room.open) continue;
    box(c, { x: room.door.x - WALL / 2, y: room.door.y - DOOR / 2, w: WALL, h: DOOR }, '#7d8b99');
  }
  text(c, 'Entrada', width / 2, lobby.y + lobby.h - 16, 13, '#37474f', 600);
}

/** Persona vista desde arriba, con bata de laboratorio. */
function drawAvatar(c: Pen, { x, y }: Spot, angle: number, stride: number, name: string): void {
  c.save();
  c.translate(x, y);
  c.save();
  c.translate(0, 3);
  c.rotate(angle);
  c.scale(1.3, 0.85);
  disc(c, 0, 0, 12, 'rgb(16 28 70 / .28)');
  c.restore();
  c.rotate(angle);
  const swing = Math.sin(stride) * 5;
  for (const side of [-1, 1]) {
    // Zapatos y brazos se mueven al revés.
    c.beginPath(); c.ellipse(side * 5, -side * swing * 1.1, 3.4, 5.6, 0, 0, 2 * Math.PI); c.fillStyle = '#2b3448'; c.fill();
    c.beginPath(); c.ellipse(side * 13, side * swing - 2, 3.8, 7, 0, 0, 2 * Math.PI); c.fillStyle = '#f7fafb'; c.fill(); c.strokeStyle = '#8fa3b0'; c.lineWidth = 1; c.stroke();
    disc(c, side * 13, side * swing - 9, 3, '#b98a66');
  }
  c.beginPath(); c.ellipse(0, 0, 14, 8.5, 0, 0, 2 * Math.PI);
  c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#8fa3b0'; c.stroke();
  line(c, '#b4c3cc', 1.2, [0, -8], [0, 8]);
  disc(c, 0, -1.5, 7.6, '#b98a66');
  const hair = c.createRadialGradient(-2, -2, 1, 0, 0.5, 8);
  hair.addColorStop(0, '#5a4032'); hair.addColorStop(1, '#2c1d16');
  disc(c, 0, 0.3, 7.4, hair);
  // Lentes de seguridad.
  line(c, '#3f8fc4', 2, [-4.5, -7.4], [4.5, -7.4]);
  c.restore();
  if (!name) return;
  c.font = `600 12px ${FONT}`;
  const w = c.measureText(name).width + 12;
  box(c, { x: x - w / 2, y: y + 17, w, h: 17 }, 'rgb(27 47 110 / .9)');
  text(c, name, x, y + 26, 12, '#fff', 600);
}

// ---------- Recorrido ----------

/** Plano que se recorre con las flechas o los cuatro botones. */
export class Campus {
  readonly building: Building;
  position: Spot;
  name = '';
  private rooms: RoomInfo[] = [];
  private facing: Direction = 'arriba';
  private angle = 0;
  private stride = 0;
  /** Direcciones apretadas; manda la última. */
  private readonly pressed: Direction[] = [];
  private running = false;
  private previous = 0;
  private near: Room | null = null;
  private plan: HTMLCanvasElement | null = null;
  private view = { width: 0, height: 0, scale: 1 };

  constructor(
    private readonly canvas: HTMLCanvasElement, open: boolean[],
    private readonly events: { near(index: number | null): void; enter(index: number): void },
  ) {
    this.building = new Building(open);
    this.position = this.building.start;
    addEventListener('keydown', (e) => {
      const direction = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!this.running || !direction || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) this.press(direction);
    });
    addEventListener('keyup', (e) => {
      const direction = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (direction) this.lift(direction);
    });
    addEventListener('blur', () => { this.pressed.length = 0; });
  }

  press(direction: Direction): void { this.lift(direction); this.pressed.push(direction); }
  lift(direction: Direction): void {
    const i = this.pressed.indexOf(direction);
    if (i >= 0) this.pressed.splice(i, 1);
  }

  start(rooms: RoomInfo[]): void {
    this.rooms = rooms;
    this.pressed.length = 0;
    this.resize();
    this.near = this.building.near(this.position);
    this.events.near(this.near?.index ?? null);
    if (this.running) return;
    this.running = true;
    this.previous = performance.now();
    requestAnimationFrame(this.loop);
  }

  stop(): void { this.running = false; this.pressed.length = 0; }

  /** Vuelve al pasillo, de espaldas a la puerta. */
  leave(index: number): void {
    const room = this.building.rooms[index];
    this.position = this.building.outside(room);
    this.facing = room.side === 'izquierda' ? 'derecha' : 'izquierda';
    this.angle = ANGLES[this.facing];
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 2.5);
    const scale = Math.min(width / VIEW.w, height / VIEW.h, 2);
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.view = { width, height, scale: scale * ratio };
    // El plano no cambia al caminar: se dibuja una sola vez.
    const margin = 12;
    const plan = document.createElement('canvas');
    plan.width = (this.building.width + margin * 2) * this.view.scale;
    plan.height = (this.building.height + margin * 2) * this.view.scale;
    const c = plan.getContext('2d')!;
    c.scale(this.view.scale, this.view.scale);
    c.translate(margin, margin);
    drawBuilding(c, this.building, this.rooms);
    this.plan = plan;
    this.draw();
  }

  private readonly loop = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.previous) / 1000);
    this.previous = now;
    const direction = this.pressed.at(-1);
    if (direction) {
      this.facing = direction;
      const next = this.building.walk(this.position, direction, dt);
      if (next !== this.position) this.stride += dt * 11;
      this.position = next;
    } else this.stride = Math.round(this.stride / Math.PI) * Math.PI;
    const turn = ANGLES[this.facing] - this.angle;
    this.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 16));
    this.draw();
    const near = this.building.near(this.position);
    if (near !== this.near) { this.near = near; this.events.near(near?.index ?? null); }
    const room = this.building.inside(this.position);
    if (room) { this.stop(); this.events.enter(room.index); return; }
    requestAnimationFrame(this.loop);
  };

  private draw(): void {
    const c = this.canvas.getContext('2d')!;
    const { width, height } = this.canvas;
    const { scale } = this.view;
    const { building, position, plan } = this;
    // Sigue a la persona sin mostrar más allá del edificio; si cabe entero, lo centra.
    const follow = (at: number, total: number, seen: number) => (total <= seen ? (total - seen) / 2 : Math.max(-12, Math.min(total + 12 - seen, at - seen / 2)));
    const left = follow(position.x, building.width, width / scale);
    const top = follow(position.y, building.height, height / scale);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, width, height);
    if (plan) c.drawImage(plan, Math.round((-12 - left) * scale), Math.round((-12 - top) * scale));
    c.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    drawAvatar(c, position, this.angle, this.stride, this.name);
  }
}
