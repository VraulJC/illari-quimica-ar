import * as THREE from 'three';
import { type BenchPractice, Bubbles, buildFlame, buildSolid, buildStand, buildTube, grains, type Pose, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { Balance, PAN } from './densitylab';
import { buildEquipment, buildPlate } from './equipment';
import { Bottle, mesh, paint } from './glassware';
import { buildPaper } from './hydrolysislab';
import { buildMatch, Notebook } from './masslab';
import { buildTripod } from './mixlab';
import { BAKE_RACK, bakeName, type BakeRun, type BakeToolId, type Place, SODA, TRIO, TRIO_RACK, trioName, type TrioRun, type TrioToolId, TUBES, type TubeRun, tubeToolName, type TubeToolId, type TypeId, typeSlots } from './types';

const { smoothstep, lerp } = THREE.MathUtils;
const slotsOf = (ids: TypeId[]) => typeSlots(ids).map((s, i) => ({ ...s, column: i - 1 }));
const WHITE = new THREE.Color(0xf7f8fa);
const SULFUR = new THREE.Color(0xf2d21e);
const PINK = new THREE.Color(0xe83e8c);
const flat = (color: number | THREE.Color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });

/** Pedazos de papel aluminio arrugado. */
function buildFoil(pieces: number, size: number, seed = 3): THREE.Group {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xd4d9e0, metalness: 0.55, roughness: 0.3, side: THREE.DoubleSide, flatShading: true });
  for (let i = 0; i < pieces; i++) {
    const shape = new THREE.PlaneGeometry(size, size, 4, 4);
    const p = shape.attributes.position;
    for (let v = 0; v < p.count; v++) p.setZ(v, Math.sin(v * 2.3 + seed + i) * size * 0.1);
    const piece = new THREE.Mesh(shape, metal);
    piece.castShadow = true;
    piece.rotation.set(-0.5 + i * 0.7, i * 1.3, i * 0.8);
    piece.position.set(Math.sin(i * 2.1) * size * 0.3, size * (0.35 + i * 0.28), Math.cos(i * 2.1) * size * 0.2);
    group.add(piece);
  }
  return group;
}

/** Frasco de vidrio con su contenido. */
function buildBottle(label: string, color: THREE.Color, opacity: number): Bottle { return new Bottle({ label, color, opacity, plastic: false }); }

abstract class TypesLab<P extends BenchPractice> extends WorkBench<P> {
  protected readonly match = buildMatch();
  protected lit = false;
  constructor(...args: ConstructorParameters<typeof WorkBench<P>>) {
    super(...args);
    // La punta de la astilla está quemada.
    ((this.match.object.children[1] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set(0x1d1512);
  }
  override grab(x: number, y: number, roll: number | null): string | null {
    const id = super.grab(x, y, roll);
    this.lit = id === 'astilla';
    return id;
  }
}

// ---------- Una reacción en un tubo ----------

const TUBE = { x: -0.1, r: 0.25, tall: 1.16, wide: 1.3 };
const BURNER = 0.5;

/** Sólido irregular. */
function buildLump(): THREE.BufferGeometry {
  const shape = new THREE.IcosahedronGeometry(0.2, 2);
  const p = shape.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 0.19 * (0.9 + 0.16 * Math.sin(v.x * 5 + 1) * Math.cos(v.y * 6) + 0.1 * Math.sin(v.z * 9 + v.x * 7));
    p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k);
  }
  shape.computeVertexNormals();
  return shape;
}

/** Tubo grande con todo lo que puede verse adentro. El origen está en su base. */
class Reactor {
  readonly object = new THREE.Group();
  private readonly tube = buildTube(TUBE.r, TUBE.tall);
  private readonly foil = buildFoil(4, 0.24);
  private readonly powder: Solid;
  private readonly lump: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly drops = new THREE.Group();

  constructor(private readonly run: () => TubeRun) {
    const texture = grains();
    this.powder = buildSolid(texture, [[0, 0], [0.13, 0.02], [0.21, 0.1], [0.215, 0.2], [0.16, 0.27], [0, 0.31]]);
    this.powder.position.y = 0.03;
    this.lump = new THREE.Mesh(buildLump(), new THREE.MeshStandardMaterial({ color: 0x5a5e67, roughness: 1, flatShading: true, emissive: 0xff4a00, emissiveIntensity: 0 }));
    this.lump.position.y = 0.17;
    this.foil.position.y = 0.05;
    const wet = new THREE.MeshStandardMaterial({ color: 0xe6f4fb, roughness: 0.05, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 40; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.014 + (i % 4) * 0.005, 10, 8), wet);
      const chance = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
      const a = chance(1) * Math.PI;
      drop.position.set(Math.cos(a) * TUBE.r * 0.9, 0.58 + chance(2) * 0.5, Math.sin(a) * TUBE.r * 0.9);
      drop.scale.y = 1.4;
      this.drops.add(drop);
    }
    const inner = new THREE.Group().add(this.foil, this.powder, this.lump, this.drops, this.tube.object);
    inner.scale.set(TUBE.wide, 1, TUBE.wide);
    this.object.add(inner);
  }

  show(time: number): void {
    const run = this.run();
    const { item, extent, heat } = run;
    const naoh = run.inside.naoh ?? 0;
    this.tube.fill.visible = naoh > 0.02;
    this.tube.fill.scale.y = Math.max(0.01, naoh * 0.5);
    this.tube.fill.material.color.set(0xcfe0ea);
    const metal = run.inside.aluminio ?? 0;
    const left = item === 'redox' ? 1 - extent : item === 'combinacion' ? 1 - smoothstep(extent, 0.1, 0.5) : 1;
    this.foil.visible = metal > 0 && left > 0.03;
    this.foil.scale.setScalar(Math.max(0.01, metal * left ** 0.5));
    this.foil.position.y = item === 'redox' ? 0.06 + Math.sin(time * 3) * 0.02 * (run.reacting ? 1 : 0) : 0.05;
    const amount = item === 'combinacion' ? run.inside.azufre ?? 0 : run.inside.bicarbonato ?? 0;
    const melt = item === 'combinacion' ? heat : 0;
    this.powder.visible = amount > 0 && (item === 'descomposicion' || extent < 0.55);
    this.powder.material.color.copy(item === 'combinacion' ? SULFUR.clone().lerp(new THREE.Color(0xb8690f), melt) : WHITE);
    this.powder.scale.set(1, Math.max(0.01, amount * (item === 'descomposicion' ? 1 - extent * 0.3 : 1 - melt * 0.3)), 1);
    this.lump.visible = item === 'combinacion' && extent > 0.15;
    this.lump.scale.setScalar(0.5 + 0.5 * smoothstep(extent, 0.1, 0.6));
    this.lump.material.emissiveIntensity = Math.sin(Math.min(1, extent) * Math.PI) * (1.3 + Math.sin(time * 17) * 0.25);
    this.drops.children.forEach((d, i) => { d.visible = item === 'descomposicion' && i / 40 < extent; });
  }
}

/** Combinación, descomposición u óxido-reducción en un tubo grande. */
export class TubeLab extends TypesLab<TubeRun> {
  private readonly reactor: Reactor;
  private readonly base: number;
  private readonly flame = buildFlame();
  private readonly fizz = new Bubbles();
  private readonly gas = new Bubbles();
  private readonly pop: THREE.Sprite;
  private readonly glow = new THREE.PointLight(0xff8a30, 0, 3);

  constructor(renderer: THREE.WebGLRenderer, practice: () => TubeRun) {
    const { item } = practice();
    super(renderer, practice, slotsOf(practice().slotIds));
    this.base = item === 'redox' ? 0.3 : BURNER + 0.16;
    const foil = buildFoil(3, 0.36, 5);
    for (const id of TUBES[item].rack) {
      const name = tubeToolName(id);
      if (id === 'aluminio') this.addTool({ id, object: new THREE.Group().add(foil), middle: 0.25, heldScale: 0.8 }, name);
      else if (id === 'azufre') this.addBottle(id, buildBottle('S', SULFUR, 1), name);
      else if (id === 'bicarbonato') this.addBottle(id, buildBottle('NaHCO₃', WHITE, 1), name);
      else if (id === 'naoh') this.addBottle(id, buildBottle('NaOH 2\u00a0M', WATERY, 0.35), name);
      else if (id === 'agua') this.addBottle(id, buildBottle('H₂O', WATERY, 0.35), name);
      else if (id === 'astilla') this.addTool({ id, object: this.match.object, middle: 0.4, base: 0.05, heldScale: 1 }, name);
      else this.addEquipment(id, id, name, id === 'mechero' ? 'retira' : undefined);
    }
    const stand = buildStand(-0.72, 2, this.base + 0.82, TUBE.r * TUBE.wide + 0.02);
    stand.position.set(TUBE.x, 0, Z);
    this.flame.position.set(TUBE.x, BURNER - 0.02, Z);
    this.glow.position.set(TUBE.x, this.base + 0.3, Z + 0.5);
    this.pop = new THREE.Sprite(new THREE.SpriteMaterial({
      map: paint(256, 256, (ctx) => {
        const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        for (const [at, color] of [[0, 'rgba(255,255,240,1)'], [0.25, 'rgba(255,214,110,.9)'], [0.6, 'rgba(255,120,30,.35)'], [1, 'rgba(255,90,10,0)']] as const) g.addColorStop(at, color);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
      }),
      transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    this.pop.renderOrder = 9;
    this.pop.position.set(TUBE.x, this.base + TUBE.tall + 0.1, Z);
    this.bench.add(stand, this.flame, this.glow, this.fizz.mesh, this.gas.mesh, this.pop);
    this.reactor = new Reactor(practice);
    this.addProduct({ id: 'tubo', object: this.reactor.object, bench: new THREE.Vector3(TUBE.x, this.base, Z), base: 0, middle: 0.55, scale: 1, storedScale: 0.72 });
  }

  protected home(tool: Tool, run: TubeRun): number { return TUBES[run.item].rack.indexOf(tool.id as TubeToolId); }
  protected targetX(): number { return TUBE.x; }
  protected override carried(): string | null { const run = this.practice(); return run.ready ? run.item : null; }

  protected pose(tool: Tool, _run: TubeRun, active: boolean): Pose | null {
    if (!active) return null;
    const top = this.base + TUBE.tall;
    switch (tool.id as TubeToolId) {
      case 'mechero': return this.on(TUBE.x, BURNER / 2, 0, BURNER);
      case 'astilla': return this.on(TUBE.x + 0.05, top + 0.02, -0.95, 1, Z + 0.02);
      case 'aluminio': return this.on(TUBE.x, top + 0.02, 0, 0.5);
      case 'bagueta': return null;
      default: return this.on(TUBE.x + 0.58, top + 0.3, 1.78);
    }
  }

  protected updateBench(run: TubeRun): void {
    this.reactor.show(this.time);
    const { active, item, extent } = run;
    const origin = this.bench.position;
    const heating = active === 'mechero' && !run.paused;
    this.flame.visible = heating;
    this.flame.scale.set(1.1, 1.05 + 0.08 * Math.sin(this.time * 31), 1.1);
    const mouth = this.base + TUBE.tall;
    if (active === 'azufre' || active === 'bicarbonato' || active === 'naoh') {
      const from = this.mouth(active, TUBE.x);
      if (from) this.stream.show(from, origin.y + this.base + 0.15, -0.3, active === 'azufre' ? SULFUR : active === 'naoh' ? WATERY : WHITE, active === 'naoh' ? 0.5 : 1, this.time);
    }
    this.fizz.show(new THREE.Vector3(TUBE.x, this.base + 0.06, Z), 0.24, 0.5, this.time, item === 'redox' && run.reacting ? 0.95 : 0);
    // El gas no se ve: las motas solo señalan que sale.
    this.gas.show(new THREE.Vector3(TUBE.x, mouth - 0.1, Z), 0.14, 0.45, this.time * 0.7, run.reacting && item !== 'combinacion' && active !== 'astilla' ? 0.45 : 0);
    const brightness = item === 'combinacion' ? Math.sin(Math.min(1, extent) * Math.PI) : 0;
    const { flame, object } = this.match;
    const testing = active === 'astilla';
    const out = item === 'descomposicion' && testing && run.test > 0.35;
    flame.visible = (testing || (this.lit && this.handAt !== null)) && !out;
    flame.rotation.z = -object.rotation.z;
    flame.scale.setScalar((item === 'descomposicion' && testing ? 1 - run.test * 2 : 1) * (1.1 + Math.sin(this.time * 15) * 0.07));
    const burst = item === 'redox' && testing ? Math.max(0, 1 - Math.abs(run.test - 0.5) * 4) : 0;
    this.pop.visible = burst > 0;
    this.pop.material.opacity = burst;
    this.pop.scale.setScalar(0.5 + burst * 1.1);
    this.glow.intensity = Math.max(brightness * 4, burst * 5);
    const state = item === 'combinacion' ? (extent >= 1 ? 'un\u00a0solo\u00a0sólido' : run.reacting ? 'brilla' : run.heat > 0.55 ? 'se\u00a0funde' : undefined)
      : item === 'descomposicion' ? (extent > 0.15 ? 'gotas\u00a0y\u00a0gas' : undefined) : run.has('aluminio') ? (extent < 1 ? 'burbujas' : 'sin\u00a0aluminio') : undefined;
    this.sign('Tubo:', state, 1.25, 1.35);
  }
}

// ---------- Tres tubos ----------

const TUBES_X = [-1.3, -0.1, 1.1];
const TRIO_TUBE = { r: 0.28, tall: 1.2, y: 0.3 };

export class TrioLab extends TypesLab<TrioRun> {
  private readonly tubes: { fill: ReturnType<typeof buildTube>['fill']; cloud: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; bed: Solid }[] = [];
  private readonly foil = buildFoil(3, 0.22);
  private readonly fizz = new Bubbles();
  private readonly gas = new Bubbles();
  private fall = 0;
  protected override reach = 0.5;
  protected override dwell = 0.4;

  constructor(renderer: THREE.WebGLRenderer, practice: () => TrioRun) {
    super(renderer, practice, slotsOf(practice().slotIds));
    for (const id of TRIO_RACK) {
      const name = trioName(id);
      if (id === 'aluminio') this.addTool({ id, object: new THREE.Group().add(buildFoil(3, 0.36, 5)), middle: 0.25, heldScale: 0.8 }, name);
      else if (id === 'bagueta') this.addEquipment(id, id, name);
      else this.addBottle(id, buildBottle({ fenol: 'Fenol.', hcl: 'HCl', naoh: 'NaOH', agua: 'H₂O' }[id], id === 'hcl' ? new THREE.Color(0xdfe6c8) : WATERY, 0.38), name);
    }
    const texture = grains();
    const rack = mesh(new THREE.BoxGeometry(3.6, 0.28, 0.5), flat(0x8a5a30, 0.8));
    rack.position.set(-0.1, 0.14, Z);
    rack.castShadow = true;
    this.bench.add(rack, this.fizz.mesh, this.gas.mesh);
    TRIO.forEach(({ label, type }, i) => {
      const { object, fill } = buildTube(TRIO_TUBE.r, TRIO_TUBE.tall);
      const cloud = mesh(new THREE.CylinderGeometry(TRIO_TUBE.r * 0.86, TRIO_TUBE.r * 0.7, 1, 32).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0, roughness: 1, depthWrite: false }), 4) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      cloud.position.y = 0.05;
      const bed = buildSolid(texture, [[0, 0], [0.13, 0.02], [0.2, 0.09], [0.21, 0.16], [0, 0.2]]);
      bed.position.y = 0.03;
      const plate = buildPlate(`${i + 1}. ${label.replaceAll(' ', '\u00a0')}`.replace('. ', '.\u00a0'), 1.05, 0.26, 92);
      plate.position.set(0, -0.14, 0.28);
      const group = new THREE.Group().add(bed, cloud, object, plate);
      if (i === 2) group.add(this.foil);
      this.foil.position.y = 0.05;
      this.tubes.push({ fill, cloud, bed });
      this.addProduct({ id: type, object: group, bench: new THREE.Vector3(TUBES_X[i], TRIO_TUBE.y, Z), base: 0.28, middle: 0.55, scale: 1, storedScale: 0.66 });
    });
  }

  protected home(tool: Tool): number { return TRIO_RACK.indexOf(tool.id as TrioToolId); }
  /** Para las pruebas, `mesa-0` a `mesa-2` son los tubos. */
  protected targetX(tool: string | null): number { return tool !== null && /^[012]$/.test(tool) ? TUBES_X[Number(tool)] : TUBES_X[this.practice().active ? this.practice().at : this.practice().place]; }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near = ([0, 1, 2] as Place[]).reduce((best, p) => (Math.abs(TUBES_X[p] - at.x) < Math.abs(TUBES_X[best] - at.x) ? p : best));
      if (near !== run.place) { run.place = near; this.retarget(); }
    }
    super.update(dt);
  }

  protected pose(tool: Tool, run: TrioRun, active: boolean): Pose | null {
    if (!active) return null;
    const top = TRIO_TUBE.y + TRIO_TUBE.tall;
    return tool.id === 'aluminio' ? this.on(TUBES_X[run.at], top + 0.02, 0, 0.5) : this.on(TUBES_X[run.at] + 0.56, top + 0.28, 1.78, 0.94);
  }

  protected updateBench(run: TrioRun, dt: number): void {
    const extra = [run.amount(0, 'hcl'), run.amount(1, 'naoh') * 1.6, 0];
    this.tubes.forEach(({ fill, cloud, bed }, i) => {
      fill.scale.y = [0.34, 0.24, 0.5][i] + extra[i] * 0.3;
      fill.material.color.copy(WATERY).lerp(PINK, i === 0 ? run.pink : 0);
      fill.material.opacity = 0.45 + (i === 0 ? run.pink * 0.3 : 0);
      const solid = i === 1 ? run.amount(1, 'naoh') : 0;
      // El sólido enturbia el líquido y después baja al fondo.
      if (i === 1) this.fall = solid < 1 ? 0 : Math.min(1, this.fall + dt / 6);
      cloud.visible = bed.visible = solid > 0.05;
      cloud.scale.y = fill.scale.y * 0.96;
      cloud.material.opacity = solid * lerp(0.9, 0.3, this.fall);
      bed.scale.set(1, Math.max(0.01, solid * lerp(0.1, 1, this.fall)), 1);
    });
    const metal = run.amount(2, 'aluminio');
    this.foil.visible = metal > 0 && run.extent < 0.97;
    this.foil.scale.setScalar(Math.max(0.01, metal * Math.sqrt(1 - run.extent)));
    this.fizz.show(new THREE.Vector3(TUBES_X[2], TRIO_TUBE.y + 0.06, Z), 0.17, 0.48, this.time, run.bubbling ? 0.9 : 0);
    this.gas.show(new THREE.Vector3(TUBES_X[2], TRIO_TUBE.y + TRIO_TUBE.tall - 0.1, Z), 0.14, 0.4, this.time * 0.7, run.bubbling ? 0.4 : 0);
    const { active, at } = run;
    if (active && active !== 'aluminio') {
      const from = this.mouth(active, TUBES_X[at]);
      if (from) this.stream.show(from, this.bench.position.y + TRIO_TUBE.y + this.tubes[at].fill.scale.y, -0.3, WATERY, 0.5, this.time);
    }
  }
}

// ---------- La cápsula en la balanza ----------

const BAL_X = -1.36;
const FIRE = { x: -0.12, y: 0.74 };
const BOOK_X = 1.2;
const DISH = 0.84;

/** Cápsula con el bicarbonato. El origen está en su base. */
class Dish {
  readonly object = new THREE.Group();
  private readonly heap: Solid;
  constructor(texture: THREE.Texture) {
    const { object, height } = buildEquipment('capsula', DISH);
    object.position.y = height / 2;
    this.heap = buildSolid(texture, [[0.3, 0], [0.27, 0.06], [0.16, 0.15], [0, 0.2]]);
    this.heap.material.color.copy(WHITE);
    this.heap.position.y = height * 0.5;
    this.object.add(object, this.heap);
  }
  show(run: BakeRun): void {
    const amount = (run.soda / SODA.most) * (1 - run.extent * 0.3);
    this.heap.visible = amount > 0.01;
    this.heap.scale.setScalar(Math.cbrt(Math.max(amount, 0.001)) * 1.05);
  }
}

export class BakeLab extends WorkBench<BakeRun> {
  private readonly balance = new Balance();
  private readonly book = new Notebook();
  private readonly dishes: [Dish, Dish];
  private readonly flame = buildFlame();
  private readonly vapor = new Bubbles();

  constructor(renderer: THREE.WebGLRenderer, practice: () => BakeRun) {
    super(renderer, practice, slotsOf(practice().slotIds));
    const texture = grains();
    this.dishes = [new Dish(texture), new Dish(texture)];
    this.balance.object.position.set(BAL_X, 0, Z);
    const tripod = buildTripod(FIRE.y);
    tripod.position.set(FIRE.x, 0, Z);
    this.flame.position.set(FIRE.x, BURNER - 0.02, Z);
    this.bench.add(this.balance.object, tripod, this.flame, this.vapor.mesh);
    for (const id of BAKE_RACK) {
      const name = bakeName(id);
      if (id === 'bicarbonato') this.addBottle(id, buildBottle('NaHCO₃', WHITE, 1), name);
      else if (id === 'agua') this.addBottle(id, buildBottle('H₂O', WATERY, 0.35), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id as 'mechero', name, id === 'mechero' ? 'retira' : undefined);
    }
    this.book.object.scale.setScalar(0.88);
    this.addTool({ id: 'capsula', object: this.dishes[0].object, middle: 0.2, heldScale: 1, placed: 'monta' });
    this.addTool({ id: 'cuaderno', object: this.book.object, middle: 0.6, scale: 0.88, tap: true });
    this.addProduct({ id: 'capsula', object: this.dishes[1].object, bench: new THREE.Vector3(BAL_X, PAN, Z), base: 0, middle: 0.2, scale: 1, storedScale: 1 });
  }

  protected home(tool: Tool, run: BakeRun): number | 'mesa' | null {
    if (tool.id === 'cuaderno') return 'mesa';
    return tool.id === 'capsula' ? (run.ready ? null : 'mesa') : BAKE_RACK.indexOf(tool.id as BakeToolId);
  }
  protected override benchHome(tool: Tool): THREE.Vector3 {
    if (tool.id === 'cuaderno') return new THREE.Vector3(BOOK_X, 0, Z - 0.1);
    return this.practice().spot === 'balanza' ? new THREE.Vector3(BAL_X, PAN, Z) : new THREE.Vector3(FIRE.x, FIRE.y - 0.04, Z);
  }
  protected targetX(tool: string | null): number { return tool === 'cuaderno' ? BOOK_X : tool === 'mechero' ? FIRE.x : BAL_X; }
  protected override carried(): string | null { return this.practice().ready ? 'descomposicion' : null; }

  protected pose(tool: Tool, _run: BakeRun, active: boolean): Pose | null {
    if (!active) return null;
    return tool.id === 'mechero' ? this.on(FIRE.x, BURNER / 2, 0, BURNER) : tool.id === 'bicarbonato' ? this.on(BAL_X + 0.58, PAN + 0.85, 1.78) : null;
  }

  protected updateBench(run: BakeRun): void {
    for (const dish of this.dishes) dish.show(run);
    this.products[0].object.visible = run.ready;
    this.balance.show(run.scale);
    this.book.show(run.lines, 0);
    this.flame.visible = run.active === 'mechero' && !run.paused;
    this.flame.scale.set(1.1, 1.05 + 0.08 * Math.sin(this.time * 31), 1.1);
    this.vapor.show(new THREE.Vector3(FIRE.x, FIRE.y + 0.3, Z), 0.26, 0.6, this.time * 0.7, run.steaming ? 0.6 : 0);
    if (run.active === 'bicarbonato') {
      const from = this.mouth('bicarbonato', BAL_X);
      if (from) this.stream.show(from, this.bench.position.y + PAN + 0.25, -0.3, WHITE, 1, this.time);
    }
    this.sign('Balanza', `${run.scale.toFixed(2).replace('.', ',')}\u00a0g`, BAL_X, 1.1);
    this.sign('Cápsula', run.hot ? 'caliente' : 'fría', FIRE.x, 1.1);
  }
}
