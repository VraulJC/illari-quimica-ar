import * as THREE from 'three';
import { universalIndicator } from './chemistry';
import {
  Beaker, BEAKER_HEIGHT, BEAKER_RADIUS, Bottle, BOTTLE_HALF, buildBench, buildDrop, buildDropper,
  buildIndicatorBottle, buildShelf, DROPPER_TIP, setupLight, Stream, toColor,
} from './glassware';
import { wrapAngle } from './gestures';
import { DROPS, SUBSTANCES, TARGET_ML, type Level1 } from './level1';

const PLANE_Z = 0.9;
const BEAKER_X = 0.4;
const SHELVES = [3.24, 1.99];
const COLUMNS = [-1.32, 0, 1.32];
const DROPPER_HOME = new THREE.Vector3(-1.2, 0.63, PLANE_Z);
const INK = toColor([38, 92, 44]);
const POUR_ANGLE = (50 * Math.PI) / 180;
const POUR_ML_PER_S = 24;
const DROP_EVERY_S = 0.6;
const DROPPER_ID = 'gotero';
/** Zona que debe quedar visible, en unidades de la escena. */
const FRAME = { width: 4.1, bottom: -0.15, top: 4.35 };

interface Item {
  id: string;
  object: THREE.Group;
  home: THREE.Vector3;
  bottle?: Bottle;
  color: THREE.Color;
  opacity: number;
}

interface Held {
  item: Item;
  target: THREE.Vector3;
  /** Giro de la mano al agarrar. null = control táctil, que vierte solo. */
  startRoll: number | null;
  roll: number;
}

export interface Insets { top: number; right: number; bottom: number }

export class Lab {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  private readonly items: Item[] = [];
  private readonly beaker = new Beaker();
  private readonly stream = new Stream();
  private readonly drop = buildDrop(INK);
  private readonly raycaster = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -PLANE_Z);
  private held: Held | null = null;
  private dropTimer = 0;
  private time = 0;
  private slowness = 0;
  private size: [number, number, Insets] | null = null;
  /** Conserva el color mientras el vaso se vacía. */
  private lastMix = 0;

  constructor(canvas: HTMLCanvasElement, private readonly level: () => Level1) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5));
    setupLight(this.renderer, this.scene);

    for (const y of SHELVES) {
      const shelf = buildShelf(3.9, 1);
      shelf.position.set(0, y - 0.045, 0);
      this.scene.add(shelf);
    }
    const bench = buildBench(4, 1.7);
    bench.position.set(0, -0.06, PLANE_Z);
    const indicator = buildIndicatorBottle();
    indicator.position.set(DROPPER_HOME.x, 0, PLANE_Z);
    this.beaker.group.position.set(BEAKER_X, 0, PLANE_Z);
    this.scene.add(bench, indicator, this.beaker.group, this.stream.mesh, this.drop);

    SUBSTANCES.forEach((s, i) => {
      const color = toColor(s.color);
      const bottle = new Bottle({ ...s, color, plastic: s.plastic ?? false });
      const home = new THREE.Vector3(COLUMNS[i % 3], SHELVES[Math.floor(i / 3)] + BOTTLE_HALF, 0);
      this.items.push({ id: s.id, object: bottle.group, home, bottle, color, opacity: s.opacity });
    });
    this.items.push({ id: DROPPER_ID, object: buildDropper(INK), home: DROPPER_HOME, color: INK, opacity: 1 });
    for (const { object, home } of this.items) {
      object.position.copy(home);
      this.scene.add(object);
    }
    this.drop.visible = false;
  }

  resize(width: number, height: number, insets: Insets): void {
    this.size = [width, height, insets];
    this.renderer.setSize(width, height, false);
    const freeW = width - insets.right;
    const freeH = height - insets.top - insets.bottom;
    const frameH = FRAME.top - FRAME.bottom;
    const unitsPerPixel = Math.max(FRAME.width / freeW, frameH / freeH);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.aspect = width / height;
    this.camera.position.set(0, FRAME.bottom + frameH / 2, PLANE_Z + (unitsPerPixel * height) / (2 * tan));
    this.camera.setViewOffset(
      width, height, insets.right / 2, (insets.bottom - insets.top) / 2, width, height,
    );
    this.camera.updateMatrixWorld();
  }

  private pointer(x: number, y: number): THREE.Vector2 {
    return new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  }

  private toWorld(x: number, y: number): THREE.Vector3 {
    this.raycaster.setFromCamera(this.pointer(x, y), this.camera);
    return this.raycaster.ray.intersectPlane(this.plane, new THREE.Vector3()) ?? new THREE.Vector3();
  }

  /** Posición en pantalla de un objeto. */
  screenPosition(id: string): { x: number; y: number } | null {
    const item = this.items.find((i) => i.id === id);
    if (!item) return null;
    const p = item.object.position.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  private usable(id: string): boolean {
    const level = this.level();
    return id === DROPPER_ID ? level.phase === 'indicador' : level.canPour(id);
  }

  /** Agarra el objeto más cercano al punto. Devuelve su id, o null si no hay ninguno cerca. */
  grab(x: number, y: number, roll: number | null): string | null {
    this.release();
    const a = this.screenPosition(SUBSTANCES[0].id)!;
    const b = this.screenPosition(SUBSTANCES[1].id)!;
    let reach = Math.abs(b.x - a.x) * 0.55;
    let nearest: Item | null = null;
    for (const item of this.items) {
      const p = this.screenPosition(item.id)!;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < reach) { reach = d; nearest = item; }
    }
    if (!nearest) return null;
    if (this.usable(nearest.id)) {
      this.held = { item: nearest, target: this.toWorld(x, y), startRoll: roll, roll: 0 };
      this.dropTimer = 0;
    }
    return nearest.id;
  }

  get holding(): boolean { return this.held !== null; }

  move(x: number, y: number, roll: number | null): void {
    if (!this.held) return;
    this.held.target = this.toWorld(x, y);
    if (roll !== null && this.held.startRoll !== null) {
      this.held.roll = wrapAngle(roll - this.held.startRoll);
    }
  }

  release(): void { this.held = null; }

  update(dt: number, callbacks: { onPour(id: string, ml: number): void; onDrop(): void }): void {
    this.time += dt;
    this.adaptQuality(dt);
    const ease = 1 - Math.exp(-dt * 11);
    this.stream.mesh.visible = false;
    this.drop.visible = false;
    if (this.held && !this.usable(this.held.item.id)) this.release();

    for (const item of this.items) {
      const held = this.held?.item === item ? this.held : null;
      let tilt = 0;
      const goal = item.home.clone();
      if (held) {
        goal.copy(held.target);
        goal.y = Math.max(goal.y, 0.63);
        const near = Math.abs(goal.x - BEAKER_X) < 1.15 && goal.y > BEAKER_HEIGHT * 0.75 && goal.y < 2.9;
        if (item.id === DROPPER_ID) {
          if (near) goal.set(BEAKER_X, BEAKER_HEIGHT + 0.8, PLANE_Z);
        } else {
          // rotation.z positivo es antihorario; una mano que gira a la derecha inclina a la derecha.
          const side = held.startRoll === null ? (goal.x <= BEAKER_X ? 1 : -1) : Math.sign(held.roll) || 1;
          tilt = held.startRoll === null ? (near ? 1.75 * side : 0) : THREE.MathUtils.clamp(held.roll * 1.5, -1.9, 1.9);
          if (near && Math.abs(tilt) > POUR_ANGLE * 0.6) {
            goal.set(BEAKER_X - side * (BOTTLE_HALF + 0.17), BEAKER_HEIGHT + 0.6, PLANE_Z);
          }
        }
      }
      item.object.position.lerp(goal, ease);
      item.object.rotation.z += (-tilt - item.object.rotation.z) * ease;

      if (item.bottle) {
        const done = this.level().tested.includes(item.id);
        item.bottle.cap.visible = !held;
        item.bottle.label.material.opacity = done ? 0.45 : 1;
        item.bottle.bringForward(item.object.position.z > 0.15);
        item.bottle.update();
      }
      if (held) this.transfer(item, dt, callbacks);
    }
    this.updateBeaker(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private transfer(item: Item, dt: number, { onPour, onDrop }: Parameters<Lab['update']>[1]): void {
    const surface = this.beaker.surfaceY;
    if (item.id === DROPPER_ID) {
      const over = Math.abs(item.object.position.x - BEAKER_X) < 0.2 && item.object.position.y > BEAKER_HEIGHT + 0.6;
      if (!over) { this.dropTimer = 0; return; }
      this.dropTimer += dt;
      const t = Math.min(1, this.dropTimer / DROP_EVERY_S);
      const tip = item.object.position.y - DROPPER_TIP - 0.06;
      this.drop.visible = true;
      this.drop.position.set(BEAKER_X, tip + (surface - tip) * t * t, PLANE_Z);
      if (t >= 1) {
        this.dropTimer = 0;
        this.beaker.addDye();
        this.beaker.disturb(0.6);
        onDrop();
      }
      return;
    }
    if (Math.abs(item.object.rotation.z) < POUR_ANGLE) return;
    const mouth = item.object.localToWorld(new THREE.Vector3(0, BOTTLE_HALF + 0.02, 0));
    if (Math.abs(mouth.x - BEAKER_X) > BEAKER_RADIUS - 0.08 || mouth.y < BEAKER_HEIGHT) return;
    const side = -Math.sign(item.object.rotation.z);
    // El líquido sale por el borde inferior de la boca, no por el centro.
    mouth.y -= 0.1;
    this.stream.show(mouth, surface, side, item.color, item.opacity, this.time);
    this.beaker.disturb(1);
    onPour(item.id, POUR_ML_PER_S * dt);
  }

  /** Si el teléfono no llega a unos 30 cuadros por segundo de forma sostenida, baja la resolución. */
  private adaptQuality(dt: number): void {
    this.slowness = Math.max(0, this.slowness + (dt > 0.034 ? dt : -dt));
    const ratio = this.renderer.getPixelRatio();
    if (this.slowness < 1.5 || ratio <= 1 || !this.size) return;
    this.slowness = 0;
    this.renderer.setPixelRatio(Math.max(1, ratio - 0.5));
    this.resize(...this.size);
  }

  private updateBeaker(dt: number): void {
    const level = this.level();
    if (level.current && level.volume > 0) {
      const { color, opacity, pH } = level.current;
      this.beaker.setLiquid(toColor(color), opacity, toColor(universalIndicator(pH)));
    }
    this.beaker.update(dt, level.volume / TARGET_ML, level.volume > 0 ? level.drops / DROPS : this.lastMix);
    if (level.volume > 0) this.lastMix = level.drops / DROPS;
  }
}
