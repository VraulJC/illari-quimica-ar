import { type Look, missing, PEOPLE, type Pose, SPRITE, Sprites } from './avatar';
import type { Laboratory } from './course';
import { AROUND, BUBBLES, carSprite, drawGround, GRASS, HANG, INK, isHung, tableKey, thingSprite } from './tiles';
import type { Mode } from './materials';
import { type Direction, type Scene, type SceneId, type Thing, TILE, WALL, WIDE, World } from './world';

const KEYS: Record<string, Direction> = {
  ArrowUp: 'arriba', ArrowDown: 'abajo', ArrowLeft: 'izquierda', ArrowRight: 'derecha',
  w: 'arriba', s: 'abajo', a: 'izquierda', d: 'derecha',
};
/** Mosaicos que se ven a lo ancho y a lo alto, al menos. */
const SEEN = { w: WIDE, h: 9.6 };
const FADE = 0.16;
/** Segundos que se camina antes de correr, y cuánto más rápido se corre. */
const RUN = { after: 0.7, times: 1.6 };
/** Lo que dura estirar la mano antes de usar algo. */
const TOUCH = 0.22;
const STRIDE: Pose[] = ['paso1', 'quieto', 'paso2', 'quieto'];
const FONT = '"Jersey 15", "Montserrat Variable", sans-serif';

interface Events {
  /** Cambió la escena o lo que hay cerca. */
  change(scene: Scene, focus: Thing | null): void;
  /** Se pidió usar lo que está cerca. */
  use(thing: Thing): void;
  done(lab: number, experiment: number): boolean;
}

/** Candado de las puertas que piden equipo. */
const LOCK: [number, number, number, number, string][] = [[2, 0, 6, 1, INK], [1, 1, 2, 4, INK], [7, 1, 2, 4, INK], [0, 4, 10, 8, INK], [1, 5, 8, 6, '#f6c62f'], [4, 7, 2, 3, INK]];

/** El recorrido en pixel art: se camina con las flechas o los cuatro botones. */
export class Campus {
  world: World;
  name = '';
  private sprites: Sprites;
  private readonly others = PEOPLE.map((look) => new Sprites(look));
  /** Lo que tapan los controles en cada borde, en píxeles de la pantalla. */
  private readonly margin = { left: 0, top: 0, bottom: 0 };
  /** Direcciones apretadas; manda la última. */
  private readonly pressed: Direction[] = [];
  private running = false;
  private previous = 0;
  private time = 0;
  private walked = 0;
  private moving = false;
  /** Segundos seguidos en movimiento. */
  private going = 0;
  private touching: { thing: Thing; t: number } | null = null;
  private focus: Thing | null = null;
  /** Píxeles de la pantalla por cada píxel del dibujo; siempre entero, para que todos midan lo mismo. */
  private scale = 2;
  private readonly grounds = new Map<SceneId, HTMLCanvasElement>();
  private readonly doors = new Map<Thing, number>();
  private fade: { to: SceneId; t: number } | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly labs: Laboratory[], mode: Mode, look: Look, private readonly events: Events) {
    this.world = new World(labs, mode);
    this.sprites = new Sprites(look);
    this.look = look;
    addEventListener('keydown', (e) => {
      if (!this.running || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      const direction = this.direction(e);
      if (direction) {
        e.preventDefault();
        if (!e.repeat) this.press(direction);
      } else if ((e.key === 'Enter' || e.key === ' ' || e.key === 'e') && !(e.target instanceof HTMLButtonElement) && !e.repeat) {
        e.preventDefault();
        this.use();
      }
    });
    addEventListener('keyup', (e) => {
      const direction = this.direction(e);
      if (direction) this.lift(direction);
    });
    addEventListener('blur', () => { this.pressed.length = 0; });
    // Tocar lo que está al lado también sirve.
    canvas.addEventListener('pointerdown', (e) => {
      const near = this.focus;
      if (!near) return;
      const { x, y } = this.camera();
      const ratio = canvas.width / canvas.clientWidth;
      const at = { x: (e.offsetX * ratio) / this.scale + x, y: (e.offsetY * ratio) / this.scale + y };
      if (at.x > near.x - 4 && at.x < near.x + near.w + 4 && at.y > near.y + near.h - 50 && at.y < near.y + near.h + 4) this.use();
    });
  }

  private direction(e: KeyboardEvent): Direction | undefined { return KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; }

  press(direction: Direction): void { this.lift(direction); this.pressed.push(direction); }
  lift(direction: Direction): void {
    const i = this.pressed.indexOf(direction);
    if (i >= 0) this.pressed.splice(i, 1);
  }

  use(): void {
    if (this.running && this.focus && !this.fade && !this.touching && this.focus.action?.type !== 'obra' && (this.focus.action?.type !== 'ir' || this.world.locked(this.focus))) this.touching = { thing: this.focus, t: 0 };
  }

  set look(look: Look) {
    this.sprites = new Sprites(look);
    this.world.ready = !missing(look).length;
    // Una puerta pudo abrirse o cerrarse.
    if (this.running) this.refresh();
  }

  /** Vuelve a la sala de espera, con las mesas de esa modalidad. */
  reset(mode: Mode): void {
    const { ready } = this.world;
    this.world = new World(this.labs, mode);
    this.world.ready = ready;
    this.grounds.clear();
    this.doors.clear();
    this.fade = null;
  }

  /** Aparece en la entrada de esa escena. */
  visit(to: SceneId): void {
    if (this.world.scene.id !== to) this.fade = { to, t: 0 };
  }

  start(): void {
    this.pressed.length = 0;
    this.resize();
    this.refresh();
    if (this.running) return;
    this.running = true;
    this.previous = performance.now();
    requestAnimationFrame(this.loop);
  }

  stop(): void { this.running = false; this.touching = null; this.pressed.length = 0; }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 3);
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    const taken = (id: string) => document.getElementById(id)!.getBoundingClientRect();
    Object.assign(this.margin, { left: taken('top').right * ratio, top: 12 * ratio, bottom: (height - taken('pad').top) * ratio });
    this.scale = Math.max(1, Math.floor(Math.min(this.canvas.width / (SEEN.w * TILE), this.canvas.height / (SEEN.h * TILE))));
    this.draw();
  }

  private refresh(): void {
    this.focus = this.world.focus;
    this.events.change(this.world.scene, this.focus);
  }

  private readonly loop = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.previous) / 1000);
    this.previous = now;
    this.time += dt;
    const { world, fade } = this;
    world.tick(dt);
    const direction = this.pressed.at(-1);
    this.moving = false;
    if (fade) {
      const before = fade.t;
      fade.t += dt;
      if (before < FADE && fade.t >= FADE) { world.go(fade.to); this.refresh(); }
      if (fade.t >= FADE * 2) this.fade = null;
    } else if (this.touching) {
      this.touching.t += dt;
      if (this.touching.t >= TOUCH) {
        const { thing } = this.touching;
        this.touching = null;
        this.pressed.length = 0;
        this.events.use(thing);
      }
    } else if (direction) {
      const pace = this.going > RUN.after ? RUN.times : 1;
      this.moving = world.walk(direction, dt, pace);
      if (this.moving) this.walked += dt * pace;
      const to = world.crossing;
      if (to) this.fade = { to, t: 0 };
      if (world.focus !== this.focus) this.refresh();
    }
    this.going = this.moving ? this.going + dt : 0;
    // Las puertas se abren al acercarse.
    for (const thing of world.scene.things) {
      if (thing.kind !== 'puerta' || thing.action?.type !== 'ir') continue;
      const near = !world.locked(thing) && Math.abs(world.at.x - thing.x - thing.w / 2) < 22 && world.at.y - thing.y - thing.h < 26 && world.at.y > thing.y;
      const open = this.doors.get(thing) ?? 0;
      this.doors.set(thing, Math.max(0, Math.min(3, open + (near ? dt : -dt) * 14)));
    }
    this.draw();
    requestAnimationFrame(this.loop);
  };

  /** Esquina de arriba a la izquierda de lo que se ve, en píxeles del dibujo. */
  private camera(): { x: number; y: number } {
    const { scene, at } = this.world;
    const s = this.scale;
    // Más allá del borde se ve un margen, para que los controles no tapen lo que hay en él.
    const follow = (p: number, total: number, seen: number, before: number, after: number) => {
      if (total + before + after <= seen) return Math.round(-before - (seen - total - before - after) / 2);
      return Math.round(Math.max(-before, Math.min(total - seen + after, p - seen / 2)));
    };
    const { left, top, bottom } = this.margin;
    return {
      x: follow(at.x, scene.w, this.canvas.width / s, left / s, 0),
      y: follow(at.y - 10 + (bottom / s) * 0.25, scene.h, this.canvas.height / s, top / s, bottom / s),
    };
  }

  private draw(): void {
    const c = this.canvas.getContext('2d')!;
    const { scale: s, world, canvas } = this;
    const { scene, at } = world;
    const cam = this.camera();
    c.imageSmoothingEnabled = false;
    c.fillStyle = scene.outside ? GRASS : '#1b2550';
    c.fillRect(0, 0, canvas.width, canvas.height);
    const put = (image: HTMLCanvasElement, x: number, y: number) =>
      c.drawImage(image, (Math.round(x) - cam.x) * s, (Math.round(y) - cam.y) * s, image.width * s, image.height * s);
    const dot = (x: number, y: number, w: number, h: number, color: string) => {
      c.fillStyle = color;
      c.fillRect((Math.round(x) - cam.x) * s, (Math.round(y) - cam.y) * s, w * s, h * s);
    };

    let ground = this.grounds.get(scene.id);
    if (!ground) this.grounds.set(scene.id, ground = drawGround(scene));
    put(ground, scene.outside ? -AROUND : 0, scene.outside ? -AROUND : 0);

    const layers: { base: number; paint(): void }[] = [];
    for (const thing of scene.things) {
      const base = thing.y + thing.h;
      const hanging = isHung(thing);
      layers.push({ base: hanging ? thing.y : base, paint: () => this.drawThing(thing, put, dot, c, cam) });
    }
    const shadow = ({ x, y }: { x: number; y: number }) => {
      dot(x - 6, y - 1, 12, 3, 'rgb(38 28 78 / .32)');
      dot(x - 5, y - 2, 10, 5, 'rgb(38 28 78 / .18)');
    };
    for (const one of scene.people) {
      layers.push({
        base: one.at.y, paint: () => {
          shadow(one.at);
          const blink = (this.time + one.look * 0.7) % 3.7 < 0.14;
          const pose: Pose = one.moving ? STRIDE[Math.floor(this.time * 5 + one.look) % 4] : blink ? 'parpadeo' : 'quieto';
          put(this.others[one.look].get(one.facing, pose), one.at.x - SPRITE.footX, one.at.y - SPRITE.footY);
        },
      });
    }
    for (const car of world.cars) {
      layers.push({ base: car.y + car.h, paint: () => {
        dot(car.x + 1, car.y + car.h - 3, car.w, 5, 'rgb(38 28 78 / .32)');
        put(carSprite(car.variant, car.right), car.x - 1, car.y + car.h - 26 - (!car.stopped && Math.floor(this.time * 7 + car.variant) % 2 ? 1 : 0));
      } });
    }
    layers.push({
      base: at.y, paint: () => {
        shadow(at);
        const pose = this.touching ? 'usar' : this.moving ? STRIDE[Math.floor(this.walked * 8) % 4]
          : this.time % 3.2 < 0.14 ? 'parpadeo' : 'quieto';
        put(this.sprites.get(world.facing, pose), at.x - SPRITE.footX, at.y - SPRITE.footY);
      },
    });
    for (const { paint } of layers.sort((a, b) => a.base - b.base)) paint();
    for (const { at: spot, says } of scene.people) {
      if (Math.hypot(spot.x - at.x, spot.y - at.y) < 30) this.sign(c, [says], spot.x - cam.x, spot.y - SPRITE.footY - 8 - cam.y, 9.5, INK, '#fff6df');
    }

    if (this.name) this.sign(c, [this.name], at.x - cam.x, at.y - SPRITE.footY - 8 - cam.y, 10, '#fff', '#1b2f6e');
    if (this.fade) {
      // Cuatro tonos, como en las consolas antiguas.
      const dark = 1 - Math.abs(this.fade.t / FADE - 1);
      c.fillStyle = `rgb(18 16 44 / ${Math.ceil(dark * 4) / 4})`;
      c.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  private drawThing(
    thing: Thing, put: (image: HTMLCanvasElement, x: number, y: number) => void,
    dot: (x: number, y: number, w: number, h: number, color: string) => void, c: CanvasRenderingContext2D, cam: { x: number; y: number },
  ): void {
    const { kind, x, y, w, h, label, action } = thing;
    const base = y + h;
    const lit = thing === this.focus && kind !== 'puerta';
    const sprite = thingSprite(thing, lit, Math.round(this.doors.get(thing) ?? 0));
    if (!sprite) return;
    const bottom = isHung(thing) ? y + WALL - HANG[kind]! : base;
    const top = bottom - sprite.height + (lit ? 2 : 0);
    put(sprite, lit ? x - 2 : x, top);
    const middle = x + w / 2 - cam.x;
    if (kind === 'puerta' && label) this.sign(c, label, middle, y + 9 - cam.y, label.length > 1 ? 8.6 : 11, '#fff', action?.type === 'ir' ? '#1b2f6e' : '#5b667a', 44);
    if (kind === 'pizarra' && label) this.sign(c, label, middle, y + 24 - cam.y, 12.5, '#1b2f6e', null);
    if (kind === 'recepcion' && label) this.sign(c, label, middle, base - 8 - cam.y, 8.6, '#1b2f6e', null);
    if (kind === 'ropero' && label) this.sign(c, label, middle, top - 7 - cam.y, 9.5, '#fff', '#8a4f1d');
    if (kind === 'mesa' && action?.type === 'experimento') {
      const bubbles = BUBBLES[tableKey(thing.variant!)];
      for (let i = 0; bubbles && i < 3; i++) {
        const t = (this.time * 0.55 + i / 3) % 1;
        dot(x + bubbles[0] + Math.round(Math.sin((t + i) * 7) * 2), base - 27 - t * 12, t < 0.5 ? 2 : 1, t < 0.5 ? 2 : 1, bubbles[1]);
      }
      const done = this.events.done(action.lab, action.experiment);
      this.sign(c, label!, middle, base - 52 - cam.y, 10.5, '#fff', done ? '#1e7b34' : '#1b2f6e', 0, done);
    }
    // Flecha que señala con qué se puede hacer algo.
    if (this.world.locked(thing)) for (const [dx, dy, dw, dh, color] of LOCK) dot(x + 11 + dx, y + 29 + dy, dw, dh, color);
    if (lit || (kind === 'puerta' && thing === this.focus && (action?.type === 'obra' || this.world.locked(thing)))) {
      const up = kind === 'mesa' ? base - 68 : kind === 'puerta' ? y + 18 : top - 20;
      const jump = Math.floor(this.time * 3) % 2;
      for (let i = 0; i < 5; i++) dot(x + w / 2 - 5 + i, up + i + jump, 11 - 2 * i, 1, INK);
      for (let i = 0; i < 3; i++) dot(x + w / 2 - 3 + i, up + 1 + i + jump, 7 - 2 * i, 1, '#f6c62f');
    }
  }

  /** Letrero centrado, con letra a la resolución de la pantalla para que se lea bien. Las medidas son del dibujo. */
  private sign(c: CanvasRenderingContext2D, lines: string[], x: number, y: number, size: number, ink: string, back: string | null, least = 0, check = false): void {
    const { scale: s } = this;
    c.font = `${Math.round(size * s)}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const mark = check ? 9 : 0;
    const full = Math.max(...lines.map((l) => c.measureText(l).width));
    const w = Math.max(least, Math.ceil(full / s) + 6 + mark);
    const h = Math.round(lines.length * size * 0.86 + 2);
    const left = Math.round(x - w / 2);
    const top = Math.round(y - h / 2);
    if (back) {
      c.fillStyle = INK;
      c.fillRect((left - 1) * s, top * s, (w + 2) * s, h * s);
      c.fillRect(left * s, (top - 1) * s, w * s, (h + 2) * s);
      c.fillStyle = back;
      c.fillRect(left * s, top * s, w * s, h * s);
    }
    c.fillStyle = ink;
    lines.forEach((line, i) => c.fillText(line, (left + (w + mark) / 2) * s, (y + (i - (lines.length - 1) / 2) * size * 0.84 + 0.2) * s));
    if (check) for (const [dx, dy] of [[0, 2], [1, 3], [2, 4], [3, 3], [4, 2], [5, 1], [6, 0]]) c.fillRect((left + 3 + dx) * s, (Math.round(y) - 3 + dy) * s, s, 2 * s);
  }
}
