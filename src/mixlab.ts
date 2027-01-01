import * as THREE from 'three';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, BOTTLE_HALF, Bottle, bringForward, buildBench, buildDrop, buildShelf, mesh, paint, setupLight, Stream, v2 } from './glassware';
import { ACID_ML, type Mixture, OVERHEAT, type ProductId, PRODUCTS, TOOLS, type ToolId, WATER_ML } from './mixture';
import { Stage, type Frame } from './stage';

const COLUMN = 1.32;
const DEPTH = 0.9;
const FRONT = 1.1;
const PLATE = { width: 1.25, height: 0.38, z: DEPTH / 2 + 0.02 };
const ROWS = [1.9, 0.39];
const RACK_HEIGHT = 2.97;
const BENCH_HEIGHT = 2.3;
const TOUCH_LIFT = 0.45;
/** Estante de productos, entre la mesa y las herramientas: altura de su tabla y total. */
const STORE_ROW = 0.34;
const STORE_HEIGHT = 1.06;
/** Segundos sobre la mesa antes de empezar a usar algo, para que pasar de largo no cuente. */
const DWELL = 0.25;
/** Distancia al recipiente a la que se empieza a usar algo, y a la que se deja. */
const NEAR = 0.85;
const FAR = 1.1;
/** La estufa y el mechero se dejan sobre la mesa; el embudo se monta. El resto se usa en la mano. */
const PLACED: ToolId[] = ['embudo', 'mechero', 'estufa'];
const HEAP = { x: 0.3, z: 0.75 };

// Medidas sobre la mesa, desde su superficie.
const Z = 0.35;
const BEAKER_SCALE = 1.2;
const FUNNEL_X = -0.8;
const FUNNEL_SIZE = 0.95;
const FUNNEL_K = FUNNEL_SIZE / 1.15;
const FUNNEL_Y = 0.5;
const COLLECTOR_SCALE = 0.68;
const CAPSULE = { x: 0.95, y: 0.92, size: 0.9 };
const BURNER_SIZE = 0.68;

const PLAIN = new THREE.Color(0xffffff);
const LIT = new THREE.Color(0xe3a43c);
const MIXED = new THREE.Color(0xe9e2d4);
const SAND = new THREE.Color(0xc8a063);
const WATERY = new THREE.Color(0xc4dbe6);
const CLEAR = 0.24;

const { smoothstep, lerp } = THREE.MathUtils;

interface Tool { id: ToolId; object: THREE.Group; bottle?: Bottle; home: THREE.Vector3; plate: ReturnType<typeof buildPlate> }
interface Product {
  id: ProductId;
  object: THREE.Group;
  /** Sobre la mesa, medido desde su superficie. */
  bench: THREE.Vector3;
  /** Altura del origen del objeto sobre su base, y del centro, por donde se toma, sobre el origen. */
  base: number;
  middle: number;
  scale: number;
  storedScale: number;
  plate: ReturnType<typeof buildPlate>;
}
interface Held { tool?: Tool; product?: Product; x: number; y: number; touch: boolean; dwell: number; judged: boolean }
interface Pose { at: THREE.Vector3; tilt: number; scale: number }

/** Granos de arena, sal o caliza. El color de fondo lo da el material. */
function grains(): THREE.CanvasTexture {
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

/** Burbujas de CO₂ que suben y se reinician. */
class Bubbles {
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

function buildFlame(): THREE.Group {
  const flame = new THREE.Group();
  const cone = (radius: number, height: number, color: number, opacity: number) => {
    const m = mesh(
      new THREE.LatheGeometry(v2([[radius * 0.7, 0], [radius, height * 0.18], [radius * 0.72, height * 0.55], [radius * 0.25, height * 0.88], [0, height]]), 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 8);
    flame.add(m);
  };
  cone(0.085, 0.34, 0x3a6dff, 0.75);
  cone(0.045, 0.17, 0x9fe4ff, 0.9);
  flame.visible = false;
  return flame;
}

/** Soporte metálico con aro. */
function buildStand(rodX: number, height: number, ringY: number, radius: number): THREE.Group {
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

function buildTripod(height: number): THREE.Group {
  const metal = new THREE.MeshStandardMaterial({ color: 0x565a63, metalness: 0.8, roughness: 0.4 });
  const tripod = new THREE.Group();
  const ring = mesh(new THREE.TorusGeometry(0.27, 0.018, 10, 48).rotateX(Math.PI / 2), metal);
  ring.position.y = height;
  tripod.add(ring);
  for (const a of [0.25, 0.9, 1.6]) {
    const angle = a * Math.PI;
    const from = new THREE.Vector3(Math.cos(angle) * 0.27, height, Math.sin(angle) * 0.27);
    const to = new THREE.Vector3(Math.cos(angle) * 0.38, 0, Math.sin(angle) * 0.38);
    const leg = mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.016, 10), metal);
    leg.castShadow = true;
    tripod.add(leg);
  }
  return tripod;
}

export class MixLab extends Stage {
  private readonly rack = new THREE.Group();
  /** Mesa: las posiciones se miden desde su superficie. */
  private readonly bench = new THREE.Group();
  private readonly tools: Tool[] = [];
  /** Estante para los productos. */
  private readonly store = new THREE.Group();
  private readonly products: Product[] = [];
  /** Nombre del lugar de la sal cuando se guarda disuelta. */
  private readonly dissolvedPlate = buildPlate('Sal disuelta', PLATE.width, 0.32);
  private held: Held | null = null;
  /** Posición suavizada de la mano al agitar, y cuánto se está moviendo la mezcla. */
  private hand: THREE.Vector3 | null = null;
  private swirl = 0;
  private fizz = 0;
  private time = 0;
  /** Práctica que se dibujó en el cuadro anterior. */
  private shown: Mixture | null = null;

  private readonly beaker = new Beaker();
  private readonly pile: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly filterStand: THREE.Group;
  private readonly tripod: THREE.Group;
  private readonly collector = new Beaker();
  private readonly residue: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly capsule: THREE.Group;
  private readonly aliquot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly heap: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly crust: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly flame = buildFlame();
  private readonly bubbles = new Bubbles();
  private readonly stream = new Stream();
  private readonly droplet = buildDrop(WATERY);
  private readonly ovenGlow: THREE.MeshStandardMaterial;

  constructor(renderer: THREE.WebGLRenderer, private readonly mix: () => Mixture) {
    super(renderer, FRONT);
    setupLight(renderer, this.scene, 0, 4.4);
    for (const y of ROWS) {
      const shelf = buildShelf(COLUMN * 3, DEPTH);
      shelf.position.y = y - 0.045;
      this.rack.add(shelf);
    }
    // Fondo oscuro: sin él, el vidrio no se distingue si la cámara mira una pared clara.
    const shelf = buildShelf(COLUMN * 3, DEPTH);
    shelf.position.y = STORE_ROW - 0.045;
    this.store.add(shelf);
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

    TOOLS.forEach(({ id, name }, i) => {
      const column = (i % 3 - 1) * COLUMN;
      const row = ROWS[Math.floor(i / 3)];
      let object: THREE.Group;
      let bottle: Bottle | undefined;
      let height = 1;
      if (id === 'acido') {
        bottle = new Bottle({ label: 'HCl 4\u00a0M', color: new THREE.Color(0xdfe6d8), opacity: 0.4, plastic: false });
        object = new THREE.Group().add(bottle.group);
        bottle.group.scale.setScalar(0.94);
        height = 0.94;
      } else ({ object, height } = buildEquipment(id, id === 'estufa' ? 1.05 : 1));
      const plate = buildPlate(name, PLATE.width, PLATE.height);
      plate.position.set(column, row - PLATE.height / 2, PLATE.z);
      this.rack.add(plate);
      this.scene.add(object);
      this.tools.push({ id, object, bottle, plate, home: new THREE.Vector3(column, row + height / 2, 0.05) });
    });
    this.ovenGlow = (this.tool('estufa').object.getObjectByName('ventana') as THREE.Mesh).material as THREE.MeshStandardMaterial;

    const texture = grains();
    const solid = (profile: number[][]) => {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(
        new THREE.LatheGeometry(v2(profile), 48), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }));
      m.castShadow = true;
      return m;
    };
    this.pile = solid([[0.5, 0], [0.49, 0.25], [0.38, 0.55], [0.2, 0.88], [0, 1]]);
    this.pile.position.y = 0.06;
    this.beaker.group.add(this.pile);

    // Papel de filtro y sólido, en las medidas propias del embudo.
    const funnel = this.tool('embudo').object.children[0];
    const paper = mesh(
      new THREE.LatheGeometry(v2([[0.01, 0.63], [0.49, 1.13]]), 48),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), 2);
    this.residue = solid([[0, 0], [0.33, 0.345], [0.24, 0.39], [0.1, 0.43], [0, 0.44]]);
    this.residue.position.y = 0.645;
    funnel.add(paper, this.residue);

    this.filterStand = buildStand(-0.72, 1.8, FUNNEL_Y + 0.86 * FUNNEL_K, 0.27);
    this.filterStand.position.set(FUNNEL_X, 0, Z);
    this.collector.group.scale.setScalar(COLLECTOR_SCALE);
    this.collector.group.position.set(FUNNEL_X, 0, Z);
    this.tripod = buildTripod(CAPSULE.y);
    this.tripod.position.set(CAPSULE.x, 0, Z);

    const dish = buildEquipment('capsula', CAPSULE.size);
    this.capsule = dish.object;
    this.capsule.position.set(CAPSULE.x, CAPSULE.y + dish.height / 2 - 0.06, Z);
    const bowl = this.capsule.children[0].children[0];
    const disc = (radius: number, y: number, material: THREE.MeshStandardMaterial) => {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2), material);
      m.position.y = y;
      bowl.add(m);
      return m;
    };
    this.aliquot = disc(0.47, 0.27, new THREE.MeshStandardMaterial({ color: 0xa9cde0, roughness: 0.05, transparent: true, opacity: 0.6 }));
    // Cristales: un montón bajo, algo gris para distinguirse de la porcelana.
    this.crust = solid([[0.3, 0], [0.24, 0.05], [0.13, 0.12], [0, 0.17]]);
    this.crust.material.color.set(0xc3ccd6);
    this.crust.position.y = 0.13;
    bowl.add(this.crust);
    this.flame.position.set(CAPSULE.x, BURNER_SIZE, Z);

    // La arena seca se pasa a una luna de reloj.
    const watch = new THREE.Group();
    const glass = mesh(
      new THREE.LatheGeometry(v2([[0, 0], [0.18, 0.012], [0.36, 0.06], [0.37, 0.075], [0.355, 0.075], [0.18, 0.03], [0, 0.02]]), 64),
      new THREE.MeshStandardMaterial({ color: 0xd6e6ea, roughness: 0.1, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    this.heap = solid([[0.27, 0], [0.24, 0.05], [0.16, 0.13], [0.07, 0.19], [0, 0.2]]);
    this.heap.position.y = 0.03;
    watch.add(glass, this.heap);

    const parts: Record<ProductId, Omit<Product, 'id' | 'plate'>> = {
      sal: { object: this.capsule, bench: this.capsule.position.clone(), base: dish.height / 2, middle: 0, scale: 1, storedScale: 0.95 },
      arena: { object: watch, bench: new THREE.Vector3(HEAP.x, 0, HEAP.z), base: 0, middle: 0.1, scale: 1, storedScale: 1.2 },
      caliza: { object: this.collector.group, bench: this.collector.group.position.clone(), base: 0, middle: 0.4, scale: COLLECTOR_SCALE, storedScale: 0.5 },
    };
    PRODUCTS.forEach(({ id, name }, i) => {
      const plate = buildPlate(name, PLATE.width, 0.32);
      plate.position.set((i - 1) * COLUMN, STORE_ROW - 0.17, PLATE.z);
      this.store.add(plate);
      this.scene.add(parts[id].object);
      this.products.push({ id, plate, ...parts[id] });
    });

    this.dissolvedPlate.position.copy(this.products[0].plate.position);
    this.store.add(this.dissolvedPlate);

    this.bench.add(this.beaker.group, this.filterStand, this.tripod, this.flame);
    this.scene.add(this.rack, this.store, this.bench, this.bubbles.mesh, this.stream.mesh, this.droplet);
    this.droplet.visible = false;
  }

  private tool(id: ToolId): Tool { return this.tools.find((t) => t.id === id)!; }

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

  /** Centro del recipiente sobre el que se trabaja, en x. */
  private get targetX(): number { return this.mix().station === 'vaso' ? 0 : FUNNEL_X; }

  /** Qué producto lleva cada recipiente: el vaso del filtrado guarda la caliza disuelta o la sal disuelta. */
  private carried({ id }: Product): ProductId | null {
    if (!this.mix().saltDissolved) return id;
    return id === 'caliza' ? 'sal' : id === 'sal' ? null : id;
  }

  private slot(id: ProductId): THREE.Vector3 {
    return new THREE.Vector3((PRODUCTS.findIndex((p) => p.id === id) - 1) * COLUMN, STORE_ROW, 0.05).add(this.store.position);
  }

  /** Acepta una herramienta, `mesa`, un producto (`producto-sal`) o su lugar (`lugar-sal`). */
  protected position(id: string): THREE.Vector3 | null {
    if (id === 'mesa') return new THREE.Vector3(this.targetX, 1, Z).add(this.bench.position);
    const [kind, name] = id.split('-');
    if (kind === 'lugar') return this.slot(name as ProductId).add(new THREE.Vector3(0, 0.25, 0));
    const product = kind === 'producto' && this.products.find((p) => this.carried(p) === name);
    if (product) return this.middle(product);
    return this.tools.find((t) => t.id === id)?.object.position ?? null;
  }

  private middle({ object, middle }: Product): THREE.Vector3 {
    return object.position.clone().add(new THREE.Vector3(0, middle * object.scale.y, 0));
  }

  grab(x: number, y: number, roll: number | null): string | null {
    this.release();
    const mix = this.mix();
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
    for (const tool of this.tools) if (mix.canGrab(tool.id) && near(tool.object.position)) found.tool = tool;
    for (const product of this.products) {
      const id = this.carried(product);
      if (id && mix.canTake(id) && near(this.middle(product))) { found.product = product; found.tool = undefined; }
    }
    if (!found.tool && !found.product) return null;
    this.held = { ...found, x, y, touch: roll === null, dwell: 0, judged: false };
    if (found.tool && mix.active === found.tool.id) mix.paused = true;
    return found.tool?.id ?? `producto-${this.carried(found.product!)}`;
  }

  get holding(): boolean { return this.held !== null; }

  move(x: number, y: number): void { if (this.held) Object.assign(this.held, { x, y }); }

  /** Punto de la mano, medido desde la mesa. */
  private handPoint({ x, y }: Held): THREE.Vector3 { return this.toWorld(x, y, Z).sub(this.bench.position); }

  private overBench(held: Held): boolean {
    const p = this.handPoint(held);
    return Math.abs(p.x) < COLUMN * 1.5 && p.y > -0.3 && p.y < BENCH_HEIGHT - 0.05;
  }

  drop(): void {
    const { held } = this;
    if (!held) return;
    const mix = this.mix();
    const over = this.overBench(held);
    if (held.product) {
      const p = this.toWorld(held.x, held.y, 0.05).sub(this.store.position);
      const column = Math.round(p.x / COLUMN) + 1;
      if (p.y > -0.1 && p.y < STORE_HEIGHT + 0.1 && PRODUCTS[column]) mix.store(this.carried(held.product)!, PRODUCTS[column].id);
    } else if (held.tool) {
      const { id } = held.tool;
      if (PLACED.includes(id)) {
        if (mix.active !== id) { if (over) mix.begin(id); } else if (!over) mix.end();
      } else if (!held.judged && over) {
        // Se soltó enseguida: no alcanzó a hacer nada, pero se explica qué falta.
        if (mix.active === id || mix.begin(id)) mix.end();
      }
    }
    this.release();
  }

  release(): void {
    const mix = this.mix();
    const id = this.held?.tool?.id;
    if (id && mix.active === id) {
      if (PLACED.includes(id)) mix.paused = false; else mix.end();
    }
    this.held = null;
    this.hand = null;
  }

  /** Lo que se usa sin soltarlo: empieza al acercarse al recipiente y se detiene al alejarse. */
  private work(held: Held, mix: Mixture, dt: number): void {
    const id = held.tool?.id;
    if (!id || PLACED.includes(id)) return;
    const point = this.handPoint(held);
    const away = Math.abs(point.x - this.targetX);
    const using = mix.active === id;
    const inside = this.overBench(held) && away < (using ? FAR : NEAR);
    if (!inside) {
      held.dwell = 0;
      held.judged = false;
      if (using) mix.end();
      return;
    }
    if (using || held.judged) return;
    held.dwell += dt;
    if (held.dwell < DWELL) return;
    held.judged = true;
    mix.begin(id);
  }

  /** Cuánto se movió la bagueta. Se descarta el temblor de la mano. */
  private stirring(mix: Mixture, dt: number): number {
    if (!this.held || mix.active !== 'bagueta') { this.hand = null; return 0; }
    const point = this.handPoint(this.held);
    this.hand ??= point.clone();
    const before = this.hand.clone();
    this.hand.lerp(point, 1 - Math.exp(-dt * 20));
    const motion = this.hand.distanceTo(before);
    return motion > 0.5 * dt ? motion : 0;
  }

  /** Dónde va cada herramienta mientras se usa o cuando queda montada. */
  private pose(tool: Tool, mix: Mixture): Pose | null {
    const active = mix.active === tool.id && !mix.paused;
    const inBeaker = mix.station === 'vaso';
    const on = (x: number, y: number, tilt = 0, scale = 1, z = Z): Pose => ({ at: new THREE.Vector3(x, y, z).add(this.bench.position), tilt, scale });
    // Punto sobre el que se vierte.
    const x = this.targetX;
    const y = inBeaker ? 1.2 * BEAKER_SCALE : FUNNEL_Y + FUNNEL_SIZE;
    switch (tool.id) {
      case 'embudo':
        return active || mix.hasFunnel ? on(FUNNEL_X, FUNNEL_Y + FUNNEL_SIZE / 2) : null;
      case 'mechero': return active ? on(CAPSULE.x, BURNER_SIZE / 2, 0, BURNER_SIZE) : null;
      case 'piceta': return active ? on(x + 0.45, y - 0.02, 0.12) : null;
      case 'acido': return active ? on(x + 0.56, y + 0.3, 1.78) : null;
      case 'bagueta': {
        if (!active) return null;
        const side = THREE.MathUtils.clamp(this.hand?.x ?? 0, -0.32, 0.32);
        const deep = THREE.MathUtils.clamp(0.9 - (this.hand?.y ?? 0.9), -0.28, 0.28);
        return on(side, 1.02, -side * 0.4, 1.55, Z + deep);
      }
      case 'estufa': return active ? on(FUNNEL_X, 0.66, 0, 1.25, 0.95) : null;
    }
  }

  update(dt: number): void {
    const mix = this.mix();
    this.products[0].plate.visible = !mix.saltDissolved;
    this.dissolvedPlate.visible = mix.saltDissolved;
    // Al empezar, todo aparece ya en su estante.
    const ease = mix === this.shown ? 1 - Math.exp(-dt * 9) : 1;
    this.shown = mix;
    this.time += dt;
    if (this.held) this.work(this.held, mix, dt);
    const motion = this.stirring(mix, dt);
    this.swirl += (Math.min(1, motion / Math.max(dt, 0.001) / 1.5) - this.swirl) * (1 - Math.exp(-dt * 4));
    mix.tick(dt, motion);
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    for (const tool of this.tools) {
      const { object } = tool;
      const held = this.held?.tool === tool ? this.held : null;
      const pose = this.pose(tool, mix);
      const goal = pose?.at ?? (held ? this.toWorld(held.x, held.y) : tool.home.clone().add(this.rack.position));
      if (held?.touch && !pose) goal.y += TOUCH_LIFT;
      // La bagueta sigue la mano de cerca.
      object.position.lerp(goal, pose && tool.id === 'bagueta' ? 1 - Math.exp(-dt * 22) : ease);
      object.rotation.z += ((pose?.tilt ?? 0) - object.rotation.z) * ease;
      object.scale.setScalar(object.scale.x + ((pose?.scale ?? (held ? 1.2 : 1)) - object.scale.x) * ease);
      bringForward(object, held !== null || mix.active === tool.id);
      if (tool.bottle) {
        tool.bottle.cap.visible = !held && mix.active !== 'acido';
        // El nivel se calcula con la inclinación del grupo de afuera.
        tool.bottle.update(object.rotation.z);
      }
      // En básico se señala también a dónde devolver lo que ya terminó de calentar.
      const back = mix.mode === 'basico' && mix.active === tool.id && PLACED.includes(tool.id) && tool.id !== 'embudo' && mix.enough;
      tool.plate.material.color.lerpColors(PLAIN, LIT, mix.reveal === tool.id || back ? 0.35 + 0.65 * pulse : 0);
    }
    for (const product of this.products) {
      const { object } = product;
      const id = this.carried(product);
      const held = this.held?.product === product ? this.held : null;
      const slot = id && mix.stored.get(id);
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
      const lost = held && mix.misstored.filter((m) => m.product === id).length >= 2;
      const plate = id === 'sal' && mix.saltDissolved ? this.dissolvedPlate : this.products.find((q) => q.id === id)?.plate;
      plate?.material.color.lerpColors(PLAIN, LIT, lost ? 0.35 + 0.65 * pulse : 0);
    }
    this.updateBench(mix, dt);
    this.render(dt);
  }

  private updateBench(mix: Mixture, dt: number): void {
    const { sample, station } = mix;
    const using = (tool: ToolId) => mix.active === tool && !mix.paused;
    const inBeaker = station === 'vaso';
    const filtering = mix.active === 'embudo';
    const p = mix.filter;
    const origin = this.bench.position;
    this.stream.mesh.visible = this.droplet.visible = false;
    let bubbling = 0;
    const attack = using('acido') ? (mix.station === 'papel' && mix.acidInBeaker ? 0.1 : 1) : 0;
    this.fizz += (attack - this.fizz) * (1 - Math.exp(-dt * (attack ? 4 : 1.2)));

    // Sólido que queda sin disolver, contando lo que está ocurriendo.
    const wet = Math.min(1, mix.solutionMl / ACID_ML);
    const saltLeft = lerp(1, 0.3, wet) * (1 - mix.stir);
    const limeLeft = 1 - Math.max(mix.acidMl, mix.paperAcidMl) / ACID_ML;
    const solids = sample.sal * saltLeft * (1 - mix.rinsed) + sample.caliza * limeLeft + sample.arena;
    const tone = MIXED.clone().lerp(SAND, smoothstep(sample.arena / Math.max(solids, 0.01), 0.3, 1));

    // Vaso con la mezcla; al filtrar se inclina sobre el embudo.
    const pouring = filtering ? smoothstep(p, 0.35, 0.95) : 0;
    const beaker = this.beaker.group;
    beaker.visible = inBeaker;
    if (inBeaker) {
      const lift = filtering ? smoothstep(p, 0, 0.3) : 0;
      const k = lerp(BEAKER_SCALE, 0.72, lift);
      const tilt = lift * 1.05 + pouring * 0.5;
      // El pico queda fijo sobre el papel mientras el vaso gira a su alrededor.
      const tip = new THREE.Vector2(-0.68, 1.2).multiplyScalar(k).rotateAround(new THREE.Vector2(), tilt);
      const spout = new THREE.Vector2(FUNNEL_X + 0.02, FUNNEL_Y + FUNNEL_SIZE + 0.3);
      beaker.position.set(lerp(0, spout.x - tip.x, lift), lerp(0, spout.y - tip.y, lift), Z);
      beaker.rotation.z = tilt;
      beaker.scale.setScalar(k);
      const ml = mix.solutionMl * (1 - pouring);
      const cloudy = this.swirl;
      this.beaker.setLiquid(WATERY.clone().lerp(MIXED, cloudy * 0.7), lerp(CLEAR, 0.75, cloudy), WATERY);
      this.beaker.clip(lift > 0.05 ? origin.y + spout.y : null);
      if (this.swirl > 0.1) this.beaker.disturb(this.swirl);
      this.beaker.update(dt, ml / 50, 0);
      this.pile.material.color.copy(tone);
      this.pile.scale.set(1, Math.max(0.001, 0.26 * (solids / 3) * (1 - 0.35 * this.swirl) * (1 - pouring)), 1);
      this.pile.visible = pouring < 0.98;
      const surface = origin.y + this.beaker.surfaceY * k;
      bubbling = this.fizz;
      if (bubbling > 0.02) {
        this.bubbles.show(new THREE.Vector3(origin.x, origin.y + 0.2, Z), 0.5, Math.max(0.05, surface - origin.y - 0.2), this.time, bubbling);
      }
      if (filtering && pouring > 0.02 && pouring < 0.97) {
        this.stream.show(new THREE.Vector3(origin.x + spout.x, origin.y + spout.y, Z), origin.y + FUNNEL_Y + 0.62, -0.2, WATERY, 0.5, this.time);
      } else if (!filtering) this.pourInto(0, surface, mix);
    }

    // Filtración
    const filtered = !inBeaker;
    const shown = filtered || (filtering && p > 0.02);
    this.filterStand.visible = mix.hasFunnel || (filtering && p > 0.02);
    this.collector.group.visible = shown;
    this.residue.visible = filtered || pouring > 0.05;
    this.residue.material.color.copy(tone);
    this.residue.visible &&= mix.sandG === null && solids > 0;
    const size = Math.cbrt((solids / 2.2) * (filtered ? 1 : pouring));
    this.residue.scale.setScalar(Math.max(0.001, size));
    // Al usar ácido o agua sobre el papel se recoge en otro vaso, para no ensuciar el filtrado.
    const waste = Math.min(45, mix.paperAcidMl + Math.max(mix.washMl, mix.rinsed * WATER_ML));
    const collected = waste > 0 ? waste : filtered ? mix.solutionMl - (mix.hasCapsule ? 5 : 0) : mix.solutionMl * smoothstep(p, 0.45, 1);
    this.collector.setLiquid(WATERY, CLEAR + 0.08, WATERY);
    this.collector.update(dt, shown ? collected / 50 : 0, 0);
    if (filtered) {
      this.pourInto(FUNNEL_X, origin.y + FUNNEL_Y + 0.78, mix);
      if (this.fizz > 0.02) {
        bubbling = this.fizz;
        this.bubbles.show(new THREE.Vector3(origin.x + FUNNEL_X, origin.y + FUNNEL_Y + 0.66, Z), 0.24, 0.34, this.time, bubbling);
      }
    }
    const boiling = using('mechero') && mix.heat > 0.12 && mix.heat < 1;
    const jumping = using('mechero') && mix.mode === 'avanzado' && mix.heat > OVERHEAT;
    if (boiling || jumping) {
      bubbling = jumping ? 0.5 : 0.7;
      const at = this.capsule.position.clone();
      at.y += jumping ? 0 : 0.02;
      this.bubbles.show(at, 0.24, jumping ? 0.5 : 0.1, this.time, bubbling);
    }
    if (bubbling <= 0.02) this.bubbles.mesh.visible = false;
    const dripping = (filtering && p > 0.45) || (filtered && (using('piceta') || using('acido')));
    if (dripping) {
      const t = (this.time * 2.6) % 1;
      const from = origin.y + FUNNEL_Y - 0.04;
      this.droplet.visible = true;
      this.droplet.position.set(origin.x + FUNNEL_X, lerp(from, origin.y + this.collector.surfaceY * COLLECTOR_SCALE, t * t), Z);
    }

    // Evaporación
    const dry = smoothstep(mix.heat, 0.15, 1);
    this.tripod.visible = this.capsule.visible = mix.hasCapsule;
    this.aliquot.visible = dry < 0.99;
    this.aliquot.scale.setScalar(lerp(1, 0.62, dry));
    this.aliquot.position.y = lerp(0.27, 0.12, dry);
    this.crust.visible = dry > 0.5;
    this.crust.scale.setScalar(Math.max(0.01, smoothstep(dry, 0.5, 1)));
    this.flame.visible = using('mechero');
    this.flame.scale.set(1, 0.9 + 0.1 * Math.sin(this.time * 31) + 0.06 * Math.sin(this.time * 47), 1);

    const arena = this.products.find((product) => product.id === 'arena')!.object;
    arena.visible = mix.sandG !== null;
    this.heap.material.color.copy(tone);
    this.heap.scale.setScalar(Math.cbrt(Math.max(solids, 0.01) / 1.5));

    const glow = using('estufa') ? 0.9 : 0;
    this.ovenGlow.emissiveIntensity += (glow - this.ovenGlow.emissiveIntensity) * (1 - Math.exp(-dt * 4));
  }

  /** Chorro de la piceta o del frasco de ácido. */
  private pourInto(x: number, toY: number, mix: Mixture): void {
    const { active } = mix;
    if (active === 'piceta') {
      const { object } = this.tool('piceta');
      // Punta del tubo de la piceta, en sus medidas centradas.
      const tip = object.localToWorld(new THREE.Vector3(-0.5 / 1.38, 1.15 / 1.38 - 0.5, 0));
      if (Math.abs(tip.x - this.bench.position.x - x) < 0.4) this.stream.show(tip, toY, -0.3, WATERY, 0.45, this.time);
    } else if (active === 'acido') {
      const { object } = this.tool('acido');
      const mouth = object.localToWorld(new THREE.Vector3(0, BOTTLE_HALF * 0.94 + 0.02, 0));
      mouth.y -= 0.08;
      if (Math.abs(mouth.x - this.bench.position.x - x) < 0.4) this.stream.show(mouth, toY, -0.3, WATERY, 0.45, this.time);
    }
  }
}
