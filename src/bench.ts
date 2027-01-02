import * as THREE from 'three';
import { buildEquipment, buildPlate } from './equipment';
import { BOTTLE_HALF, type Bottle, bringForward, buildBench, buildShelf, FONT, glassShell, mesh, paint, setupLight, Stream, v2 } from './glassware';
import { Stage, type Frame } from './stage';

export const COLUMN = 1.32;
const DEPTH = 0.9;
const FRONT = 1.1;
export const PLATE = { width: 1.25, height: 0.38, z: DEPTH / 2 + 0.02 };
export const ROWS = [1.9, 0.39];
const RACK_HEIGHT = 2.97;
const BENCH_HEIGHT = 2.3;
const TOUCH_LIFT = 0.45;
/** Estante de productos, entre la mesa y las herramientas: altura de su tabla y total. */
const STORE_ROW = 0.34;
const STORE_HEIGHT = 1.06;
/** Alto de los frascos. */
const BOTTLE_SIZE = 0.94;
/** Segundos sobre la mesa antes de empezar a usar algo, para que pasar de largo no cuente. */
const DWELL = 0.25;
/** Distancia al recipiente a la que se empieza a usar algo, y a la que se deja. */
const NEAR = 0.85;
const FAR = 1.1;
export const HEAP = { x: 0.3, z: 0.75 };

// Medidas sobre la mesa, desde su superficie.
export const Z = 0.35;
export const BEAKER_SCALE = 1.2;
export const FUNNEL_X = -0.8;
export const FUNNEL_SIZE = 0.95;
export const FUNNEL_K = FUNNEL_SIZE / 1.15;
export const FUNNEL_Y = 0.5;
export const COLLECTOR_SCALE = 0.68;

const PLAIN = new THREE.Color(0xffffff);
const LIT = new THREE.Color(0xe3a43c);
export const WATERY = new THREE.Color(0xc4dbe6);
export const CLEAR = 0.24;


type Plate = ReturnType<typeof buildPlate>;
export type Solid = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** Lo que la mesa necesita saber de una práctica. */
export interface BenchPractice {
  readonly mode: string;
  /** Lo que se está usando, y si está en la mano sin actuar. */
  readonly active: string | null;
  paused: boolean;
  readonly enough: boolean;
  /** Herramienta que se ilumina como ayuda. */
  readonly reveal: string | null;
  readonly stored: { get(product: never): string | undefined };
  readonly misstored: readonly { product: string }[];
  canGrab(tool: string): boolean;
  begin(tool: string): boolean;
  end(): void;
  tick(dt: number, motion: number): void;
  canTake(product: string): boolean;
  store(product: string, slot: string): boolean;
}

export interface Tool {
  id: string;
  object: THREE.Group;
  bottle?: Bottle;
  plate?: Plate;
  /** Altura del centro, por donde se toma, sobre el origen del objeto. */
  middle: number;
  /** Altura del origen sobre la tabla del estante. */
  base: number;
  scale: number;
  heldScale: number;
  /** Se deja sobre la mesa en vez de usarse en la mano; `retira`, además, se recoge al terminar. */
  placed?: 'monta' | 'retira';
  /** Actúa con solo tocarlo. */
  tap?: boolean;
}
export interface Product {
  id: string;
  object: THREE.Group;
  /** Sobre la mesa, medido desde su superficie. */
  bench: THREE.Vector3;
  /** Altura del origen del objeto sobre su base, y del centro, por donde se toma, sobre el origen. */
  base: number;
  middle: number;
  scale: number;
  storedScale: number;
}
interface Held { tool?: Tool; product?: Product; x: number; y: number; touch: boolean; dwell: number; judged: boolean; used: boolean }
export interface Pose { at: THREE.Vector3; tilt: number; scale: number }

/** Granos de arena, sal o caliza. El color de fondo lo da el material. */
export function grains(): THREE.CanvasTexture {
  const map = paint(256, 256, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const tone = Math.random();
      ctx.fillStyle = tone < 0.45 ? 'rgba(92,62,30,.34)' : tone < 0.6 ? 'rgba(40,30,24,.4)' : 'rgba(255,255,255,.85)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2.4, 2.4);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 1);
  return map;
}

/** Burbujas que suben desde un punto. */
export class Bubbles {
  readonly mesh: THREE.InstancedMesh;
  private readonly seeds = Array.from({ length: 46 }, () => [Math.random(), Math.random() * Math.PI * 2, Math.random(), 0.5 + Math.random()]);
  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.022, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }), this.seeds.length);
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  show(at: THREE.Vector3, radius: number, height: number, time: number, strength: number): void {
    this.mesh.visible = strength > 0.02;
    this.seeds.forEach(([r, angle, phase, size], i) => {
      const rise = (phase + time * (0.55 + size * 0.5)) % 1;
      const d = Math.sqrt(r) * radius;
      this.dummy.position.set(at.x + Math.cos(angle) * d + Math.sin(time * 6 + i) * 0.008, at.y + rise * height, at.z + Math.sin(angle) * d);
      this.dummy.scale.setScalar(i / this.seeds.length < strength ? size * (0.6 + rise * 0.6) : 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Llama: azul la del mechero; `wood`, la de una astilla. */
export function buildFlame(wood = false): THREE.Group {
  const flame = new THREE.Group();
  const cone = (radius: number, height: number, color: number, opacity: number) => {
    const m = mesh(
      new THREE.LatheGeometry(v2([[radius * 0.7, 0], [radius, height * 0.18], [radius * 0.72, height * 0.55], [radius * 0.25, height * 0.88], [0, height]]), 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 8);
    flame.add(m);
  };
  cone(0.085, 0.34, wood ? 0xff8a1e : 0x3a6dff, 0.75);
  cone(0.045, 0.17, wood ? 0xffe9a0 : 0x9fe4ff, 0.9);
  flame.visible = false;
  return flame;
}

export type Fill = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** Tubo de ensayo con el origen en su base y un contenido que se escala en altura. */
export function buildTube(radius: number, height: number): { object: THREE.Group; fill: Fill } {
  const object = new THREE.Group();
  const wall = [[0, 0], [radius * 0.6, 0.02], [radius * 0.92, 0.08], [radius, 0.15], [radius, height - 0.03], [radius * 1.16, height], [radius * 1.08, height + 0.006], [radius * 0.91, height - 0.03]];
  const fill = mesh(
    new THREE.LatheGeometry(v2([[0, 0], [radius * 0.55, 0.02], [radius * 0.86, 0.09], [radius * 0.9, 0.16], [radius * 0.9, 1], [0, 1]]), 40),
    new THREE.MeshStandardMaterial({ color: WATERY, transparent: true, opacity: 0.45, roughness: 0.12, depthWrite: false }), 3) as Fill;
  fill.position.y = 0.025;
  object.add(fill, ...glassShell(new THREE.LatheGeometry(v2(wall), 48)));
  return { object, fill };
}

/** Largo del termómetro. */
export const ROD = 1.3;
/** Termómetro con el origen en su centro; `column` se escala en altura. */
export function buildThermometer(): { object: THREE.Group; column: THREE.Mesh } {
  const object = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xc8281e, roughness: 0.4 });
  const scale = paint(64, 1024, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 1024);
    ctx.fillStyle = '#14225a';
    for (let i = 0; i <= 50; i++) ctx.fillRect(0, 20 + i * 19.6, i % 5 ? 16 : 28, 5);
  });
  const back = mesh(new THREE.BoxGeometry(0.1, ROD - 0.24, 0.01), new THREE.MeshStandardMaterial({ map: scale, roughness: 0.8 }), 3);
  back.position.set(0, 0.08, -0.01);
  const bulb = mesh(new THREE.SphereGeometry(0.06, 20, 16), red, 4);
  bulb.position.y = -ROD / 2 + 0.07;
  const column = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 12).translate(0, 0.5, 0), red, 4);
  column.position.set(0, -ROD / 2 + 0.07, 0.015);
  const wall = glassShell(new THREE.CapsuleGeometry(0.075, ROD - 0.15, 10, 28));
  object.add(back, bulb, column, ...wall);
  return { object, column };
}

/** Regla, con el origen en su centro. */
export function buildRuler(length: number, most: number): THREE.Group {
  const map = paint(2048, 220, (ctx) => {
    ctx.fillStyle = '#f2cf63';
    ctx.fillRect(0, 0, 2048, 220);
    ctx.fillStyle = '#14161c';
    ctx.textAlign = 'center';
    ctx.font = `700 92px ${FONT}`;
    for (let i = 0; i <= most; i++) {
      const x = 4 + (i / most) * 2040;
      ctx.fillRect(x - 3, 0, 6, i % 5 ? 46 : 84);
      if (i % 5 === 0) ctx.fillText(String(i), Math.min(1990, Math.max(40, x)), 182);
    }
  });
  const wood = new THREE.MeshStandardMaterial({ color: 0xd9b24a, roughness: 0.7 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(length, length * 0.107, 0.02), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map, roughness: 0.7 }), wood]);
  bar.castShadow = true;
  bar.renderOrder = 7;
  return new THREE.Group().add(bar);
}

/** Montón de polvo o granos. */
export function buildSolid(texture: THREE.Texture, profile: number[][]): Solid {
  const m: Solid = new THREE.Mesh(
    new THREE.LatheGeometry(v2(profile), 48), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }));
  m.castShadow = true;
  return m;
}

/** Embudo con papel de filtro; el sólido que retiene queda en `residue`. */
export function fillFunnel(funnel: THREE.Object3D, texture: THREE.Texture): Solid {
  const paper = mesh(
    new THREE.LatheGeometry(v2([[0.01, 0.63], [0.49, 1.13]]), 48),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), 2);
  const residue = buildSolid(texture, [[0, 0], [0.33, 0.345], [0.24, 0.39], [0.1, 0.43], [0, 0.44]]);
  residue.position.y = 0.645;
  // Medidas propias del embudo, antes de escalarlo.
  funnel.children[0].add(paper, residue);
  return residue;
}

/** Luna de reloj con un montón de sólido. */
export function buildWatchGlass(texture: THREE.Texture): { object: THREE.Group; heap: Solid } {
  const object = new THREE.Group();
  const glass = mesh(
    new THREE.LatheGeometry(v2([[0, 0], [0.18, 0.012], [0.36, 0.06], [0.37, 0.075], [0.355, 0.075], [0.18, 0.03], [0, 0.02]]), 64),
    new THREE.MeshStandardMaterial({ color: 0xd6e6ea, roughness: 0.1, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
  const heap = buildSolid(texture, [[0.27, 0], [0.24, 0.05], [0.16, 0.13], [0.07, 0.19], [0, 0.2]]);
  heap.position.y = 0.03;
  object.add(glass, heap);
  return { object, heap };
}

/** Soporte metálico con aro. */
export function buildStand(rodX: number, height: number, ringY: number, radius: number): THREE.Group {
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 1, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3c3f47, metalness: 0.6, roughness: 0.45 });
  const stand = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z = 0) => {
    const m = mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    stand.add(m);
  };
  add(new THREE.BoxGeometry(0.62, 0.05, 0.5), dark, rodX + 0.12, 0.025);
  add(new THREE.CylinderGeometry(0.022, 0.022, height, 16), metal, rodX, height / 2);
  add(new THREE.TorusGeometry(radius, 0.018, 10, 48).rotateX(Math.PI / 2), metal, 0, ringY);
  const arm = -rodX - radius;
  add(new THREE.CylinderGeometry(0.016, 0.016, arm, 12).rotateZ(Math.PI / 2), metal, rodX + arm / 2, ringY);
  add(new THREE.BoxGeometry(0.08, 0.09, 0.09), dark, rodX, ringY);
  return stand;
}

/** Soporte para el embudo, ya en su lugar. */
export function buildFunnelStand(): THREE.Group {
  const stand = buildStand(-0.72, 1.8, FUNNEL_Y + 0.86 * FUNNEL_K, 0.27);
  stand.position.set(FUNNEL_X, 0, Z);
  return stand;
}

/** Posición e inclinación del vaso para que el pico quede sobre el papel; `poured` es cuánto se vertió. */
export function overFunnel(lift: number, poured: number, from: number): { x: number; y: number; tilt: number; scale: number } {
  const scale = THREE.MathUtils.lerp(BEAKER_SCALE, 0.72, lift);
  const tilt = lift * 1.05 + poured * 0.5;
  // El pico queda fijo mientras el vaso gira a su alrededor.
  const tip = new THREE.Vector2(-0.68, 1.2).multiplyScalar(scale).rotateAround(new THREE.Vector2(), tilt);
  return { x: THREE.MathUtils.lerp(from, SPOUT.x - tip.x, lift), y: THREE.MathUtils.lerp(0, SPOUT.y - tip.y, lift), tilt, scale };
}
export const SPOUT = new THREE.Vector2(FUNNEL_X + 0.02, FUNNEL_Y + FUNNEL_SIZE + 0.3);

/** Mesa de trabajo con un estante de herramientas y otro, vacío, para los productos. */
export abstract class WorkBench<P extends BenchPractice> extends Stage {
  private readonly rack = new THREE.Group();
  /** Mesa: las posiciones se miden desde su superficie. */
  protected readonly bench = new THREE.Group();
  /** Estante para los productos. */
  protected readonly store = new THREE.Group();
  protected readonly tools: Tool[] = [];
  protected readonly products: Product[] = [];
  protected readonly slotPlates: Plate[] = [];
  protected readonly stream = new Stream();
  private held: Held | null = null;
  /** Posición suavizada de la mano al agitar, y cuánto se está moviendo la mezcla. */
  protected hand: THREE.Vector3 | null = null;
  protected swirl = 0;
  protected time = 0;
  /** Práctica que se dibujó en el cuadro anterior. */
  private shown: P | null = null;
  private ovenGlow: THREE.MeshStandardMaterial | null = null;

  /** `slots` son los lugares del estante de productos, con su columna. */
  constructor(renderer: THREE.WebGLRenderer, protected readonly practice: () => P, private readonly slots: { id: string; name: string; column: number }[]) {
    super(renderer, FRONT);
    setupLight(renderer, this.scene, 0, 4.4);
    for (const [parent, y] of [[this.rack, ROWS[0]], [this.rack, ROWS[1]], [this.store, STORE_ROW]] as const) {
      const shelf = buildShelf(COLUMN * 3, DEPTH);
      shelf.position.y = y - 0.045;
      parent.add(shelf);
    }
    // Fondo oscuro: sin él, el vidrio no se distingue si la cámara mira una pared clara.
    for (const [parent, height] of [[this.rack, RACK_HEIGHT], [this.store, STORE_HEIGHT], [this.bench, BENCH_HEIGHT]] as const) {
      const back = new THREE.Mesh(
        new THREE.PlaneGeometry(COLUMN * 3, height),
        new THREE.MeshBasicMaterial({ color: 0x14225a, transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false }));
      back.position.set(0, height / 2, -DEPTH / 2 - 0.05);
      back.renderOrder = -1;
      parent.add(back);
    }
    const top = buildBench(COLUMN * 3, 1.6);
    top.position.set(0, -0.06, 0.3);
    this.bench.add(top);
    // Con más de tres lugares, las placas se angostan para no encimarse.
    const width = slots.length > 1 ? Math.min(PLATE.width, (slots[1].column - slots[0].column) * COLUMN - 0.07) : PLATE.width;
    for (const { name, column } of slots) {
      const plate = buildPlate(name, width, 0.32, 74);
      plate.position.set(column * COLUMN, STORE_ROW - 0.17, PLATE.z);
      this.store.add(plate);
      this.slotPlates.push(plate);
    }
    this.scene.add(this.rack, this.store, this.bench, this.stream.mesh);
  }

  // ---------- Lo propio de cada práctica ----------

  /** Qué tan cerca y por cuánto tiempo hay que estar para empezar a usar algo. */
  protected reach = NEAR;
  protected dwell = DWELL;

  /** Lugar en el estante, de 0 a 5; `mesa` si espera sobre la mesa, o null si no se usa ahora. */
  protected abstract home(tool: Tool, practice: P): number | 'mesa' | null;
  /** Dónde espera lo que no va en el estante, medido desde la mesa. */
  protected benchHome(_tool: Tool): THREE.Vector3 { return new THREE.Vector3(0, 0, Z); }
  /** Centro, en x, del recipiente sobre el que se usa. */
  protected abstract targetX(tool: string | null): number;
  /** Dónde va cada herramienta mientras se usa o cuando queda montada. */
  protected abstract pose(tool: Tool, practice: P, active: boolean): Pose | null;
  protected abstract updateBench(practice: P, dt: number): void;
  /** Qué producto lleva cada recipiente. */
  protected carried(product: Product): string | null { return product.id; }
  protected slotPlate(slot: string | null): Plate | undefined { return this.slotPlates[this.slots.findIndex((s) => s.id === slot)]; }

  // ---------- Montaje ----------

  private readonly signs = new Map<string, { key: string; plate: Plate }>();
  /** Letrero con una medida, al fondo de la mesa. Sin `value`, se quita. */
  protected sign(name: string, value?: string, x = 0, width = 1.1): void {
    const key = value === undefined ? '' : `${name} ${value}|${x}`;
    const old = this.signs.get(name);
    if ((old?.key ?? '') === key) return;
    old?.plate.geometry.dispose();
    old?.plate.material.dispose();
    old?.plate.removeFromParent();
    this.signs.delete(name);
    if (!key) return;
    const plate = buildPlate(`${name} ${value}`, width, 0.42);
    plate.position.set(x, 2.02, -0.3);
    this.bench.add(plate);
    this.signs.set(name, { key, plate });
  }

  protected addTool(tool: Partial<Tool> & Pick<Tool, 'id' | 'object'>, name?: string): Tool {
    const plate = name ? buildPlate(name, PLATE.width, PLATE.height) : undefined;
    if (plate) this.rack.add(plate);
    this.scene.add(tool.object);
    const added: Tool = { middle: 0, base: 0, scale: 1, heldScale: 1.2, ...tool, plate };
    this.tools.push(added);
    return added;
  }

  /** Herramienta de vidrio, metal, etc., con su nombre. */
  protected addEquipment(id: string, kind: Parameters<typeof buildEquipment>[0], name: string, placed?: Tool['placed']): Tool {
    const { object, height } = buildEquipment(kind, kind === 'estufa' ? 1.05 : 1);
    if (kind === 'estufa') this.ovenGlow = (object.getObjectByName('ventana') as THREE.Mesh).material as THREE.MeshStandardMaterial;
    return this.addTool({ id, object, base: height / 2, placed }, name);
  }

  protected addBottle(id: string, bottle: Bottle, name: string): Tool {
    const object = new THREE.Group().add(bottle.group);
    bottle.group.scale.setScalar(BOTTLE_SIZE);
    return this.addTool({ id, object, bottle, base: BOTTLE_SIZE / 2 }, name);
  }

  protected addProduct(product: Product): void {
    this.scene.add(product.object);
    this.products.push(product);
  }

  protected tool(id: string): Tool { return this.tools.find((t) => t.id === id)!; }

  protected on(x: number, y: number, tilt = 0, scale = 1, z = Z): Pose {
    return { at: new THREE.Vector3(x, y, z).add(this.bench.position), tilt, scale };
  }

  /** La bagueta sigue la mano dentro del vaso centrado en `x`. */
  protected stirPose(x: number): Pose {
    const side = THREE.MathUtils.clamp((this.hand?.x ?? x) - x, -0.32, 0.32);
    const deep = THREE.MathUtils.clamp(0.9 - (this.hand?.y ?? 0.9), -0.28, 0.28);
    return this.on(x + side, 1.02, -side * 0.4, 1.55, Z + deep);
  }

  /** Estante sobre la mesa, o al lado si así se ve más grande. */
  protected frame(width: number, height: number): Frame {
    const edge = 0.14;
    const stacked = { width: COLUMN * 3 + 0.12, height: RACK_HEIGHT + STORE_HEIGHT + BENCH_HEIGHT + edge };
    const beside = { width: COLUMN * 6 + 0.4, height: STORE_HEIGHT + BENCH_HEIGHT + edge };
    const scale = (f: typeof stacked) => Math.min(width / f.width, height / f.height);
    const chosen = scale(stacked) >= scale(beside) ? stacked : beside;
    const bottom = -chosen.height / 2;
    if (chosen === stacked) {
      this.bench.position.set(0, bottom + edge, 0);
      this.rack.position.set(0, bottom + edge + BENCH_HEIGHT + STORE_HEIGHT, 0);
    } else {
      const x = COLUMN * 1.5 + 0.1;
      this.bench.position.set(x, bottom + edge, 0);
      this.rack.position.set(-x, bottom + edge, 0);
    }
    this.store.position.copy(this.bench.position).y += BENCH_HEIGHT;
    return { width: chosen.width, bottom, top: -bottom };
  }

  private slot(id: string): THREE.Vector3 {
    return new THREE.Vector3((this.slots.find((s) => s.id === id)?.column ?? 0) * COLUMN, STORE_ROW, 0.05).add(this.store.position);
  }

  /** Acepta una herramienta, `mesa` (o `mesa-` y la herramienta que se usará), un producto (`producto-sal`) o su lugar (`lugar-sal`). */
  protected position(id: string): THREE.Vector3 | null {
    const [kind, name] = id.split('-');
    if (kind === 'mesa') return new THREE.Vector3(this.targetX(name ?? null), 1, Z).add(this.bench.position);
    if (kind === 'lugar') return this.slot(name).add(new THREE.Vector3(0, 0.25, 0));
    const product = kind === 'producto' && this.products.find((p) => this.carried(p) === name);
    if (product) return this.middle(product);
    const tool = this.tools.find((t) => t.id === id);
    return tool ? this.middle(tool) : null;
  }

  private middle({ object, middle }: Tool | Product): THREE.Vector3 {
    return object.position.clone().add(new THREE.Vector3(0, middle * object.scale.y, 0));
  }

  grab(x: number, y: number, roll: number | null): string | null {
    this.release();
    const mix = this.practice();
    const unit = this.toScreen(new THREE.Vector3(COLUMN, 0, 0)).x - this.toScreen(new THREE.Vector3()).x;
    let reach = unit * 0.62;
    const found: { tool?: Tool; product?: Product } = {};
    const near = (point: THREE.Vector3) => {
      const p = this.toScreen(point);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d >= reach) return false;
      reach = d;
      return true;
    };
    for (const tool of this.tools) if (mix.canGrab(tool.id) && near(this.middle(tool))) found.tool = tool;
    for (const product of this.products) {
      const id = this.carried(product);
      if (id && mix.canTake(id) && near(this.middle(product))) { found.product = product; found.tool = undefined; }
    }
    if (found.tool?.tap) {
      mix.begin(found.tool.id);
      return found.tool.id;
    }
    if (!found.tool && !found.product) {
      // Mientras algo sigue calentando no se usa nada más: se avisa en vez de no responder.
      if (!this.tools.some((t) => t.id === mix.active && t.placed === 'retira')) return null;
      const wanted = [...this.tools.filter((t) => t.object.visible), ...this.products].filter((item) => near(this.middle(item))).at(-1);
      return wanted?.id ?? null;
    }
    this.held = { ...found, x, y, touch: roll === null, dwell: 0, judged: false, used: false };
    if (found.tool && mix.active === found.tool.id) mix.paused = true;
    return found.tool?.id ?? `producto-${this.carried(found.product!)}`;
  }

  get holding(): boolean { return this.held !== null; }

  move(x: number, y: number): void { if (this.held) Object.assign(this.held, { x, y }); }

  /** Punto de la mano, si tiene algo. */
  protected get handAt(): THREE.Vector3 | null { return this.held && this.handPoint(this.held); }
  /** Lo que se lleva cambió de recipiente: se juzga otra vez. */
  protected retarget(): void { if (this.held) Object.assign(this.held, { dwell: 0, judged: false }); }

  /** Punto de la mano, medido desde la mesa. */
  private handPoint({ x, y }: Held): THREE.Vector3 { return this.toWorld(x, y, Z).sub(this.bench.position); }

  /** `using`: lo que ya se usa puede salirse un poco, por ejemplo al agitar en un extremo de la mesa. */
  private overBench(held: Held, using = false): boolean {
    const p = this.handPoint(held);
    return Math.abs(p.x) < COLUMN * 1.5 + (using ? 0.4 : 0) && p.y > -0.3 && p.y < BENCH_HEIGHT - 0.05;
  }

  drop(): void {
    const { held } = this;
    if (!held) return;
    const mix = this.practice();
    const over = this.overBench(held);
    if (held.product) {
      const p = this.toWorld(held.x, held.y, 0.05).sub(this.store.position);
      const far = ({ column }: { column: number }) => Math.abs(p.x - column * COLUMN);
      const slot = this.slots.filter((s) => far(s) < COLUMN / 2).sort((a, b) => far(a) - far(b))[0];
      if (slot && p.y > -0.1 && p.y < STORE_HEIGHT + 0.1) mix.store(this.carried(held.product)!, slot.id);
    } else if (held.tool) {
      const { id, placed } = held.tool;
      if (placed) {
        if (mix.active !== id) { if (over) mix.begin(id); } else if (!over) mix.end();
      } else if (!held.judged && !held.used && over) {
        // Se soltó enseguida: no alcanzó a hacer nada, pero se explica qué falta.
        if (mix.active === id || mix.begin(id)) mix.end();
      }
    }
    this.release();
  }

  release(): void {
    const mix = this.practice();
    const tool = this.held?.tool;
    if (tool && mix.active === tool.id) {
      if (tool.placed) mix.paused = false; else mix.end();
    }
    this.held = null;
    this.hand = null;
  }

  /** Lo que se usa sin soltarlo: empieza al acercarse al recipiente y se detiene al alejarse. */
  private work(held: Held, mix: P, dt: number): void {
    const id = held.tool?.id;
    if (!id || held.tool?.placed) return;
    const point = this.handPoint(held);
    const away = Math.abs(point.x - this.targetX(id));
    const using = mix.active === id;
    const inside = this.overBench(held, using) && away < (using ? FAR : this.reach);
    if (!inside) {
      held.dwell = 0;
      held.judged = false;
      if (using) mix.end();
      return;
    }
    if (using || held.judged) return;
    held.dwell += dt;
    if (held.dwell < this.dwell) return;
    held.judged = true;
    if (mix.begin(id)) held.used = true;
  }

  /** Cuánto se movió la bagueta. Se descarta el temblor de la mano. */
  private stirring(mix: P, dt: number): number {
    if (!this.held || mix.active !== 'bagueta') { this.hand = null; return 0; }
    const point = this.handPoint(this.held);
    this.hand ??= point.clone();
    const before = this.hand.clone();
    this.hand.lerp(point, 1 - Math.exp(-dt * 20));
    const motion = this.hand.distanceTo(before);
    return motion > 0.5 * dt ? motion : 0;
  }

  update(dt: number): void {
    const mix = this.practice();
    // Al empezar, todo aparece ya en su estante.
    const ease = mix === this.shown ? 1 - Math.exp(-dt * 9) : 1;
    this.shown = mix;
    this.time += dt;
    if (this.held) this.work(this.held, mix, dt);
    const motion = this.stirring(mix, dt);
    this.swirl += (Math.min(1, motion / Math.max(dt, 0.001) / 1.5) - this.swirl) * (1 - Math.exp(-dt * 4));
    mix.tick(dt, motion);
    const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 5));
    for (const tool of this.tools) this.moveTool(tool, mix, dt, ease, pulse);
    for (const plate of this.slotPlates) plate.material.color.copy(PLAIN);
    for (const product of this.products) this.moveProduct(product, mix, ease, pulse);
    if (this.ovenGlow) {
      const glow = mix.active === 'estufa' && !mix.paused ? 0.9 : 0;
      this.ovenGlow.emissiveIntensity += (glow - this.ovenGlow.emissiveIntensity) * (1 - Math.exp(-dt * 4));
    }
    this.stream.mesh.visible = false;
    this.updateBench(mix, dt);
    this.render(dt);
  }

  private moveTool(tool: Tool, mix: P, dt: number, ease: number, pulse: number): void {
    const { object, plate } = tool;
    const home = this.home(tool, mix);
    object.visible = home !== null;
    if (plate) plate.visible = home !== null;
    if (home === null) return;
    const spot = new THREE.Vector3();
    if (home === 'mesa') spot.copy(this.benchHome(tool)).add(this.bench.position);
    else {
      const column = (home % 3 - 1) * COLUMN;
      const row = ROWS[Math.floor(home / 3)];
      plate?.position.set(column, row - PLATE.height / 2, PLATE.z);
      spot.set(column, row + tool.base, 0.05).add(this.rack.position);
    }
    const using = mix.active === tool.id && !mix.paused;
    const held = this.held?.tool === tool ? this.held : null;
    const pose = this.pose(tool, mix, using);
    const scale = pose?.scale ?? (held ? tool.heldScale : tool.scale);
    const goal = pose?.at ?? (held ? this.toWorld(held.x, held.y) : spot);
    if (held && !pose) goal.y += (held.touch ? TOUCH_LIFT : 0) - tool.middle * scale;
    // La bagueta sigue la mano de cerca.
    object.position.lerp(goal, using && tool.id === 'bagueta' ? 1 - Math.exp(-dt * 22) : ease);
    object.rotation.z += ((pose?.tilt ?? 0) - object.rotation.z) * ease;
    object.scale.setScalar(object.scale.x + (scale - object.scale.x) * ease);
    bringForward(object, held !== null || mix.active === tool.id);
    if (tool.bottle) {
      tool.bottle.cap.visible = !held && mix.active !== tool.id;
      // El nivel se calcula con la inclinación del grupo de afuera.
      tool.bottle.update(object.rotation.z);
    }
    // En básico se señala también a dónde devolver lo que ya terminó de calentar.
    const back = mix.mode === 'basico' && tool.placed === 'retira' && mix.active === tool.id && mix.enough;
    plate?.material.color.lerpColors(PLAIN, LIT, mix.reveal === tool.id || back ? pulse : 0);
  }

  private moveProduct(product: Product, mix: P, ease: number, pulse: number): void {
    const { object } = product;
    const id = this.carried(product);
    const held = this.held?.product === product ? this.held : null;
    const slot = id && mix.stored.get(id as never);
    let goal: THREE.Vector3;
    let scale = product.scale;
    if (held) {
      goal = this.toWorld(held.x, held.y);
      goal.y += (held.touch ? TOUCH_LIFT : 0) - product.middle * scale;
    } else if (slot) {
      scale = product.storedScale;
      goal = this.slot(slot);
      goal.y += product.base * scale;
    } else goal = product.bench.clone().add(this.bench.position);
    object.position.lerp(goal, ease);
    object.scale.setScalar(object.scale.x + (scale - object.scale.x) * ease);
    bringForward(object, held !== null);
    if (held && mix.misstored.filter((m) => m.product === id).length >= 2) this.slotPlate(id)?.material.color.lerpColors(PLAIN, LIT, pulse);
  }

  /** Chorro de la piceta hasta `toY`, si ya está sobre `x`. */
  protected squirt(id: string, x: number, toY: number): void {
    // Punta del tubo de la piceta, en sus medidas centradas.
    const tip = this.tool(id).object.localToWorld(new THREE.Vector3(-0.5 / 1.38, 1.15 / 1.38 - 0.5, 0));
    if (Math.abs(tip.x - this.bench.position.x - x) < 0.4) this.stream.show(tip, toY, -0.3, WATERY, 0.45, this.time);
  }

  /** Boca de un frasco inclinado, si ya está sobre `x`. */
  protected mouth(id: string, x: number): THREE.Vector3 | null {
    const mouth = this.tool(id).object.localToWorld(new THREE.Vector3(0, BOTTLE_HALF * BOTTLE_SIZE + 0.02, 0));
    mouth.y -= 0.08;
    return Math.abs(mouth.x - this.bench.position.x - x) < 0.4 ? mouth : null;
  }
}
